/* Shared engine. Canvas drawings that only move when the reader asks, in the colours of the page. */
var FX = (function () {
  'use strict';
  var SANS = 'system-ui, -apple-system, "Segoe UI", roboto, sans-serif';
  var MONO = 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
  var C = {}, figs = [], byId = {}, FXO = { calm: false };

  /* ---------- the page's own colours, read again whenever they change ---------- */
  function six(s) { s = s.trim(); return s.length === 4 ? '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3] : s; }
  function theme() {
    var st = getComputedStyle(document.querySelector('.fig'));
    ['paper', 'ink', 'mute', 'rest', 'green', 'pen', 'on-pen'].forEach(function (k) { C[k.replace('-p', 'P')] = six(st.getPropertyValue('--' + k)); });
  }
  theme();
  function listen(q, fn) { var m = matchMedia(q); if (m.addEventListener) m.addEventListener('change', fn); return m; }
  listen('(prefers-color-scheme: dark)', function () { theme(); figs.forEach(function (f) { if (f.o.theme) f.o.theme(f); f.pk = f.lk = f.ck = null; f.draw(); }); });
  var calm = listen('(prefers-reduced-motion: reduce)', function (e) { FXO.calm = e.matches; }); FXO.calm = calm.matches;
  /* The number of pixels to a point changes with zoom, or on another screen. */
  (function dense() {
    var m = matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
    if (m.addEventListener) m.addEventListener('change', function () { figs.forEach(function (f) { f.resize(); }); dense(); }, { once: true });
  })();

  /* ---------- numbers ---------- */
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); }
  function ramp(t, a, b) { return ease((t - a) / (b - a)); }
  function kf(t, k) {
    if (t <= k[0][0]) return k[0][1];
    for (var i = 1; i < k.length; i++) if (t <= k[i][0]) return lerp(k[i - 1][1], k[i][1], ramp(t, k[i - 1][0], k[i][0]));
    return k[k.length - 1][1];
  }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function rgba(h, a) { return 'rgba(' + rgb(h).join(',') + ',' + a + ')'; }
  function mix(a, b, t) { var p = rgb(a), q = rgb(b); return '#' + p.map(function (v, i) { return ('0' + Math.round(lerp(v, q[i], t)).toString(16)).slice(-2); }).join(''); }
  function num(x, d) {
    d = d === undefined ? 0 : d;
    var s = Math.abs(x).toFixed(d);
    if (d && +s === Math.round(+s) && d < 2) s = String(Math.round(+s));
    return (x < 0 && +s !== 0 ? '\u2212' : '') + s;
  }
  function pct(p) {
    var v = p * 100;
    return (v > 99.9 && v < 99.9995 ? v.toFixed(3) : v < 0.01 && v > 0 ? '<0.01' : v.toFixed(2)) + '%';
  }
  function softmax(z) {
    var m = Math.max.apply(null, z), e = z.map(function (v) { return Math.exp(v - m); });
    var s = e.reduce(function (a, b) { return a + b; }, 0);
    return e.map(function (v) { return v / s; });
  }

  /* ---------- figures ---------- */
  function figure(id, o) {
    var el = document.getElementById(id), dirty = true;
    var f = { id: id, el: el, o: o, stage: el.querySelector('.board'), cv: el.querySelector('canvas.ink'), W: 0, H: 0, t: 0, playing: false, free: false, vis: false, S: o.state || {}, data: null, hot: null, held: null };
    Object.defineProperty(f, 'dirty', { get: function () { return dirty; }, set: function (v) { dirty = v; if (v) wake(); } });
    f.g = f.cv.getContext('2d');
    f.$ = function (s) { return el.querySelector(s); };
    f.gl0 = []; f.mo = {}; f.$$ = function (s) { return Array.prototype.slice.call(el.querySelectorAll(s)); };
    f.ok = function () { return !o.needs || !!f.data; };
    f.resize = function () {
      var r = f.stage.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 3);
      if (!r.width) return;
      f.W = r.width; f.H = r.height; f.dpr = d;
      f.ga = 0; f.cv.width = Math.round(r.width * d); f.cv.height = Math.round(r.height * d);
      if (o.resize && f.ok()) o.resize(f);
      f.snap = true; f.draw(); /* sizing a canvas empties it, so it is drawn again before the next paint */
    };
    f.draw = function () {
      dirty = false;
      if (!f.W) return;
      f.g.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
      f.g.clearRect(0, 0, f.W, f.H);
      f.g.globalAlpha = 1; f.g.setLineDash([]); f.g.lineCap = 'butt'; f.g.lineJoin = 'round';
      var kept = f.ga > 0 && f.old && !f.gi ? mix() : null; f.late = false;
      var more = f.ok() ? o.draw(f, f.g, f.S) || f.late : false; /* true while something is still on its way */
      if (kept) Object.keys(kept).forEach(function (k) { f.S[k] = kept[k]; }); f.snap = false;
      /* the last picture fades out over the new one, so jumping between steps is never a cut */
      if (f.ga > 0 && f.gi) { var g = f.g, a = ease(f.ga); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.fillStyle = 'rgba(0,0,0,' + (1 - a) + ')'; g.fillRect(0, 0, f.cv.width, f.cv.height); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.drawImage(f.gh, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
      return more;
    };
    f.seek = function (t) {
      f.t = clamp(t, 0, o.dur); f.free = false; f.mo = {}; f.gl0.forEach(function (s) { s.on = false; });
      if (f.ok()) o.at(f, f.t, f.S);
      say(f, o.caps[at(f)][1]); bar(f); f.dirty = true;
    };
    /* Changing step travels from what is on the screen to where the step begins, so there is only ever one picture.
       A figure that can't travel lets the last picture fade out instead. */
    function blendable(v) { return typeof v === 'number' || (Array.isArray(v) && typeof v[0] === 'number'); }
    function between(a, b, u, log) { return log ? Math.exp(lerp(Math.log(a), Math.log(b), u)) : typeof a === 'number' ? lerp(a, b, u) : a.map(function (v, i) { return lerp(v, b[i], u); }); }
    function mix() { var a = ease(f.ga), was = {}; Object.keys(f.old).forEach(function (k) { if (!blendable(f.old[k]) || !blendable(f.S[k])) return; was[k] = f.S[k]; f.S[k] = between(f.S[k], f.old[k], a, o.blend && o.blend[k]); }); if (o.mix && f.old.more) o.mix(f, f.S, f.old.more, a, was); return was; }
    function settle() { if (f.ga > 0 && f.old && !f.gi) mix(); f.ga = 0; f.old = null; }
    function ghost() { if (FXO.calm || !f.W || !f.ok()) return; f.mo = {}; if (o.blend) { settle(); f.old = {}; Object.keys(o.blend).forEach(function (k) { f.old[k] = f.S[k]; }); if (o.keep) f.old.more = o.keep(f, f.S); f.ga = 1; f.gi = false; f.dirty = true; return; } f.gi = true; var c = f.gh || (f.gh = document.createElement('canvas')); c.width = f.cv.width; c.height = f.cv.height; c.getContext('2d').drawImage(f.cv, 0, 0); f.ga = 1; f.dirty = true; }
    f.jump = function (i) { ghost(); f.to(i); if (o.blend && f.ga > 0) f.snap = false; };
    f.to = function (i) { f.snap = true; f.playing = false; f.seek(end(f, i)); };
    /* One step at a time, and it stops by itself. Pressing again skips to where it was going. */
    f.next = function () {
      if (f.playing) { f.jump(f.goal); return; }
      var i = at(f) + 1; if (i >= o.caps.length) return;
      if (FXO.calm) { f.to(i); return; }
      if (f.free) ghost();
      var p = o.play && o.play[i]; f.goal = i; f.stop = p ? p[1] : end(f, i); f.playing = true; f.seek(p ? p[0] : o.caps[i][0]); bar(f); wake();
    };
    f.back = function () { var i = f.playing ? f.goal : at(f); if (i > 0) f.jump(i - 1); };
    /* The reader takes hold of something, and it is theirs. */
    f.take = function () {
      if (!f.ok()) return false;
      if (!f.free) {
        if (f.gi) { f.ga = 0; f.gi = false; } else settle();
        var was = {}; Object.keys(f.S).forEach(function (k) { if (blendable(f.S[k])) was[k] = f.S[k]; });
        f.playing = false; f.free = true; if (o.take) o.take(f, f.S);
        /* only what taking hold has changed still has to travel. Everything else is already in the reader's hand. */
        if (!FXO.calm) { f.old = {}; f.gi = false; Object.keys(was).forEach(function (k) { var t = o.blend || o.soft; if (t && k in t && String(was[k]) !== String(f.S[k])) { f.old[k] = was[k]; f.ga = 1; } }); }
      }
      if (o.freeCap) say(f, o.freeCap);
      f.dirty = true; return true;
    };
    f.tell = function (s) { say(f, s); };
    /* A tap that stayed where it was, as opposed to the end of a drag. */
    f.tap = function (fn) {
      var a = null; f.cv.addEventListener('pointerdown', function (e) { a = [e.clientX, e.clientY, e.pointerType === 'touch']; });
      f.cv.addEventListener('click', function (e) { var r = f.cv.getBoundingClientRect(); if (f.ok() && a && Math.hypot(e.clientX - a[0], e.clientY - a[1]) < 6) fn({ touch: a[2], x: (e.clientX - r.left) * f.W / r.width, y: (e.clientY - r.top) * f.H / r.height }); });
    };
    /* Send some of the state somewhere, with a soft start and a soft stop. */
    f.mo = f.mo || {};
    f.go2 = function (to, T, then) { Object.keys(to).forEach(function (k) { if (FXO.calm) { f.S[k] = to[k]; return; } f.mo[k] = { a: f.S[k], b: to[k], t: 0, T: T || 0.4 }; }); if (then) then(); f.dirty = true; };
    f.move = function (dt) {
      var busy = false;
      Object.keys(f.mo).forEach(function (k) { var m = f.mo[k]; m.t += dt; busy = true; if (m.t >= m.T) { f.S[k] = m.b; delete f.mo[k]; } else f.S[k] = between(m.a, m.b, ease(m.t / m.T), o.blend && o.blend[k]); });
      f.gl0.forEach(function (s) { if (!s.on) return; busy = true; s.r += dt; s.v += (s.to - s.v) * (1 - Math.exp(-dt * Math.min(18, s.r * 130))); if (Math.abs(s.to - s.v) < s.near) { s.v = s.to; s.on = false; } s.set(s.v); });
      return busy;
    };
    /* A label keeps its place beside the thing it names. When a better place comes up it slides over, and doesn't hop. */
    f.lb = {}; f.dt = 1 / 60;
    f.near = function (key, dx, dy) { var m = f.lb[key], e = 1 - Math.exp(-f.dt * 13); if (!m || f.snap || FXO.calm) return (f.lb[key] = [dx, dy]); m[0] += (dx - m[0]) * e; m[1] += (dy - m[1]) * e; if (Math.abs(dx - m[0]) + Math.abs(dy - m[1]) > 0.6) f.late = true; return m; };
    f.fade = function (key, to) { var v = f.lb[key]; to = +to; if (v == null || f.snap || FXO.calm) return (f.lb[key] = to); v += clamp(to - v, -f.dt * 7, f.dt * 7); if (v !== to) f.late = true; return (f.lb[key] = v); };
    /* When it has to change sides it fades out on one and in on the other. */
    f.side = function (key, want) { var m = f.lb[key]; if (!m || f.snap || FXO.calm) return (f.lb[key] = { v: want, a: 1, now: true }); m.now = false; if (m.v !== want) { m.a -= f.dt * 9; if (m.a <= 0) { m.a = 0; m.v = want; m.now = true; } f.late = true; } else if (m.a < 1) { m.a = Math.min(1, m.a + f.dt * 7); f.late = true; } return m; };
    f.press = function (s, fn) { f.$$(s).forEach(function (b, i) { b.addEventListener('click', function () { if (f.take()) { fn(b, i); f.dirty = true; } }); }); };
    /* A native slider. It already works with a finger, a mouse, and the arrow keys. */
    f.slide = function (s, set, words, cut) {
      var r = f.$(s), me = { set: set, on: false, v: null }; f.gl0.push(me);
      /* pressing far along the track glides there too */
      r.addEventListener('input', function () { if (!f.take()) return; f.dirty = true; var to = +r.value; if (cut || FXO.calm || me.now == null) { set(to); return; } Object.keys(f.mo).forEach(function (k) { if (k !== 'yaw' && k !== 'pitch') delete f.mo[k]; }); if (!me.on) { me.v = me.now; me.r = Math.abs(to - me.now) < (r.max - r.min) * 0.04 ? 1 : 0; } me.to = to; me.near = (r.max - r.min) * 0.002; me.on = true; });
      return function (v) { me.now = v; if (me.on) v = me.to; else if (document.activeElement !== r || Math.abs(+r.value - v) > (+r.step || 0) * 0.6) r.value = v; r.style.setProperty('--p', clamp((v - r.min) / (r.max - r.min) * 100, 0, 100) + '%'); if (words && !me.on) r.setAttribute('aria-valuetext', words(v)); };
    };
    f.give = function (d) { f.data = d; if (o.got) o.got(f, d); o.at(f, f.t, f.S); f.resize(); f.seek(f.t); };
    f.cap = f.$('.cap'); f.range = f.$('.steps input');
    var b = f.$$('.steps button'); f.bb = b[0]; f.nb = b[1];
    f.bb.onclick = f.back; f.nb.onclick = f.next; b[2].onclick = function () { f.jump(0); if (o.reset) o.reset(f, f.S); };
    var marks = o.caps.map(function (c, i) { return end(f, i) / o.dur; });
    f.range.style.backgroundImage = marks.map(function () { return 'linear-gradient(var(--rest), var(--rest))'; }).concat('linear-gradient(var(--rest), var(--rest))').join();
    f.range.style.backgroundSize = marks.map(function () { return '1px 9px'; }).concat('100% 1px').join(); f.range.style.backgroundRepeat = 'no-repeat';
    f.range.style.backgroundPosition = marks.map(function (m) { return 'calc(9px + (100% - 18px) * ' + m.toFixed(4) + ') 50%'; }).concat('0 50%').join();
    f.range.max = o.dur; f.range.oninput = function () { if (f.free) ghost(); f.playing = false; f.seek(+f.range.value); };
    figs.push(f); byId[id] = f;
    if (o.init) o.init(f, f.S);
    f.to(0);
    new ResizeObserver(f.resize).observe(f.stage);
    new IntersectionObserver(function (es) { f.vis = es[es.length - 1].isIntersecting; if (f.vis) wake(); }).observe(f.stage);
    f.resize();
    return f;
  }
  function at(f) { var k = 0; f.o.caps.forEach(function (c, i) { if (f.t >= c[0]) k = i; }); return k; }
  function end(f, i) { var c = f.o.caps; return i + 1 < c.length ? c[i + 1][0] - 0.02 : f.o.dur; }
  function say(f, s) { if (f.said !== s) { f.said = s; f.cap.innerHTML = s; } }
  function bar(f) {
    var i = at(f), n = f.o.caps.length;
    f.bb.setAttribute('aria-disabled', i === 0); f.nb.setAttribute('aria-disabled', i === n - 1 && !f.playing);
    f.range.value = f.t; f.range.style.setProperty('--p', f.t / f.o.dur * 100 + '%');
    f.range.setAttribute('aria-valuetext', 'Step ' + (i + 1) + ' of ' + n);
  }

  /* ---------- time. It only runs while something on the screen is moving ---------- */
  var running = false, last = 0;
  function wake() { if (!running) { running = true; last = 0; requestAnimationFrame(loop); } }
  function loop(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60, busy = false; last = now;
    figs.forEach(function (f) {
      if (!f.vis) return;
      if (f.playing) {
        /* it stops as soon as the picture does, so the next press always does something */
        if (f.t + dt < f.stop) { f.seek(f.t + dt); busy = true; } else { f.seek(end(f, f.goal)); f.playing = false; bar(f); }
      }
      f.dt = dt; if (f.free && f.ok() && f.move(dt)) f.dirty = busy = true;
      if (f.free && f.o.tick && f.ok()) { var r = f.o.tick(f, FXO.calm ? 10 : dt, f.S); if (r) busy = true; if (r === true) f.dirty = true; }
      if (f.ga > 0) { f.ga -= dt / 0.32; f.dirty = busy = true; }
      if (f.dirty && f.draw() === true) { f.dirty = true; busy = true; }
    });
    if (busy) requestAnimationFrame(loop); else running = false;
  }

  /* ---------- things that can be held ---------- */
  function drag(f, h) {
    var on = null, el = f.cv;
    function pos(e) { var r = el.getBoundingClientRect(); return { x: (e.clientX - r.left) * f.W / r.width, y: (e.clientY - r.top) * f.H / r.height, touch: e.pointerType === 'touch' }; }
    function hot(k) { var a = JSON.stringify(k || null); if (a !== f.hk) { f.hk = a; f.hot = k || null; f.dirty = true; } }
    function grab(e, k, p) { try { el.setPointerCapture(e.pointerId); } catch (x) { /* a made-up event has nothing to capture */ } f.take(); if (!k.keep) f.mo = {}; f.gl0.forEach(function (s) { s.on = false; }); f.held = k; if (h.start) h.start(k, p); el.style.cursor = 'grabbing'; f.dirty = true; }
    el.addEventListener('pointerdown', function (e) {
      if (!f.ok() || e.button || on) return; /* a second finger can't take over from the first */
      var p = pos(e), k = h.hit(p);
      if (!k) return;
      on = { k: k, x: p.x, y: p.y, x0: p.x, id: e.pointerId };
      /* A finger may only be scrolling past. It has to move sideways first. */
      if (p.touch && (k.spin || k.pan || k.soft)) { on.wait = true; return; }
      grab(e, k, p); e.preventDefault();
    });
    el.addEventListener('pointermove', function (e) {
      if (!f.ok() || (on && on.id !== e.pointerId)) return;
      var p = pos(e);
      if (on && on.wait) { if (Math.abs(p.x - on.x0) < 8) return; on.wait = false; on.x = p.x; on.y = p.y; grab(e, on.k, p); return; }
      if (on) { h.move(on.k, p, p.x - on.x, p.y - on.y); on.x = p.x; on.y = p.y; f.dirty = true; }
      else if (!p.touch) { var k = h.hit(p); el.style.cursor = k ? (h.cursor ? h.cursor(k) : 'grab') : ''; hot(k); }
    });
    el.addEventListener('pointerleave', function () { if (!on) hot(null); });
    /* A finger on a ring moves the ring. Anywhere else, up and down is still the page's. */
    el.addEventListener('touchstart', function (e) { if (on && !on.wait) e.preventDefault(); }, { passive: false });
    function up(e) { if (on && on.id === e.pointerId) { if (h.end && !on.wait) h.end(on.k); on = null; f.held = null; el.style.cursor = ''; f.dirty = true; } }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    if (h.keys) el.addEventListener('keydown', function (e) {
      var d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (d && !(h.sideways && !d[0]) && f.take()) { h.keys(d[0], d[1]); f.dirty = true; e.preventDefault(); }
    });
  }

  /* ---------- a flat camera. h = [time, spend, longer], and spend points up ---------- */
  function Cam() { this.yaw = 0; this.pitch = 0.4; this.s = 60; this.cx = 0; this.cy = 0; }
  Cam.prototype.set = function () {
    var a = Math.sin(this.yaw), b = Math.cos(this.yaw), p = Math.sin(this.pitch), q = Math.cos(this.pitch);
    this.r = [b, 0, a]; this.u = [-p * a, q, p * b]; this.v = [a * q, p, -b * q];
    return this;
  };
  Cam.prototype.p = function (h) {
    var r = this.r, u = this.u, v = this.v;
    return [this.cx + this.s * (r[0] * h[0] + r[2] * h[2]), this.cy - this.s * (u[0] * h[0] + u[1] * h[1] + u[2] * h[2]), v[0] * h[0] + v[1] * h[1] + v[2] * h[2]];
  };

  /* ---------- drawing ---------- */
  function line(g, a, b, col, w, dash) {
    g.strokeStyle = col; g.lineWidth = w || 1; if (dash) g.setLineDash(dash);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); if (dash) g.setLineDash([]);
  }
  function arrow(g, a, b, col, w) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 2) { dot(g, a, w, col); return; }
    var hl = Math.min(w * 2 + 6, L * 0.7), ux = dx / L, uy = dy / L, hw = hl * 0.46;
    line(g, a, [b[0] - ux * hl * 0.8, b[1] - uy * hl * 0.8], col, w);
    g.fillStyle = col; g.beginPath(); g.moveTo(b[0], b[1]);
    g.lineTo(b[0] - ux * hl - uy * hw, b[1] - uy * hl + ux * hw); g.lineTo(b[0] - ux * hl + uy * hw, b[1] - uy * hl - ux * hw); g.closePath(); g.fill();
  }
  function dot(g, p, r, col, stroke, sw, dash) {
    g.beginPath(); g.arc(p[0], p[1], Math.max(0, r), 0, 6.2832);
    if (col) { g.fillStyle = col; g.fill(); }
    if (stroke) { if (dash) g.setLineDash(dash); g.strokeStyle = stroke; g.lineWidth = sw || 1; g.stroke(); if (dash) g.setLineDash([]); }
  }
  /* A sphere drawn the way the cover is, with lines that swell. Rings run around `axis`, and
     how thick a line is does the work a shadow would. Everything stays one flat color. */
  var RING = 96, COS = [], SIN = []; for (var ri = 0; ri <= RING; ri++) { COS.push(Math.cos(ri / RING * 6.283185)); SIN.push(Math.sin(ri / RING * 6.283185)); }
  function lum(c) { var a = rgb(c); return 0.3 * a[0] + 0.59 * a[1] + 0.11 * a[2]; }
  function ball(g, cam, o) {
    var R = o.r, x0 = o.at[0], y0 = o.at[1], n = o.n || 13, a = o.axis, L = Math.hypot(a[0], a[1], a[2]) || 1, i, k;
    if (o.fill) { g.globalAlpha = o.fillAlpha == null ? 1 : o.fillAlpha; dot(g, o.at, R, o.fill); g.globalAlpha = 1; }
    if (o.edge) dot(g, o.at, R, null, o.edge, o.edgeWidth || 1);
    if (!(o.weight > 0.01)) return;
    a = [a[0] / L, a[1] / L, a[2] / L];
    var t = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = [a[1] * t[2] - a[2] * t[1], a[2] * t[0] - a[0] * t[2], a[0] * t[1] - a[1] * t[0]], m = Math.hypot(u[0], u[1], u[2]); u = [u[0] / m, u[1] / m, u[2] / m];
    var w = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]];
    function see(v) { return [cam.r[0] * v[0] + cam.r[2] * v[2], cam.u[0] * v[0] + cam.u[1] * v[1] + cam.u[2] * v[2], cam.v[0] * v[0] + cam.v[1] * v[1] + cam.v[2] * v[2]]; }
    var A = see(a), U = see(u), V = see(w), lit = o.lit, gap = Math.PI / n, box = o.word;
    g.fillStyle = o.line; g.beginPath();
    for (i = 0; i < n; i++) {
      var th = (i + 0.5) * gap, c = Math.cos(th), s = Math.sin(th), runA = [], runB = [];
      for (k = 0; k <= RING; k++) {
        var X = A[0] * c + (U[0] * COS[k] + V[0] * SIN[k]) * s, Y = A[1] * c + (U[1] * COS[k] + V[1] * SIN[k]) * s, Z = A[2] * c + (U[2] * COS[k] + V[2] * SIN[k]) * s;
        if (Z > 0) {
          var sh = 0.5 + 0.5 * (-0.5 * X + 0.6 * Y + 0.62 * Z); if (!lit) sh = 1 - sh;
          var h = gap * 0.5 * o.weight * (0.05 + 0.8 * sh * sh);
          if (box) { var q = clamp((Math.hypot(X * R / (box / 2 + 16), Y * R / 21) - 0.8) / 1.1, 0, 1); h *= q * q * (3 - 2 * q); }
          /* the edge of the line, a little way toward the pole and a little way from it */
          var dx = -A[0] * s + (U[0] * COS[k] + V[0] * SIN[k]) * c, dy = -A[1] * s + (U[1] * COS[k] + V[1] * SIN[k]) * c;
          runA.push(x0 + (X + dx * h) * R, y0 - (Y + dy * h) * R); runB.push(x0 + (X - dx * h) * R, y0 - (Y - dy * h) * R);
        }
        if ((Z <= 0 || k === RING) && runA.length) {
          if (runA.length > 2) { g.moveTo(runA[0], runA[1]); for (var j = 2; j < runA.length; j += 2) g.lineTo(runA[j], runA[j + 1]); for (j = runB.length - 2; j >= 0; j -= 2) g.lineTo(runB[j], runB[j + 1]); g.closePath(); }
          runA = []; runB = [];
        }
      }
    }
    g.save(); g.fill(); g.restore();
  }
  function font(size, weight, mono) { return (weight || 400) + ' ' + (size || 15) + 'px ' + (mono ? MONO : SANS); }
  function text(g, s, x, y, o) {
    o = o || {};
    g.font = (o.italic ? 'italic ' : '') + font(o.size, o.weight, o.mono);
    g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
    if (o.in) { /* a name is never cut by the edge of its drawing */
      var w = g.measureText(s).width + 4, l = g.textAlign === 'left' ? x : g.textAlign === 'right' ? x - w : x - w / 2, h = (o.size || 15) * 0.62;
      x += clamp(l, 2, Math.max(2, o.in.W - w - 2)) - l; y = clamp(y, h, o.in.H - h);
    }
    if (o.halo !== 0) { g.strokeStyle = C.paper; g.lineWidth = o.halo || 5; g.strokeText(s, x, y); }
    g.fillStyle = o.col || C.ink; g.fillText(s, x, y);
  }
  /* The highlighter, for the one thing that was chosen. */
  function pen(g, s, x, y, o) {
    o = o || {}; g.font = font(o.size || 17, o.weight || 400); var w = g.measureText(s).width + 10, a = o.align || 'center', l = a === 'left' ? x : a === 'right' ? x - w : x - w / 2; if (o.in) l = clamp(l, 0, o.in.W - w);
    g.fillStyle = C.pen; g.fillRect(l, y - 13, w, 26); text(g, s, l + w / 2, y + 0.5, { size: o.size || 17, weight: o.weight, col: C.onPen, halo: 0 });
  }
  /* The ring that means it can be held. */
  function ring(g, p, on, r) { dot(g, p, r || 8, on ? C.pen : C.paper, C.green, 2); }
  /* Three words without three colours. A green fill, solid ink, and an outline. */
  function look(i) { return [{ fill: C.pen, edge: C.green, on: C.onPen, line: C.green, dash: null }, { fill: C.ink, edge: C.ink, on: C.paper, line: C.ink, dash: null }, { fill: C.paper, edge: C.ink, on: C.ink, line: C.ink, dash: [5, 4] }][i]; }
  function mark(g, i, p, r) { var k = look(i); dot(g, p, r - 0.5, k.fill, k.edge, 1); }

  var out = { C: C, SANS: SANS, MONO: MONO, clamp: clamp, lerp: lerp, ease: ease, ramp: ramp, kf: kf, rgb: rgb, rgba: rgba, mix: mix, num: num, pct: pct, softmax: softmax,
    figure: figure, figs: byId, drag: drag, Cam: Cam, line: line, arrow: arrow, dot: dot, ball: ball, lum: lum, font: font, text: text, pen: pen, ring: ring, look: look, mark: mark, wake: wake };
  Object.keys(out).forEach(function (k) { FXO[k] = out[k]; });
  return FXO;
})();
