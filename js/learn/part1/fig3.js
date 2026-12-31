/* 3. The embedding table to scale, from one cell to all 409.6 million. */
(function () {
  'use strict';
  var C = FX.C, ROWS = 100000, COLS = 4096, CW = 104, CH = 26, SPEND = 4417, K = 12, K0 = -1.2;
  /* Every value comes from this, so a cell is the same whenever you come back to it. */
  function val(r, c) {
    var h = Math.imul(r + 1, 0x9e3779b1) ^ Math.imul(c + 1, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
    return ((h >>> 0) / 4294967296) * 2 - 1;
  }
  var off = document.createElement('canvas'), og = off.getContext('2d'), img = null, buf = null;
  /* Backing up around a fixed point, so the row we started on can be followed. */
  function between(a, b, k) {
    var h = Math.pow(2, k), h0 = Math.pow(2, a.k), h1 = Math.pow(2, b.k), u = Math.abs(h1 - h0) < 1e-9 ? 1 : (h - h0) / (h1 - h0);
    return { k: k, x: FX.lerp(a.x, b.x, u), y: FX.lerp(a.y, b.y, u) };
  }
  function cellView() { return { k: K0, x: 0.5, y: SPEND + 0.5 }; }
  function rowView(x) { return { k: 0, x: x, y: SPEND + 0.5 }; }
  function all() { return { k: K, x: COLS / 2, y: ROWS / 2 }; }
  function home(f) { return ((f.W || 1200) / 2 - f.left) / CW; }
  FX.figure('table', {
    dur: 30, state: { v: { k: 0, x: 0, y: 0 }, pull: 0 },
    /* when the picture in each step starts moving, and when it has stopped */
    play: [[0, 0], [4, 6.6], [7, 12.1], [12.5, 17.98], [18, 22.98], [23, 24.5], [26, 28.7]],
    soft: { big: 0, hush: 0 },
    caps: [
      [0, 'This single cell holds one parameter.'],
      [4, 'The token ID for <em>spend</em> selects this row.'],
      [7, 'All 4,096 numbers across this row make up the embedding for <em>spend</em>.'],
      [12.5, 'Now let’s zoom out to see the rest of the table.'],
      [18, 'By now, the whole row for <em>spend</em> is thinner than a pixel.'],
      [23, 'If each cell were 2 cm wide and 0.5 cm tall, the whole table would stand 500 meters tall, taller than the Empire State Building.'],
      [26, 'Even in a different sentence, the table still returns this exact same row for <em>spend</em>.']
    ],
    freeCap: 'Drag to pan, or tap anywhere when zoomed out to jump straight in.',
    init: function (f, S) {
      f.left = 150;
      f.zr = f.slide('#zoomRange', function (k) { f.go = null; S.v = k > 7 ? between({ k: 7, x: Math.min(S.v.x, COLS), y: S.v.y }, all(), k) : { k: k, x: S.v.x, y: S.v.y }; lim(S); }, function () { return f.$('#cellsNow').textContent + ' numbers in view'; });
      f.press('#goCell', function () { f.go = cellView(); }); f.press('#goRow', function () { f.go = rowView(home(f)); }); f.press('#goAll', function () { f.go = all(); });
      f.$$('.copies code').forEach(function (d) { var s = []; for (var i = 0; i < 3; i++) s.push(FX.num(val(SPEND, i), 3)); d.textContent = s.join('  ') + '  …'; });
      f.tap(function (p) { if (S.v.k < 0.5 || !f.take()) return; var s = Math.pow(2, S.v.k), x = S.v.x + (p.x - f.W / 2) / CW * s, y = S.v.y + (p.y - f.H / 2) / CH * s; if (x >= 0 && x <= COLS && y >= 0 && y <= ROWS) f.go = { k: 0, x: edge(x), y: Math.floor(y) + 0.5 }; });
      /* whole rows and whole columns, so nothing is left half showing */
      function edge(x) { var h = home(f); return FX.clamp(Math.round(x - h), 0, COLS - 1) + h; }
      function pan(dx, dy) { f.go = null; var s = Math.pow(2, S.v.k); S.v = { k: S.v.k, x: S.v.x - dx / CW * s, y: S.v.y - dy / CH * s }; lim(S); }
      FX.drag(f, { hit: function () { return { pan: 1 }; }, move: function (k, p, dx, dy) { pan(dx, dy); }, end: function () { if (Math.abs(S.v.k) < 0.3 && !f.go) f.go = { k: S.v.k, x: edge(S.v.x), y: Math.floor(S.v.y) + 0.5, quick: 1 }; }, keys: function (x, y) { pan(-x * CW, -y * CH); } });
    },
    resize: function (f) {
      K = Math.log2(ROWS * CH / (f.H - 60)); f.$('#zoomRange').max = K; K0 = f.W < 600 ? -0.5 : -1.2; f.$('#zoomRange').min = K0;
      f.left = Math.max(f.W < 600 ? 108 : 150, f.$('.told').offsetLeft - f.stage.offsetLeft);
      off.width = Math.ceil(f.W); off.height = Math.ceil(f.H); img = og.createImageData(off.width, off.height); buf = new Uint32Array(img.data.buffer);
      if (!f.free) f.o.at(f, f.t, f.S);
    },
    at: function (f, t, S) {
      var h = home(f);
      if (t < 7) { var a = cellView(), b = rowView(h); S.v = between(a, b, FX.kf(t, [[4, a.k], [6.4, b.k]])); if (t >= 6.4) S.v = b; }
      else if (t < 12.5) S.v = rowView(FX.kf(t, [[7, h], [12, COLS - h + 1]]));
      else if (t < 26) S.v = between(rowView(COLS - h + 1), all(), t < 18 ? glide(t, 12.5, 17.9) * K * 0.52 : K * (0.52 + 0.48 * glide(t, 18, 22.9)));
      else S.v = between(all(), rowView(h), K * (1 - FX.ramp(t, 26, 28.4)));
      /* going this fast, single cells would only flicker, so they settle toward one tone */
      S.hush = FX.ramp(t, 7.1, 7.9) * (1 - FX.ramp(t, 11.2, 11.9));
      S.pull = t >= 28.6; S.big = FX.ramp(t, 23, 24.4); lim(S);
    },
    take: function (f, S) { S.big = 1; S.hush = 0; f.go = f.from = null; },
    tick: function (f, dt, S) {
      if (!f.go) return false;
      var d = f.go, v = S.v;
      if (!f.from || f.from.to !== d) f.from = { to: d, a: { k: v.k, x: v.x, y: v.y }, t: 0, T: d.quick ? 0.25 : 0.7 + Math.abs(d.k - v.k) * 0.28 };
      f.from.t += dt; var u = FX.ease(f.from.t / f.from.T), a = f.from.a;
      S.v = Math.abs(d.k - a.k) < 0.01 ? { k: d.k, x: FX.lerp(a.x, d.x, u), y: FX.lerp(a.y, d.y, u) } : between(a, d, FX.lerp(a.k, d.k, u));
      if (f.from.t >= f.from.T) { S.v = { k: d.k, x: d.x, y: d.y }; f.go = f.from = null; }
      lim(S); return true;
    },
    draw: function (f, g, S) {
      var v = S.v, z = Math.pow(2, -v.k), w = CW * z, h = CH * z, W = f.W, H = f.H, most = FX.lerp(0.2, 0.5, FX.ramp(v.k, 0, 3)), quiet = 1 - 0.9 * (S.hush || 0), ta = FX.clamp((h - 19) / 5, 0, 1) * (1 - (S.hush || 0));
      var X = function (c) { return W / 2 + (c - v.x) * w; }, Y = function (r) { return H / 2 + (r - v.y) * h; };
      var r0 = Math.max(0, Math.floor(v.y - H / 2 / h)), r1 = Math.min(ROWS - 1, Math.floor(v.y + H / 2 / h)), c0 = Math.max(0, Math.floor(v.x - W / 2 / w)), c1 = Math.min(COLS - 1, Math.floor(v.x + W / 2 / w)), r, c, i;
      var tone = []; for (i = 0; i <= 32; i++) tone.push(FX.mix(C.paper, C.ink, i / 32 * most));
      var sy = Y(SPEND), x0 = Math.max(-2, X(0)), x1 = Math.min(W + 2, X(COLS));
      if (h >= 9) {
        for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) {
          var q = val(r, c); g.fillStyle = r === SPEND ? C.pen : tone[Math.round((q * quiet + 1) * 16)]; g.fillRect(X(c), Y(r), w - 1, h - 1);
          if (ta > 0) g.globalAlpha = ta, FX.text(g, FX.num(q, 3), X(c) + w - Math.min(14, w * 0.12), Y(r) + h / 2, { size: Math.min(h * 0.58, 32), mono: 1, align: 'right', halo: 0, col: r === SPEND ? C.onPen : C.ink }), g.globalAlpha = 1;
        }
      } else {
        /* One sample for each pixel, with only as much contrast as the average of the cells under it would have. */
        var pw = off.width, ph = off.height, amp = 1 / Math.sqrt(Math.max(1, 1 / w) * Math.max(1, 1 / h)), P = FX.rgb(C.paper), I = FX.rgb(FX.mix(C.paper, C.ink, most)), px, py; i = 0;
        for (py = 0; py < ph; py++) {
          r = Math.floor(v.y + (py + 0.5 - H / 2) / h);
          for (px = 0; px < pw; px++, i++) {
            c = Math.floor(v.x + (px + 0.5 - W / 2) / w);
            if (r < 0 || r >= ROWS || c < 0 || c >= COLS) { buf[i] = 0; continue; }
            var t = (val(r, c) * amp + 1) / 2;
            buf[i] = 0xff000000 | ((P[2] + (I[2] - P[2]) * t) << 16) | ((P[1] + (I[1] - P[1]) * t) << 8) | (P[0] + (I[0] - P[0]) * t);
          }
        }
        og.putImageData(img, 0, 0); g.drawImage(off, 0, 0, pw, ph);
        if (h >= 1) { g.fillStyle = C.pen; g.fillRect(x0, sy, x1 - x0, h); { FX.line(g, [x0, sy], [x1, sy], C.green, 1); FX.line(g, [x0, sy + h], [x1, sy + h], C.green, 1); } }
      }
      if (v.k < K0 / 2) { g.globalAlpha = FX.clamp((K0 / 2 - v.k) / 0.2, 0, 1); g.strokeStyle = C.ink; g.lineWidth = 4; g.strokeRect(X(0) - 0.5, sy - 0.5, w, h); g.globalAlpha = 1; }
      var narrow = W < 600, gut = f.left * FX.ramp(h, 9, 18) * (v.k < 0 ? FX.ramp(v.k, K0 * 0.8, 0) : 1), lx = Math.max(X(0), gut) - 12;
      if (X(0) < gut) { g.clearRect(0, 0, gut, H); FX.line(g, [gut - 0.5, 0], [gut - 0.5, H], C.rest, 1); }
      if (h >= 19 && lx > 20) { g.globalAlpha = FX.clamp((h - 19) / 5, 0, 1); for (r = r0; r <= r1; r++) if (r !== SPEND) FX.text(g, r.toLocaleString('en-US'), lx, Y(r) + h / 2, { align: 'right', size: narrow ? 13 : 15, mono: 1, col: C.mute, halo: 0 }); g.globalAlpha = 1; }
      if (h > 4 && lx > 12) {
        var sz = W < 350 ? 13 : narrow ? 14 : 17, no = SPEND.toLocaleString('en-US'), un = FX.ramp(h, 16, 23), la = FX.ramp(h, 4, 7) * FX.ramp(lx, 12, 40); g.font = FX.font(sz, 600); var nw = g.measureText(' ' + no).width;
        g.globalAlpha = la; FX.text(g, 'spend', lx - nw * un, sy + h / 2, { align: 'right', weight: 600, size: sz, halo: 0, in: f }); g.globalAlpha = la * un; if (un > 0) FX.text(g, no, lx, sy + h / 2, { align: 'right', weight: 600, size: sz, halo: 0 }); g.globalAlpha = 1;
      }
      if (h < 1) {
        var my = FX.clamp(sy, 16, H - 16), a = FX.ramp(v.k, 4.6, 5.4), tx = Math.max(X(0), 0), beside = f.fade('by', tx > 90); g.globalAlpha = a * beside;
        if (beside > 0) { FX.line(g, [tx - 44, my], [tx, my], C.green, 2); FX.text(g, 'spend', tx - 50, my, { align: 'right', weight: 600, size: 17, in: f }); }
        g.globalAlpha = a * (1 - beside); if (beside < 1) { FX.line(g, [x0, my], [x1, my], C.green, 1); FX.pen(g, 'spend is in here, ' + h.toFixed(h < 0.1 ? 3 : 2) + ' pixels tall', narrow ? 24 : f.left, my, { align: 'left', size: narrow ? 15 : 17 }); }
        g.globalAlpha = 1;
      }
      var e = FX.ramp(v.k, K - 1.1, K - 0.3);
      if (e > 0) {
        g.globalAlpha = e; g.strokeStyle = C.ink; g.lineWidth = 1; g.strokeRect(X(0) - 0.5, Y(0) - 0.5, COLS * w + 1, ROWS * h + 1);
        FX.text(g, '100,000 rows', X(COLS) + 16, H / 2 - 13, { align: 'left', size: narrow ? 15 : 17, weight: 600 }); FX.text(g, 'one for each token', X(COLS) + 16, H / 2 + 13, { align: 'left', size: narrow ? 13 : 17, col: C.mute, in: f });
        FX.text(g, '4,096 columns', X(0), Y(ROWS) + 17, { size: 15, col: C.mute, align: 'left', in: f });
        /* 443 meters to the tip, on the same scale as 500 meters of rows */
        if (S.big) { g.globalAlpha = e * S.big; var m = ROWS * h / 500, bx = X(0) - (narrow ? 12 : 60) - 65 * m, by = Y(ROWS); g.beginPath(); [[-65, 0], [-65, 25], [-52, 25], [-52, 85], [-40, 85], [-40, 105], [-30, 105], [-30, 320], [-21, 320], [-21, 345], [-14, 345], [-14, 368], [-6, 368], [-6, 381], [-1.2, 381], [-0.6, 443], [0.6, 443], [1.2, 381], [6, 381], [6, 368], [14, 368], [14, 345], [21, 345], [21, 320], [30, 320], [30, 105], [40, 105], [40, 85], [52, 85], [52, 25], [65, 25], [65, 0]].forEach(function (p, i) { var q = [bx + p[0] * m, by - p[1] * m]; i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); g.fillStyle = C.ink; g.fill(); var es = narrow ? 'Empire State' : 'Empire State Building'; g.font = FX.font(15); FX.text(g, es, Math.min(bx + g.measureText(es).width / 2, X(0) - 14), by + 17, { size: 15, col: C.mute, align: 'right', in: f }); }
        g.globalAlpha = 1;
      }
      var n = Math.max(0, Math.min(X(COLS), W) - Math.max(X(0), 0)) / w * Math.max(0, Math.min(Y(ROWS), H) - Math.max(Y(0), 0)) / h;
      f.$('#cellsNow').textContent = Math.round(v.k > K - 0.02 ? ROWS * COLS : n).toLocaleString('en-US');
      var ca = Math.max(0, Math.floor(v.x + (gut - W / 2) / w)) + 1, cb = Math.min(COLS, Math.ceil(v.x + W / 2 / w));
      f.$('#colNow').textContent = h >= 5 && x1 > 0 ? (cb > ca ? ', from column ' + ca.toLocaleString('en-US') + ' to ' : ', all in column ') + cb.toLocaleString('en-US') : '';
      f.$('.copies').style.visibility = S.pull ? 'visible' : 'hidden'; f.zr(v.k);
    }
  });
  /* steady speed with a soft start and a soft stop */
  function glide(t, a, b) { var u = FX.clamp((t - a) / (b - a), 0, 1), e = 0.12, v = 1 / (1 - e); return u < e ? v * u * u / (2 * e) : u > 1 - e ? 1 - v * (1 - u) * (1 - u) / (2 * e) : v * (u - e / 2); }
  function lim(S) { S.v.k = FX.clamp(S.v.k, K0, K); S.v.x = FX.clamp(S.v.x, 0, COLS); S.v.y = FX.clamp(S.v.y, 0, ROWS); }
})();
