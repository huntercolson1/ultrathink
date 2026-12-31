/* 5. z = Wh. Three fixed rulers, one arrow, and the sphere its shadows land on. */
(function () {
  'use strict';
  var C = FX.C, W3 = [[1, 1, 0], [0, 1, 1], [-1, 1, 0]], N = ['hours', 'days', 'money'], AX = ['time', 'spend', 'longer'], INK = ['I can spend', 'I only have $20 left and I can spend'];
  /* far enough that no score can ever run off the end of its ruler */
  var MAX = 2.5, r = MODELS.rng(12), MANY = [];
  while (MANY.length < 170) { var v = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1], L = Math.hypot(v[0], v[1], v[2]); if (L < 1 && L > 0.1) MANY.push(v.map(function (x) { return x / L; })); }
  function dotp(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  FX.figure('rulers', {
    dur: 34, state: { h: [2, 1, 1], walk: 3, yaw: -0.5, pitch: 0.36, rul: [1, 1, 1], arrow: 1, drop: 1, sphere: 0, many: 0, giz: 0 },
    blend: { h: 0, walk: 0, yaw: 0, pitch: 0, rul: 0, arrow: 0, drop: 0, sphere: 0, many: 0, giz: 0 },
    /* when the picture in each step starts moving, and when it has stopped */
    play: [[0, 0], [5.6, 7.9], [9, 10.7], [12, 13.7], [15, 17.5], [19.5, 21.6], [23, 25.6], [27.6, 29.1], [32, 33.7]],
    caps: [
      [0, 'Each ruler points along its word’s row of output weights.'],
      [5, 'For “I can spend,” the first entry of <em>h</em> is 2, so we move two steps along “time.”'],
      [8.5, 'One step along “spend” raises all three scores by 1.'],
      [11.5, 'One step along “longer” changes only <em>days</em>, and we arrive at 3, 2, and −1.'],
      [15, 'The arrow from start to finish is <em>h</em>, and each dashed line marks where its shadow hits that word’s score.'],
      [19.5, 'All three shadows end on one sphere, with <em>h</em> as its diameter.'],
      [23, 'With 170 more rulers, every shadow still ends on that same sphere, and one arrow gives every word its score at once.'],
      [27, 'For the $20 sentence, the rulers stay fixed while <em>h</em> points in a new direction and <em>money</em> comes out on top.'],
      [32, 'You can drag <em>h</em> around now to see where each word takes the lead.']
    ],
    freeCap: 'You can drag the tip of <em>h</em>, use a ring to adjust one coordinate at a time, or drag the background to rotate.',
    init: function (f, S) {
      f.cam = new FX.Cam(); 
      f.sl = AX.map(function (a, i) { return f.slide('#h' + i, function (v) { S.h = S.h.slice(); S.h[i] = v; }, function (v) { return FX.num(v, 1) + ', scores ' + W3.map(function (w, j) { return N[j] + ' ' + FX.num(dotp(f.now || S.h, w), 1); }).join(', '); }); });
      f.press('[data-h]', function (b) { f.go2({ h: JSON.parse(b.dataset.h) }, 0.8); });
      f.press('#manyRulers', function () { S.manyT = S.manyT ? 0 : 1; });
      function turn(x, y) { S.yaw += x; S.pitch = FX.clamp(S.pitch + y, -0.2, 1.45); }
      FX.drag(f, {
        hit: function (p) {
          var best = null, bd = p.touch ? 30 : 20;
          if (S.walk > 2.9) for (var i = 0, s = 1; i < 3; i++) { var e = f.cam.p(S.h.map(function (v, j) { return j === i ? v + s * f.arm : v; })), d = Math.hypot(e[0] - p.x, e[1] - p.y); if (d < bd) { bd = d; best = { ax: i, s: s }; } }
          var q = f.cam.p(S.h), away = Math.hypot(q[0] - p.x, q[1] - p.y); if (S.walk > 2.9 && away < (p.touch ? 34 : 24) && (!best || away < bd)) best = { tip: 1 };
          return best || { spin: 1 };
        },
        move: function (k, p, dx, dy) {
          if (k.spin) { turn(dx * 0.008, dy * 0.006); return; }
          if (k.tip) { var v = f.cam; S.h = S.h.map(function (u, j) { return FX.clamp(u + (v.r[j] * dx - v.u[j] * dy) / v.s, -MAX, MAX); }); return; }
          var c = f.cam, i = k.ax, ax = c.s * c.r[i], ay = -c.s * c.u[i], m = Math.max(ax * ax + ay * ay, c.s * c.s * 0.12);
          S.h = S.h.slice(); S.h[i] = FX.clamp(S.h[i] + (dx * ax + dy * ay) / m, -MAX, MAX);
        },
        end: function () { f.go2({ h: S.h.map(function (v) { return Math.round(v * 10) / 10; }) }, 0.15); },
        keys: function (x, y) { turn(x * 0.12, y * 0.1); }
      });
    },
    at: function (f, t, S) {
      S.rul = [FX.ramp(t, 0.2, 1.6), FX.ramp(t, 1.2, 2.6), FX.ramp(t, 2.2, 3.6)];
      S.walk = FX.ramp(t, 5.6, 7.8) + FX.ramp(t, 9, 10.6) + FX.ramp(t, 12, 13.6);
      S.arrow = FX.ramp(t, 15, 16.2); S.drop = FX.ramp(t, 16, 17.4);
      S.sphere = FX.ramp(t, 19.5, 21.5); S.many = FX.ramp(t, 23, 25.5); S.manyT = S.many > 0.5 ? 1 : 0;
      S.h = [2 - 4 * (FX.ramp(t, 27.6, 29) - FX.ramp(t, 32, 33.2)), 1, 1];
      S.yaw = 0.76; S.pitch = 0.82; S.giz = FX.ramp(t, 32.6, 33.6);
    },
    take: function (f, S) { S.walk = 3; S.arrow = S.drop = S.giz = 1; S.sphere = 1; S.rul = [1, 1, 1]; S.manyT = S.many > 0.5 ? 1 : 0; },
    tick: function (f, dt, S) {
      var ch = false;
      if (Math.abs(S.many - S.manyT) > 0.001) { S.many += FX.clamp(S.manyT - S.many, -dt * 1.6, dt * 1.6); ch = true; }
      return ch;
    },
    draw: function (f, g, S) {
      var c = f.cam, w = Math.min(1, S.walk), w2 = FX.clamp(S.walk - 1, 0, 1), w3 = FX.clamp(S.walk - 2, 0, 1), h = [S.h[0] * w, S.h[1] * w2, S.h[2] * w3], i, k, small = f.W < 460, sm = small ? 14 : 17;
      f.arm = Math.max(1.05, 60 / (f.W / 8.2)); /* on a small screen the rings stand farther out, so a finger can tell them apart */
      c.yaw = S.yaw; c.pitch = S.pitch; c.s = 1; c.cx = c.cy = 0; c.set();
      /* back away a little when something would touch the edge */
      var hx = 0, hy = 0; W3.forEach(function (v) { var q = c.p(mul(v, 2.75)); hx = Math.max(hx, Math.abs(q[0])); hy = Math.max(hy, Math.abs(q[1])); });
      [0, 1, 2].forEach(function (j) { var q = c.p(h.map(function (v, n) { return v + (n === j ? f.arm * S.giz : 0); })); hx = Math.max(hx, Math.abs(q[0])); hy = Math.max(hy, Math.abs(q[1])); });
      var mid = c.p(mul(h, 0.5)), rad = Math.hypot(h[0], h[1], h[2]) / 2; hx = Math.max(hx, Math.abs(mid[0]) + rad); hy = Math.max(hy, Math.abs(mid[1]) + rad);
      c.s = Math.min(f.W / 8.2, f.H / 7.5, (f.W / 2 - 34) / hx, (f.H / 2 - 18) / hy); c.cx = f.W * 0.5; c.cy = f.H * 0.5; c.set();
      var O = c.p([0, 0, 0]), T = c.p(h);
      [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach(function (a, i) {
        FX.line(g, c.p(mul(a, -2.6)), O, C.rest, 1); FX.arrow(g, O, c.p(mul(a, 3.1)), C.rest, 1);
        var q = c.p(mul(a, 3.4)); FX.text(g, AX[i], q[0], q[1], { size: small ? 13 : 15, col: C.mute, in: f });
      });
      /* the sphere with h as its diameter, and every extra ruler read by it */
      var hl = Math.hypot(h[0], h[1], h[2]), m = c.p(mul(h, 0.5)), R = hl / 2 * c.s * S.sphere;
      if (S.many > 0) MANY.forEach(function (u, i) { var a = FX.clamp(S.many * MANY.length - i, 0, 1); if (a) FX.line(g, c.p(mul(u, -2.7)), c.p(mul(u, 2.7)), FX.rgba(C.rest, 0.26 * a), 1); });
      if (R > 1) FX.ball(g, c, { at: m, r: R, axis: h, n: 15, fill: C.pen, fillAlpha: 0.3, edge: C.green, line: C.green, weight: 0.34 });
      if (S.many > 0) MANY.forEach(function (u, i) { if (S.many * MANY.length < i) return; var q = c.p(mul(u, dotp(h, u))), front = q[2] > m[2]; FX.dot(g, q, front ? 2.6 : 2, front ? C.green : FX.mix(C.paper, C.green, 0.45)); });
      /* one mark for each whole score, spaced 1/|w| apart */
      for (i = 0; i < 3; i++) {
        var a = S.rul[i]; if (!a) continue; var ww = W3[i], K = FX.look(i), n2 = dotp(ww, ww), lo = -5 * a, hi = 5 * a, A = c.p(mul(ww, lo / n2)), B = c.p(mul(ww, hi / n2)), dx = B[0] - A[0], dy = B[1] - A[1], LL = Math.hypot(dx, dy) || 1, nx = -dy / LL, ny = dx / LL;
        if (ny > 0) { nx = -nx; ny = -ny; }
        FX.line(g, A, B, K.line, i === 0 ? 2 : 1.5, K.dash);
        var z = dotp(h, ww);
        for (k = Math.ceil(lo); k <= hi; k++) {
          var q = c.p(mul(ww, k / n2)), near = Math.abs(k - z) < 0.45;
          FX.line(g, [q[0] - nx * 5, q[1] - ny * 5], [q[0] + nx * 5, q[1] + ny * 5], K.line, 1.5);
          if (k === -5 || k === 5) { var ea = f.fade('e' + i + k, !near && LL > 150), eo = f.near('t' + i + k, -nx * 16, -ny * 16); if (ea > 0) { g.globalAlpha = ea; FX.text(g, FX.num(k), q[0] + eo[0], q[1] + eo[1], { size: 13, col: C.mute }); g.globalAlpha = 1; } }
        }
        g.font = FX.font(sm, 600); var tw = g.measureText(N[i]).width / 2, ux = dx / LL, uy = dy / LL, gap = 10 + Math.abs(ux) * tw + Math.abs(uy) * 9, bz = c.p(mul(ww, z / n2)), e = [B[0] + ux * gap, B[1] + uy * gap];
        if (S.walk > 0.02 && Math.abs(bz[0] - e[0]) < tw + 18 && Math.abs(bz[1] - e[1]) < 26) { var more = 16 + Math.abs(ux) * tw + Math.abs(uy) * 9; e = [bz[0] + ux * (more + 4), bz[1] + uy * (more + 4)]; }
        /* step aside for anything that can be grabbed */
        var top = [T].concat(S.giz > 0.3 ? [0, 1, 2].map(function (j) { return c.p(h.map(function (v, n) { return n === j ? v + f.arm : v; })); }) : []), spot = null;
        [[0, 0], [0, -20], [0, 20], [0, -40], [0, 40], [30, 0], [-30, 0], [40, -30], [40, 30], [70, 0]].forEach(function (d) {
          var q = [FX.clamp(e[0] + d[0], tw + 4, f.W - tw - 4), FX.clamp(e[1] + d[1], 12, f.H - 12)], hit = top.filter(function (p) { return Math.abs(p[0] - q[0]) < tw + 13 && Math.abs(p[1] - q[1]) < 21; }).length + (Math.abs(bz[0] - q[0]) < tw + 18 && Math.abs(bz[1] - q[1]) < 26 ? 1 : 0); if (!spot || hit < spot[2]) spot = [q[0], q[1], hit];
        });
        var nm = f.near('n' + i, spot[0] - B[0], spot[1] - B[1]);
        g.globalAlpha = a; FX.text(g, N[i], B[0] + nm[0], B[1] + nm[1], { weight: 600, size: sm, in: f }); g.globalAlpha = 1;
        /* from zero to the score */
        if (Math.abs(z) > 0.02) { var s1 = c.p(mul(ww, z / n2)); if (i === 2) { FX.line(g, O, s1, C.ink, 7); FX.line(g, O, s1, C.paper, 4); } else FX.line(g, O, s1, i ? C.ink : C.green, 6); if (!i) FX.line(g, O, s1, C.pen, 3.5); }
      }
      var P1 = [h[0], 0, 0], P2 = [h[0], h[1], 0];
      [[[0, 0, 0], P1], [P1, P2], [P2, h]].forEach(function (l) { if (Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1], l[1][2] - l[0][2]) > 0.01) { if (S.arrow > 0) { g.globalAlpha = S.arrow; FX.line(g, c.p(l[0]), c.p(l[1]), C.mute, 1, [2, 4]); } if (S.arrow < 1) { g.globalAlpha = 1 - S.arrow; FX.line(g, c.p(l[0]), c.p(l[1]), C.ink, 4); } g.globalAlpha = 1; } });
      /* square from the tip to each ruler */
      var at = f.held || f.hot, ft;
      if (S.walk > 0.02 && S.drop > 0) for (i = 0; i < 3; i++) {
        z = dotp(h, W3[i]); var ft3 = mul(W3[i], z / 2); ft = c.p(ft3); K = FX.look(i);
        FX.line(g, T, [FX.lerp(T[0], ft[0], S.drop), FX.lerp(T[1], ft[1], S.drop)], K.line, 1, [4, 4]);
        var dv = [h[0] - ft3[0], h[1] - ft3[1], h[2] - ft3[2]], dl = Math.hypot(dv[0], dv[1], dv[2]);
        var sq = FX.ramp(S.drop, 0.9, 1) * FX.ramp(dl, 0.25, 0.5) * FX.ramp(Math.abs(z), 0.05, 0.4); if (sq > 0) { g.globalAlpha = sq; var uu = mul(W3[i], 0.26 / Math.SQRT2 * (z >= 0 ? -1 : 1)), vv = mul(dv, 0.26 / dl), a1 = c.p([ft3[0] + uu[0], ft3[1] + uu[1], ft3[2] + uu[2]]), a2 = c.p([ft3[0] + uu[0] + vv[0], ft3[1] + uu[1] + vv[1], ft3[2] + uu[2] + vv[2]]), a3 = c.p([ft3[0] + vv[0], ft3[1] + vv[1], ft3[2] + vv[2]]); g.strokeStyle = K.line; g.lineWidth = 1; g.beginPath(); g.moveTo(a1[0], a1[1]); g.lineTo(a2[0], a2[1]); g.lineTo(a3[0], a3[1]); g.stroke(); g.globalAlpha = 1; }
      }
      if (S.arrow > 0) FX.arrow(g, O, [FX.lerp(O[0], T[0], S.arrow), FX.lerp(O[1], T[1], S.arrow)], C.ink, 4);
      else if (S.walk > 0.02) FX.dot(g, T, 6, C.ink);
      if (S.walk > 0.02) for (i = 0; i < 3; i++) {
        z = dotp(h, W3[i]); ft = c.p(mul(W3[i], z / 2)); K = FX.look(i); FX.dot(g, ft, 16, C.paper); FX.dot(g, ft, 14, K.fill, K.edge, 1);
        var whole = Math.abs(z - Math.round(z)) < 0.05; FX.text(g, FX.num(z, whole ? 0 : 1), ft[0], ft[1] + 0.5, { size: f.near('z' + i, whole ? 17 : 13, 0)[0], weight: 600, col: K.on, halo: 0 });
      }
      if (at && at.tip) FX.dot(g, T, 13, FX.rgba(C.pen, 0.9), C.green, 2);
      if (S.giz > 0) { for (var s = 1, i = 0; i < 3; i++) { e = c.p(h.map(function (v, j) { return j === i ? v + s * f.arm : v; })); var rg = FX.ramp(Math.hypot(e[0] - T[0], e[1] - T[1]), 12, 24) * S.giz; if (rg > 0) { g.globalAlpha = rg; FX.line(g, T, e, C.green, 1); FX.ring(g, e, at && at.ax === i, 9); } } g.globalAlpha = 1; }
      if (S.arrow > 0.85) {
        /* the clearest spot along either side of the arrow */
        var busy = W3.map(function (v) { return c.p(mul(v, dotp(h, v) / 2)); }).concat([T]), al = Math.hypot(T[0] - O[0], T[1] - O[1]) || 1, px = -(T[1] - O[1]) / al, py = (T[0] - O[0]) / al, best = null; if (py < 0) { px = -px; py = -py; }
        [0.72, 0.5, 0.32].forEach(function (u) { [1, -1].forEach(function (sd) { var q = [FX.lerp(O[0], T[0], u) + px * sd * 18, FX.lerp(O[1], T[1], u) + py * sd * 18], room = Math.min.apply(null, busy.map(function (b) { return Math.hypot(b[0] - q[0], b[1] - q[1]); }).concat(30)); if (!best || room > best[0] + 3) best = [room, q]; }); });
        var ho = f.near('h', best[1][0] - T[0], best[1][1] - T[1]); g.globalAlpha = FX.ramp(S.arrow, 0.85, 1); FX.text(g, 'h', T[0] + ho[0], T[1] + ho[1], { size: 19, weight: 600, italic: 1, in: f }); g.globalAlpha = 1;
      }
      panel(f, S, h);
    }
  });
  function panel(f, S, h) {
    f.now = h;
    var lit = S.walk > 0.01 && S.walk < 0.999 ? 0 : S.walk > 1.001 && S.walk < 1.999 ? 1 : S.walk > 2.001 && S.walk < 2.999 ? 2 : -1;
    var key = h.map(function (v) { return v.toFixed(2); }).join() + lit + S.manyT; if (key === f.pk) return; f.pk = key;
    AX.forEach(function (a, i) { f.sl[i](h[i]); f.$('#hv' + i).textContent = FX.num(h[i], 1); });
    f.$$('.sums tr').forEach(function (row, i) {
      var z = 0, s = ''; for (var k = 0; k < 3; k++) { var p = h[k] * W3[i][k]; z += p; s += (k ? ' + ' : '') + '<span' + (lit === k ? ' class="lit"' : '') + '>' + FX.num(h[k], 1) + ' × ' + FX.num(W3[i][k]) + '</span>'; }
      row.children[1].innerHTML = s; row.children[2].textContent = FX.num(z, 1);
    });
    var zs = W3.map(function (w) { return Math.round(dotp(h, w) * 10) / 10; }), top = Math.max.apply(null, zs), win = N.filter(function (w, i) { return zs[i] === top; }), zero = h[0] === 0 && h[1] === 0 && h[2] === 0;
    f.$('#win').innerHTML = zero ? 'All three scores start at 0.' : win.length === 1 ? '<em>' + win[0].charAt(0).toUpperCase() + win[0].slice(1) + '</em> has the highest score.' : 'There’s a tie for the highest score.';
    var hk = h.map(function (v) { return v.toFixed(2); }).join();
    f.$$('[data-h]').forEach(function (b) { b.setAttribute('aria-pressed', JSON.parse(b.dataset.h).map(function (v) { return v.toFixed(2); }).join() === hk); });
    f.$('#manyRulers').setAttribute('aria-pressed', !!S.manyT);
  }
})();
