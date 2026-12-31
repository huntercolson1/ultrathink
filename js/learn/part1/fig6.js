/* 6. Softmax, as a bar that slides along e to the x until its three heights come to 1. */
(function () {
  'use strict';
  var C = FX.C, N = ['hours', 'days', 'money'], B = [3, 2, -1];
  function lse(a) { var m = Math.max.apply(null, a); return m + Math.log(a.reduce(function (s, v) { return s + Math.exp(v - m); }, 0)); }
  function dock(S) { return -lse(S.z.map(function (v) { return v / S.T; })); }
  function sci(x) {
    if (x < 1e4 && x >= 0.005) return x.toFixed(2);
    if (x < 1e-300) return '0'; var e = Math.floor(Math.log10(x)), m = x / Math.pow(10, e); if (m >= 9.95) { m = 1; e++; }
    return m.toFixed(1) + ' × 10' + String(e).replace(/./g, function (c) { return c === '-' ? '\u207b' : '\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079'[+c]; });
  }
  function score(v) { return FX.num(v, Math.abs(v % 1) > 0.04 && Math.abs(v % 1) < 0.96 ? 1 : 0); }
/* if +100 is still on its way when something else is pressed, it arrives first, without anything moving on the screen */
  function land(f, S) { var q = f.up; f.up = null; if (q) { var was = dock(S); S.z = q.z.map(function (v) { return v + q.a; }); S.d += was - dock(S); } }
  FX.figure('comb', {
    dur: 38, state: { z: B.slice(), T: 1, d: 0, rod: 1, stack: 1, view: 1.12 },
    /* when the picture in each step starts moving, and when it has stopped */
    play: [[0, 0], [2, 4.7], [6, 8.1], [9.7, 14], [16, 18.7], [20.6, 21.9], [22.6, 26.7], [27.4, 29.1], [31, 32.7], [35, 36.5]],
    blend: { z: 0, T: 1, view: 1, d: 0, rod: 0, stack: 0 },
    caps: [
      [0, 'Our three logits, 3, 2, and −1, sit pinned to the bar.'],
      [2, 'On the curve <em>e<sup>x</sup></em>, their heights are 20.09, 7.39, and 0.37.'],
      [6, 'Stacked together, they reach about 27.84, far taller than the box of height 1 at the bottom.'],
      [9.5, 'Sliding the bar left shrinks all three heights by the same factor, and after about 3.33 units the stack fits inside the box.'],
      [16, 'That shift divides every height by <em>e</em><sup>3.33</sup>, or about 27.84, giving the final probabilities.'],
      [20.5, 'Adding 100 to every logit sends the bar far to the right, where the heights are huge.'],
      [22.5, 'Sliding it back until the stack fits the box puts every word in the exact same spot as before.'],
      [27, 'Temperature stretches or shrinks the bar. At 0.5, the gaps double and <em>hours</em> climbs to 88%.'],
      [31, 'At temperature 2, the gaps halve and the other two words pull closer.'],
      [35, 'You can drag <em>money</em> by its ring to see the ratio between <em>hours</em> and <em>days</em> stay fixed.']
    ],
    freeCap: 'You can drag the bar left or right and let go to watch it slide back, or drag any word’s ring.',
    init: function (f, S) {
      f.sl = f.slide('#combT', function (v) { land(f, S); S.T = Math.pow(10, v); f.hold = 0; }, function () { return S.T.toFixed(2) + ', hours ' + FX.pct(FX.softmax(S.z.map(function (v) { return v / S.T; }))[0]); });
      f.press('[data-add]', function (b) { var a = +b.dataset.add; land(f, S); if (f.mo.z) { S.z = f.mo.z.b; } f.mo = {}; if (Math.abs(S.z[0] + a) > 950) return; f.up = { a: a, t: 0, z: S.z.slice(), T: S.T, d: S.d }; });
      f.press('[data-nudge]', function (b) { land(f, S); var i = +b.dataset.i, m = (f.mo.z ? f.mo.z.b : S.z).slice(), v = m[i] + +b.dataset.nudge; m[i] = v; if (Math.abs(v) > 950 || Math.max.apply(null, m) - Math.min.apply(null, m) > 14) return; f.go2({ z: m, d: 0 }, 0.3); });
      f.press('#combReset', function () { land(f, S); f.go2({ z: B.slice(), T: 1, d: 0 }, 0.5); });
      FX.drag(f, {
        hit: function (p) {
          var L = f.lay; if (!L) return null; var best = null, bd = p.touch ? 30 : 20;
          S.z.forEach(function (v, i) { var d = Math.hypot(p.x - L.X(L.pos[i]), p.y - L.y0 - 20); if (d < bd) { bd = d; best = { i: i, soft: 1 }; } });
          return best || (p.y >= L.y0 + 34 && p.y < L.y0 + 66 && p.x < L.x1 ? { bar: 1, soft: 1 } : null);
        },
        sideways: true,
        cursor: function () { return 'ew-resize'; },
        move: function (k, p, dx) { var u = dx / f.lay.k; if (k.bar) S.d = FX.clamp(S.d + u, -7, 9); else { var m = S.z.slice(); m[k.i] = FX.clamp(m[k.i] + u * S.T, S.z[0] > 50 || S.z[0] < -50 ? -950 : -9, 950); if (Math.max.apply(null, m) - Math.min.apply(null, m) > 14) return; var was = dock(S); S.z = m; S.d += was - dock(S); } },
        start: function () { land(f, S); },
        end: function (k) { f.hold = k.bar ? 0.12 : 0.05; if (k.i != null) { var m = S.z.slice(), was = dock(S); m[k.i] = Math.round(m[k.i] * 10) / 10; S.z = m; S.d += was - dock(S); } },
        keys: function (x) { if (x) { land(f, S); S.d = FX.clamp(S.d + x, -7, 9); f.hold = 0.5; f.until = performance.now() + 900; } }
      });
    },
    at: function (f, t, S) {
      S.rod = FX.ramp(t, 2, 4.6); S.stack = FX.ramp(t, 6, 8);
      S.z = B.map(function (v) { return v + (t < 27 ? 100 * Math.pow(FX.ramp(t, 20.6, 21.8), 2) : 0); });
      S.T = Math.exp(FX.kf(t, [[27.5, 0], [29, Math.log(0.5)], [31, Math.log(0.5)], [32.6, Math.log(2)], [35, Math.log(2)], [36.4, 0]]));
      S.d = t < 20.5 ? 3.3266 * (1 - FX.ramp(t, 9.8, 13.8)) : t < 27 ? 100 * Math.pow(FX.ramp(t, 20.6, 21.8), 2) * Math.pow(Math.max(0, 1 - FX.ramp(t, 22.6, 26.6)), 2.2) : 0;
      S.told = t >= 13.8; S.go = (t >= 9.5 && t < 14) || (t >= 21.8 && t < 27); S.view = Math.exp(FX.kf(t, [[16, Math.log(30)], [18.6, Math.log(1.12)]]));
    },
    take: function (f, S) { S.rod = S.stack = 1; S.told = S.go = true; S.view = 1.12; f.hold = 0; f.up = null; },
    tick: function (f, dt, S) {
      if (f.up) { var q = f.up; q.t += dt; var s = q.a * Math.pow(FX.ramp(q.t, 0, 1.2), 2); S.z = q.z.map(function (v) { return v + s; }); S.d = q.d + s / q.T; if (q.t >= 1.2) { S.z = q.z.map(function (v) { return v + q.a; }); S.d = q.d + q.a / q.T; f.up = null; f.hold = 0.6; } return true; }
      if (f.held || !S.d || f.mo.d) return false;
      if (FX.calm && f.until > performance.now()) return 1; /* no slide here, so a key press stays on show for a moment */
      if (f.hold > 0) { f.hold -= dt; return true; }
      s = Math.sign(S.d); var v = Math.abs(S.d) * 2.2 + 0.7; S.d -= s * v * dt; if (S.d * s <= 0.002) S.d = 0; return true;
    },
    draw: function (f, g, S) {
      var W = f.W, H = f.H, nar = W < 460, mid = W < 700, y0 = H - 104, x0 = 12, x1 = W * 0.76, top = 40, hp = y0 - top, off = dock(S) + S.d, i;
      var xc = Math.sign(S.d) * Math.max(0, Math.abs(S.d) - 3.4), low = Math.max(-15, Math.min(-5.6, Math.min.apply(null, S.z) / S.T + dock(S) - 0.6)), hi = 4.3; if (f.snap || FX.calm || S.lo == null) S.lo = low; else if (!f.held) { S.lo += low - S.low; S.lo += (low - S.lo) * (1 - Math.exp(-f.dt * 11)); } S.low = low; var more = !f.held && Math.abs(low - S.lo) > 0.01, lo = S.lo, k = (x1 - x0) / (hi - lo);
      var X = function (v) { return x0 + (v - xc - lo) * k; }, Y = function (v) { return y0 - v / S.view * hp; }, pos = S.z.map(function (v) { return v / S.T + off; });
      var shown = pos.map(function (p, i) { return f.fade('w' + i, X(p) >= x0 - 2); });
      f.lay = { X: X, k: k, y0: y0, x1: x1, pos: pos };
      var val = pos.map(function (p) { return Math.exp(p); }), tot = val[0] + val[1] + val[2], gw = Math.min(96, W * 0.16), rw = nar ? 6 : mid ? 9 : 13, gx = W - gw - 6, yb = Y(1), at = f.held || f.hot;
      if (yb < y0 - 60) FX.line(g, [x0, yb], [gx - 5, yb], C.rest, 1, [2, 4]);
      g.save(); g.beginPath(); g.rect(0, 0, gx - 14, H); g.clip(); g.strokeStyle = C.ink; g.lineWidth = 1; g.beginPath(); var on = false;
      for (var px = 0; px <= x1; px += 2) { var ev = Math.exp((px - x0) / k + lo + xc), yy = Math.max(-20, Y(ev)); on ? g.lineTo(px, yy) : g.moveTo(px, yy); on = true; if (yy <= -20) break; } g.stroke();
      FX.line(g, [0, y0], [x1, y0], C.ink, 1); var every = [1, 2, 5].filter(function (n) { return n * k >= 30; })[0] || 10;
      /* going by this fast the numbers would only flicker, so they step out until it slows down */
      var calmly = f.fade('ta', Math.abs(xc - (f.snap || f.xc == null ? xc : f.xc)) * k < 14); f.xc = xc;
      for (i = Math.ceil(lo + xc); i <= hi + xc; i++) { var tx = X(i), ta = calmly * FX.ramp(tx, 8, 20) * FX.ramp(Math.min.apply(null, pos.map(function (p) { return Math.abs(X(p) - tx); })), 16, 27); if (ta > 0) { g.globalAlpha = ta; FX.line(g, [tx, y0], [tx, y0 + 5], C.ink, 1); if (i % every === 0) FX.text(g, FX.num(i), tx, y0 + 19, { size: 15, col: C.mute, halo: 0 }); g.globalAlpha = 1; } }
      for (i = 0; i < 3; i++) {
        var x = X(pos[i]), yt = Math.max(-10, Y(val[i] * S.rod)), K = FX.look(i), here = shown[i]; if (!here) continue; g.globalAlpha = here;
        if (y0 - yt > 0.5) { g.fillStyle = K.fill; g.fillRect(x - rw, yt, rw * 2, y0 - yt); g.strokeStyle = K.edge; g.lineWidth = 1; g.strokeRect(x - rw + 0.5, yt + 0.5, rw * 2 - 1, y0 - yt - 0.5); }
        if (S.rod > 0.35) { var over = Y(val[i]) < 14, lab = S.d === 0 && S.view < 2 ? FX.pct(val[i]) : sci(val[i]), ly = Math.max(18, Math.min(yt - 15, y0 - 20)), ls = nar ? 14 : 17, rt = over && i === 0; g.font = FX.font(ls, 600); var tw = g.measureText(lab + (over ? ' ↑' : '')).width, side = i === 0 && !over ? 1 - FX.ramp(y0 - yt, 24, 64) : 0, lx = Math.max(x + (rt ? rw + 6 : -rw - 5 + side * (tw + rw * 2 + 10)), rt ? 0 : tw + 4); var vo = f.near('v' + i, (rt ? lx + tw : lx) - x, 0); g.globalAlpha = here * FX.ramp(S.rod, 0.35, 0.6) * f.fade('o' + i, !(mid && over)); FX.text(g, lab + (over ? ' ↑' : ''), Math.max(x + vo[0], tw + 4), ly, { size: ls, weight: 600, align: 'right' }); }
        g.globalAlpha = 1;
      }
      g.restore();
      /* the bar and its three rings */
      var by = y0 + 48, xs = pos.map(X), a = Math.min.apply(null, xs), b = Math.max.apply(null, xs);
      g.save(); g.beginPath(); g.rect(0, 0, x1 + 40, H); g.clip();
      for (i = 0; i < 3; i++) { g.globalAlpha = shown[i]; FX.line(g, [xs[i], y0], [xs[i], by], C.ink, 1); g.globalAlpha = 1; }
      FX.line(g, [Math.max(a, -20) - 2, by], [b + 2, by], at && at.bar ? C.green : C.ink, at && at.bar ? 6 : 4);
      var ls2 = spread(xs, nar ? 46 : 58, x0);
      for (i = 0; i < 3; i++) {
        x = xs[i]; here = shown[i]; if (here < 1) { g.globalAlpha = 1 - here; FX.text(g, '← ' + N[i], 0, by + 21, { align: 'left', size: nar ? 15 : 17 }); g.globalAlpha = 1; } if (!here) { delete f.lb['c' + i]; continue; } g.globalAlpha = here;
        FX.ring(g, [x, y0 + 20], at && at.i === i, 9);
        g.font = FX.font(nar ? 15 : 17, 600); var hw = Math.max(g.measureText(N[i]).width, g.measureText(score(S.z[i])).width) / 2 + 2, tx2 = FX.clamp(x + f.near('c' + i, ls2[i] - x, 0)[0], hw, x1 + 40 - hw);
        FX.text(g, N[i], tx2, by + 20, { size: nar ? 15 : 17 }); FX.text(g, score(S.z[i]), tx2, by + 41, { size: nar ? 15 : 17, weight: 600 }); g.globalAlpha = 1;
      }
      g.restore();
      if (S.stack > 0) {
        var acc = 0; g.save(); g.beginPath(); g.rect(gx - 1, 0, gw + 2, y0 + 2); g.clip();
        for (i = 0; i < 3; i++) {
          var s0 = Math.max(-30, Y(acc)), s1 = Math.max(-31, Y(acc + val[i])), sx = FX.lerp(X(pos[i]) - rw, gx, S.stack), sw = FX.lerp(rw * 2, gw, S.stack), dyy = (1 - S.stack) * (y0 - s0), hh = Math.max(0.6, s0 - s1); acc += val[i]; K = FX.look(i);
          if (S.stack < 1) { g.restore(); g.save(); }
          g.fillStyle = K.fill; g.fillRect(sx, s1 + dyy, sw, hh); if (hh > 2) { g.strokeStyle = K.edge; g.lineWidth = 1; g.strokeRect(sx + 0.5, s1 + dyy + 0.5, sw - 1, hh - 1); }
          var vt = Math.max(s1, 34), na = FX.ramp(S.stack, 0.92, 1) * f.fade('m' + i, s0 - vt > 27); if (na > 0) { g.globalAlpha = na; FX.text(g, N[i], gx + gw / 2, (s0 + vt) / 2, { col: K.on, halo: 0, size: nar ? 15 : 17 }); g.globalAlpha = 1; }
        }
        g.restore();
        if (S.stack > 0.9) { var yt2 = Y(tot); g.globalAlpha = FX.ramp(S.stack, 0.9, 1); if (yt2 < 34) { g.fillStyle = C.paper; g.fillRect(gx - 30, 0, gw + 40, 34); } FX.text(g, (nar ? '' : 'total ') + sci(tot), Math.min(gx + gw / 2, W - (nar ? 34 : 60)), S.d === 0 && S.view < 2 ? yb - 16 : Math.max(16, Math.min(yt2, yb) - 16), { size: nar ? 14 : 17, weight: 600 }); g.globalAlpha = 1; }
      }
      g.strokeStyle = C.ink; g.lineWidth = 1; g.strokeRect(gx - 0.5, Math.round(yb) - 0.5, gw + 1, y0 - Math.round(yb) + 1);
      var rest = f.fade('rest', Math.abs(S.d) < 0.02) * (1 - FX.ramp(S.view, 1.2, 2)) * FX.ramp(S.stack, 0.92, 1); if (!nar && rest > 0) for (i = 0, acc = 0; i < 3; i++) { var my = Y(acc + val[i] / 2), th = y0 - Y(val[i]); acc += val[i]; var sa = rest * (1 - FX.ramp(th, 20, 30)) * FX.ramp(val[i], 0.0004, 0.002); if (sa > 0) { g.globalAlpha = sa; FX.line(g, [gx - 22, my], [gx - 2, my], C.ink, 1); FX.text(g, N[i], gx - 28, my, { size: 17, align: 'right' }); g.globalAlpha = 1; } }
      FX.text(g, nar ? '100%' : '1 = 100%', gx + gw / 2, y0 + 19, { size: 15, col: C.mute });
      var ga = f.fade('go', S.go && Math.abs(S.d) > 0.03); if (ga > 0) { var bx = Math.min(b + 16, x1 - 60); g.globalAlpha = ga; FX.text(g, (S.d >= 0 ? '← ' : '') + FX.num(Math.abs(S.d), Math.abs(S.d) > 20 ? 0 : 2) + ' to go' + (S.d < 0 ? ' →' : ''), bx, by, { size: 15, align: 'left', col: C.ink }); g.globalAlpha = 1; }
      panel(f, S); return more;
    }
  });
  /* Three names that never sit on one another, however close the scores are. */
  function spread(xs, gap, lo) {
    var o = [0, 1, 2].sort(function (a, b) { return xs[a] - xs[b] || b - a; }), p = xs.slice(), n, k;
    for (n = 0; n < 12; n++) for (k = 1; k < 3; k++) { var a = o[k - 1], b = o[k], d = gap - (p[b] - p[a]); if (d > 0 && xs[a] >= lo) { p[a] -= d / 2; p[b] += d / 2; } }
    var m = 24 - Math.min.apply(null, p.filter(function (v, i) { return xs[i] >= lo; })); return m > 0 ? p.map(function (v) { return v + m; }) : p;
  }
  function panel(f, S) {
    var key = S.z.join() + S.T + S.told; if (key === f.pk) return; f.pk = key;
    var y = S.z.map(function (v) { return v / S.T; }), p = FX.softmax(y), L = lse(y);
    f.$$('.odds tbody tr').forEach(function (r, i) { r.querySelector('output').textContent = score(S.z[i]); r.children[2].textContent = S.told ? FX.pct(p[i]) : '?'; });
    f.$('#combSlide').style.visibility = S.told ? 'visible' : 'hidden';
    f.$('#combSlide').textContent = L >= 0 ? 'Slide left ' + L.toFixed(2) + ', dividing each height by ' + sci(Math.exp(L)) + '.' : 'Slide right ' + (-L).toFixed(2) + ', multiplying each height by ' + sci(Math.exp(-L)) + '.';
    var up = y[0] >= y[1], hi = N[up ? 0 : 1], lo = N[up ? 1 : 0]; f.$('#combRatio').style.visibility = S.told ? 'visible' : 'hidden'; f.$('#combRatio').innerHTML = Math.abs(y[0] - y[1]) < 1e-4 ? '<em>Hours</em> and <em>days</em> are equally likely.' : '<em>' + hi[0].toUpperCase() + hi.slice(1) + '</em> is ' + sci(Math.exp(Math.abs(y[0] - y[1]))) + ' times as likely as <em>' + lo + '</em>.';
    f.$('#combTo').textContent = S.T.toFixed(S.T < 1 ? 2 : 1); f.sl(Math.log10(S.T));
  }
})();
