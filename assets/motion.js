/* ==========================================================================
   motion.js — plays the animated figures (same file in both courses)

   The figures are plain SVG with CSS animations (course.css, VISUAL MOTION).
   This script adds two things:

   1. Arrows that are drawn properly. While a line draws itself, its arrowhead
      rides on the tip of the line and turns with it. Without this the head
      would sit at the end of the line before the line gets there.
   2. A small player: play or pause, one step back, one step forward, a dot
      for each step, and the speed. Steps come from the figure's own timing:
      parts that start close together belong to one step.

   Nothing here is needed to see a figure: with no script, in print and with
   reduced motion, every figure shows its finished state.
   ========================================================================== */

(function () {
  "use strict";

  var SVG = "http://www.w3.org/2000/svg";
  var OURS = /^(v-|seq-|draw-line$|bar-grow$)/;
  var STEP_GAPS = [300, 190, 110, 60]; // ms between starts that makes a new step; the first that gives 3 steps
  var MAX_STEPS = 12;
  var STEP_TIME = 550;                // ms a step should last at least, so a fast cascade is slowed down
  var SPEEDS = [1, 0.5, 2];
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var canPlay = "getAnimations" in Element.prototype;

  /* ----------------------------------------------------- riding arrowheads */

  function makeHead(path) {
    var ref = /#([^)"']+)/.exec(path.getAttribute("marker-end") || "");
    var marker = ref && document.getElementById(ref[1]);
    var shape = marker && marker.querySelector("path, polygon");
    if (!shape || !path.getTotalLength) return null;
    var k = marker.getAttribute("markerUnits") === "userSpaceOnUse"
      ? 1 : parseFloat(getComputedStyle(path).strokeWidth) || 1;
    var g = document.createElementNS(SVG, "g");
    g.setAttribute("class", "v-head");
    g.setAttribute("aria-hidden", "true");
    var copy = shape.cloneNode(true);
    copy.setAttribute("transform", "scale(" + k + ") translate(" +
      -(+marker.getAttribute("refX") || 0) + " " + -(+marker.getAttribute("refY") || 0) + ")");
    g.appendChild(copy);
    path.parentNode.insertBefore(g, path.nextSibling);
    path.style.markerEnd = "none";
    return { path: path, g: g, len: path.getTotalLength() };
  }

  function placeHead(h) {
    var left = parseFloat(getComputedStyle(h.path).strokeDashoffset);
    var done = Math.max(0, Math.min(1, 1 - (isNaN(left) ? 0 : left)));
    if (done < 0.004) { h.g.style.display = "none"; return; }
    h.g.style.display = "";
    var at = h.len * done;
    var p = h.path.getPointAtLength(at);
    var q = h.path.getPointAtLength(Math.max(0, at - Math.max(0.5, h.len * 0.01)));
    var turn = Math.atan2(p.y - q.y, p.x - q.x) * 180 / Math.PI;
    var size = Math.min(1, 0.3 + done * 4);          // grows as the line leaves its start
    h.g.setAttribute("transform", "translate(" + p.x + " " + p.y + ") rotate(" + turn + ") scale(" + size + ")");
  }

  function dropHead(h) {
    if (h.g.parentNode) h.g.parentNode.removeChild(h.g);
    h.path.style.markerEnd = "";
  }

  /* ---------------------------------------------------------------- player */

  function button(cls, label, text) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "mp-btn " + cls;
    b.setAttribute("aria-label", label);
    b.title = label;
    b.innerHTML = '<span aria-hidden="true">' + text + "</span>";
    return b;
  }

  var ICON = {
    play: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M4 2.5 L13.5 8 L4 13.5 z"/></svg>',
    pause: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M4 2.5h3v11H4z M9 2.5h3v11H9z"/></svg>',
    again: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M8 2.2a5.8 5.8 0 1 0 5.7 6.9h-1.9A4 4 0 1 1 8 4c1 0 2 .4 2.7 1.1L8.8 7H14V1.8l-1.9 1.9A5.8 5.8 0 0 0 8 2.2z"/></svg>',
    back: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M12.5 2.5 L5.5 8 L12.5 13.5 z M3 2.5h2v11H3z"/></svg>',
    fwd: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M3.5 2.5 L10.5 8 L3.5 13.5 z M11 2.5h2v11h-2z"/></svg>'
  };

  function createPlayer() {
    var steps = [], anims = [], heads = [], armed = [];
    var at = 0, state = "done", speed = 0, base = 1, frame = 0, single = false;

    var bar = document.createElement("div");
    bar.className = "mp";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Figure animation");
    bar.hidden = true;
    var bBack = button("mp-back", "One step back", ICON.back);
    var bPlay = button("mp-play", "Pause the animation", ICON.pause);
    var bFwd = button("mp-fwd", "One step forward", ICON.fwd);
    var dots = document.createElement("span");
    dots.className = "mp-dots";
    var bSpeed = button("mp-speed", "Speed: normal", "1×");
    var said = document.createElement("span");
    said.className = "mp-count";
    [bBack, bPlay, bFwd, dots, said, bSpeed].forEach(function (x) { bar.appendChild(x); });

    function time(a) { return a.effect.getComputedTiming(); }

    function group(timed, gap) {
      var out = [], last = -1e9;
      timed.forEach(function (x) {
        if (x.start - last > gap) out.push({ start: x.start, items: [] });
        out[out.length - 1].items.push(x);
        last = x.start;
      });
      return out;
    }

    function pairUp(list) {
      var out = [];
      list.forEach(function (s, i) {
        if (i % 2) out[out.length - 1].items = out[out.length - 1].items.concat(s.items);
        else out.push({ start: s.start, items: s.items });
      });
      return out;
    }

    function collect(root) {
      anims = root.getAnimations({ subtree: true }).filter(function (a) {
        return a.effect && a.effect.target && OURS.test(a.animationName || "");
      });
      var timed = anims.filter(function (a) { return !a.effect.target.closest(".title-art"); })
        .map(function (a) { var t = time(a); return { a: a, start: t.delay, end: t.endTime }; })
        .sort(function (x, y) { return x.start - y.start; });
      steps = [];
      for (var g = 0; g < STEP_GAPS.length && steps.length < 3; g++) steps = group(timed, STEP_GAPS[g]);
      while (steps.length > MAX_STEPS) steps = pairUp(steps);
      var span = timed.length ? timed[timed.length - 1].start - timed[0].start : 0;
      base = steps.length > 1 ? Math.max(0.4, Math.min(1, span / (STEP_TIME * (steps.length - 1)))) : 1;
    }

    function rest(s) { s.items.forEach(function (x) { x.a.pause(); x.a.currentTime = 0; }); }
    function finishStep(s) { s.items.forEach(function (x) { x.a.finish(); }); }
    function setRate(a) { a.playbackRate = SPEEDS[speed] * base; }

    // Play everything from step k on; the steps before it are complete.
    function playFrom(k) {
      single = false;
      at = k;
      armed = [];
      var t = steps[k].start;
      steps.forEach(function (s, i) {
        if (i < k) { finishStep(s); return; }
        s.items.forEach(function (x) {
          x.a.currentTime = Math.max(0, t - 60);
          setRate(x.a);
          x.a.play();
          armed.push(x);
        });
      });
      run("playing");
    }

    // Play step k alone and stop there.
    function playStep(k) {
      single = true;
      at = k;
      armed = [];
      steps.forEach(function (s, i) {
        if (i < k) finishStep(s);
        else if (i > k) rest(s);
        else s.items.forEach(function (x) {
          x.a.currentTime = s.start;
          setRate(x.a);
          x.a.play();
          armed.push(x);
        });
      });
      run("playing");
    }

    // Show the figure as it is after step k, without moving; k = -1 is empty.
    function showAfter(k) {
      single = true;
      at = k;                               // -1: before the first step
      armed = [];
      steps.forEach(function (s, i) { if (i <= k) finishStep(s); else rest(s); });
      run(k >= steps.length - 1 ? "done" : "waiting");
    }

    function going(x) { return x.a.playState === "running" || x.a.playState === "paused"; }

    function run(next) {
      state = next;
      cancelAnimationFrame(frame);
      tick();
    }

    function tick() {
      heads.forEach(placeHead);
      if (state === "playing") {
        var live = armed.filter(going);
        if (!live.length) {
          state = at >= steps.length - 1 || !single ? "done" : "waiting";
          if (state === "done") at = steps.length - 1;
        } else if (!single) {
          var t = live[live.length - 1].a.currentTime;
          for (var i = at; i < steps.length; i++) if (steps[i].start <= t) at = i;
        }
      }
      draw();
      if (state === "done") { clearHeads(); return; }
      if (state === "playing" || (!steps.length && heads.length)) {
        if (!steps.length && !anims.some(function (a) { return a.playState === "running"; })) { clearHeads(); return; }
        frame = requestAnimationFrame(tick);
      }
    }

    function clearHeads() { heads.forEach(dropHead); heads = []; }

    function needHeads() {
      if (heads.length) return;
      anims.forEach(function (a) {
        var el = a.effect.target;
        if ((a.animationName === "v-draw" || a.animationName === "draw-line") && el.getAttribute("marker-end")) {
          var h = makeHead(el);
          if (h) heads.push(h);
        }
      });
    }

    var drawn = "";
    function draw() {
      var key = state + at + steps.length + speed;
      if (key === drawn) return;
      drawn = key;
      bPlay.firstChild.innerHTML = state === "playing" ? ICON.pause : state === "done" ? ICON.again : ICON.play;
      var label = state === "playing" ? "Pause the animation" : state === "done" ? "Play the animation again" : "Play the animation";
      bPlay.setAttribute("aria-label", label);
      bPlay.title = label;
      bBack.disabled = at < 0;
      bFwd.disabled = state === "done";
      Array.prototype.forEach.call(dots.children, function (d, i) {
        d.className = "mp-dot" + (i < at || state === "done" ? " is-past" : i === at ? " is-now" : "");
        if (i === at) d.setAttribute("aria-current", "step"); else d.removeAttribute("aria-current");
      });
      said.textContent = (at + 1) + "/" + steps.length;
    }

    /* what the buttons and keys do */
    function toggle() {
      if (!steps.length) return;
      if (state === "playing") {
        armed.forEach(function (x) { if (x.a.playState === "running") x.a.pause(); });
        state = "paused";
        cancelAnimationFrame(frame);
        draw();
      } else if (state === "paused") {
        armed.forEach(function (x) { if (x.a.playState === "paused") x.a.play(); });
        run("playing");
      } else {
        needHeads();
        playFrom(state === "done" ? 0 : Math.min(at + 1, steps.length - 1));
      }
    }

    function forward() {
      if (!steps.length || state === "done") return;
      needHeads();
      if (at + 1 < steps.length) playStep(at + 1);
      else showAfter(at);
    }

    function back() {
      if (!steps.length) return;
      needHeads();
      if (at >= 0) showAfter(at - 1);
    }

    function changeSpeed() {
      speed = (speed + 1) % SPEEDS.length;
      anims.forEach(function (a) { if (a.playState !== "finished") setRate(a); });
      bSpeed.firstChild.textContent = SPEEDS[speed] === 0.5 ? "½×" : SPEEDS[speed] + "×";
      var word = SPEEDS[speed] === 1 ? "normal" : SPEEDS[speed] === 0.5 ? "half" : "double";
      bSpeed.setAttribute("aria-label", "Speed: " + word);
      bSpeed.title = "Speed: " + word;
      drawn = "";
      draw();
    }

    bPlay.addEventListener("click", toggle);
    bFwd.addEventListener("click", forward);
    bBack.addEventListener("click", back);
    bSpeed.addEventListener("click", changeSpeed);

    // Call this just after the CSS animations of `root` have started.
    function start(root) {
      stop();
      if (!canPlay || reduced.matches) { bar.hidden = true; return; }
      collect(root);
      needHeads();
      dots.textContent = "";
      steps.forEach(function (s, i) {
        var d = document.createElement("button");
        d.type = "button";
        d.className = "mp-dot";
        d.setAttribute("aria-label", "Play step " + (i + 1) + " of " + steps.length);
        d.addEventListener("click", function () { needHeads(); playStep(i); });
        dots.appendChild(d);
      });
      bar.hidden = steps.length < 2;
      armed = [];
      steps.forEach(function (s) { armed = armed.concat(s.items); });
      anims.forEach(setRate);
      at = 0;
      single = false;
      drawn = "";
      run(steps.length ? "playing" : heads.length ? "title" : "done");
    }

    // Leave the figure finished, with nothing of ours in the page.
    function stop() {
      cancelAnimationFrame(frame);
      anims.forEach(function (a) { try { a.finish(); } catch (e) { /* already gone */ } });
      clearHeads();
      anims = []; steps = []; armed = [];
      state = "done";
    }

    window.addEventListener("beforeprint", function () { if (steps.length) showAfter(steps.length - 1); else stop(); });

    return { bar: bar, start: start, stop: stop, toggle: toggle, forward: forward, back: back };
  }

  window.FigureMotion = { createPlayer: createPlayer };
})();
