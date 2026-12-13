/*
 * The settings menu of ZeDMD on PPUC/DMD (the RP2350_*_PPUCDMD builds of ZeDMD), drawn the way the firmware
 * draws it: the same 4x6 pixel font, the same positions and colours, on the same background frame and logo
 * (assets/dmd/menu/, files of the ZeDMD firmware).
 *
 * <figure class="dmd-sim" data-dmd-menu data-version="6.1.4"> becomes the menu, with the four buttons below it:
 * EXIT, BRIGHTNESS, DEBUG, RGB ORDER and LED TEST, the flashing of the item you are on, and what each button
 * does. MODE (USB) and USB PACKET SIZE are shown but fixed. A size switch picks 128x32, 192x64 or 256x64.
 */
(function () {
  "use strict";

  // The firmware's font (src/fonts/tiny4x6.h of ZeDMD, MIT): two bytes per character from " " to "~".
  var FONT = [
    0x00, 0x00, 0x49, 0x08, 0xb4, 0x00, 0xbe, 0xf6, 0x7b, 0x7a, 0xa5, 0x94, 0x55, 0xb8, 0x48, 0x00,
    0x29, 0x44, 0x89, 0x50, 0x15, 0xa0, 0x0b, 0x42, 0x00, 0x50, 0x03, 0x02, 0x00, 0x08, 0x25, 0x90,
    0xf6, 0xbe, 0x59, 0x5c, 0xe7, 0x9e, 0xe5, 0x3e, 0x97, 0x26, 0xf3, 0x3e, 0xf3, 0xbe, 0xe5, 0x48,
    0xf7, 0xbe, 0xf7, 0x3e, 0x08, 0x40, 0x08, 0x50, 0x2a, 0x44, 0x1c, 0xe0, 0x88, 0x52, 0xc5, 0x08,
    0xf7, 0x9e, 0x57, 0xb6, 0xd7, 0xb8, 0x72, 0x8c, 0xd6, 0xba, 0xf3, 0x9c, 0xf3, 0x90, 0x72, 0xae,
    0xb7, 0xb6, 0xe9, 0x5c, 0x24, 0xbe, 0xb7, 0xb4, 0x92, 0x9c, 0xbe, 0xb6, 0xd6, 0xb6, 0xf6, 0xbe,
    0xf7, 0x92, 0xf6, 0xce, 0xd7, 0xb4, 0x71, 0x38, 0xe9, 0x48, 0xb6, 0xbe, 0xb6, 0xaa, 0xb6, 0xf6,
    0xb5, 0xb4, 0xb5, 0x48, 0xe5, 0x9c, 0x69, 0x4c, 0x91, 0x24, 0x64, 0x2e, 0x54, 0x00, 0x00, 0x1c,
    0x44, 0x00, 0x0e, 0xae, 0x9a, 0xba, 0x0e, 0x8c, 0x2e, 0xae, 0x0e, 0xce, 0x56, 0xd0, 0x55, 0x3b,
    0x93, 0xb4, 0x41, 0x44, 0x41, 0x51, 0x97, 0xb4, 0x49, 0x44, 0x17, 0xb6, 0x1a, 0xb6, 0x0a, 0xaa,
    0xd6, 0xd3, 0x76, 0x67, 0x17, 0x90, 0x0f, 0x38, 0x9a, 0x8c, 0x16, 0xae, 0x16, 0xba, 0x16, 0xf6,
    0x15, 0xb4, 0xb5, 0x2b, 0x1c, 0x5e, 0x6b, 0x4c, 0x49, 0x48, 0xc9, 0x5a, 0x54, 0x00, 0x56, 0xe2
  ];

  // getFontLine(): the four pixels of one row (0 to 5) of a character, as bits 3 to 0.
  function fontLine(ch, line) {
    var i = ch.charCodeAt(0) - 32;
    if (i < 0 || i > 95) i = 0;
    var a = FONT[i * 2], b = FONT[i * 2 + 1];
    if (b & 1) line -= 1;   // characters with a descender start one row lower
    if (line === 0) return (a >> 4) & 0xe;
    if (line === 1) return (a >> 1) & 0xe;
    if (line === 2) return ((a & 0x03) << 2) | (b & 0x02);
    if (line === 3) return (b >> 4) & 0xe;
    if (line === 4) return (b >> 1) & 0xe;
    return 0;
  }

  var BLACK = [0, 0, 0], GREY = [128, 128, 128], YELLOW = [255, 191, 0];

  function Screen(W, H) {
    this.W = W;
    this.H = H;
    this.px = new Uint8Array(W * H * 3);
  }
  Screen.prototype.set = function (x, y, c) {
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    var i = (y * this.W + x) * 3;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
  };
  Screen.prototype.fill = function (c) {
    for (var i = 0; i < this.W * this.H; i++) this.set(i % this.W, Math.floor(i / this.W), c);
  };
  // LedMatrix::DisplayText(): 4 pixels per character. Without `transparent` the unlit pixels are black;
  // `inverted` swaps lit and unlit.
  Screen.prototype.text = function (s, x, y, c, transparent, inverted) {
    for (var ti = 0; ti < s.length; ti++) {
      for (var tj = 0; tj <= 5; tj++) {
        var four = fontLine(s.charAt(ti), tj);
        for (var p = 0; p < 4; p++) {
          var on = (four >> (3 - p)) & 1;
          if (inverted) on = on ? 0 : 1;
          if (transparent && !on) continue;
          this.set(x + p + ti * 4, y + tj, on ? c : BLACK);
        }
      }
    }
  };
  // DisplayNumber(): right-aligned in `nc` characters, padded with spaces.
  Screen.prototype.number = function (n, nc, x, y, c) {
    var s = String(n), i = 0;
    for (; i < nc - s.length; i++) this.text(" ", x + 4 * i, y, c);
    this.text(s, x + 4 * i, y, c);
  };

  // Paints a screen as dots on a canvas, with a little light between the dots. `level` dims every dot (0 to 1).
  function paint(canvas, scr, level) {
    var pitch = Math.max(6, Math.round(1536 / scr.W));
    var w = scr.W * pitch, h = scr.H * pitch;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    var ctx = canvas.getContext("2d");
    var n = scr.W * scr.H;
    var dim = function (v) { return Math.round(v * level); };

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    var small = document.createElement("canvas");
    small.width = scr.W;
    small.height = scr.H;
    var sctx = small.getContext("2d");
    var img = sctx.createImageData(scr.W, scr.H);
    for (var p = 0; p < n; p++) {
      img.data[p * 4] = dim(scr.px[p * 3]);
      img.data[p * 4 + 1] = dim(scr.px[p * 3 + 1]);
      img.data[p * 4 + 2] = dim(scr.px[p * 3 + 2]);
      img.data[p * 4 + 3] = 255;
    }
    sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.35;
    ctx.drawImage(small, 0, 0, w, h);
    ctx.globalAlpha = 1;

    var r = pitch * 0.42;
    var paths = {};
    for (var i = 0; i < n; i++) {
      var R = scr.px[i * 3], G = scr.px[i * 3 + 1], B = scr.px[i * 3 + 2];
      var key = R + G + B === 0 ? "#14191b" : "rgb(" + dim(R) + "," + dim(G) + "," + dim(B) + ")";
      var path = paths[key] || (paths[key] = new Path2D());
      var cx = (i % scr.W + 0.5) * pitch, cy = (Math.floor(i / scr.W) + 0.5) * pitch;
      path.moveTo(cx + r, cy);
      path.arc(cx, cy, r, 0, Math.PI * 2);
    }
    for (var k in paths) {
      ctx.fillStyle = k;
      ctx.fill(paths[k]);
    }
  }

  var BASE = (function () {
    var s = document.currentScript && document.currentScript.src;
    return s ? s.replace(/js\/dmd-menu\.js.*$/, "dmd/menu/") : "/assets/dmd/menu/";
  })();

  // Per size: the build's MENU_SETTING_OFFSET, its first RGB order, and whether it is an HD or XL build (those
  // leave out one black separator next to RED). `right` is the RGB order the simulated panel needs. The menu
  // starts at brightness 8 on every size. A fresh install has no saved RGB order yet (6).
  var MAX_BRIGHT = 10;
  var SIZES = {
    "128x32": { W: 128, H: 32, setOff: 0, wide: false, rgb: 3, bright: 8, right: 3 },
    "192x64": { W: 192, H: 64, setOff: 7, wide: true, rgb: 0, bright: 8, right: 0 },
    "256x64": { W: 256, H: 64, setOff: 11, wide: true, rgb: 0, bright: 8, right: 0 }
  };
  var ORDER = [0, 1, 2, 2, 0, 1, 1, 2, 0, 0, 2, 1, 1, 0, 2, 2, 1, 0];   // rgbOrder[], RC GC BC per RGB order
  var LED_TEST = [null, [255, 0, 0], [0, 255, 0], [0, 0, 255], [128, 128, 128]];
  var FLASH_BASE = 2200, FLASH_OFF = 200, FLASH_ON = 750;

  function loadRaw(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(r.status + " " + url);
      return r.arrayBuffer();
    }).then(function (b) { return new Uint8Array(b); });
  }

  // The frame as the panel shows it with RGB order `mode`, on a panel whose right order is `right`.
  function ordered(raw, mode, right) {
    if (mode === right) return raw.slice();
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i += 3) {
      for (var k = 0; k < 3; k++) out[i + ORDER[mode * 3 + k]] = raw[i + ORDER[right * 3 + k]];
    }
    return out;
  }

  function Menu(fig) {
    this.fig = fig;
    this.version = fig.getAttribute("data-version") || "";
    this.files = {};
    this.build();
    this.setSize(fig.getAttribute("data-size") || "128x32");
    var self = this;
    setInterval(function () { self.tick(); }, 40);
  }

  Menu.prototype.build = function () {
    var self = this, fig = this.fig, sizes = Object.keys(SIZES);
    fig.innerHTML =
      '<div class="dmd-sim-screen"><canvas role="img" aria-label="Simulated settings menu"></canvas></div>' +
      '<div class="dmd-sim-bar">' +
      '<div class="dmd-sim-buttons">' +
      '<button type="button" class="dmd-sim-btn" data-act="back">MENU &larr;</button>' +
      '<button type="button" class="dmd-sim-btn" data-act="down">VALUE &minus;</button>' +
      '<button type="button" class="dmd-sim-btn" data-act="up">VALUE +</button>' +
      '<button type="button" class="dmd-sim-btn" data-act="fwd">MENU &rarr;</button>' +
      '</div>' +
      (sizes.length > 1 ? '<div class="dmd-sim-sizes" role="group" aria-label="Display size">' +
        sizes.map(function (k) { return '<button type="button" data-size="' + k + '">' + k + '</button>'; }).join("") +
        '</div>' : '') +
      '</div>' +
      (fig.getAttribute("data-caption") ? '<figcaption>' + fig.getAttribute("data-caption") + '</figcaption>' : "");
    this.canvas = fig.querySelector("canvas");
    fig.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      if (b.hasAttribute("data-size")) self.setSize(b.getAttribute("data-size"));
      else self.press(b.getAttribute("data-act"));
    });
    fig.addEventListener("keydown", function (e) {
      var act = { ArrowLeft: "back", ArrowRight: "fwd", ArrowUp: "up", ArrowDown: "down" }[e.key];
      if (!act) return;
      e.preventDefault();
      self.press(act);
    });
  };

  Menu.prototype.setSize = function (key) {
    var self = this, z = SIZES[key] || SIZES["128x32"];
    this.z = z;
    this.size = key;
    Array.prototype.forEach.call(this.fig.querySelectorAll("button[data-size]"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-size") === key ? "true" : "false");
    });
    // A fresh firmware: its own first values, and the menu open.
    this.saved = { bright: z.bright, mode: z.rgb, usb: 16, debug: 0 };
    this.loaded = 6;
    this.open();
    if (!this.files[key]) {
      this.files[key] = Promise.all([loadRaw(BASE + key + "_frame.raw"), loadRaw(BASE + key + "_logo.raw")]);
    }
    this.files[key].then(function (f) {
      if (self.size !== key) return;
      self.frame = f[0];
      self.logo = f[1];
      self.draw();
    }).catch(function (err) {
      self.fig.classList.add("dmd-failed");
      if (window.console) console.warn("Menu frame not loaded:", err);
    });
    this.frame = this.logo = null;
    this.draw();
  };

  // The RGB order the panel gets: the saved one, or the one in the menu while none is saved (6) or the saved
  // one is 0 (the firmware reorders the frame itself then).
  Menu.prototype.order = function () {
    return this.loaded === 0 || this.loaded === 6 ? this.mode : this.loaded;
  };

  // The items you can select, by their position in the firmware: EXIT, BRIGHTNESS, DEBUG, RGB ORDER, LED TEST.
  var ITEMS = [1, 2, 6, 7, 8];

  // The display restarts into the menu: the saved values, EXIT selected.
  Menu.prototype.open = function () {
    this.phase = "menu";
    this.pos = 1;
    this.bright = this.saved.bright;
    this.mode = this.saved.mode;
    this.usb = this.saved.usb;
    this.debug = this.saved.debug;
    this.ledTest = 0;
    this.t0 = Date.now();
  };

  // A restart: a moment of black, then `then`.
  Menu.prototype.restart = function (then) {
    var self = this;
    this.phase = "black";
    this.draw();
    setTimeout(function () { then(); self.draw(); }, 900);
  };

  Menu.prototype.press = function (act) {
    var self = this, max = MAX_BRIGHT;
    if (this.phase === "black") return;
    if (this.phase === "game") {
      if (act === "back" || act === "fwd") this.restart(function () { self.open(); });
      return;
    }
    if (act === "back" || act === "fwd") {
      if (this.ledTest) return;   // during the LED test the MENU buttons do nothing
      var i = ITEMS.indexOf(this.pos);
      this.pos = ITEMS[(i + (act === "fwd" ? 1 : ITEMS.length - 1)) % ITEMS.length];
    } else {
      var up = act === "up";
      switch (this.pos) {
        case 1:   // EXIT: save and restart
          this.saved = { bright: this.bright, mode: this.mode, usb: this.usb, debug: this.debug };
          this.loaded = this.mode;
          this.restart(function () { self.phase = "game"; });
          return;
        case 2:
          this.bright = up ? (this.bright >= max ? 1 : this.bright + 1) : (this.bright <= 1 ? max : this.bright - 1);
          break;
        case 6:
          this.debug = this.debug ? 0 : 1;
          break;
        case 7:
          if (this.loaded !== 0) {
            // The first press sets RGB order 0, saves only that, and restarts into the menu.
            this.saved.mode = 0;
            this.loaded = 0;
            this.restart(function () { self.open(); });
            return;
          }
          this.mode = (this.mode + (up ? 1 : 5)) % 6;
          break;
        case 8:
          this.ledTest = (this.ledTest + (up ? 1 : 4)) % 5;
          break;
      }
    }
    this.t0 = Date.now();
    this.draw();
  };

  Menu.prototype.flashOn = function () {
    var t = Date.now() - this.t0;
    return t < FLASH_BASE || (t - FLASH_BASE) % (FLASH_OFF + FLASH_ON) >= FLASH_OFF;
  };

  Menu.prototype.tick = function () {
    if (this.phase !== "menu" || this.ledTest) return;
    var on = this.flashOn();
    if (on !== this.lastOn) this.draw();
  };

  // RefreshSetupScreen() and the highlight of the current item.
  Menu.prototype.compose = function () {
    var z = this.z, W = z.W, H = z.H, M = H, y0 = 0, so = z.setOff, x7 = 7 * Math.floor(W / 128);
    var scr = new Screen(W, H), self = this;
    if (this.phase === "black" || !this.frame) return scr;
    var version = function () {
      scr.text(self.version, W - self.version.length * 4 - 5, M - 5 + y0, BLACK, true);
    };
    if (this.phase === "game") {
      scr.px = ordered(this.logo, this.order(), z.right);
      version();   // ZeDMD shows its version on the logo
      return scr;
    }
    if (this.ledTest) {
      scr.fill(LED_TEST[this.ledTest]);
      return scr;
    }
    scr.px = ordered(this.frame, this.order(), z.right);
    var lum = function (c) {
      scr.text(" ", W / 2 - 27, M - 5 + y0 - so, c);
      scr.text("BRIGHTNESS:", W / 2 - 26, M - 5 + y0 - so, c);
      scr.number(self.bright, 2, W / 2 + 18, M - 5 + y0 - so, YELLOW);
    };
    var rgb = function (c) {
      scr.text("RED", 0, y0, BLACK, true, true);
      for (var i = 0; i < 6; i++) {
        scr.set(W - 17, i + y0, BLACK);
        if (!z.wide) scr.set(W / 2 - 25, i + y0, BLACK);
        scr.set(i, M - 6 + y0, BLACK);
      }
      scr.text("BLUE", W - 16, y0, BLACK, true, true);
      scr.text("GREEN", 0, M - 5 + y0, BLACK, true, true);
      scr.text("RGB ORDER:", W / 2 - 24, y0 + so, c);
      scr.number(self.mode, 2, W / 2 + 16, y0 + so, YELLOW);
    };
    var label = {
      1: function (c) { scr.text("EXIT", W - x7 - 15, M / 2 + 4, c); },
      2: lum,
      5: function (c) { scr.text("MODE:", x7, H / 2 - 3 - y0, c); },
      6: function (c) { scr.text("DEBUG:", x7, H / 2 - 10, c); },
      7: rgb,
      8: function (c) { scr.text("LED TEST", W - x7 - 31, H / 2 - 3, c); }
    };

    version();
    rgb(GREY);
    lum(GREY);
    label[5](GREY);
    scr.text("USB     ", x7 + 20, H / 2 - 3 - y0, YELLOW);
    label[6](GREY);
    scr.number(this.debug, 1, x7 + 24, H / 2 - 10, YELLOW);
    scr.text("USB PACKET SIZE:", x7, H / 2 + 4, GREY);
    scr.number(this.usb * 32, 4, x7 + 64, H / 2 + 4, YELLOW);
    label[8](GREY);
    label[1](GREY);

    this.lastOn = this.flashOn();
    label[this.pos](this.lastOn ? YELLOW : BLACK);
    return scr;
  };

  Menu.prototype.draw = function () {
    var level = this.phase === "menu" || this.phase === "game" ? 0.3 + 0.7 * this.bright / MAX_BRIGHT : 1;
    paint(this.canvas, this.compose(), level);
  };

  Array.prototype.forEach.call(document.querySelectorAll("[data-dmd-menu]"), function (fig) { new Menu(fig); });
})();
