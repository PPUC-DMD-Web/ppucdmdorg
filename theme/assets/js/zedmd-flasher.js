/*
 * The ZeDMD firmware picker on /docs/virtual-pinball/zedmd/ ([data-zedmd-flasher]): pick the display, then
 * download its .uf2, or flash it straight from the browser.
 *
 * The files are the artifacts of the ZeDMD build (github.com/PPUC/ZeDMD, .github/workflows/ZeDMD.yml),
 * unpacked into the folder given by data-base: <base>ZeDMD-<env>/firmware.uf2 (the complete firmware, with
 * the logo and fresh settings) and firmware-update.uf2 (the firmware only, settings kept).
 *
 * Flashing in the browser (Chrome, Edge, Opera on a computer) uses WebUSB and the PICOBOOT interface of the
 * RP2354B bootloader, the one picotool uses: erase, write and read back every 4 KB sector, then restart.
 * The page restarts the display into that bootloader itself, over Web Serial (opening its serial port at 1200
 * baud), so nobody has to hold BOOTSEL. The browser asks for a display twice the first time, as it sees the
 * bootloader as another device: the display, then RP2350 Boot. A display that somebody put in
 * BOOTSEL mode by hand is not in the first list: it is for drag and drop, or has to be reconnected.
 */
(function () {
  "use strict";

  const root = document.querySelector("[data-zedmd-flasher]");
  if (!root) return;

  const base = root.getAttribute("data-base") || "";
  const flashBtn = root.querySelector('[data-zf="flash"]');
  const downloadBtn = root.querySelector('[data-zf="download"]');
  const keep = root.querySelector('input[name="zf-keep"]');
  const status = root.querySelector(".zf-status");
  const progress = root.querySelector(".zf-progress");
  const progressBar = progress.querySelector("span");
  let busy = false;
  let waiting = false;      // the display restarted into its bootloader; the next click opens the USB chooser
  const flashLabel = flashBtn.textContent;

  const selected = () => root.querySelector('input[name="zf-display"]:checked').value;
  const fileUrl = () => `${base}ZeDMD-${selected()}/${keep.checked ? "firmware-update.uf2" : "firmware.uf2"}`;
  const CONTINUE = "Click <strong>Continue</strong> and select <strong>RP2350 Boot</strong>. You only need to do this once.";
  const DRAG = '<a href="#flash-by-drag-and-drop">flash it by drag and drop</a>';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const hex = (n, w = 8) => "0x" + (n >>> 0).toString(16).padStart(w, "0");

  function say(html, kind) {
    status.innerHTML = html;
    status.className = "zf-status" + (kind ? " zf-status--" + kind : "");
  }
  function setProgress(f) {
    progress.hidden = f === null;
    if (f !== null) progressBar.style.width = Math.round(f * 100) + "%";
  }
  function setWaiting(on) {
    waiting = on;
    flashBtn.textContent = on ? "Continue" : flashLabel;
  }

  // Is the file of this choice on the site?
  let check = 0;
  async function refresh() {
    if (busy) return;
    const url = fileUrl(), mine = ++check;
    downloadBtn.href = url;
    downloadBtn.setAttribute("download", `ZeDMD-${selected()}-${url.split("/").pop()}`);
    let ok = false;
    try { ok = (await fetch(url, { method: "HEAD", cache: "no-store" })).ok; } catch {}
    if (mine !== check) return;
    flashBtn.disabled = !ok;
    downloadBtn.classList.toggle("is-disabled", !ok);
    downloadBtn.setAttribute("aria-disabled", ok ? "false" : "true");
    setProgress(null);
    if (ok) say(waiting ? CONTINUE : "");
    else say("This firmware is not available yet.", "warn");
  }
  root.addEventListener("change", refresh);
  downloadBtn.addEventListener("click", (e) => {
    if (downloadBtn.getAttribute("aria-disabled") === "true") e.preventDefault();
  });

  /* ---------- PICOBOOT (RP2350 datasheet, "PICOBOOT interface") ---------- */

  const RPI_VID = 0x2e8a, RP2350_BOOT_PID = 0x000f;
  const ZEDMD_VID = 0x303a;                        // ZeDMD on the RP2350 enumerates as 0x303a:0x1001
  const RP2350_FAMILIES = [0xe48bff59, 0xe48bff5a, 0xe48bff5b];   // Arm-S, RISC-V, Arm-NS
  const FLASH_START = 0x10000000, FLASH_END = 0x11000000, SECTOR = 4096;
  const GRANTED_KEY = "zedmdFlasher.bootDeviceGranted";
  const PICOBOOT_MAGIC = 0x431fd10b;
  const CMD = { EXCLUSIVE_ACCESS: 0x01, FLASH_ERASE: 0x03, READ: 0x84, WRITE: 0x05, REBOOT2: 0x0a };
  const CMD_NAME = Object.fromEntries(Object.entries(CMD).map(([k, v]) => [v, k]));
  const STATUS = ["OK", "UNKNOWN_CMD", "INVALID_CMD_LENGTH", "INVALID_TRANSFER_LENGTH", "INVALID_ADDRESS",
    "BAD_ALIGNMENT", "INTERLEAVED_WRITE", "REBOOTING", "UNKNOWN_ERROR", "INVALID_STATE", "NOT_PERMITTED",
    "INVALID_ARG", "BUFFER_TOO_SMALL", "PRECONDITION_NOT_MET", "MODIFIED_DATA", "INVALID_DATA", "NOT_FOUND",
    "UNSUPPORTED_MODIFICATION"];
  const EXCLUSIVE_AND_EJECT = 2;

  function u32(...words) {
    const a = new Uint8Array(words.length * 4), v = new DataView(a.buffer);
    words.forEach((w, i) => v.setUint32(i * 4, w >>> 0, true));
    return a;
  }

  class Picoboot {
    constructor(device) { this.dev = device; this.token = 1; }

    async open() {
      const d = this.dev;
      if (!d.opened) await d.open();
      if (!d.configuration) await d.selectConfiguration(1);
      for (const iface of d.configuration.interfaces) {
        const alt = iface.alternates[0];
        if (alt.interfaceClass !== 0xff) continue;   // the vendor-specific PICOBOOT interface
        const epOut = alt.endpoints.find((e) => e.direction === "out" && e.type === "bulk");
        const epIn = alt.endpoints.find((e) => e.direction === "in" && e.type === "bulk");
        if (epOut && epIn) {
          this.iface = iface.interfaceNumber; this.epOut = epOut.endpointNumber; this.epIn = epIn.endpointNumber;
          break;
        }
      }
      if (this.iface === undefined) throw new Error("The display has no PICOBOOT interface.");
      await d.claimInterface(this.iface);
      await this.ifReset();
    }

    async close() {
      try { await this.dev.releaseInterface(this.iface); } catch {}
      try { await this.dev.close(); } catch {}
    }

    // Vendor control requests on the interface: 0x41 resets its state, 0x42 gets the command status.
    ifReset() {
      return this.dev.controlTransferOut({ requestType: "vendor", recipient: "interface", request: 0x41,
                                           value: 0, index: this.iface });
    }
    async status() {
      const r = await this.dev.controlTransferIn({ requestType: "vendor", recipient: "interface", request: 0x42,
                                                   value: 0, index: this.iface }, 16);
      return { token: r.data.getUint32(0, true), code: r.data.getUint32(4, true), cmd: r.data.getUint8(8) };
    }

    async out(data) {
      const r = await this.dev.transferOut(this.epOut, data);
      if (r.status !== "ok") throw new Error(`OUT ${r.status}`);
    }
    async in(length) {
      const r = await this.dev.transferIn(this.epIn, length);
      if (r.status !== "ok") throw new Error(`IN ${r.status}`);
      return new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength);
    }

    // Command phase (32 bytes), optional data phase, then a zero-length ack in the opposite direction.
    async command(id, args = new Uint8Array(0), transferLength = 0, data = null) {
      const pkt = new Uint8Array(32), v = new DataView(pkt.buffer);
      v.setUint32(0, PICOBOOT_MAGIC, true);
      v.setUint32(4, this.token++, true);
      v.setUint8(8, id);
      v.setUint8(9, args.length);
      v.setUint32(12, transferLength, true);
      pkt.set(args, 16);
      const isIn = (id & 0x80) !== 0;
      try {
        await this.out(pkt);
        let result = null;
        if (transferLength) {
          if (isIn) result = await this.in(transferLength);
          else await this.out(data);
        }
        if (isIn) await this.out(new Uint8Array(0));
        else await this.in(64);
        return result;
      } catch (e) {
        let detail = e.message;
        try { const s = await this.status(); detail = STATUS[s.code] ?? `status ${s.code}`; } catch {}
        try {
          await this.dev.clearHalt("in", this.epIn);
          await this.dev.clearHalt("out", this.epOut);
          await this.ifReset();
        } catch {}
        throw new Error(`${CMD_NAME[id] ?? hex(id, 2)} failed: ${detail}.`);
      }
    }

    exclusive(mode)   { return this.command(CMD.EXCLUSIVE_ACCESS, Uint8Array.of(mode)); }
    erase(addr, size) { return this.command(CMD.FLASH_ERASE, u32(addr, size)); }
    write(addr, data) { return this.command(CMD.WRITE, u32(addr, data.length), data.length, data); }
    read(addr, size)  { return this.command(CMD.READ, u32(addr, size), size); }
    reboot2(flags, ms) { return this.command(CMD.REBOOT2, u32(flags, ms, 0, 0)); }
  }

  /* ---------- UF2 -> flash sectors ---------- */

  // The blocks for the RP2350 in 4 KB sectors (unwritten bytes stay 0xFF), grouped into contiguous ranges so
  // each range is erased in one command. Skips "not main flash" blocks and other families, including the
  // RP2350-E10 workaround block (family "absolute" at 0x10FFFF00), which must not be written.
  function buildImage(buf) {
    if (buf.length === 0 || buf.length % 512) throw new Error("This is not a .uf2 file.");
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const sectors = new Map();
    let used = 0;
    for (let o = 0; o < buf.length; o += 512) {
      if (dv.getUint32(o, true) !== 0x0a324655 || dv.getUint32(o + 4, true) !== 0x9e5d5157 ||
          dv.getUint32(o + 508, true) !== 0x0ab16f30) throw new Error("This is not a .uf2 file.");
      const flags = dv.getUint32(o + 8, true), addr = dv.getUint32(o + 12, true);
      const size = dv.getUint32(o + 16, true), family = dv.getUint32(o + 28, true);
      if ((flags & 0x1) || ((flags & 0x2000) && !RP2350_FAMILIES.includes(family))) continue;
      if (addr < FLASH_START || addr + size > FLASH_END) throw new Error(`The .uf2 writes to ${hex(addr)}, outside the flash.`);
      for (let j = 0; j < size;) {
        const a = addr + j, sec = a - (a % SECTOR), off = a - sec, n = Math.min(size - j, SECTOR - off);
        if (!sectors.has(sec)) sectors.set(sec, new Uint8Array(SECTOR).fill(0xff));
        sectors.get(sec).set(buf.subarray(o + 32 + j, o + 32 + j + n), off);
        j += n;
      }
      used++;
    }
    if (!used) throw new Error("This .uf2 file is not for the RP2354B.");
    const addrs = [...sectors.keys()].sort((a, b) => a - b);
    const ranges = [];
    for (const a of addrs) {
      const last = ranges[ranges.length - 1];
      if (last && last.end === a) { last.end += SECTOR; last.addrs.push(a); }
      else ranges.push({ start: a, end: a + SECTOR, addrs: [a] });
    }
    return { sectors, addrs, ranges };
  }

  /* ---------- finding the display in its bootloader ---------- */

  // The bootloader never has a CDC serial interface; firmware on the same USB IDs does.
  function isBootDevice(d) {
    if (d.vendorId !== RPI_VID || d.productId !== RP2350_BOOT_PID) return false;
    const cfg = d.configuration || (d.configurations && d.configurations[0]);
    if (!cfg) return /boot/i.test(d.productName || "");
    return !cfg.interfaces.some((i) => i.alternates.some((a) => a.interfaceClass === 0x02 || a.interfaceClass === 0x0a));
  }
  async function findBootDevice() {
    return (await navigator.usb.getDevices()).find(isBootDevice) || null;
  }
  async function waitForBootDevice(ms) {
    const until = performance.now() + ms;
    while (performance.now() < until) {
      const d = await findBootDevice();
      if (d) return d;
      await sleep(100);
    }
    return null;
  }
  async function requestBootDevice() {
    say("Select <strong>RP2350 Boot</strong> in the browser window.");
    const dev = await navigator.usb.requestDevice({ filters: [{ vendorId: RPI_VID, productId: RP2350_BOOT_PID }] });
    localStorage.setItem(GRANTED_KEY, "1");
    return dev;
  }

  // The running displays this page may use already (only those that are connected).
  async function knownPorts() {
    return (await navigator.serial.getPorts()).filter((p) => [ZEDMD_VID, RPI_VID].includes(p.getInfo().usbVendorId));
  }

  // A running display: opening its serial port at 1200 baud restarts it into the bootloader. It drops off USB
  // while the port opens, so errors here are expected; what counts is that the port is gone.
  async function resetToBootloader(port) {
    say("Restarting the display, please wait.");
    try { await port.open({ baudRate: 1200 }); } catch {}
    try { await port.close(); } catch {}
    const until = performance.now() + 4000;
    while ((await knownPorts()).includes(port)) {
      if (performance.now() > until) {
        throw new FlashError(`The display did not restart. Close other programs that use it and try again, or ${DRAG}.`);
      }
      await sleep(100);
    }
  }

  /* ---------- flashing ---------- */

  class FlashError extends Error {}   // its message is complete, and is shown as it is

  async function flashDevice(dev, buf) {
    if (!isBootDevice(dev)) throw new Error("The display is not in its bootloader.");
    const img = buildImage(buf);
    const pb = new Picoboot(dev);
    await pb.open();
    try {
      await pb.exclusive(EXCLUSIVE_AND_EJECT);   // locks out (and ejects) the RP2350 drive while writing
      const total = img.addrs.length * 2;        // write + read back
      let done = 0;
      say("Flashing the firmware, please wait.");
      for (const r of img.ranges) {
        await pb.erase(r.start, r.end - r.start);
        for (const a of r.addrs) {
          await pb.write(a, img.sectors.get(a));
          setProgress(++done / total);
        }
      }
      say("Checking the firmware, please wait.");
      for (const a of img.addrs) {
        const got = await pb.read(a, SECTOR), want = img.sectors.get(a);
        for (let i = 0; i < SECTOR; i++) {
          if (got[i] !== want[i]) throw new Error(`The check failed at ${hex(a + i)}.`);
        }
        setProgress(++done / total);
      }
      try { await pb.reboot2(0x0, 500); } catch {}   // normal restart; the display may drop off before answering
    } finally {
      await pb.close();
    }
  }

  async function getFirmware(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error("The firmware file could not be loaded.");
    return new Uint8Array(await r.arrayBuffer());
  }

  // Find the display, in its bootloader. Null: the browser only opens its USB chooser straight after a click, and
  // that click has passed, so it takes another one (Continue).
  async function getBootDevice() {
    let dev = await findBootDevice();   // in its bootloader, and allowed before
    if (dev) return dev;
    const ports = await knownPorts();
    if (ports.length === 1 || !waiting) {
      let port = ports[0];
      if (ports.length !== 1) {
        say("Select your display in the browser window.");
        port = await navigator.serial.requestPort({ filters: [{ usbVendorId: ZEDMD_VID }, { usbVendorId: RPI_VID }] });
      }
      setWaiting(false);
      await resetToBootloader(port);
      setWaiting(true);
      if (localStorage.getItem(GRANTED_KEY)) dev = await waitForBootDevice(6000);
      if (dev) return dev;
      // Too late for the chooser: is the display allowed after all (only the note of it in storage is gone)?
      if (navigator.userActivation && !navigator.userActivation.isActive) return waitForBootDevice(3000);
    }
    try {
      return await requestBootDevice();
    } catch (e) {
      if (e.name === "SecurityError" && navigator.userActivation && !navigator.userActivation.isActive) return null;
      throw e;
    }
  }

  async function flash() {
    if (busy) return;
    if (!navigator.usb || !navigator.serial) {
      say(`This browser can't flash the display. Use Chrome, Edge or Opera on a computer, or ${DRAG}.`, "warn");
      return;
    }
    busy = true;
    flashBtn.disabled = true;
    const firmware = getFirmware(fileUrl());
    firmware.catch(() => {});
    try {
      const dev = await getBootDevice();
      if (!dev) {
        say(CONTINUE);
        return;
      }
      setWaiting(false);
      setProgress(0);
      await flashDevice(dev, await firmware);
      setProgress(1);
      say('Flashed successfully. <a href="#first-start">Go to First start</a>', "ok");
    } catch (e) {
      setProgress(null);
      if (e instanceof FlashError) say(e.message, "warn");
      else if (e.name === "NotFoundError") {   // the window of the browser was closed
        if (waiting) say(CONTINUE);
        else say("No display selected. Check the USB cable and try again.", "warn");
      } else {
        setWaiting(false);
        if (e.name === "SecurityError" || /claim|Access denied/i.test(e.message))
          say(`Can't reach the display. Close other programs that use it and try again, or ${DRAG}.`, "warn");
        else say(`Flashing failed. Try again, or ${DRAG}.`, "warn");
      }
      if (window.console) console.warn("ZeDMD flashing:", e);
    } finally {
      busy = false;
      flashBtn.disabled = false;
    }
  }
  flashBtn.addEventListener("click", flash);

  refresh();
})();
