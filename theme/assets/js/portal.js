/*
 * The author portal (/serum/authors/edit/, partials/portal.html): an author signs in with GitHub, changes
 * their profile and colorizations, and publishes.
 *
 * - The data comes from /serum/portal-data.json (written by hooks/serum.py when the site is built): every
 *   author and colorization as it is in the data files.
 * - Signing in, uploading a file and sending a submission go to the portal worker (portal/worker.js) at
 *   data-api. The sign-in comes back as #portal=<session> and is kept in sessionStorage, so it ends when
 *   the tab is closed.
 * - A submission holds only what changed: the profile fields, and for every changed colorization its
 *   changed fields, new pictures and a new file. The "Author portal" workflow checks and applies it
 *   (tools/portal_apply.py) and, for a verified author, publishes it at once. While a submission waits,
 *   the portal starts from it, and a new one replaces it.
 * - Reviewers (the Triage role or higher on the repo; the worker asks GitHub) also get the Submissions area, where
 *   they approve or deny the submissions that wait. Hiding it here is only for looks: the worker checks the
 *   role again for everything it does.
 */
(function () {
  "use strict";

  var root = document.querySelector("[data-portal]");
  if (!root) return;
  // Never inside another site's frame: a page there could trick a signed-in author into clicking Publish.
  if (window.top !== window.self) {
    root.textContent = "Open the author portal on ppucdmd.org itself.";
    return;
  }
  var API = root.getAttribute("data-api").replace(/\/+$/, "");
  var SITE = root.getAttribute("data-root");
  var CONFIG = JSON.parse(document.getElementById("portal-config").textContent);
  var KEY = "ppucdmd-portal";
  var GRID = 12;

  var S = {
    token: "",
    login: "",
    data: null,
    authors: {},
    pending: null,
    mode: "",          // edit (a verified author), claim (an existing profile), new (a new author)
    author: "",        // the author's id (empty for a new author)
    profile: null,
    cols: [],
    open: null,        // the key of the colorization being edited
    uploads: 0,        // files being uploaded
    sending: false,
    sent: "",          // the submission last sent, to know if there is anything new
    poll: null,
    reviewer: false,
    reviews: null,     // the submissions that wait for a review
    home: "choose",    // the view of the author's own part: choose or editor
  };

  // ---- Small helpers ----
  function $(sel, el) { return (el || root).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function slugify(s) {
    return String(s || "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function uid(ext) { return "u" + Math.random().toString(16).slice(2, 10) + Date.now().toString(16).slice(-4) + "." + ext; }
  function today() { return new Date().toISOString().slice(0, 10); }
  function longDate(iso) {
    var d = new Date(iso);
    return isNaN(d) ? iso : d.toLocaleString(undefined, { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  }
  // A day like 2026-12-01, as "1 December 2026" in the author's own way of writing dates.
  function dayDate(iso) {
    var d = new Date(iso + "T00:00:00");
    return isNaN(d) ? iso : d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  }
  // A moment in the author's own time zone: "today at 17:42", else "12 December at 17:42".
  function moment(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    var time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    return d.toDateString() === new Date().toDateString() ? "today at " + time : longDate(iso);
  }
  function bytes(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function site(path) { return SITE + String(path || "").replace(/^\/+/, ""); }
  function show(view) {
    $$("[data-view]").forEach(function (el) { el.hidden = el.getAttribute("data-view") !== view; });
    if (view === "choose" || view === "editor") S.home = view;
    // Who is signed in, and the tabs. Without a profile (yet) the only other tab is Submissions, for a reviewer.
    $("[data-bar]").hidden = view !== "editor" && view !== "reviews";
    $("[data-tabs]").hidden = view !== "editor" && !(S.reviewer && (view === "reviews" || view === "choose"));
    $('[data-tab="cols"]').hidden = S.home !== "editor";
    $('[data-tab="reviews"]').hidden = !S.reviewer;
    $("[data-bar-avatar]").hidden = $("[data-bar-badge]").hidden = !S.profile;
    if (!S.profile) $("[data-bar-name]").textContent = "Reviewer";
    if (view !== "editor") select(view === "reviews" ? "reviews" : "profile");
  }
  function select(name) {
    $$("[data-tab]").forEach(function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === name)); });
  }
  function vpuPath(v) {
    v = String(v || "").trim();
    var m = v.match(/vpuniverse\.com\/(?:profile|files\/file)\/([^/?#\s]+)/);
    return (m ? m[1] : v).replace(/^\/+|\/+$/g, "");
  }
  function text(v) { return String(v == null ? "" : v).replace(/\r\n?/g, "\n").trim(); }
  function longText(v) { return text(v).split("\n").map(function (l) { return l.replace(/\s+$/, ""); }).join("\n").replace(/\n{3,}/g, "\n\n"); }

  // ---- Talking to the worker ----
  function api(path, options) {
    options = options || {};
    var headers = options.headers || {};
    headers.Authorization = "Bearer " + S.token;
    if (options.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
    return fetch(API + path, { method: options.method || "GET", headers: headers, body: options.body }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401) { signOut("Your sign-in has expired. Please sign in again."); throw new Error("signed out"); }
        if (!r.ok) throw new Error(data.error || "Something went wrong (" + r.status + ").");
        return data;
      });
    });
  }

  function signIn() {
    location.href = API + "/login?return=" + encodeURIComponent(location.href.split("#")[0]);
  }

  function signOut(message) {
    try { sessionStorage.removeItem(KEY); } catch (e) { /* private mode */ }
    S.token = "";
    S.reviewer = false;
    S.reviews = null;
    clearTimeout(S.poll);
    var err = $("[data-signin-error]");
    err.hidden = !message;
    err.textContent = message || "";
    show("signin");
  }

  // ---- Avatars (the same drawing as hooks/serum.py) ----
  function initials(name) {
    var words = String(name).match(/[A-Z0-9][a-z0-9]*|[a-z0-9]+/g) || [];
    var pick = words.length >= 2 ? words[0][0] + words[1][0] : String(name).replace(/[^A-Za-z0-9]/g, "").slice(0, 2);
    pick = pick.toUpperCase().split("").filter(function (c) { return CONFIG.font[c]; }).join("").slice(0, 2);
    return pick || "?";
  }
  function initialsBitmap(t) {
    var grid = [];
    t = t.split("").filter(function (c) { return CONFIG.font[c]; }).join("");  // no name yet: an empty grid
    for (var y = 0; y < GRID; y++) grid.push(new Array(GRID + 1).join(".").split(""));
    var x0 = Math.floor((GRID - (t.length * 6 - 1)) / 2), y0 = Math.floor((GRID - 7) / 2);
    t.split("").forEach(function (ch, i) {
      CONFIG.font[ch].forEach(function (line, yy) {
        line.split("").forEach(function (bit, xx) { if (bit === "1") grid[y0 + yy][x0 + i * 6 + xx] = "#"; });
      });
    });
    return grid.map(function (r) { return r.join(""); });
  }
  function avatarSvg(preset, name) {
    var bitmap = preset === "initials" || !CONFIG.bitmaps[preset] ? initialsBitmap(initials(name || "?")) : CONFIG.bitmaps[preset];
    var off = "", on = "";
    bitmap.forEach(function (row, y) {
      for (var x = 0; x < GRID; x++) {
        var c = '<circle cx="' + (x + 0.5) + '" cy="' + (y + 0.5) + '" r="0.38"/>';
        if (row.charAt(x) === "#") on += c; else off += c;
      }
    });
    return '<svg class="dmd-avatar-svg" viewBox="0 0 12 12" role="img" aria-label="' + esc(preset) +
      '" style="color: var(--accent)"><g class="off">' + off + '</g><g class="on">' + on + "</g></svg>";
  }
  function avatarHtml(p) {
    var av = p.cur.avatar;
    if (av.upload) {
      var url = p.avatarUpload && p.avatarUpload.url;
      return url ? '<img class="dmd-avatar-img" src="' + esc(url) + '" alt="">' : '<span class="portal-plus" aria-hidden="true">\u2713</span>';
    }
    if (av.image) return '<img class="dmd-avatar-img" src="' + esc(site(av.image)) + '" alt="">';
    return avatarSvg(av.preset || "initials", p.cur.name);
  }

  // ---- Pictures: made smaller in the browser; the workflow sizes them for the site ----
  function shrink(file, max, square) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return Promise.reject(new Error("Use a PNG, JPEG or WebP picture."));
    return createImageBitmap(file).then(function (bmp) {
      var sw = bmp.width, sh = bmp.height, sx = 0, sy = 0, w, h;
      if (square) {
        var s = Math.min(sw, sh);
        sx = (sw - s) / 2; sy = (sh - s) / 2; sw = sh = s;
        w = h = Math.min(s, max);
      } else {
        var k = Math.min(1, max / Math.max(sw, sh));
        w = Math.round(sw * k); h = Math.round(sh * k);
      }
      var canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      var ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (!blob) return reject(new Error("The picture could not be read."));
          if (blob.size > 3 * 1048576) return reject(new Error("The picture is too large; use a smaller one."));
          var ext = blob.type === "image/webp" ? "webp" : "png";
          resolve({ name: uid(ext), blob: blob, url: URL.createObjectURL(blob) });
        }, "image/webp", 0.92);
      });
    });
  }
  function base64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).replace(/^data:[^,]*,/, "")); };
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  // ---- The data: as on the site, then with a waiting submission on top ----
  function normProfile(a) {
    var av = a.avatar;
    var bg = a.background;
    return {
      name: text(a.name || a.id || ""),
      aka: (a.aka || []).map(text).filter(Boolean),
      bio: text(a.bio),
      vpu: vpuPath(a.vpu),
      website: text(a.website),
      donate: text(a.donate),
      color: String(a.color || CONFIG_COLORS()[0]).toLowerCase(),
      background: bg && typeof bg === "object" ? { image: bg.image } : { preset: bg || "hex" },
      avatar: av && typeof av === "object" ? { image: av.image } : { preset: av || "initials" },
    };
  }
  function CONFIG_COLORS() { return (S.data && S.data.colors) || ["#3ee8ff"]; }

  function defaultDisplays() { return (S.data.default_displays || []).slice(); }
  function orderDisplays(list) {
    var ids = S.data.displays.map(function (d) { return d.id; });
    return ids.filter(function (id) { return list.indexOf(id) >= 0; });
  }

  function normCol(f, owner) {
    var dt = f.donate_to;
    var notes = (f.release_notes || []).map(function (n) {
      var ch = n.changes || [];
      if (!Array.isArray(ch)) ch = [ch];
      return { version: text(n.version), date: text(n.date).slice(0, 10), changes: ch.map(text).filter(Boolean) };
    });
    return {
      game: text(f.game), maker: text(f.maker),
      year: f.year === "" || f.year == null ? "" : Number(f.year),
      rom: text(f.rom), version: text(f.version), colors: text(f.colors),
      license: text(f.license), vpu: vpuPath(f.vpu), video: text(f.video),
      displays: orderDisplays(f.displays && f.displays.length ? f.displays : defaultDisplays()),
      authors: f.authors && f.authors.length ? f.authors.slice() : [owner],
      donate_to: dt ? (Array.isArray(dt) ? dt.slice() : [dt]) : [],
      released_by: text(f.released_by),
      highlight: text(f.highlight), description: longText(f.description),
      release_notes: notes,
    };
  }
  var COL_KEYS = ["game", "maker", "year", "rom", "version", "colors", "license", "vpu", "video", "displays",
    "authors", "donate_to", "released_by", "highlight", "description", "release_notes"];
  var PROFILE_KEYS = ["name", "aka", "bio", "vpu", "website", "donate", "color", "background", "avatar"];
  var LABELS = {
    game: "game", maker: "manufacturer", year: "year", rom: "ROM", version: "version", colors: "tag",
    license: "license", vpu: "VPUniverse link", video: "video", displays: "displays", authors: "authors",
    donate_to: "coffee", released_by: "released by", highlight: "important description",
    description: "description", release_notes: "release notes", name: "name", aka: "also known as",
    bio: "about you", website: "website", donate: "donation link", color: "colour", background: "banner", avatar: "avatar",
  };

  function makeCol(entry) {
    var cur = normCol(entry.fields, entry.owner);
    var shots = (entry.shots || []).map(function (src) { return { name: src.split("/").pop(), src: site(src) }; });
    return {
      key: entry.slug, slug: entry.slug, owner: entry.owner, isNew: false,
      orig: copy(cur), cur: cur,
      glass: entry.backglass ? site(entry.backglass) : "", glassUpload: null,
      shotsOrig: shots.map(function (s) { return s.name; }), shots: shots,
      file: null, existingFile: text(entry.fields.file), remove: false,
    };
  }

  function newCol() {
    var cur = normCol({}, S.author || "new");
    cur.authors = [S.author || "new"];
    return {
      key: "new-" + Math.random().toString(16).slice(2, 8), slug: null, owner: S.author || "new", isNew: true,
      orig: null, cur: cur, glass: "", glassUpload: null, shotsOrig: [], shots: [], file: null, existingFile: "", remove: false,
    };
  }

  function load(mode, author) {
    S.mode = mode;
    S.author = author || "";
    var a = author ? S.authors[author] : { name: "", color: CONFIG_COLORS()[0], background: "hex", avatar: "initials" };
    var prof = normProfile(a);
    S.profile = { orig: mode === "new" ? null : copy(prof), cur: prof, avatarUpload: null };
    S.cols = author ? S.data.colorizations.filter(function (c) {
      var ids = c.fields.authors && c.fields.authors.length ? c.fields.authors : [c.owner];
      return ids.indexOf(author) >= 0;
    }).map(makeCol) : [];
    S.cols.sort(function (x, y) { return x.cur.game.localeCompare(y.cur.game); });
    // A submission that still waits: start from it.
    var req = S.pending && S.pending.pull && S.pending.pull.state === "open" ? S.pending.request : null;
    if (req && req.kind === mode && (req.author || "") === S.author) applyRequest(req);
    S.open = null;
    S.done = false;
    S.sent = signature();
    S.snap = snapshot();
  }

  // What is sent, to compare with once it is published.
  function snapshot() {
    return {
      profile: copy(S.profile.cur),
      cols: S.cols.map(function (c) {
        return { col: c, cur: copy(c.cur), remove: c.remove, file: c.file, glass: c.glassUpload, shots: shotNames(c) };
      }),
    };
  }

  // It has been published: from now on, a change is what differs from that.
  function settle() {
    var snap = S.snap;
    S.snap = null;
    if (!snap) return;
    if (S.mode !== "edit") { S.done = true; return; }
    S.profile.orig = snap.profile;
    snap.cols.forEach(function (x) {
      var col = x.col;
      if (x.remove) { col.remove = col.gone = true; return; }
      // Its address, or the names of its new screenshots, are only known after loading the page again.
      if (col.isNew || x.shots.some(function (n) { return n.charAt(0) === "+" && col.shotsOrig.indexOf(n) < 0; })) { col.done = true; return; }
      col.orig = x.cur;
      if (x.file && col.file === x.file) { col.existingFile = text(x.file.url) || col.existingFile; col.file = null; }
      if (x.glass && col.glassUpload === x.glass) { col.glass = x.glass.url || col.glass; col.glassUpload = null; }
      col.shotsOrig = x.shots;
    });
  }

  function applyRequest(req) {
    var p = req.profile || {};
    PROFILE_KEYS.forEach(function (k) {
      if (!(k in p)) return;
      if (k === "avatar") {
        if (p.avatar.upload) { S.profile.cur.avatar = { upload: p.avatar.upload }; S.profile.avatarUpload = { name: p.avatar.upload, pending: true, url: "" }; }
        else if (p.avatar.preset) S.profile.cur.avatar = { preset: p.avatar.preset };
      } else if (k === "background") {
        if (p.background && p.background.preset) S.profile.cur.background = { preset: p.background.preset };
      } else if (k === "vpu") S.profile.cur.vpu = vpuPath(p.vpu);
      else S.profile.cur[k] = copy(p[k]);
    });
    (req.colorizations || []).forEach(function (item) {
      var col = item.slug ? S.cols.filter(function (c) { return c.slug === item.slug; })[0] : null;
      if (item.slug && !col) return;
      if (!col) { col = newCol(); S.cols.push(col); }
      if (item.remove) { col.remove = true; return; }
      var f = normCol(Object.assign({}, denorm(col.cur), item.fields || {}), col.owner);
      col.cur = f;
      col.oldNotes = null;
      if (item.file_upload) col.file = copy(item.file_upload);
      if (item.backglass_upload) col.glassUpload = { name: item.backglass_upload, pending: true, url: "" };
      if (item.shots) {
        var keep = item.shots.keep || col.shotsOrig;
        var byName = {};
        col.shots.forEach(function (s) { byName[s.name] = s; });
        col.shots = keep.filter(function (n) { return byName[n]; }).map(function (n) { return byName[n]; })
          .concat((item.shots.add || []).map(function (n) { return { upload: { name: n, pending: true, url: "" } }; }));
      }
    });
  }

  // Fields back in the shape of the data files (and of a submission).
  function denorm(f) {
    return {
      game: f.game, maker: f.maker, year: f.year, rom: f.rom, version: f.version, colors: f.colors,
      license: f.license, vpu: f.vpu, video: f.video, displays: f.displays.slice(), authors: f.authors.slice(),
      donate_to: f.donate_to.slice(), released_by: f.released_by, highlight: f.highlight, description: f.description,
      release_notes: f.release_notes.map(function (n) { return { version: n.version, date: n.date, changes: n.changes.slice() }; }),
    };
  }

  // ---- Versions ----
  // "1.05", "v2.1" or "1.0 beta" as numbers to compare; null for a text like "Not yet released".
  function versionNums(v) {
    var m = /^v?\s*(\d+(?:\.\d+)*)/i.exec(text(v));
    return m ? m[1].split(".").map(Number) : null;
  }
  function versionCmp(a, b) {
    for (var i = 0; i < Math.max(a.length, b.length); i++) {
      var d = (a[i] || 0) - (b[i] || 0);
      if (d) return d < 0 ? -1 : 1;
    }
    return 0;
  }
  // An uploaded file needs a version, and a version can only go up: not below the highest version the
  // colorization had.
  function versionProblem(col) {
    if (col.remove) return "";
    if (col.file && !text(col.cur.version)) return "Fill in the version of the file you uploaded for " + (col.cur.game || "this colorization") + ".";
    if (!col.orig) return "";
    var now = versionNums(col.cur.version);
    if (!now) return "";
    var top = null, topText = "";
    [col.orig.version].concat(col.orig.release_notes.map(function (n) { return n.version; })).forEach(function (v) {
      var n = versionNums(v);
      if (n && (!top || versionCmp(n, top) > 0)) { top = n; topText = v; }
    });
    return top && versionCmp(now, top) < 0 ?
      "The version can't go down: " + col.cur.version + " is lower than " + topText + ", the latest version of " + (col.cur.game || "this colorization") + "." : "";
  }

  // What keeps a colorization from being sent: no game name, an uploaded file without a version, or a
  // version that goes down (all also refused by tools/portal_apply.py, but only after sending).
  function colProblem(col) {
    if (col.remove) return "";
    if (!text(col.cur.game)) return col.isNew ? "Fill in the game of your new colorization." : "Every colorization needs a game name.";
    if (col.isNew && !col.cur.license) return "Pick a license for " + text(col.cur.game) + ".";
    return versionProblem(col);
  }

  // ---- Release notes ----
  // Only the notes of the version under Release can be written; older ones are kept as they are.
  // Raising the version starts new notes for it (col.noteDraft), so there is one set per version.
  function notesOf(col) {
    if (!col.oldNotes) {
      var list = col.cur.release_notes.slice();
      var known = (col.orig ? col.orig.release_notes : []).map(function (n) { return n.version; });
      col.noteDraft = { date: today(), changes: [] };
      // New notes from a submission that still waits are the draft again.
      if (list[0] && known.indexOf(list[0].version) < 0) {
        var d = list.shift();
        col.noteDraft = { date: d.date || today(), changes: d.changes.slice() };
      }
      col.oldNotes = list;
    }
    return col;
  }
  function editableNote(col) {
    notesOf(col);
    var v = col.cur.version, old = col.oldNotes;
    if (!v) return null;
    if (old[0] && old[0].version === v) return old[0];
    if (old.some(function (n) { return n.version === v; })) return null;
    return col.noteDraft;
  }
  function syncNotes(col) {
    notesOf(col);
    var f = col.cur, d = col.noteDraft, old = col.oldNotes;
    var own = f.version && !old.some(function (n) { return n.version === f.version; });
    f.release_notes = (own && d.changes.length ? [{ version: f.version, date: d.date || today(), changes: d.changes.slice() }] : []).concat(old);
  }
  function notesHtml(col) {
    var f = col.cur, n = editableNote(col), html = "";
    if (n) {
      html += '<div class="portal-note"><div class="portal-grid portal-grid--note">' +
        '<div class="field"><span class="label">Version</span><span class="portal-note-version">' + esc(f.version) + "</span></div>" +
        '<label class="field"><span class="label">Date</span><input type="date" data-nf="date" value="' + esc(n.date) + '"></label></div>' +
        '<label class="field"><span class="label">What changed <small>(one change per line)</small></span><textarea data-nf="changes" rows="' +
        Math.max(2, Math.min(8, n.changes.length + 1)) + '" maxlength="6000">' + esc(n.changes.join("\n")) + "</textarea></label></div>";
    } else {
      html += '<p class="field-hint">' + (f.version ? "Version " + esc(f.version) + " is an older version: raise the version under Release to write new release notes." :
        "Fill in the version under Release to write what changed in it.") + "</p>";
    }
    col.oldNotes.forEach(function (o) {
      if (o === n) return;
      html += '<details class="portal-note portal-note--old"><summary><strong>' + esc(o.version || "No version") + "</strong>" +
        (o.date ? '<span class="portal-note-date">' + esc(dayDate(o.date)) + "</span>" : "") + "</summary>" +
        (o.changes.length ? "<ul>" + o.changes.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>" :
          '<p class="field-hint">No changes listed.</p>') + "</details>";
    });
    return html;
  }

  // ---- What changed ----
  function shotNames(col) { return col.shots.map(function (s) { return s.upload ? "+" + s.upload.name : s.name; }); }

  function colChange(col) {
    if (col.gone || col.done || (col.isNew && col.remove)) return null;
    if (col.remove) return { slug: col.slug, remove: true };
    var fields = {}, any = false;
    var cur = denorm(col.cur);
    if (col.isNew) {
      COL_KEYS.forEach(function (k) { fields[k] = cur[k]; });
      any = true;
    } else {
      var orig = denorm(col.orig);
      COL_KEYS.forEach(function (k) {
        if (!same(orig[k], cur[k])) { fields[k] = cur[k]; any = true; }
      });
    }
    var item = { slug: col.slug, fields: fields };
    if (col.file) { item.file_upload = col.file; any = true; }
    if (col.glassUpload) { item.backglass_upload = col.glassUpload.name; any = true; }
    if (!same(shotNames(col), col.shotsOrig)) {
      item.shots = {
        keep: col.shots.filter(function (s) { return !s.upload; }).map(function (s) { return s.name; }),
        add: col.shots.filter(function (s) { return s.upload; }).map(function (s) { return s.upload.name; }),
      };
      any = true;
    }
    return any ? item : null;
  }

  function profileChange() {
    var p = S.profile, out = {};
    PROFILE_KEYS.forEach(function (k) {
      var v = p.cur[k];
      if (p.orig && same(p.orig[k], v)) return;
      if (k === "avatar") out.avatar = v.upload ? { upload: v.upload } : v.preset ? { preset: v.preset } : { keep: true };
      else if (k === "background") { if (v.preset) out.background = { preset: v.preset }; }
      else out[k] = copy(v);
    });
    return out;
  }

  function summary() {
    var lines = [];
    var p = S.profile;
    if (S.done) return lines;
    if (S.mode === "new") lines.push("New author profile: " + (p.cur.name || "(no name yet)"));
    else {
      var keys = PROFILE_KEYS.filter(function (k) { return !same(p.orig[k], p.cur[k]); });
      if (keys.length) lines.push("Profile: " + keys.map(function (k) { return LABELS[k]; }).join(", "));
    }
    S.cols.forEach(function (col) {
      var ch = colChange(col);
      if (!ch) return;
      var name = col.cur.game || "A new colorization";
      if (ch.remove) { lines.push(name + ": remove"); return; }
      if (col.isNew) { lines.push("New colorization: " + name); return; }
      var words = Object.keys(ch.fields).map(function (k) {
        return k === "version" ? "version " + (col.orig.version || "-") + " → " + (col.cur.version || "-") : LABELS[k];
      });
      if (ch.file_upload) words.push("new file");
      if (ch.backglass_upload) words.push("new backglass");
      if (ch.shots) words.push("screenshots");
      lines.push(name + ": " + words.join(", "));
    });
    return lines;
  }

  function buildRequest() {
    var req = { kind: S.mode, author: S.author, profile: profileChange(), colorizations: [] };
    S.cols.forEach(function (col) { var ch = colChange(col); if (ch) req.colorizations.push(ch); });
    var note = text($("[data-note]").value);
    if (note) req.note = note;
    return req;
  }

  function signature() { return JSON.stringify(buildRequest()); }

  function hasChanges() {
    if (S.done) return false;
    var req = buildRequest();
    return S.mode !== "edit" || Object.keys(req.profile).length > 0 || req.colorizations.length > 0;
  }

  // What a reviewer has to approve first, of a verified author: the same rules as tools/portal_apply.py.
  // One such change makes everything that is sent with it wait.
  function approvalHint() {
    var req = buildRequest(), removes = false, makers = false;
    req.colorizations.forEach(function (c) {
      if (c.remove) removes = true;
      else if (c.fields.authors && (c.slug || c.fields.authors.length > 1)) makers = true;   // no slug: a new one
    });
    if (!removes && !makers) return "";
    var more = req.colorizations.length > 1 || Object.keys(req.profile).length > 0;
    return (removes && makers ? "Removing a colorization and changing who made one need" :
      removes ? "Removing a colorization needs" : "Changing who made a colorization needs") +
      " approval by the PPUC/DMD team first." + (more ? " Your other changes wait too." : "");
  }

  // ---- Showing the state: the bar, the summary, the publish button ----
  function refresh() {
    var p = S.profile;
    root.style.setProperty("--accent", p.cur.color);
    $("[data-bar-avatar]").innerHTML = avatarHtml(p);
    $("[data-bar-name]").textContent = p.cur.name || "Your new profile";
    var badge = $("[data-bar-badge]");
    badge.textContent = S.mode === "edit" ? "Verified author" : S.mode === "claim" ? "Claiming this profile" : "New author";
    badge.className = "portal-badge" + (S.mode === "edit" ? " portal-badge--ok" : "");
    // Preview.
    $("[data-preview-avatar]").innerHTML = avatarHtml(p);
    var bg = p.cur.background;
    var banner = $("[data-preview-banner]");
    banner.className = "preview-banner serum-bg" + (bg.preset ? " serum-bg--" + bg.preset : "");
    banner.style.backgroundImage = bg.image ? "url(" + JSON.stringify(site(bg.image)) + ")" : "";
    $("[data-preview-name]").textContent = p.cur.name || "Your name";
    $("[data-preview-aka]").hidden = !p.cur.aka.length;
    $("[data-preview-aka]").textContent = p.cur.aka.length ? "Also known as " + p.cur.aka.join(", ") : "";
    $("[data-preview-bio]").hidden = !p.cur.bio;
    $("[data-preview-bio]").textContent = p.cur.bio;
    $("[data-preview-donate]").hidden = !p.cur.donate;
    var ini = $('.picker--avatar [data-preset="initials"]');
    if (ini) ini.innerHTML = avatarSvg("initials", p.cur.name || "AB");
    var pic = $("[data-picture-preview]");
    var img = p.cur.avatar.upload ? (p.avatarUpload && p.avatarUpload.url) : p.cur.avatar.image ? site(p.cur.avatar.image) :
      (p.orig && p.orig.avatar.image ? site(p.orig.avatar.image) : "");
    pic.innerHTML = img ? '<img class="dmd-avatar-img" src="' + esc(img) + '" alt="">' :
      p.cur.avatar.upload ? '<span class="portal-plus" aria-hidden="true">✓</span>' : '<span class="portal-plus" aria-hidden="true">+</span>';
    $("[data-picture-pick]").hidden = !img && !p.cur.avatar.upload;
    // Changes.
    var lines = summary();
    var list = $("[data-changes]");
    list.innerHTML = lines.map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("");
    list.hidden = !lines.length;
    $("[data-nochanges]").hidden = !!lines.length;
    $("[data-note-field]").hidden = S.mode === "edit";
    var btn = $("[data-publish]");
    var fresh = signature() !== S.sent;
    var bad = S.cols.map(colProblem).filter(Boolean)[0];
    var ready = hasChanges() && fresh && !S.uploads && !S.sending && !bad && (S.mode !== "new" || !!p.cur.name);
    btn.disabled = !ready;
    btn.textContent = S.sending ? "Sending…" : S.mode === "edit" ? "Publish changes" : "Send for review";
    var hint = $("[data-publish-hint]");
    if (S.done) hint.textContent = "Your profile has been published. Reload this page in a minute to change more.";
    else if (S.uploads) hint.textContent = "Wait until the upload is done.";
    else if (bad) hint.textContent = bad;
    else if (!fresh && lines.length) hint.textContent = "These changes have been sent.";
    else if (S.mode === "edit" && waiting() && fresh) {
      hint.textContent = lines.length ? ("Publish again to replace what you sent before. " + approvalHint()).trim() : "What you sent before still waits. To cancel it, click Withdraw above.";
    }
    else if (S.mode === "edit") hint.textContent = approvalHint();
    else hint.textContent = "The PPUC/DMD team checks your first submission. After that, most changes go live without a review.";
    hint.hidden = !hint.textContent;
    var open = S.open && current();
    // Once the changes are sent, they can no longer be undone here.
    undoBtn.hidden = !(open && !open.isNew && !open.remove && colChange(open) && fresh && !S.sending);
    if (open && open.orig) undoBtn.textContent = "Undo my changes to " + (open.orig.game || "this colorization");
    $("[data-cols-count]").textContent = "(" + S.cols.filter(function (c) { return !c.gone && (!c.isNew || !c.remove); }).length + ")";
  }

  // ---- The profile form ----
  var form = $("[data-profile-form]");

  function fillProfile() {
    var c = S.profile.cur;
    form.elements.name.value = c.name;
    form.elements.aka.value = c.aka.join(", ");
    form.elements.bio.value = c.bio;
    form.elements.donate.value = c.donate;
    form.elements.website.value = c.website;
    form.elements.vpu.value = c.vpu ? CONFIG.vpuProfile + c.vpu + "/" : "";
    radio("avatar", c.avatar.preset || "picture");
    radio("background", c.background.preset || "");
    $("[data-bg-picture]").hidden = !c.background.image;
    var preset = form.querySelector('input[name="color"][value="' + c.color + '"]');
    if (preset) preset.checked = true;
    else { radio("color", "custom"); form.elements.custom_color.value = c.color; }
  }

  function radio(name, value) {
    var list = form.querySelectorAll('input[name="' + name + '"]');
    for (var i = 0; i < list.length; i++) {
      if (value === undefined) { if (list[i].checked) return list[i].value; }
      else list[i].checked = list[i].value === value;
    }
    return "";
  }

  function readProfile() {
    var c = S.profile.cur;
    c.name = text(form.elements.name.value);
    c.aka = form.elements.aka.value.split(",").map(text).filter(Boolean);
    c.bio = text(form.elements.bio.value);
    c.donate = text(form.elements.donate.value);
    c.website = text(form.elements.website.value);
    c.vpu = vpuPath(form.elements.vpu.value);
    var col = radio("color");
    c.color = (col === "custom" ? form.elements.custom_color.value : col || c.color).toLowerCase();
    var bg = radio("background");
    if (bg) c.background = { preset: bg };
    var av = radio("avatar");
    if (av && av !== "picture") c.avatar = { preset: av };
    else if (av === "picture" && !c.avatar.upload && !c.avatar.image) {
      var o = S.profile.orig;
      if (S.profile.avatarUpload) c.avatar = { upload: S.profile.avatarUpload.name };
      else if (o && o.avatar.image) c.avatar = { image: o.avatar.image };
    }
    ["donate", "website"].forEach(function (k) {
      var v = text(form.elements[k].value);
      form.elements[k].setCustomValidity(v && !/^https:\/\/\S+\.\S+/.test(v) ? "Give a web address starting with https://" : "");
    });
    refresh();
  }

  form.addEventListener("submit", function (e) { e.preventDefault(); });
  form.addEventListener("input", readProfile);
  form.addEventListener("change", readProfile);
  form.elements.custom_color.addEventListener("input", function () { radio("color", "custom"); });
  $("[data-avatar-file]").addEventListener("change", function () {
    var file = this.files[0];
    this.value = "";
    if (!file) return;
    shrink(file, 512, true).then(function (up) {
      S.profile.avatarUpload = up;
      S.profile.cur.avatar = { upload: up.name };
      radio("avatar", "picture");
      refresh();
    }, function (e) { alert(e.message); });
  });

  // ---- The colorizations ----
  var panel = $('[data-panel="cols"]');
  var undoBtn = $("[data-undo-col]");

  // Is the removal of this colorization part of what was sent and is not decided yet?
  function removalSent(col) {
    var p = S.pending;
    return !!(p && p.pull && p.pull.state === "open" && p.request &&
      [].concat(p.request.colorizations || []).some(function (c) { return c && c.remove && c.slug === col.slug; }));
  }

  // How far a removal is: its tag, what the colorization says, and the button to take it back (none while
  // it is on its way, or approved: then it can't be).
  function removal(col) {
    var st = S.pending && S.pending.pull && S.pending.pull.status;
    if (col.gone) return { tag: "Removed", text: "This colorization has been removed. The site is updated within a few minutes." };
    if (S.sending) return { tag: "Remove", text: "Sending your request…" };
    if (removalSent(col)) {
      if (st === "publishing") return { tag: "Removal approved", text: "The PPUC/DMD team approved this. The colorization is being removed from the site." };
      if (st !== "review") return { tag: "Removal requested", text: "Your request has been sent and is being checked. In about a minute you can still cancel it here." };
      return { tag: "Removal requested", button: "Cancel the removal",
        text: "You asked to remove this colorization. It stays on the site until the PPUC/DMD team approves that." };
    }
    if (col.asked) return { tag: "Not removed", text: "Your request did not go through, so this colorization stays on the site.", button: "OK" };
    return { tag: "Remove", button: "Undo",
      text: "You have not sent this yet. Click <strong>Publish changes</strong> to ask for the removal: the PPUC/DMD team checks it first." };
  }

  function colStatus(col) {
    if (col.remove) return '<span class="portal-tag portal-tag--warn">' + removal(col).tag + "</span>";
    if (col.done) return '<span class="portal-tag">Published</span>';
    if (col.isNew) return '<span class="portal-tag portal-tag--new">New</span>';
    if (colChange(col)) return '<span class="portal-tag">Changed</span>';
    return "";
  }

  function glassHtml(col, cls) {
    var src = col.glassUpload && col.glassUpload.url || col.glass;
    return src ? '<img class="' + cls + '" src="' + esc(src) + '" alt="" loading="lazy">' :
      '<span class="' + cls + ' portal-noglass">' + esc(col.cur.game || "New") + "</span>";
  }

  function renderList() {
    var html = '<div class="portal-cols-head"><p class="muted">' +
      (S.cols.length ? "Pick a colorization to change it, or add a new one." : "No colorizations yet. Add your first one.") +
      '</p><button type="button" class="btn btn--sm" data-act="add">+ Add a colorization</button></div><ul class="portal-cols">';
    S.cols.forEach(function (col) {
      html += '<li><button type="button" class="portal-col' + (col.remove ? " is-removed" : "") + '" data-open="' + esc(col.key) + '">' +
        glassHtml(col, "portal-col-glass") +
        '<span class="portal-col-text"><strong>' + esc(col.cur.game || "A new colorization") + "</strong>" +
        '<span class="muted">' + esc([col.cur.maker, col.cur.year].filter(Boolean).join(" · ")) + "</span>" +
        '<span class="portal-col-meta">' + (col.cur.version ? "v" + esc(col.cur.version) : "") + " " + colStatus(col) + "</span>" +
        "</span></button></li>";
    });
    panel.innerHTML = html + "</ul>";
  }

  function input(label, key, value, attrs, hint) {
    return '<label class="field"><span class="label">' + label + "</span><input data-f=\"" + key + '" value="' + esc(value) + '"' + (attrs || "") + ">" +
      (hint ? '<span class="field-hint">' + hint + "</span>" : "") + "</label>";
  }
  function area(label, key, value, rows, max, hint) {
    return '<label class="field"><span class="label">' + label + "</span><textarea data-f=\"" + key + '" rows="' + rows + '" maxlength="' + max + '">' + esc(value) + "</textarea>" +
      (hint ? '<span class="field-hint">' + hint + "</span>" : "") + "</label>";
  }

  function renderEditor(col) {
    var f = col.cur;
    var authorName = function (id) { return (S.authors[id] && S.authors[id].name) || (id === "new" ? S.profile.cur.name || "You" : id); };
    var html = '<div class="portal-col-editor" data-col="' + esc(col.key) + '">' +
      '<button type="button" class="portal-back" data-act="back">← All your colorizations</button>' +
      '<div class="portal-col-title">' + glassHtml(col, "portal-col-glass") + "<div><h2>" + esc(f.game || "A new colorization") + "</h2>" +
      '<p class="muted">' + (col.isNew ? "New colorization" : esc([f.maker, f.year].filter(Boolean).join(" · "))) + " " + colStatus(col) + "</p></div></div>";

    if (col.remove) {
      var r = removal(col);
      html += '<div class="portal-card"><p>' + r.text + "</p>" +
        (r.button ? '<button type="button" class="btn btn--sm" data-act="unremove">' + r.button + "</button>" : "") + "</div></div>";
      return html;
    }

    if (col.done) {
      html += '<div class="portal-card"><p>This has been published. Reload this page in a minute to change more.</p></div></div>';
      return html;
    }

    html += '<form class="edit-form" autocomplete="off" onsubmit="return false">';
    // The machine.
    html += "<fieldset><legend>The machine</legend><div class=\"portal-grid\">" +
      input("Game", "game", f.game, ' maxlength="80" required') +
      input("Manufacturer", "maker", f.maker, ' maxlength="40" placeholder="Williams, Stern, Data East..."') +
      input("Year", "year", f.year, ' inputmode="numeric" maxlength="4" placeholder="1993"') +
      input("ROM", "rom", f.rom, ' maxlength="32" placeholder="tz_92"', "The PinMAME ROM name, or <code>multiple</code> for a pack.") +
      "</div></fieldset>";

    // The release.
    // A new colorization needs a license. An older one can be without: it then has the default one.
    var none = col.isNew ? "Pick a license" : col.orig.license ? "" : licName(S.data.default_license);
    var lic = '<label class="field"><span class="label">License</span><select data-f="license"' + (col.isNew ? " required" : "") + ">" +
      (none ? '<option value="">' + esc(none) + "</option>" : "") +
      S.data.licenses.filter(function (l) { return col.isNew || col.orig.license || l.id !== S.data.default_license; }).map(function (l) {
        return '<option value="' + esc(l.id) + '"' + (f.license === l.id ? " selected" : "") + ">" + esc(l.name) + "</option>";
      }).join("") + "</select></label>";
    var displays = '<div class="field"><span class="label">Runs on</span><div class="portal-chips">' +
      S.data.displays.map(function (d) {
        return '<label class="portal-chip"><input type="checkbox" data-f="displays" value="' + esc(d.id) + '"' +
          (f.displays.indexOf(d.id) >= 0 ? " checked" : "") + "><span>" + esc(d.width + "×" + d.height) + "</span></label>";
      }).join("") + "</div></div>";
    var file = '<div class="field portal-upload"><span class="label">Download file</span>';
    if (col.file) file += '<p class="portal-file-done">✓ ' + esc(col.file.asset) + " uploaded" + (col.file.size ? " (" + bytes(col.file.size) + ")" : "") +
      ' <button type="button" class="portal-link" data-act="unfile">Undo</button></p>';
    else if (col.existingFile) file += '<p class="muted">Current: <a href="' + esc(col.existingFile) + '" rel="noopener">' + esc(decodeURIComponent(col.existingFile.split("/").pop())) + "</a></p>";
    file += '<div class="portal-progress" data-progress hidden><span></span></div>' +
      '<label class="portal-file"><input type="file" accept=".cROMc,.cromc" data-act="file"><span class="btn btn--sm">' +
      (col.file || col.existingFile ? "Upload a new file" : "Upload the file") + "</span>" +
      '<span class="field-hint">Your .cROMc file, up to 100 MB. Raise the version when you upload a new file.</span></label></div>';
    html += "<fieldset><legend>Release</legend><div class=\"portal-grid\">" +
      input("Version", "version", f.version, ' maxlength="30" placeholder="1.0"', "Required when you upload a file. Without a file it can be a text, like <em>Not yet released</em>.") +
      input("Tag", "colors", f.colors, ' maxlength="40" placeholder="SD 65K colors"') +
      '</div><p class="portal-warn" data-version-warn' + (versionProblem(col) ? "" : " hidden") + ">" + esc(versionProblem(col)) + "</p>" +
      displays + lic + file + "</fieldset>";

    // Release notes.
    html += '<fieldset><legend>Release notes</legend><div class="portal-notes" data-notes>' + notesHtml(col) + "</div></fieldset>";

    // Description.
    html += "<fieldset><legend>Description</legend>" +
      area("Important description <small>(optional: at most 170 characters, about two lines, shown next to the title)</small>", "highlight", f.highlight, 2, 170) +
      area("Description <small>(optional; a blank line starts a new paragraph)</small>", "description", f.description, 6, 5000) +
      "</fieldset>";

    // Links and pictures.
    var shots = '<ul class="portal-shots">' + col.shots.map(function (s, i) {
      var src = s.upload ? s.upload.url : s.src;
      return '<li data-shot-i="' + i + '">' + (src ? '<img src="' + esc(src) + '" alt="Screenshot ' + (i + 1) + '" loading="lazy">' :
        '<span class="portal-shot-pending">Uploaded</span>') +
        '<span class="portal-shot-tools">' +
        '<button type="button" data-act="shot-left" aria-label="Move left"' + (i === 0 ? " disabled" : "") + ">←</button>" +
        '<button type="button" data-act="shot-right" aria-label="Move right"' + (i === col.shots.length - 1 ? " disabled" : "") + ">→</button>" +
        '<button type="button" data-act="shot-del" aria-label="Remove">✕</button></span></li>';
    }).join("") + "</ul>";
    html += "<fieldset><legend>Links and pictures</legend><div class=\"portal-grid\">" +
      input("On VPUniverse", "vpu", f.vpu ? CONFIG.vpuFile + f.vpu + "/" : "", ' placeholder="https://vpuniverse.com/files/file/..."') +
      input("Video <small>(YouTube)</small>", "video", f.video, ' placeholder="https://youtu.be/..."') + "</div>" +
      '<div class="field"><span class="label">Backglass</span><div class="portal-glass-row">' + glassHtml(col, "portal-glass-big") +
      '<label class="portal-file"><input type="file" accept="image/png,image/jpeg,image/webp" data-act="glass"><span class="btn btn--sm">' +
      (col.glass || col.glassUpload ? "Replace the picture" : "Upload a picture") + '</span><span class="field-hint">The artwork of the backglass, without the cabinet around it.</span></label></div></div>' +
      '<div class="field"><span class="label">Screenshots</span>' + shots +
      '<label class="portal-file"><input type="file" accept="image/png,image/jpeg,image/webp" multiple data-act="shots"><span class="btn btn--sm">Add screenshots</span>' +
      '<span class="field-hint">Shown in this order. At most 9.</span></label></div></fieldset>';

    // Credits.
    var others = Object.keys(S.authors).filter(function (id) { return id !== col.owner; })
      .sort(function (x, y) { return authorName(x).localeCompare(authorName(y)); });
    html += "<fieldset><legend>Credits</legend>" +
      '<div class="field"><span class="label">Made with <small>(other authors of this colorization; a change is checked by the team)</small></span><div class="portal-chips">' +
      others.map(function (id) {
        return '<label class="portal-chip"><input type="checkbox" data-f="authors" value="' + esc(id) + '"' + (f.authors.indexOf(id) > 0 ? " checked" : "") +
          (col.owner !== (S.author || "new") ? " disabled" : "") + "><span>" + esc(authorName(id)) + "</span></label>";
      }).join("") + "</div></div>";
    if (f.authors.length > 1) {
      html += '<div class="field"><span class="label">Coffee goes to <small>(none ticked: every author)</small></span><div class="portal-chips">' +
        f.authors.map(function (id) {
          return '<label class="portal-chip"><input type="checkbox" data-f="donate_to" value="' + esc(id) + '"' + (f.donate_to.indexOf(id) >= 0 ? " checked" : "") +
            "><span>" + esc(authorName(id)) + "</span></label>";
        }).join("") + "</div></div>" +
        '<label class="field"><span class="label">Released on VPUniverse by</span><select data-f="released_by">' +
        f.authors.map(function (id, i) {
          var v = i === 0 ? "" : id;
          return '<option value="' + esc(v) + '"' + ((f.released_by || "") === v ? " selected" : "") + ">" + esc(authorName(id)) + "</option>";
        }).join("") + "</select></label>";
    }
    html += "</fieldset>";

    html += '<div class="portal-col-foot">' +
      (col.isNew ? '<button type="button" class="portal-link portal-link--danger" data-act="drop">Remove this new colorization</button>' :
        '<button type="button" class="portal-link portal-link--danger" data-act="remove">Remove this colorization from the site</button>') +
      "</div></form></div>";
    return html;
  }

  function licName(id) {
    var l = S.data.licenses.filter(function (x) { return x.id === id; })[0];
    return l ? l.name : id;
  }

  function renderCols() {
    var col = S.open && S.cols.filter(function (c) { return c.key === S.open; })[0];
    if (col) panel.innerHTML = renderEditor(col);
    else { S.open = null; renderList(); }
  }

  function current() { return S.cols.filter(function (c) { return c.key === S.open; })[0]; }

  function readField(el) {
    var col = current();
    if (!col) return;
    var key = el.getAttribute("data-f");
    var f = col.cur;
    if (key === "displays") {
      f.displays = orderDisplays($$('[data-f="displays"]:checked', panel).map(function (x) { return x.value; }));
    } else if (key === "authors") {
      f.authors = [col.owner].concat($$('[data-f="authors"]:checked', panel).map(function (x) { return x.value; }));
      f.donate_to = f.donate_to.filter(function (id) { return f.authors.indexOf(id) >= 0; });
      if (f.authors.indexOf(f.released_by) < 0) f.released_by = "";
      renderCols();
    } else if (key === "donate_to") {
      f.donate_to = $$('[data-f="donate_to"]:checked', panel).map(function (x) { return x.value; });
      if (f.donate_to.length === f.authors.length) f.donate_to = [];
    } else if (key === "year") {
      var y = text(el.value);
      f.year = y === "" ? "" : /^\d{4}$/.test(y) ? Number(y) : y;
    } else if (key === "vpu") f.vpu = vpuPath(el.value);
    else if (key === "description") f.description = longText(el.value);
    else f[key] = text(el.value);
    if (key === "version") {
      var warn = $("[data-version-warn]", panel);
      warn.textContent = versionProblem(col);
      warn.hidden = !warn.textContent;
      syncNotes(col);
      $("[data-notes]", panel).innerHTML = notesHtml(col);
    }
    if (key === "game") $(".portal-col-title h2", panel).textContent = f.game || "A new colorization";
    refresh();
  }

  function readNote(el) {
    var col = current();
    var n = col && editableNote(col);
    if (!n) return;
    var k = el.getAttribute("data-nf");
    if (k === "changes") n.changes = el.value.split("\n").map(text).filter(Boolean);
    else n[k] = text(el.value);
    syncNotes(col);
    refresh();
  }

  panel.addEventListener("input", function (e) {
    if (e.target.hasAttribute("data-f") && e.target.type !== "checkbox") readField(e.target);
    else if (e.target.hasAttribute("data-nf")) readNote(e.target);
  });
  panel.addEventListener("change", function (e) {
    if (e.target.hasAttribute("data-f")) readField(e.target);
    else if (e.target.hasAttribute("data-nf")) readNote(e.target);
    var act = e.target.getAttribute("data-act");
    var col = current();
    if (!col || !e.target.files) return;
    var files = Array.prototype.slice.call(e.target.files);
    e.target.value = "";
    if (!files.length) return;
    if (act === "glass") {
      shrink(files[0], 1600).then(function (up) { col.glassUpload = up; renderCols(); refresh(); }, function (err) { alert(err.message); });
    } else if (act === "shots") {
      if (col.shots.length + files.length > 9) { alert("At most 9 screenshots."); return; }
      Promise.all(files.map(function (f) { return shrink(f, 1600); })).then(function (ups) {
        ups.forEach(function (up) { col.shots.push({ upload: up }); });
        renderCols(); refresh();
      }, function (err) { alert(err.message); });
    } else if (act === "file") uploadFile(col, files[0]);
  });

  panel.addEventListener("click", function (e) {
    var opener = e.target.closest("[data-open]");
    if (opener) { S.open = opener.getAttribute("data-open"); renderCols(); toPanel(); return; }
    var btn = e.target.closest("[data-act]");
    if (!btn || btn.tagName === "INPUT") return;
    var act = btn.getAttribute("data-act");
    var col = current();
    if (act === "add") {
      col = newCol();
      S.cols.push(col);
      S.open = col.key;
    } else if (act === "back") { S.open = null; renderCols(); refresh(); toPanel(); return; }
    else if (!col) return;
    else if (act.indexOf("shot-") === 0) {
      var i = Number(btn.closest("[data-shot-i]").getAttribute("data-shot-i"));
      var s = col.shots;
      if (act === "shot-del") s.splice(i, 1);
      else if (act === "shot-left" && i > 0) s.splice(i - 1, 0, s.splice(i, 1)[0]);
      else if (act === "shot-right" && i < s.length - 1) s.splice(i + 1, 0, s.splice(i, 1)[0]);
    } else if (act === "unfile") col.file = null;
    else if (act === "remove") {
      if (!confirm("Remove " + (col.cur.game || "this colorization") + " from the site? The PPUC/DMD team checks this first.")) return;
      col.remove = true;
    } else if (act === "unremove") {
      col.remove = col.asked = false;
      // Sent already, and all there was in it: then it has to be taken back, or it would still be approved.
      if (removalSent(col) && !hasChanges()) {
        col.remove = true;
        withdraw();
        return;
      }
    }
    else if (act === "drop") {
      if (!confirm("Remove this new colorization?")) return;
      S.cols.splice(S.cols.indexOf(col), 1);
      S.open = null;
    } else return;
    renderCols();
    refresh();
  });

  // Undo, under the changes: for the colorization that is open.
  undoBtn.addEventListener("click", function () {
    var col = current();
    if (!col || !col.orig || !confirm("Undo all your changes to " + (col.orig.game || "this colorization") + "?")) return;
    col.cur = copy(col.orig);
    col.oldNotes = null;
    col.file = null; col.glassUpload = null;
    var byName = {};
    col.shots.forEach(function (x) { if (!x.upload) byName[x.name] = x; });
    col.shots = col.shotsOrig.map(function (n) { return byName[n] || { name: n, src: "" }; });
    renderCols();
    refresh();
  });

  function toPanel() {
    var top = panel.getBoundingClientRect().top + window.scrollY - 110;
    if (window.scrollY > top) window.scrollTo({ top: top, behavior: "smooth" });
  }

  // A colorization file goes to the worker at once (a draft release), with a progress bar.
  function uploadFile(col, file) {
    if (!/\.cromc$/i.test(file.name)) { alert("Upload a Serum file in the .cROMc format."); return; }
    if (file.size > 100 * 1048576) { alert("The file is larger than 100 MB. Please contact us on Discord."); return; }
    var slug = col.slug || slugify(col.cur.game) || "colorization";
    var q = "?name=" + encodeURIComponent(file.name) + "&slug=" + encodeURIComponent(slug) +
      "&version=" + encodeURIComponent(col.cur.version || "new") + "&game=" + encodeURIComponent(col.cur.game || slug);
    var bar = $("[data-progress]", panel);
    bar.hidden = false;
    S.uploads++;
    refresh();
    var xhr = new XMLHttpRequest();
    xhr.open("POST", API + "/api/upload" + q);
    xhr.setRequestHeader("Authorization", "Bearer " + S.token);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = function (e) {
      var b = $("[data-progress] span", panel);
      if (b && e.lengthComputable) b.style.width = Math.round(e.loaded / e.total * 100) + "%";
    };
    xhr.onloadend = function () {
      S.uploads--;
      var data = {};
      try { data = JSON.parse(xhr.responseText); } catch (e) { /* not JSON */ }
      if (xhr.status === 200 && data.url) col.file = data;
      else if (xhr.status === 401) { signOut("Your sign-in has expired. Please sign in again."); return; }
      else alert(data.error || "The upload did not work. Please try again.");
      if (S.open === col.key) renderCols();
      refresh();
    };
    xhr.send(file);
  }

  // ---- Tabs ----
  function tab(name) {
    if (name === "reviews") { loadReviews(true); return; }
    show(S.home);
    if (S.home !== "editor") return;
    select(name);
    $$("[data-panel]").forEach(function (p) { p.hidden = p.getAttribute("data-panel") !== name; });
    $(".edit-preview").hidden = name !== "profile";   // it shows the profile
    if (name === "cols") renderCols();
  }
  $$("[data-tab]").forEach(function (b) { b.addEventListener("click", function () { tab(b.getAttribute("data-tab")); }); });

  // ---- Publishing ----
  $("[data-publish]").addEventListener("click", function () {
    if (!form.checkValidity()) { tab("profile"); form.reportValidity(); return; }
    var req = buildRequest();
    var lines = summary();
    var uploads = [];
    if (S.profile.avatarUpload && !S.profile.avatarUpload.pending && req.profile.avatar && req.profile.avatar.upload) uploads.push(S.profile.avatarUpload);
    S.cols.forEach(function (col) {
      if (col.remove) return;
      if (col.glassUpload && !col.glassUpload.pending) uploads.push(col.glassUpload);
      col.shots.forEach(function (s) { if (s.upload && !s.upload.pending) uploads.push(s.upload); });
    });
    var snap = snapshot();
    S.sending = true;
    redraw();
    refresh();
    Promise.all(uploads.map(function (u) { return base64(u.blob).then(function (b) { return [u.name, b]; }); }))
      .then(function (pairs) {
        var files = {};
        pairs.forEach(function (p) { files[p[0]] = p[1]; });
        return api("/api/submit", { method: "POST", body: JSON.stringify({ request: req, uploads: files, summary: lines }) });
      })
      .then(function (res) {
        S.sending = false;
        S.sent = JSON.stringify(req);   // not signature(): something may have been changed while it was sent
        S.snap = snap;
        // What the last check said, when this replaces a submission that waits: see poll().
        var prev = S.pending && S.pending.pull;
        S.before = prev && prev.number === res.number ? prev.message || S.before : "";
        S.pending = { pull: { number: res.number, url: res.url, state: "open", status: "checking", updated: new Date().toISOString() }, request: req };
        status({ status: "checking", url: res.url });
        redraw();
        refresh();
        poll(0);
      }, function (err) {
        S.sending = false;
        redraw();
        refresh();
        if (err.message !== "signed out") status({ status: "error", message: err.message });
      });
  });

  function waiting() { return !!(S.pending && S.pending.pull && S.pending.pull.status === "review"); }

  // What the colorizations say about a removal depends on what was sent. An open form is left alone.
  function redraw() {
    var col = current();
    if (!panel.hidden && (!col || col.remove || col.done)) renderCols();
  }

  // Take back what waits for a review: the site stays as it is, and the portal starts from the site again.
  function withdraw() {
    if (!S.pending || !S.pending.pull) return;
    if (!confirm("Withdraw what you sent? The site stays as it is, and all changes you made here are dropped.")) return;
    api("/api/withdraw", { method: "POST", body: JSON.stringify({ number: S.pending.pull.number }) }).then(function () {
      return siteData().catch(function () { /* then with what is here */ });   // something may have been published since
    }).then(function () {
      var cols = !panel.hidden;
      clearTimeout(S.poll);
      S.pending = null;
      if (S.mode === "edit") {
        enter("edit", S.author);
        if (cols) tab("cols");
      } else {
        S.profile = null;
        choose();
      }
      status({ status: "withdrawn" });
      if (S.reviewer) loadReviews(false);   // one less in the list
    }, function (err) {
      if (err.message === "signed out") return;
      alert(err.message);
      poll(0);
    });
  }

  // The state of the last submission, from the worker, until it is published or waits for a review.
  function poll(n) {
    clearTimeout(S.poll);
    S.poll = setTimeout(function () {
      api("/api/pending").then(function (p) {
        // GitHub may not list what was just sent yet.
        if (p.pull && S.pending && S.pending.pull && p.pull.number < S.pending.pull.number) return poll(n + 1);
        S.cols.forEach(function (c) { if (c.remove && removalSent(c)) c.asked = true; });   // before it is decided
        S.pending = p;
        var pull = p.pull;
        if (!pull) return poll(n + 1);
        // It waits for a review once the check has said so (its comment comes just after the label). Sent
        // again: until then, GitHub still has the label and the comment of the one before.
        if (pull.status === "review" && (!pull.message || pull.message === S.before)) pull.status = "checking";
        if (pull.status === "published") settle();
        // Decided: what still differs from the site can be sent (again).
        if (pull.state !== "open") S.sent = null;
        status(pullStatus(pull));
        redraw();
        refresh();
        if ((pull.status === "checking" || pull.status === "publishing") && n < 120) poll(n + 1);
      }, function () { if (n < 120) poll(n + 1); });
    }, n < 6 ? 5000 : 10000);
  }

  // Back on this page while something waits: it may have been decided.
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && S.token && S.profile && waiting() && !S.sending) poll(0);
  });

  function plain(md) {
    // The workflow's comment, as plain text: no Markdown marks.
    return String(md || "").replace(/\*\*/g, "").replace(/^> ?/gm, "").replace(/<!--[\s\S]*?-->/g, "")
      .replace(/\\([\\`*_\[\]<>!#|~])/g, "$1").trim();
  }

  function pullStatus(pull) {
    return { status: pull.status, url: pull.url, message: pull.message, when: pull.updated, id: pull.number + ":" + pull.status };
  }

  // A notice about a submission that the author closed stays closed: the browser remembers it (local
  // storage, see the Privacy page), and only the last one, as "<pull request number>:<status>".
  var CLOSED_KEY = "ppucdmd-portal-closed";
  function closedNotice() { try { return localStorage.getItem(CLOSED_KEY) || ""; } catch (e) { return ""; } }

  function status(st) {
    var box = $("[data-status]");
    var link = st.url ? ' <a href="' + esc(st.url) + '" rel="noopener">See on GitHub</a>' : "";
    var html = "", kind = "info";
    if (st.status === "checking") html = '<span class="portal-spinner" aria-hidden="true"></span> Sent. Checking your changes…';
    else if (st.status === "publishing") html = '<span class="portal-spinner" aria-hidden="true"></span> Publishing your changes…';
    else if (st.status === "published") {
      kind = "ok";
      html = "Your changes have been published" + (st.when ? " (" + esc(moment(st.when)) + ")" : "") + ". Expect them to be visible within a minute.";
    }
    else if (st.status === "review") html = "Your changes wait for a review by the PPUC/DMD team" + (st.when ? " (sent " + esc(moment(st.when)) + ")" : "") +
      ". You can keep changing things: sending again replaces what is waiting." +
      ' <button type="button" class="portal-link" data-withdraw>Withdraw</button>';
    else if (st.status === "withdrawn") { kind = "ok"; html = "You withdrew your submission. Nothing changed on the site."; }
    else if (st.status === "refused") { kind = "error"; html = "Your changes" + (st.when ? " (" + esc(moment(st.when)) + ")" : "") + " could not be published:<span class=\"portal-status-msg\">" + esc(plain(st.message)) + "</span>"; }
    else if (st.status === "denied") { kind = "error"; html = "Your changes" + (st.when ? " (" + esc(moment(st.when)) + ")" : "") + " were not approved:<span class=\"portal-status-msg\">" + esc(plain(st.message)) + "</span>"; }
    else if (st.status === "closed") html = "Your last submission was closed without being published.";
    else if (st.status === "error") { kind = "error"; html = esc(st.message); }
    box.className = "portal-status portal-status--" + kind;
    // Waiting and checking stay; anything else the author can close.
    var closable = st.status !== "checking" && st.status !== "publishing" && st.status !== "review";
    if (closable && st.id && st.id === closedNotice()) { box.hidden = true; return; }
    box.setAttribute("data-notice", st.id || "");
    box.innerHTML = "<p>" + html + (st.status === "error" ? "" : link) + "</p>" +
      (closable ? '<button type="button" class="portal-status-close" aria-label="Close">\u00d7</button>' : "");
    box.hidden = false;
  }

  $("[data-status]").addEventListener("click", function (e) {
    if (e.target.closest("[data-withdraw]")) { withdraw(); return; }
    if (!e.target.closest(".portal-status-close")) return;
    this.hidden = true;
    var id = this.getAttribute("data-notice");
    if (id) try { localStorage.setItem(CLOSED_KEY, id); } catch (err) { /* private mode: closed for now only */ }
  });

  // ---- Starting ----
  // The news about the last submission, put in front of `before`: above the editor, or above the choice of a
  // profile, where a new author comes back whose submission was not approved.
  function lastNews(before) {
    var box = $("[data-status]");
    before.parentNode.insertBefore(box, before);
    box.hidden = true;
    var pull = S.pending && S.pending.pull;
    if (!pull) return;
    // A published change is news for an hour; a refusal says why, so it stays a day, and what a reviewer
    // wrote (the author may not be around that day) two weeks.
    var age = Date.now() - Date.parse(pull.updated);
    if (pull.state === "open") {
      status(pullStatus(pull));
      if (pull.status === "checking" || pull.status === "publishing") poll(0);
    } else if ((pull.status === "published" && age < 3600000) || (pull.status === "refused" && age < 86400000) ||
        (pull.status === "denied" && age < 14 * 86400000)) {
      status(pullStatus(pull));
    }
  }

  function enter(mode, author) {
    load(mode, author);
    fillProfile();
    $$("[data-login]").forEach(function (el) { el.textContent = S.login; });
    show("editor");
    tab("profile");
    refresh();
    lastNews($(".edit-layout"));
  }

  function choose() {
    var sel = $("[data-claim] select");
    var list = S.data.authors.slice().sort(function (x, y) { return String(x.name).localeCompare(String(y.name)); });
    sel.innerHTML = '<option value="">Pick your profile</option>' + list.map(function (a) {
      var taken = !!a.github;
      return '<option value="' + esc(a.id) + '"' + (taken ? " disabled" : "") + ">" + esc(a.name || a.id) + (taken ? " (already linked)" : "") + "</option>";
    }).join("");
    $$("[data-login]").forEach(function (el) { el.textContent = S.login; });
    show("choose");
    lastNews($("[data-view=\"choose\"] .portal-hello"));
  }
  $("[data-claim]").addEventListener("submit", function (e) {
    e.preventDefault();
    var id = this.elements.author.value;
    if (id) enter("claim", id);
  });
  $("[data-new]").addEventListener("click", function () { enter("new", ""); });
  $$("[data-signout]").forEach(function (b) { b.addEventListener("click", function () { signOut(""); }); });
  $("[data-signin]").addEventListener("click", function (e) { e.preventDefault(); signIn(); });

  window.addEventListener("beforeunload", function (e) {
    if (S.profile && hasChanges() && signature() !== S.sent && S.token) { e.preventDefault(); e.returnValue = ""; }
  });

  // ---- Reviews ----
  var KINDS = { "new": "New author", claim: "Claims a profile", edit: "Verified author" };
  var reviewList = $("[data-reviews]");

  function loadReviews(open) {
    if (open) {
      show("reviews");
      reviewList.innerHTML = '<p class="portal-loading"><span class="portal-spinner" aria-hidden="true"></span> Loading\u2026</p>';
    }
    return api("/api/reviews").then(function (res) {
      S.reviews = res;
      res.reviews.forEach(function (r) { r.reason = ""; });
      renderReviews();
    }, function (err) {
      if (err.message === "signed out") return;
      S.reviews = null;
      countReviews();
      reviewList.innerHTML = '<p class="portal-status portal-status--error">' + esc(err.message) + "</p>";
    });
  }

  function countReviews() {
    var n = S.reviews ? S.reviews.more + S.reviews.reviews.filter(function (r) { return !r.done; }).length : 0;
    $("[data-reviews-count]").textContent = n ? "(" + n + ")" : "";
  }

  // One value of a submission, in words. Everything here was typed by someone else: always through esc().
  function words(key, v) {
    if (v == null || v === "") return "";
    if (key === "avatar") return v.upload ? "a new picture" : v.image ? "a picture" : v.keep ? "as it is" : String(v.preset || v);
    if (key === "background") return v.image ? "a picture" : String(v.preset || v);
    if (key === "release_notes") {
      return (Array.isArray(v) ? v : []).map(function (n) {
        return "Version " + (n.version || "-") + ": " + [].concat(n.changes || []).join("; ");
      }).join("\n");
    }
    if (key === "authors" || key === "donate_to") {
      return [].concat(v).map(function (id) { return (S.authors[id] && S.authors[id].name) || id; }).join(", ");
    }
    if (Array.isArray(v)) return v.join(", ");
    return typeof v === "object" ? JSON.stringify(v) : String(v);
  }

  function rows(keys, now, before) {
    return keys.filter(function (k) { return Object.prototype.hasOwnProperty.call(now, k); }).map(function (k) {
      var a = before ? words(k, before[k]) : "", b = words(k, now[k]);
      if (a === b) return "";
      return "<dt>" + esc(LABELS[k]) + "</dt><dd>" + (a ? '<del>' + esc(a) + "</del> " : "") +
        (b ? "<ins>" + esc(b) + "</ins>" : '<span class="muted">(empty)</span>') + "</dd>";
    }).join("");
  }

  function detailsHtml(r) {
    var req = r.request;
    if (!req) return "";
    var html = "";
    var known = r.kind !== "new" && S.authors[r.author] ? normProfile(S.authors[r.author]) : null;
    var prof = rows(PROFILE_KEYS, req.profile || {}, known);
    if (prof) html += "<h4>Profile</h4><dl>" + prof + "</dl>";
    [].concat(req.colorizations || []).forEach(function (c) {
      if (!c || typeof c !== "object" || c.remove) return;   // "What changes" says all there is to a removal
      var entry = c.slug ? S.data.colorizations.filter(function (x) { return x.slug === c.slug; })[0] : null;
      var f = c.fields || {};
      var name = f.game || (entry && entry.fields.game) || c.slug || "A colorization";
      var body = rows(COL_KEYS, f, entry ? normCol(entry.fields, entry.owner) : null);
      if (c.file_upload) body += "<dt>file</dt><dd><ins>" + esc(c.file_upload.asset || "a new file") + (c.file_upload.size ? " (" + bytes(Number(c.file_upload.size)) + ")" : "") + "</ins></dd>";
      if (c.backglass_upload) body += "<dt>backglass</dt><dd><ins>a new picture</ins></dd>";
      if (c.shots) body += "<dt>screenshots</dt><dd><ins>" + [].concat(c.shots.add || []).length + " new</ins>, " + [].concat(c.shots.keep || []).length + " kept</dd>";
      html += "<h4>" + esc(name) + (entry ? "" : " <span class=\"portal-tag portal-tag--new\">New</span>") + "</h4>" +
        (body ? "<dl>" + body + "</dl>" : "");
    });
    return html;
  }

  function reviewHtml(r) {
    var head = '<div class="portal-review-head"><div class="portal-col-text"><strong>' + esc(r.name || "@" + r.login) + "</strong>" +
      '<span class="muted"><a href="https://github.com/' + encodeURIComponent(r.login) + '" target="_blank" rel="noopener">@' + esc(r.login) + "</a>, sent " +
      esc(moment((r.request && r.request.submitted) || r.created)) + "</span></div>" +
      (r.kind ? '<span class="portal-badge' + (r.kind === "edit" ? " portal-badge--ok" : "") + '">' + esc(KINDS[r.kind] || r.kind) + "</span>" : "") + "</div>";
    var open = '<article class="portal-card portal-review" data-review="' + Number(r.number) + '">' + head;
    if (r.done) return open + '<p class="portal-review-done">' + esc(r.done) + "</p></article>";
    if (!r.ready) return open + '<p class="muted"><span class="portal-spinner" aria-hidden="true"></span> Still being checked. Refresh in a minute or two.</p></article>';
    var list = function (title, items) {
      return items.length ? '<p class="label">' + title + '</p><ul class="portal-changes">' + items.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : "";
    };
    var html = open + list("Why it waits", r.review) + list("What changes", r.changes);
    if (r.request && r.request.note) html += '<p class="label">Note from the author</p><p class="portal-review-note">' + esc(r.request.note) + "</p>";
    var more = detailsHtml(r);
    if (more) html += '<details class="portal-note portal-note--old portal-review-more"' + (r.kind === "new" ? " open" : "") + "><summary><strong>All details</strong></summary>" + more + "</details>";
    html += '<p class="portal-review-link"><a href="' + esc(r.url) + '/files" target="_blank" rel="noopener">See the exact changes and the pictures on GitHub</a></p>';
    if (r.kind === "new" || r.kind === "claim") {
      html += '<p class="portal-review-tip">Check that @' + esc(r.login) + " really is this person. Approving links the GitHub account to the profile, and most of their later changes go live without a review.</p>";
    }
    if (r.removed.length && !r.broken) {
      html += '<label class="portal-review-check"><input type="checkbox" data-delete-files' + (r.deleteFiles ? " checked" : "") + (r.busy ? " disabled" : "") +
        "> <span>Also permanently delete the .cROMc file. If you leave this off, the colorization is removed from the site, but its file can still be downloaded from GitHub.</span></label>";
    }
    if (r.error) html += '<p class="portal-warn" role="alert">' + esc(r.error) + "</p>";
    if (r.broken) html += '<p class="portal-warn">The site could not be built with this change, so it cannot be approved. Deny it, or ask a maintainer to look at it on GitHub.</p>';
    if (r.denying) {
      html += '<label class="field"><span class="label">Why not? <small>(the author sees this, and it is public on GitHub)</small></span>' +
        '<textarea rows="3" maxlength="1000" data-reason' + (r.busy ? " disabled" : "") + ">" + esc(r.reason) + "</textarea></label>" +
        '<div class="portal-review-foot"><button class="btn btn--sm" type="button" data-do="deny"' + (r.busy ? " disabled" : "") + ">" + (r.busy ? "Denying\u2026" : "Deny it") + "</button>" +
        '<button class="btn btn--sm btn--ghost" type="button" data-do="cancel"' + (r.busy ? " disabled" : "") + ">Cancel</button></div>";
    } else {
      html += '<div class="portal-review-foot"><button class="btn btn--sm btn--primary" type="button" data-do="approve"' + (r.busy || r.broken ? " disabled" : "") + ">" + (r.busy ? "Approving\u2026" : "Approve") + "</button>" +
        '<button class="btn btn--sm btn--ghost" type="button" data-do="ask"' + (r.busy ? " disabled" : "") + ">Deny</button></div>";
    }
    return html + "</article>";
  }

  function renderReviews() {
    countReviews();
    var res = S.reviews;
    reviewList.innerHTML = (res.reviews.map(reviewHtml).join("") || '<p class="portal-card portal-card--center">Nothing waits for a review.</p>') +
      (res.more ? '<p class="muted">' + Number(res.more) + " more: they show up here when these are done.</p>" : "");
  }

  function reviewOf(el) {
    var box = el.closest("[data-review]"), n = box && Number(box.getAttribute("data-review"));
    return (S.reviews && S.reviews.reviews.filter(function (r) { return r.number === n; })[0]) || null;
  }

  // Only this one is drawn again: what is open or being typed in another stays as it is.
  function renderReview(r) {
    var box = $('[data-review="' + r.number + '"]', reviewList);
    if (!box) return;
    var more = $("details", box), wasOpen = more && more.open;
    box.outerHTML = reviewHtml(r);
    more = $('[data-review="' + r.number + '"] details', reviewList);
    if (more) more.open = !!wasOpen;
    countReviews();
  }

  function sendReview(r, action) {
    r.busy = true;
    r.error = "";
    renderReview(r);
    api("/api/review", { method: "POST", body: JSON.stringify({
      number: r.number, sha: r.sha, action: action, reason: r.reason, delete_files: action === "approve" && !!r.deleteFiles,
    }) }).then(function (res) {
      r.busy = false;
      r.done = action === "deny" ? "Denied. The author sees your reason in the portal." :
        "Approved. The site is updated within a few minutes." +
        (res.files_left ? " The .cROMc file could not be deleted: a maintainer can delete it under Releases on GitHub." : "");
      renderReview(r);
      if (S.profile && S.pending && S.pending.pull && S.pending.pull.number === r.number) poll(0);   // their own
    }, function (err) {
      if (err.message === "signed out") return;
      r.busy = false;
      r.error = err.message;
      renderReview(r);
    });
  }

  reviewList.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-do]"), r = btn && reviewOf(btn);
    if (!r || r.busy) return;
    var act = btn.getAttribute("data-do");
    if (act === "ask" || act === "cancel") {
      r.denying = act === "ask";
      r.error = "";
      renderReview(r);
      var box = $('[data-review="' + r.number + '"] [data-reason]', reviewList);
      if (box) box.focus();
    } else if (act === "deny") {
      if (!text(r.reason)) { r.error = "Say why, so the author knows what to do."; renderReview(r); return; }
      sendReview(r, "deny");
    } else if (act === "approve") {
      if (!confirm("Approve this and publish it on the site?" + (r.deleteFiles ? "\n\nThe .cROMc file is permanently deleted too. This cannot be undone." : ""))) return;
      sendReview(r, "approve");
    }
  });
  reviewList.addEventListener("input", function (e) {
    var r = reviewOf(e.target);
    if (!r) return;
    if (e.target.matches("[data-reason]")) r.reason = e.target.value;
    else if (e.target.matches("[data-delete-files]")) r.deleteFiles = e.target.checked;
  });
  $("[data-reviews-refresh]").addEventListener("click", function () { loadReviews(true); });

  // The profiles and colorizations, as they are on the site now.
  function siteData() {
    return fetch(root.getAttribute("data-data"), { cache: "no-cache" }).then(function (r) { return r.json(); }).then(function (d) {
      S.data = d;
      S.authors = {};
      d.authors.forEach(function (a) { S.authors[a.id] = a; });
    });
  }

  function start() {
    var m = location.hash.match(/[#&]portal=([^&]+)/);
    if (m) {
      try { sessionStorage.setItem(KEY, m[1]); } catch (e) { /* private mode: keep it in memory */ }
      S.token = m[1];
      history.replaceState(null, "", location.pathname + location.search);
    } else {
      try { S.token = sessionStorage.getItem(KEY) || ""; } catch (e) { S.token = ""; }
    }
    if (!S.token) { show("signin"); return; }
    show("loading");
    Promise.all([siteData(), api("/api/me"), api("/api/pending")]).then(function (res) {
      S.login = res[1].login;
      S.reviewer = !!res[1].reviewer;
      S.pending = res[2];
      var mine = S.data.authors.filter(function (a) { return String(a.github || "").toLowerCase() === S.login.toLowerCase(); })[0];
      var req = S.pending && S.pending.pull && S.pending.pull.state === "open" ? S.pending.request : null;
      if (mine) enter("edit", mine.id);
      else if (req && req.kind === "claim" && S.authors[req.author]) enter("claim", req.author);
      else if (req && req.kind === "new") enter("new", "");
      else {
        choose();
        // A reviewer who is no author comes for the reviews.
        if (S.reviewer) { loadReviews(true); return; }
      }
      if (S.reviewer) loadReviews(false);
    }, function (err) {
      if (err.message === "signed out") return;
      signOut("The portal could not be reached: " + err.message);
    });
  }

  start();
})();
