/*
 * "Get your files" on /firmware/ (theme/firmware.html): the visitor types their device ID, the worker at
 * data-api (portal/firmware-worker.js, /firmware/find) answers with that device's newest image and color file, and
 * each becomes a button to its MEGA page. The worker allows one look-up every 25 seconds per visitor; the
 * button counts that down.
 */
(function () {
  "use strict";

  var root = document.querySelector("[data-firmware-find]");
  if (!root) return;
  var API = root.getAttribute("data-api").replace(/\/+$/, "");
  var form = root.querySelector("form");
  var input = root.querySelector("input");
  var button = form.querySelector("button");
  var result = root.querySelector(".fw-find-result");
  var LABEL = button.textContent;
  var KINDS = { image: "Firmware image", color: "Color file" };
  var timer = null;

  // As the worker reads it: the Product ID (16 hex digits, dashes and spaces allowed) or an entry number.
  function valid(text) {
    var s = text.trim().toLowerCase().replace(/[\s-]/g, "");
    return /^[0-9a-f]{16}$/.test(s) || /^#?[0-9]{1,6}$/.test(s) && Number(s.replace("#", "")) > 0;
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function say(text, bad) {
    result.textContent = "";
    result.appendChild(el("p", "fw-find-note" + (bad ? " fw-find-note--bad" : ""), text));
  }

  // The button waits as long as the worker says, so the next try is not refused.
  function pause(seconds) {
    clearInterval(timer);
    var until = Date.now() + seconds * 1000;
    function tick() {
      var left = Math.ceil((until - Date.now()) / 1000);
      if (left <= 0) {
        clearInterval(timer);
        button.disabled = false;
        button.textContent = LABEL;
        return;
      }
      button.disabled = true;
      button.textContent = left >= 3600
        ? "Wait " + Math.floor(left / 3600) + "h " + Math.floor((left % 3600) / 60) + "m"
        : "Wait " + Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
    }
    tick();
    timer = setInterval(tick, 1000);
  }

  function show(files) {
    result.textContent = "";
    var list = el("ul", "fw-find-files");
    files.forEach(function (f) {
      // Only MEGA pages, as the worker keeps.
      if (!/^https:\/\/mega\.nz\//.test(f.link)) return;
      var item = el("li", "fw-find-file");
      var text = el("div", "fw-find-file-text");
      text.appendChild(el("span", "fw-find-kind", KINDS[f.kind] || f.kind));
      text.appendChild(el("span", "fw-find-meta", f.name + " · made " + f.shared.slice(0, 10)));
      var link = el("a", "btn btn--sm", "Download");
      link.href = f.link;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      item.appendChild(text);
      item.appendChild(link);
      list.appendChild(item);
    });
    result.appendChild(list);
    result.appendChild(el("p", "fw-find-note", "The download opens on MEGA. These files are made for your device " +
      "only: they do not work on another PPUC/DMD."));
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (button.disabled) return;
    if (!valid(input.value)) {
      say("That is not a device ID: type the 16 characters of the Product ID, such as AA01-1A2B-3C4D-5E6F, " +
        "or the number of an early device.", true);
      input.focus();
      return;
    }
    button.disabled = true;
    button.textContent = "Looking…";
    result.textContent = "";
    fetch(API + "/firmware/find", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: input.value }),
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, data: data }; });
      })
      .then(function (r) {
        if (r.ok && r.data.files && r.data.files.length) show(r.data.files);
        else say(r.data.error || "Something went wrong. Please try again later.", true);
        if (r.data.wait) pause(r.data.wait);
        else { button.disabled = false; button.textContent = LABEL; }
      })
      .catch(function () {
        say("The look-up could not be reached. Check your connection and try again.", true);
        button.disabled = false;
        button.textContent = LABEL;
      });
  });
})();
