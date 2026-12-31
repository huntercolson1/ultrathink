/* 2. How many words can sit right beside "hours" on a line, in a plane, and in space. */
(function () {
  'use strict';
  var C = FX.C, NAMES = ['days', 'money', 'work', 'sleep', 'school', 'minutes', 'office', 'happy', 'rush', 'driving', 'visiting', 'clock'];
  var MORE = NAMES.concat('lunch', 'coffee'), ROOM = [0, 2, 6, 12], WHERE = ['', 'On a line', 'In a plane', 'In three dimensions'], FPS = 30, DUR = 26, film = null;
  var f = FX.figure('room', {
    dur: DUR, needs: true, state: { b: [], dim: 1, yaw: 0, pitch: 0, sc: 0, live: null },
    /* when the picture in each step starts moving, and when it has stopped */
    play: [[0, 0], [2.4, 4.38], [4.4, 7.6], [9.5, 13.98], [14, 18.98], [19, 21.98], [22, 26]],
    blend: { yaw: 0, pitch: 0, dim: 0 },
    keep: function (f, S) { return S.b.map(function (o) { return { n: o.n, p: o.p.slice() }; }); },
    /* between two steps every word travels, and one that is only in the other step comes or goes past the edge */
    mix: function (f, S, old, a, was) {
      function out(p) { var L = Math.hypot(p[0], p[1], p[2]) || 1; return p.map(function (v) { return v / L * 4.6; }); }
      function to(p, q) { return p.map(function (v, j) { return FX.lerp(v, q[j], a); }); }
      was.b = S.b; S.b = was.b.map(function (o) { var u = old.filter(function (v) { return v.n === o.n; })[0]; return { n: o.n, p: to(o.p, u ? u.p : out(o.p)) }; });
      old.forEach(function (u) { if (!was.b.some(function (o) { return o.n === u.n; })) S.b.push({ n: u.n, p: to(out(u.p), u.p) }); });
    },
    caps: [
      [0, 'Here <em>hours</em> sits on a single number line, where every word is the same size.'],
      [2.4, '<em>Days</em> takes one side and <em>money</em> takes the other.'],
      [4.4, '<em>Work</em> and <em>sleep</em> get pushed farther out because both spots next to <em>hours</em> are already full.'],
      [9.5, 'With a second number, the line opens into a plane, so <em>work</em> and <em>sleep</em> can sit right next to <em>hours</em> too.'],
      [14, 'In a plane, six words can touch <em>hours</em> at once, and a seventh gets pushed out.'],
      [19, 'With a third number, words can also sit above and below the plane.'],
      [22, 'In three dimensions, twelve words can touch <em>hours</em> at once. That limit climbs fast as you add dimensions, so with thousands of numbers per word, there’s far more room than any vocabulary needs.']
    ],
    freeCap: 'You can add more words around <em>hours</em>, or drag any of them out of the way.',
    init: function (f, S) {
      f.cam = new FX.Cam(); f.ly = {};
      f.press('[data-dim]', function (b) { S.want = +b.dataset.dim; f.idle = 0; panel(f, S); });
      f.press('#addWord', function () { if (S.live.b.length < MORE.length) { var n = S.live.b.length; S.live.add(MORE[n], n % 2 ? 4.6 : -4.6); } f.idle = 0; panel(f, S); });
      f.press('#removeWord', function () { if (S.live.b.length > 1) S.live.b.pop(); f.idle = 0; panel(f, S); });
      FX.drag(f, {
        hit: function (p) { var best = null, bz = -1e9; S.b.forEach(function (o, i) { var q = f.cam.p(o.p); if (Math.hypot(q[0] - p.x, q[1] - p.y) < f.cam.s * 0.5 && q[2] > bz) { bz = q[2]; best = { i: i, soft: 1 }; } }); return best || (S.dim > 2 ? { spin: 1 } : null); },
        start: function (k, p) { f.idle = 0; if (!k.spin) { var q = f.cam.p(S.live.b[k.i].p); k.o = [q[0] - p.x, q[1] - p.y]; k.p = p; } },
        move: function (k, p, dx, dy) {
          f.idle = 0;
          if (k.spin) { turn(dx * 0.008, dy * 0.006); return; }
          k.p = p; hold(k);
        },
        end: function () { f.idle = 0; },
        keys: function (x, y) { if (S.dim > 2) turn(x * 0.12, y * 0.1); }
      });
      f.keep = hold;
      /* never so far out that it couldn't be seen */
      function hold(k) {
        var c = f.cam, q = S.live.b[k.i].p, z = c.p(q), w = Math.min(f.W / 2 - 24, c.s * 3.4), a = (FX.clamp(k.p.x + k.o[0], c.cx - w, c.cx + w) - z[0]) / c.s, b = -(FX.clamp(k.p.y + k.o[1], 24, f.H - 24) - z[1]) / c.s;
        q[0] += c.r[0] * a + c.u[0] * b; q[1] += c.u[1] * b; q[2] += c.r[2] * a + c.u[2] * b;
      }
      function turn(x, y) { S.yaw += x; S.pitch = FX.clamp(S.pitch + y, -1.2, 1.2); S.turned = true; }
    },
    at: function (f, t, S) {
      var x = Math.min(film.length - 1, t * FPS), i0 = Math.floor(x), u = x - i0, F = film[i0], Q = film[Math.min(film.length - 1, i0 + 1)];
      S.b = F.b.map(function (o, i) { return { n: o.n, p: o.p.map(function (v, j) { return FX.lerp(v, Q.b[i].p[j], u); }) }; }); S.dim = FX.lerp(F.dim, Q.dim, u); S.live = null; S.want = Math.round(F.dim); S.turned = false;
      S.yaw = FX.kf(t, [[19, 0], [25, 0.48]]); S.pitch = FX.kf(t, [[19, 0], [22.5, 0.31]]);
      S.ext = FX.lerp(F.ext, Q.ext, u); panel(f, S);
    },
    take: function (f, S) {
      S.live = new Pack(MODELS.rng(11)); S.live.dim = S.dim; S.live.b = S.b.map(function (o) { return { n: o.n, p: o.p.slice() }; });
      if (!S.live.b.length) S.live.add('days', -4.6); S.b = S.live.b; f.idle = 0;
    },
    /* The words settle for a few seconds after the last thing the reader did, and then everything stops. */
    tick: function (f, dt, S) {
      var L = S.live, held = f.held && !f.held.spin ? f.held.i : -1; if (!L) return false;
      if (held < 0 && f.idle > 4.5 && Math.abs(L.dim - S.want) < 1e-3) return false;
      f.idle = (f.idle || 0) + dt;
      for (var n = FX.calm ? 160 : 1; n--;) {
        L.dim += FX.clamp(S.want - L.dim, FX.calm ? -0.02 : -dt * 0.7, FX.calm ? 0.02 : dt * 0.7); S.dim = L.dim;
        L.side = f.cam.r; L.step(held); L.step(held);
        if (S.dim < 2.5) S.pitch += ((S.dim > 2.02 ? 0.32 : 0) - S.pitch) * 0.06;
        if (S.dim < 2.02) S.yaw -= S.yaw * 0.1;
      }
      if (held >= 0) f.keep(f.held); S.b = L.b; panel(f, S); return true;
    },
    draw: function (f, g, S) {
      var c = f.cam, open = FX.clamp(S.dim - 1, 0, 1), deep = FX.clamp(S.dim - 2, 0, 1), tall = f.H / FX.lerp(1.9, S.live ? 2 * height(S.b) : 3.5, FX.ease(open));
      var want = Math.min(tall, f.W / (2 * (S.live ? width(S.b) : S.ext) + 0.1), 330, FX.lerp(999, (f.W / 2 - 66) / 1.5, FX.ramp(deep, 0, 0.6))); S.sc = S.sc && !FX.calm && !f.snap ? S.sc + (want - S.sc) * (1 - Math.exp(-f.dt * (f.free ? 5 : 11))) : want; S.moving = Math.abs(want - S.sc) > 0.2;
      c.s = S.sc; c.cx = f.W / 2; c.cy = f.H / 2; c.yaw = S.yaw; c.pitch = S.pitch; c.set();
      /* Each number is a line of its own. The second and third grow out of the middle. */
      var far = Math.max(f.W, f.H) / c.s, len = [FX.lerp(far, 1.95, FX.ease(deep)), FX.lerp(0, Math.min(1.95, f.H / 2 / c.s), FX.ease(open)), 1.95 * FX.ease(deep)], shade = FX.mix(C.ink, C.rest, open);
      [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach(function (a, k) {
        if (len[k] < 0.02) return; var L = len[k], P = function (v) { return c.p([a[0] * v, a[1] * v, a[2] * v]); }, A = P(-L), B = P(L), dx = B[0] - A[0], dy = B[1] - A[1], n = Math.hypot(dx, dy) || 1;
        FX.line(g, A, B, shade, 1); if (n / L < c.s * 0.5) return;
        for (var i = -Math.floor(L); i <= L; i++) { var q = P(i); FX.line(g, [q[0] - dy / n * 5, q[1] + dx / n * 5], [q[0] + dy / n * 5, q[1] - dx / n * 5], shade, 1); }
      });
      var zero = c.p([0, 0, 0]), at = f.held || f.hot, R = c.s * 0.487, size = FX.clamp(c.s * 0.085, Math.min(17, c.s * 0.24), 24);
      var items = S.b.map(function (o, i) { return { n: o.n, p: o.p, i: i }; }); items.push({ n: 'hours', p: [0, 0, 0], i: -1 });
      var sat = seats(S); items.forEach(function (o) {
        o.q = c.p(o.p); o.me = o.i < 0; o.off = !o.me && !sat[o.i]; o.d = Math.hypot(o.q[0] - zero[0], o.q[1] - zero[1]) / c.s;
        /* they come in from the edge, and turn solid when they touch */
        o.fa = 1 - FX.ramp(o.d, 3.5, 4.5); o.on = o.me ? 1 : f.fade('s' + o.n, !o.off);
        /* a word in front of "hours" is only its outline, so the middle can always be seen */
        o.near = o.me ? 0 : deep * FX.ramp(o.q[2], 0.1, 0.3) * (1 - FX.ramp(o.d, 0.74, 0.86));
      });
      items.sort(function (a, b) { return a.q[2] - b.q[2]; });
      items.forEach(function (o) { if (o.on < 1) { g.globalAlpha = o.fa * (1 - o.on); FX.line(g, o.q, zero, C.mute, 1, [2, 4]); g.globalAlpha = 1; } });
      items.forEach(function (o, k) {
        var axis = o.me ? [0.35, 1, 0.25] : o.p; g.font = FX.font(size, o.me ? 600 : 400); var word = g.measureText(o.n).width;
        if (o.me) FX.ball(g, c, { at: o.q, r: R, axis: axis, fill: C.pen, edge: C.green, line: C.onPen, weight: 0.72, word: word });
        else {
          if (o.on < 1) { g.globalAlpha = o.fa; FX.dot(g, o.q, R, C.paper, C.ink, 1, [5, 4]); g.globalAlpha = 1; }
          o.tone = deep * FX.clamp(0.16 - o.q[2] * 0.62, 0, 0.7);
          var light = FX.lum(C.ink) > 128;
          if (o.near < 1 && o.on > 0) FX.ball(g, c, { at: o.q, r: R, axis: axis, fill: FX.mix(C.ink, C.paper, o.tone), fillAlpha: (1 - o.near) * o.on, edge: o.near < 0.5 && o.on > 0.5 ? C.paper : null, edgeWidth: 2, line: C.paper, lit: !light, weight: 0.62 * (1 - o.near) * o.on, word: word });
          if (o.near > 0 && o.on > 0) { g.globalAlpha = o.near * o.on; FX.ball(g, c, { at: o.q, r: R, axis: axis, edge: C.ink, line: C.ink, n: 7, weight: 0.16 * o.near * o.on }); g.globalAlpha = 1; }
        }
        if (at && !o.me && at.i === o.i) FX.dot(g, o.q, R + 3, null, C.green, 2);
      });
      /* A name goes on its disc while the middle of the disc is in view, and beside it on a short line when it isn't. */
      items.forEach(function (o, k) {
        var clear = 1; if (!o.me && deep > 0) items.forEach(function (u, j) { if (j > k || (u.me && o.near > 0.5)) clear = Math.min(clear, 1 - (u.me ? 1 : 1 - u.near) * (1 - FX.ramp(Math.hypot(o.q[0] - u.q[0], o.q[1] - u.q[1]) / c.s, 0.5, 0.72))); });
        clear = f.fade('k' + o.n, FX.lerp(1, clear * (1 - o.near), deep) * o.fa);
        if (clear > 0.02) { g.globalAlpha = clear; FX.text(g, o.n, o.q[0], o.q[1] - 10 * (1 - o.on), { size: size, weight: o.me ? 600 : 400, halo: 0, col: o.me ? C.onPen : o.on < 0.5 || o.tone > 0.5 ? C.ink : C.paper }); if (o.on < 1) g.globalAlpha = clear * (1 - o.on) * FX.clamp((Math.min(o.q[0], f.W - o.q[0]) - R * 0.7) / 20, 0, 1), FX.text(g, FX.num(o.d, 1) + ' away', o.q[0], o.q[1] + 11, { size: Math.min(15, c.s * 0.21), col: C.mute, halo: 0 }); g.globalAlpha = 1; }
        o.out = o.me || (o.d < 0.2 && o.near < 0.5) || o.d < 0.03 ? 0 : Math.max(0, o.fa - clear) * deep; o.out = f.fade('o' + o.n, o.out);
      });
      var out = items.filter(function (o) { return o.out > 0.02; }); out.forEach(function (o) { var a = Math.atan2(o.q[1] - zero[1], o.q[0] - zero[0]); o.a = a; var k = 'r' + o.n, m = f.lb[k], cs = Math.cos(a); if (o.out < 0.08) { delete f.lb[k]; m = null; } o.sd = f.side(k, m && Math.abs(cs) < 0.16 ? m.v : cs >= 0); o.right = o.sd.v; o.y = zero[1] + Math.sin(a) * c.s * 1.5; });
      out.sort(function (a, b) { return a.y - b.y; });
      var LX = function (o) { return zero[0] + (o.right ? 1 : -1) * Math.min(c.s * 1.62, f.W / 2 - 64); }, wait = items.filter(function (o) { return o.off; }); g.font = FX.font(size);
      out.forEach(function (o) { o.w = g.measureText(o.n).width + 6; });
      for (var it = 0; it < 20; it++) out.forEach(function (o, i) {
        /* names keep clear of a word that is waiting at the side */
        wait.forEach(function (u) {
          var x = LX(o), a = o.right ? x : x - o.w, dx = u.q[0] - FX.clamp(u.q[0], a, a + o.w), r = R + 4; if (Math.abs(dx) >= r) return;
          var h = Math.sqrt(r * r - dx * dx) + 11, up = o.y < u.q[1]; if (Math.abs(o.y - u.q[1]) >= h) return; if (up && u.q[1] - h < 12) up = false; else if (!up && u.q[1] + h > f.H - 12) up = true; o.y = u.q[1] + (up ? -h : h);
        });
        out.forEach(function (u, j) { if (j > i && u.right === o.right && u.y - o.y < 24) { var m = (24 - (u.y - o.y)) / 2; o.y -= m; u.y += m; } }); });
      out.forEach(function (o) {
        var ly = f.ly[o.n]; if (ly == null || f.snap || FX.calm || o.out < 0.1 || o.sd.now) ly = o.y; else ly += (o.y - ly) * (1 - Math.exp(-f.dt * 11)); if (Math.abs(ly - o.y) > 0.3) S.moving = true; o.y = f.ly[o.n] = ly;
        var e = [zero[0] + Math.cos(o.a) * c.s * (o.d + 0.42), zero[1] + Math.sin(o.a) * c.s * (o.d + 0.42)], x = LX(o), y = FX.clamp(o.y, 12, f.H - 12);
        g.globalAlpha = o.out * o.sd.a; FX.line(g, e, [x, y], C.mute, 1); FX.dot(g, e, 2, C.ink); FX.text(g, o.n, x + (o.right ? 6 : -6), y, { size: size, align: o.right ? 'left' : 'right', halo: 0, in: f }); g.globalAlpha = 1;
      });
      return S.moving;
    }
  });
  function width(b) { var e = 1.62; b.forEach(function (o) { e = Math.max(e, Math.min(2.65, Math.abs(o.p[0]) + 0.62)); }); return e; }
  function height(b) { var e = 1.75; b.forEach(function (o) { e = Math.max(e, Math.min(2.6, Math.abs(o.p[1]) + 0.55)); }); return e; }
  /* which words touch "hours", never more than have been proven to fit */
  function seats(S) {
    var on = S.b.map(function () { return false; });
    S.b.map(function (o, i) { return [Math.hypot(o.p[0], o.p[1], o.p[2]), i]; }).filter(function (x) { return x[0] < 1.06; }).sort(function (a, b) { return a[0] - b[0]; }).slice(0, ROOM[Math.ceil(S.dim - 0.01)]).forEach(function (x) { on[x[1]] = true; });
    return on;
  }
  function panel(f, S) {
    var n = S.b.length, t = seats(S).filter(Boolean).length, d = Math.round(S.want || S.dim), k = [n, t, d].join();
    if (f.pk === k) return; f.pk = k;
    f.$('#roomCount').textContent = t + ' of ' + n; f.$('#roomMax').textContent = WHERE[d] + ', the limit is ' + ROOM[d] + '.';
    f.$$('[data-dim]').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.dim === d); });
    f.$('#addWord').setAttribute('aria-disabled', n >= MORE.length); f.$('#removeWord').setAttribute('aria-disabled', n <= 1);
  }
  WORK('room', { dur: DUR, fps: FPS, names: NAMES }, function (d) {
    /* How much width each moment needs, evened out so the view never jumps when a word arrives. */
    var raw = d.map(function (F) { return width(F.b); }), R = 26;
    d.forEach(function (F, i) { var s = 0, w = 0; for (var k = -R; k <= R; k++) { var j = FX.clamp(i + k, 0, d.length - 1), q = 1 + Math.cos(Math.PI * k / R); s += q * Math.max(raw[j], raw[Math.min(d.length - 1, j + 8)]); w += q; } F.ext = s / w; });
    film = d; f.give(d);
  });
})();
