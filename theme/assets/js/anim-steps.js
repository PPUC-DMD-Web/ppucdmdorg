/*
 * Step buttons for the animations in the guides: <div class="display-box display-box--anim"><img src="….svg">.
 * The SVG is fetched and put in the page inside a shadow root: its CSS animations can then be paused and
 * moved (inside an <img> they can't), and two animations on one page keep their own class and keyframe
 * names. data-steps on the <svg> gives the second each step starts at, then the second the last one ends at.
 * Under the animation: play/pause, a button per step and a thin bar for where the loop is. A step button
 * plays that step and holds on its last frame; play goes on with the loop. With reduced motion the
 * animation starts on the last frame of step 1 and a step button jumps straight to its last frame.
 * Without JavaScript, or when the SVG can't be fetched, the <img> just loops as before.
 */
(function () {
  "use strict";

  if (!window.fetch || !window.DOMParser || !Element.prototype.attachShadow || !Element.prototype.getAnimations) return;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var NS = "http://www.w3.org/2000/svg";
  var ICON_PAUSE = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="1.5" width="3" height="9" rx="0.6"/><rect x="7" y="1.5" width="3" height="9" rx="0.6"/></svg>';
  var ICON_PLAY = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.5v9l7.5-4.5z"/></svg>';

  function el(tag, cls, attrs) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    for (var k in attrs || {}) e.setAttribute(k, attrs[k]);
    return e;
  }

  function setup(img) {
    fetch(img.src).then(function (r) {
      return r.ok ? r.text() : Promise.reject(r.status);
    }).then(function (text) {
      var svg = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
      if (svg.namespaceURI !== NS || svg.localName !== "svg") return;
      var marks = (svg.getAttribute("data-steps") || "").trim().split(/\s+/).map(Number);
      if (marks.length < 2 || marks.some(isNaN)) return;
      build(img, document.importNode(svg, true), marks);
    }).catch(function () { /* keep the looping <img> */ });
  }

  function build(img, svg, marks) {
    var stage = el("div", "anim-stage");
    var root = stage.attachShadow({ mode: "open" });
    var base = document.createElement("style");
    base.textContent = ":host { display: block; } svg { display: block; width: 100%; height: auto; }";
    svg.setAttribute("aria-label", img.alt || svg.getAttribute("aria-label") || "");
    root.appendChild(base);
    root.appendChild(svg);
    img.parentNode.replaceChild(stage, img);

    // The SVG's own reduced-motion rules stop all animation and show one still. Here the visitor chooses
    // what moves (below), so those rules go.
    Array.prototype.forEach.call(root.querySelectorAll("style"), function (s) {
      var rules = s.sheet && s.sheet.cssRules;
      for (var i = rules ? rules.length - 1 : -1; i >= 0; i--) {
        if (rules[i].media && /reduced-motion/.test(rules[i].media.mediaText)) s.sheet.deleteRule(i);
      }
    });

    // The animations of one loop all last as long; shorter ones (such as a pulse) are left running.
    var all = svg.getAnimations({ subtree: true });
    var loop = 0;
    all.forEach(function (a) { loop = Math.max(loop, a.effect.getTiming().duration || 0); });
    var anims = all.filter(function (a) { return a.effect.getTiming().duration === loop; });
    if (!anims.length || !loop) return;
    if (reduce) all.forEach(function (a) { if (anims.indexOf(a) < 0) a.pause(); });
    loop /= 1000;
    var steps = marks.length - 1;

    var bar = el("div", "anim-controls");
    var play = el("button", "anim-play", { type: "button" });
    var group = el("div", "anim-steps", { role: "group", "aria-label": "Steps" });
    var track = el("span", "anim-bar", { "aria-hidden": "true" });
    var fill = el("span", "anim-fill");
    track.appendChild(fill);
    var buttons = [];
    for (var i = 0; i < steps; i++) {
      var b = el("button", "anim-step", { type: "button", "aria-label": "Show step " + (i + 1) });
      b.textContent = i + 1;
      b.addEventListener("click", goStep.bind(null, i));
      buttons.push(b);
      group.appendChild(b);
      if (i > 0) {
        var mark = el("span", "anim-tick");
        mark.style.left = (marks[i] / loop * 100) + "%";
        track.appendChild(mark);
      }
    }
    bar.appendChild(play);
    bar.appendChild(group);
    bar.appendChild(track);
    stage.parentNode.insertBefore(bar, stage.nextSibling);

    var running = false;  // the loop plays on
    var stopAt = null;    // a step plays and holds at this second
    var picked = null;    // the step chosen with its button, marked while it plays and holds
    var ticking = false;

    function time() { return (anims[0].currentTime / 1000) % loop; }
    function seek(t) { anims.forEach(function (a) { a.currentTime = t * 1000; }); }
    function pause() { anims.forEach(function (a) { a.pause(); }); }
    function resume() { anims.forEach(function (a) { a.play(); }); }

    function show() {
      var t = time();
      var at = picked;
      if (at === null) {
        at = steps - 1;
        for (var j = 0; j < steps; j++) if (t < marks[j + 1]) { at = j; break; }
      }
      buttons.forEach(function (b, j) {
        if (j === at) b.setAttribute("aria-current", "step");
        else b.removeAttribute("aria-current");
      });
      fill.style.transform = "scaleX(" + (t / loop) + ")";
      // pause whenever something moves: the loop, or a step on its way to its last frame
      var moving = running || stopAt !== null;
      var label = moving ? "Pause" : "Play";
      if (play.getAttribute("aria-label") !== label) {
        play.setAttribute("aria-label", label);
        play.innerHTML = moving ? ICON_PAUSE : ICON_PLAY;
      }
    }

    function frame() {
      if (stopAt !== null && anims[0].currentTime / 1000 >= stopAt) {
        seek(stopAt);
        pause();
        stopAt = null;
      }
      show();
      if (running || stopAt !== null) requestAnimationFrame(frame);
      else ticking = false;
    }
    function tick() {
      show();
      if (!ticking) { ticking = true; requestAnimationFrame(frame); }
    }

    function goStep(j) {
      running = false;
      picked = j;
      if (reduce) {
        stopAt = null;
        seek(marks[j + 1]);
        pause();
      } else {
        stopAt = marks[j + 1];
        seek(marks[j]);
        resume();
      }
      tick();
    }

    play.addEventListener("click", function () {
      var moving = running || stopAt !== null;
      stopAt = null;
      if (moving) {
        running = false;
        pause();
      } else {
        running = true;
        picked = null;
        resume();
      }
      tick();
    });

    if (reduce) goStep(0);
    else { running = true; tick(); }
  }

  Array.prototype.forEach.call(document.querySelectorAll(".display-box--anim img[src$='.svg']"), setup);
})();
