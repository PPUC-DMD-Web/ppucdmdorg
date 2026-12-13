/*
 * The firmware worker of ppucdmd.org: hands customers their own firmware downloads. One file, no
 * dependencies: paste it into its own Worker in the Cloudflare dashboard (portal/README.md, "Firmware
 * downloads"). It is kept apart from the author portal worker (portal/worker.js) on purpose: it is public
 * and needs no account, and never sees the portal's GitHub keys.
 *
 * - The PPUC/DMD team sends it each device's download links, with FIRMWARE_TOKEN (/firmware/links).
 * - A visitor of /docs/firmware/ on the site types their device's ID and gets that device's links
 *   (/firmware/find). No sign-in; look-ups are limited per visitor (see refusal).
 * The links are kept in Cloudflare (the FIRMWARE storage), never in a repo.
 *
 * Settings (Worker > Settings):
 *   ALLOWED_ORIGINS   Variable: where the look-up may run, e.g. https://ppucdmd.org
 *   FIRMWARE_TOKEN    Secret: a long random text the links are sent with
 *   FIRMWARE          Binding: a KV namespace, the firmware links
 *
 * Routes:
 *   POST /firmware/find    { id }: the device's files, { files: [{ kind, link, name, shared }], wait }
 *   POST /firmware/links   { put, remove }: from the team, with Authorization: Bearer FIRMWARE_TOKEN
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(env, origin);
    try {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
      if (url.pathname === "/firmware/find" && request.method === "POST") {
        if (!cors["Access-Control-Allow-Origin"]) return json({ error: "Not allowed from this site." }, 403);
        return await findFirmware(request, env, cors);
      }
      // Not from a browser: no Origin, the token says who it is.
      if (url.pathname === "/firmware/links" && request.method === "POST") return await changeLinks(request, env);
      return json({ error: "Not found." }, 404, cors);
    } catch (e) {
      const status = e instanceof UserError ? 400 : 500;
      if (status === 500) console.log(e && e.stack || String(e));
      return json({ error: e instanceof UserError ? e.message : "Something went wrong on our side. Please try again later." }, status, cors);
    }
  },
};

class UserError extends Error {}

const enc = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });
}

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
}

function corsHeaders(env, origin) {
  if (!origin || !allowedOrigins(env).includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

// ---- Firmware downloads ----
//
// Stored in FIRMWARE, per device, under "device:<SHA-256 of its key>":
//   { image: { link, name, shared, path }, color: { ... } }
// A key is "otp:<Product ID, 16 hex digits>" or, for an early device without one, "entry:<number>". A
// device keeps the newest link of each kind.

// Look-ups of one visitor (one IP address). A refused look-up does not count and stores nothing.
const FIND_PAUSE = 25;                  // seconds between two look-ups
const HOUR_LOOKUPS = 10;                // look-ups in an hour, counted from the first
const DAY_NUMBERS = 3;                  // different early-device numbers in a day, counted from the first
const HOUR = 3600;
const DAY = 24 * HOUR;
const MAX_LINK_CHANGES = 400;           // in one message
const KINDS = ["image", "color"];
// MEGA links: https://mega.nz/file/<id>#<key>, or the older https://mega.nz/#!<id>!<key>.
// Only these are kept, so a leaked token cannot send visitors anywhere else.
const MEGA_LINK = /^https:\/\/mega\.nz\/(file\/[A-Za-z0-9_-]+#[A-Za-z0-9_-]+|#![A-Za-z0-9_-]+![A-Za-z0-9_-]+)$/;
const SHARED = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;   // "YYYY-MM-DD HH:MM": as text it sorts by time
const DEVICE_KEY = /^(otp:[0-9a-f]{16}|entry:[1-9][0-9]{0,5})$/;

// Each visitor's look-ups (see visitorRecord), also in this copy of the worker: Cloudflare runs several and
// drops them at will, so this is a backup for the stored "wait:" keys, for when KV cannot store them.
const recentFinds = new Map();

function remember(hash, record, now) {
  if (recentFinds.size > 5000) {
    for (const [h, r] of recentFinds) if (now - r.last >= DAY * 1000) recentFinds.delete(h);
  }
  recentFinds.set(hash, record);
}

// What is kept of one visitor, under "wait:<hash of the address>", at most a day:
//   { last: time of the last look-up, hour: [start, count], day: [start, numbers looked up] }
// Only early-device numbers are kept: a Product ID cannot be guessed, an entry number can.
function visitorRecord(stored, memory, now) {
  const pick = [stored, memory].filter((r) => r && typeof r.last === "number").sort((a, b) => b.last - a.last)[0];
  const r = pick ? JSON.parse(JSON.stringify(pick)) : { last: 0 };
  if (!Array.isArray(r.hour) || now - r.hour[0] >= HOUR * 1000) r.hour = [now, 0];
  if (!Array.isArray(r.day) || !Array.isArray(r.day[1]) || now - r.day[0] >= DAY * 1000) r.day = [now, []];
  return r;
}

// Why this look-up must wait, and how long in seconds; null when it may go ahead.
function refusal(r, key, now) {
  const left = (start, seconds) => Math.max(1, Math.ceil((start + seconds * 1000 - now) / 1000));
  if (now - r.last < FIND_PAUSE * 1000) {
    const wait = left(r.last, FIND_PAUSE);
    return { wait, error: "One look-up every " + FIND_PAUSE + " seconds: please try again in " + wait + " seconds." };
  }
  if (r.hour[1] >= HOUR_LOOKUPS) {
    const wait = left(r.hour[0], HOUR);
    return { wait, error: "Too many look-ups: please try again in " + Math.ceil(wait / 60) + " minutes." };
  }
  if (key.startsWith("entry:") && !r.day[1].includes(key) && r.day[1].length >= DAY_NUMBERS) {
    const wait = left(r.day[0], DAY);
    return { wait, error: "Too many different device numbers today: please try again in " + Math.ceil(wait / HOUR) +
      " hours, or ask the shop you bought your PPUC/DMD from." };
  }
  return null;
}

async function sha256hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function firmwareStore(env) {
  if (!env.FIRMWARE) throw new Error("The FIRMWARE KV namespace is not bound to the worker");
  return env.FIRMWARE;
}

async function readJson(request, max) {
  const text = await request.text();
  if (text.length > max) throw new UserError("The request is too large.");
  try {
    const data = JSON.parse(text);
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch (e) {
    // below
  }
  throw new UserError("The request is not readable.");
}

// What a visitor types: the Product ID with or without dashes and spaces, in any case, or an entry number,
// with or without "#". A 16-digit number is a Product ID: entries never get that far.
function typedKey(text) {
  const s = String(text || "").trim().toLowerCase().replace(/[\s-]/g, "");
  if (/^[0-9a-f]{16}$/.test(s)) return "otp:" + s;
  const n = s.replace(/^#/, "");
  if (/^[0-9]{1,6}$/.test(n) && Number(n) > 0) return "entry:" + Number(n);
  return null;
}

async function findFirmware(request, env, cors) {
  const store = firmwareStore(env);
  const body = await readJson(request, 1024);
  const key = typedKey(body.id);
  if (!key) {
    return json({ error: "That is not a device ID. Type the Product ID of your PPUC/DMD (16 characters, such as " +
      "AA01-1A2B-3C4D-5E6F) or, for an early device, its number." }, 400, cors);
  }
  // The limits of one IP address, found or not (see refusal). Only a hash of the address is kept.
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const hash = await sha256hex("wait|" + (env.FIRMWARE_TOKEN || "") + "|" + ip);
  const waitKey = "wait:" + hash;
  const now = Date.now();
  let stored = null;
  try {
    stored = await store.get(waitKey, "json");
  } catch (e) {
    // An older or broken entry: start afresh.
  }
  const record = visitorRecord(stored, recentFinds.get(hash), now);
  const refused = refusal(record, key, now);
  if (refused) return json(refused, 429, { ...cors, "Retry-After": String(refused.wait) });
  record.last = now;
  record.hour[1] += 1;
  if (key.startsWith("entry:") && !record.day[1].includes(key)) record.day[1].push(key);
  remember(hash, record, now);
  try {
    await store.put(waitKey, JSON.stringify(record), { expirationTtl: DAY });
  } catch (e) {
    // Out of the day's KV writes (1,000 on the free plan): the look-up still works, limited by this copy
    // of the worker alone (recentFinds) until the next day.
    console.log("FIRMWARE wait not stored: " + (e && e.message || e));
  }

  const device = await store.get("device:" + await sha256hex(key), "json");
  const files = KINDS.filter((k) => device && device[k])
    .map((k) => ({ kind: k, link: device[k].link, name: device[k].name, shared: device[k].shared }));
  if (!files.length) {
    return json({ error: "No files for this ID. Check the ID, or ask the shop you bought your PPUC/DMD from.", wait: FIND_PAUSE },
      404, cors);
  }
  return json({ files, wait: FIND_PAUSE }, 200, cors);
}

// Compares digests, so the time it takes says nothing about the token.
async function sameSecret(given, secret) {
  const [a, b] = await Promise.all([sha256hex("token|" + given), sha256hex("token|" + secret)]);
  return a === b;
}

function newer(a, b) {
  return a.shared > b.shared || (a.shared === b.shared && a.path >= b.path);
}

// From the team: { put: [{ id, kind, link, name, shared, path }], remove: [{ id, kind, path }] }.
// A put wins over a stored link of the same kind only when it is as new or newer, and a remove only takes
// away the link it names: so two senders, one of them behind, never undo each other's newer links.
async function changeLinks(request, env) {
  const store = firmwareStore(env);
  const secret = String(env.FIRMWARE_TOKEN || "");
  if (secret.length < 32) throw new Error("FIRMWARE_TOKEN is missing or too short");
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token || !(await sameSecret(token, secret))) return json({ error: "Wrong website token." }, 401);

  const body = await readJson(request, 256 * 1024);
  const put = Array.isArray(body.put) ? body.put : [];
  const remove = Array.isArray(body.remove) ? body.remove : [];
  if (put.length + remove.length > MAX_LINK_CHANGES) throw new UserError("At most " + MAX_LINK_CHANGES + " changes at once.");
  const text = (s, max) => typeof s === "string" && s.length > 0 && s.length <= max;
  // Everything is checked before anything is stored.
  for (const p of put) {
    if (!p || !DEVICE_KEY.test(p.id) || !KINDS.includes(p.kind) || !MEGA_LINK.test(p.link) || !text(p.name, 200)
        || !SHARED.test(p.shared) || !text(p.path, 300)) {
      throw new UserError("A link is not right: " + JSON.stringify(p).slice(0, 200));
    }
  }
  for (const r of remove) {
    if (!r || !DEVICE_KEY.test(r.id) || !KINDS.includes(r.kind) || !text(r.path, 300)) {
      throw new UserError("A removal is not right: " + JSON.stringify(r).slice(0, 200));
    }
  }
  const devices = new Map();
  const of = (id) => devices.get(id) || devices.set(id, { put: [], remove: [] }).get(id);
  for (const p of put) of(p.id).put.push(p);
  for (const r of remove) of(r.id).remove.push(r);

  let changed = 0;
  for (const [id, change] of devices) {
    const storeKey = "device:" + await sha256hex(id);
    const device = (await store.get(storeKey, "json")) || {};
    const before = JSON.stringify(device);
    for (const r of change.remove) if (device[r.kind] && device[r.kind].path === r.path) delete device[r.kind];
    for (const p of change.put) {
      const link = { link: p.link, name: p.name, shared: p.shared, path: p.path };
      if (!device[p.kind] || newer(link, device[p.kind])) device[p.kind] = link;
    }
    if (JSON.stringify(device) === before) continue;
    if (KINDS.some((k) => device[k])) await store.put(storeKey, JSON.stringify(device));
    else await store.delete(storeKey);
    changed++;
  }
  return json({ ok: true, changed });
}
