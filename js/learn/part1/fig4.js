/* 4. Three-number embeddings, learning from 54 sentences by gradient descent. */
(function () {
  'use strict';
  var C = FX.C, G = MODELS.GROUPS, NEW = MODELS.NEW_WORD, NOUNS = [].concat(G.time, G.money, G.animals), ROWS = ['hours', 'days', 'money', 'dog', NEW];
  var LEARN = 1200, TOTAL = 3000, rec = null, base = null, before, after, seed = 3, plain = new MODELS.WordModel(1), IDX = {}, V3 = plain.V * 3;
  NOUNS.concat([NEW]).forEach(function (w) { IDX[w] = plain.id[w]; });
  function groupOf(w) { return w === NEW ? 'new' : Object.keys(G).filter(function (k) { return G[k].indexOf(w) >= 0; })[0]; }
  function look(k) { return { time: [C.ink, C.ink], money: [C.paper, C.ink], animals: [C.rest, C.rest], new: [C.pen, C.green] }[k]; }
  function snap(n) { var l = rec.last; return { E: rec.E.subarray(n * V3, (n + 1) * V3), last: l[n * 4] < 0 ? null : [l[n * 4], l[n * 4 + 1], l[n * 4 + 2], l[n * 4 + 3]], where: n > LEARN ? 'time' : null, sents: n > LEARN ? after : before }; }
  function live(S) { var from = S.n > LEARN ? rec.end : base, m = new MODELS.WordModel(rec.seed); m.E.set(from.E); m.U.set(from.U); m.step = from.step; m.r = MODELS.rng(99); if (S.n > LEARN) m.setCorpus('time'); else S.n = LEARN; return m; }
  function stepAt(t) {
    if (t < 4) return 0;
    if (t < 13) return 1 + (LEARN - 1) * Math.pow((t - 4) / 9, 3);
    if (t < 17) return LEARN;
    return LEARN + (TOTAL - LEARN) * Math.pow(FX.clamp((t - 17) / 6.3, 0, 1), 1.5);
  }
  /* Each path is a running average, because every single step of training jitters. */
  var KN = 160, NAMED = NOUNS.concat([NEW]), path = {}, look3 = { yaw: 0.6, box: [-1, 1, -1, 1] };
  function nAt(k) { return Math.round(TOTAL * Math.pow(k / KN, 1.5)); }
  function kAt(n) { return KN * Math.pow(n / TOTAL, 1 / 1.5); }
  function trace() {
    NAMED.forEach(function (w) {
      var o = IDX[w] * 3, P = path[w] = [];
      for (var k = 0; k <= KN; k++) { var n = nAt(k), r = Math.min(Math.ceil(n * 0.22 + 4), n), a = [0, 0, 0]; if (w === NEW) r = Math.min(r, Math.abs(n - LEARN)); var hi = Math.min(TOTAL, n + r); for (var i = n - r; i <= hi; i++) for (var c = 0; c < 3; c++) a[c] += rec.E[i * V3 + o + c]; P.push(a.map(function (v) { return v / (hi - n + r + 1); })); }
    });
    /* the side to look from, where the three groups are farthest apart */
    var cam = new FX.Cam(), best = -1; cam.s = 1; cam.pitch = 0.35;
    for (var y = 0; y < 6.28; y += 0.05) {
      cam.yaw = y; cam.set(); var q = [G.time, G.money, G.animals].map(function (ws) { return cam.p(path[ws[0]][KN]); }), d = 9, b = [9, -9, 9, -9];
      for (var i = 0; i < 3; i++) for (var j = 0; j < i; j++) d = Math.min(d, Math.hypot((q[i][0] - q[j][0]) * 1.5, q[i][1] - q[j][1]));
      if (d <= best) continue; best = d; look3.yaw = y;
      NAMED.forEach(function (w) { path[w].forEach(function (p) { var s = cam.p(p); b[0] = Math.min(b[0], s[0]); b[1] = Math.max(b[1], s[0]); b[2] = Math.min(b[2], s[1]); b[3] = Math.max(b[3], s[1]); }); }); look3.box = b;
    }
    /* the view starts close and backs away as the words travel */
    cam.yaw = look3.yaw; cam.set(); var acc = [9, -9, 9, -9]; look3.grow = [];
    for (var k = 0; k <= KN; k++) { NAMED.forEach(function (w) { if (w === NEW && nAt(k) < LEARN) return; var s = cam.p(path[w][k]); acc[0] = Math.min(acc[0], s[0]); acc[1] = Math.max(acc[1], s[0]); acc[2] = Math.min(acc[2], s[1]); acc[3] = Math.max(acc[3], s[1]); }); look3.grow.push(acc.slice()); }
  }
  function place(w, n) { var k = kAt(n), i = Math.min(KN - 1, Math.floor(k)), u = k - i, a = path[w][i], b = path[w][i + 1]; return [0, 1, 2].map(function (c) { return a[c] + (b[c] - a[c]) * u; }); }
  var f = FX.figure('learn', {
    dur: 26, needs: true, state: { yaw: 0, pitch: 0.35, n: 0, trail: [], old: 1, showNew: 0 },
    /* when the picture in each step starts moving, and when it has stopped */
    play: [[0, 0], [4, 8.98], [9, 12.98], [13, 14.1], [17, 23.4], [26, 26]],
    blend: { yaw: 0, pitch: 0, old: 0, showNew: 0, n: 0 },
    keep: function (f, S) { return { E: Float32Array.from(S.snap.E), box: f.box.slice() }; },
    mix: function (f, S, old, a, was) { was.snap = S.snap; var E = Float32Array.from(S.snap.E); for (var i = 0; i < E.length; i++) E[i] += (old.E[i] - E[i]) * a; S.snap = { E: E, last: was.snap.last, where: was.snap.where, sents: was.snap.sents }; f.lean = a; },
    caps: [
      [0, 'Before training starts, the nine words sit wherever their random numbers placed them. Contour rings mark where they bunch together like islands on a map.'],
      [4, 'After each training step, the numbers shift so each word gets better at predicting the words before and after it.'],
      [9, 'None of the words are labeled, so related words end up on the same island purely from the neighboring words they share.'],
      [13, 'Next, a made-up word, <em>blicket</em>, starts out at random coordinates.'],
      [17, 'Training continues with <em>blicket</em> in five sentences like “we spend blicket waiting.”'],
      [23.5, 'It settles beside <em>hours</em>, <em>days</em>, and <em>weeks</em> just from the words around it.']
    ],
    freeCap: 'Drag any word off its island and let go, or move <em>blicket</em> into different sentences.',
    init: function (f, S) {
      f.cam = new FX.Cam(); f.lab = {};
      f.view = function () {
        var k = Math.min(kAt(Math.min(S.n, TOTAL)), KN), i = Math.min(KN - 1, Math.floor(k)), u = k - i, a = look3.grow[i], z = look3.grow[i + 1], e = look3.box, mx = f.W < 460 ? 62 : 120, sq = 0.3;
        var b = f.free ? f.box || (f.box = e) : [0, 1, 2, 3].map(function (j) { return FX.lerp(FX.lerp(a[j], z[j], u), e[j], sq); }); if (!f.free && f.ga > 0 && f.old && f.old.more && f.lean) b = b.map(function (v, j) { return FX.lerp(v, f.old.more.box[j], f.lean); }); f.lean = 0; f.box = b;
        f.fit = Math.min((f.W - 2 * mx) / (b[1] - b[0]), (f.H - (f.W < 460 ? 100 : 170)) / (b[3] - b[2])); return b;
      };
      /* the frame that holds every word from where the reader is looking */
      f.need = function () {
        var c = new FX.Cam(); c.s = 1; c.yaw = S.yaw; c.pitch = S.pitch; c.set(); var a = [9, -9, 9, -9], e = look3.box, least = Math.max(e[1] - e[0], e[3] - e[2]) * 0.4;
        function hold(p) { var q = c.p(p); a[0] = Math.min(a[0], q[0]); a[1] = Math.max(a[1], q[0]); a[2] = Math.min(a[2], q[1]); a[3] = Math.max(a[3], q[1]); }
        NAMED.forEach(function (w) { if (w === NEW && S.showNew < 0.5) return; var i = IDX[w] * 3, E = S.snap.E; hold([E[i], E[i + 1], E[i + 2]]); if (S.old > 0.5) for (var k = w === NEW ? Math.ceil(kAt(LEARN)) : 0; k < Math.min(kAt(S.n), KN); k += 8) hold(path[w][k]); });
        [0, 2].forEach(function (j) { var gap = least - (a[j + 1] - a[j]); if (gap > 0) { a[j] -= gap / 2; a[j + 1] += gap / 2; } }); return a;
      };
      f.press('[data-where]', function (b) { if (!S.m) S.m = live(S); S.m.setCorpus(b.dataset.where); S.run = 2600; S.showNew = 1; S.star = NEW; S.trail = [spot(NEW)]; S.fade = 1; });
      function spot(w) { var i = IDX[w] * 3, E = S.snap.E; return [E[i], E[i + 1], E[i + 2]]; }
      f.$('#reseed').onclick = function () { if (!f.ok()) return; seed = seed % 9 + 1; ask(1); };
      function turn(x, y) { S.yaw += x; S.pitch = FX.clamp(S.pitch + y, -1.3, 1.3); }
      /* Pull a word off its island and let go. The training that put it there puts it back. */
      FX.drag(f, {
        hit: function (p) { var best = { spin: 1 }, bd = p.touch ? 24 : 20; NAMED.forEach(function (w) { if (w === NEW && S.showNew < 0.5) return; var i = IDX[w] * 3, E = S.snap.E, q = f.cam.p([E[i], E[i + 1], E[i + 2]]), d = Math.hypot(q[0] - p.x, q[1] - p.y); if (d < bd) { bd = d; best = { w: w }; } }); return best; },
        start: function (k, p) { if (!k.w) return; var q = f.cam.p(spot(k.w)); k.o = [q[0] - p.x, q[1] - p.y]; S.star = k.w; if (!S.m) S.m = live(S); S.run = 0; S.disp.set(S.snap.E); S.m.E.set(S.snap.E); S.fade = 1; S.trail = [spot(k.w)]; },
        move: function (k, p, dx, dy) {
          if (k.spin) { turn(dx * 0.008, dy * 0.006); return; }
          var c = f.cam, i = IDX[k.w] * 3, z = c.p(spot(k.w)), a = (FX.clamp(p.x + k.o[0], 20, f.W - 20) - z[0]) / c.s, b = -(FX.clamp(p.y + k.o[1], 20, f.H - 20) - z[1]) / c.s; for (var j = 0; j < 3; j++) { S.disp[i + j] += c.r[j] * a + c.u[j] * b; S.m.E[i + j] = S.disp[i + j]; }
          S.snap = { E: Float32Array.from(S.disp), last: null, where: S.m.where, sents: S.m.sentences }; S.trail = S.trail.slice(0, 1).concat([spot(k.w)]);
        },
        end: function (k) { if (k.w) S.run = 1400; },
        keys: function (x, y) { turn(x * 0.12, y * 0.1); } });
    },
    at: function (f, t, S) {
      S.star = null; var at = stepAt(t); S.n = Math.floor(at); S.snap = snap(S.n); S.snap.E = Float32Array.from(S.snap.E); NAMED.forEach(function (w) { S.snap.E.set(place(w, at), IDX[w] * 3); }); S.old = 1; S.fade = 0; S.trail = []; f.view(); S.m = null; S.run = 0; S.showNew = FX.ramp(t, 13, 14); S.yaw = look3.yaw; S.pitch = 0.35;
    },
    take: function (f, S) { S.m = null; S.run = 0; S.disp = Float32Array.from(S.snap.E); },
    /* It trains until it has settled, and then it stops. */
    tick: function (f, dt, S) {
      var moved = false; if (!(f.held && f.held.w)) { var b = f.need(), e = FX.calm ? 1 : 1 - Math.exp(-dt * 7), span = f.box[1] - f.box[0]; f.box = f.box.map(function (v, j) { if (Math.abs(b[j] - v) > span * 0.003) moved = true; return v + (b[j] - v) * e; }); }
      if (!S.m) return moved;
      var n = Math.min(S.run || 0, FX.calm ? 2600 : 7), i, far = 0; for (i = 0; i < n; i++) { S.m.train(0.5, 16); S.n++; } S.run -= n;
      for (i = 0; i < V3; i++) { var d = S.m.E[i] - S.disp[i]; far = Math.max(far, Math.abs(d)); S.disp[i] += d * (FX.calm ? 1 : 0.08); }
      if (S.fade && S.old > 0) { S.old = Math.max(0, S.old - (FX.calm ? 1 : dt * 2)); if (n === 0 && far < 1e-3) return true; }
      if (!n && far < 1e-3) return moved;
      S.snap = { E: Float32Array.from(S.disp), last: n ? S.m.last : null, where: S.m.where, sents: S.m.sentences };
      var si = IDX[S.star] * 3, now = [S.disp[si], S.disp[si + 1], S.disp[si + 2]], end = S.trail[S.trail.length - 1]; if (S.star && end && Math.hypot(now[0] - end[0], now[1] - end[1], now[2] - end[2]) > 18 / f.fit) S.trail.push(now);
      return true;
    },
    draw: function (f, g, S) {
      var b = f.view(), c = f.cam, E = S.snap.E, W = f.W, H = f.H, i, nar = W < 460; c.s = f.fit; c.cx = W / 2 - (b[0] + b[1]) / 2 * c.s; c.cy = H / 2 - (b[2] + b[3]) / 2 * c.s; c.yaw = S.yaw; c.pitch = S.pitch; c.set();
      var o = c.p([0, 0, 0]), at = Math.min(kAt(Math.min(S.n, TOTAL)), KN), k0 = kAt(LEARN), P = function (E, w) { var i = IDX[w] * 3; return c.p([E[i], E[i + 1], E[i + 2]]); };
      FX.line(g, [o[0] - 5, o[1]], [o[0] + 5, o[1]], C.rest, 1); FX.line(g, [o[0], o[1] - 5], [o[0], o[1] + 5], C.rest, 1);
      var ws = NOUNS.concat(S.showNew > 0 ? [NEW] : []).map(function (w) { var gr = groupOf(w), k = look(gr); return { w: w, q: P(E, w), g: gr, fill: k[0], edge: k[1], isNew: gr === 'new' }; });
      ws.sort(function (a, b) { return a.isNew - b.isNew || a.q[2] - b.q[2]; });
      shore(f, g, ws, S, nar);
      g.lineCap = 'round';
      ws.forEach(function (p) {
        var from = p.isNew ? k0 : 0, pts = [], al = p.isNew ? S.showNew : 1, w = p.isNew ? 4 : 1.25;
        if (S.old > 0) { for (var k = Math.ceil(from); k < at; k++) pts.push(c.p(path[p.w][k])); if (!f.free) pts.push(p.q); draw(pts, S.old * al, true); if (pts.length > 1) { g.globalAlpha = S.old * al; FX.dot(g, pts[0], 3, C.paper, p.edge, 1); g.globalAlpha = 1; } }
        if (p.w === S.star && S.trail.length) { draw(S.trail.map(function (v) { return c.p(v); }).concat([p.q]), al, true); FX.dot(g, c.p(S.trail[0]), 3, C.paper, p.edge, 1); }
        /* a line that starts thin and arrives at full weight */
        function draw(q, a, grow) { for (var i = 1; i < q.length; i++) { var u = grow ? i / q.length : 1; g.globalAlpha = a * (0.25 + 0.75 * u); FX.line(g, q[i - 1], q[i], p.edge, w * (0.4 + 0.6 * u)); } g.globalAlpha = 1; }
      });
      g.lineCap = 'butt';
      var grip = f.held || f.hot; ws.forEach(function (p) { if (grip && grip.w === p.w) FX.dot(g, p.q, 14, null, C.green, 2); g.globalAlpha = p.isNew ? S.showNew : 1; FX.dot(g, p.q, (p.isNew ? 10 : 8) - (nar ? 2 : 0), p.fill, p.isNew ? p.edge : p.g === 'money' ? p.edge : C.paper, p.g === 'money' ? 2 : 1); g.globalAlpha = 1; });
      /* words that are together share one tidy column of names */
      var left = ws.slice(), groups = []; while (left.length) { var gset = [left.pop()]; for (i = 0; i < gset.length; i++) left = left.filter(function (u) { if (Math.hypot(u.q[0] - gset[i].q[0], u.q[1] - gset[i].q[1]) < (nar ? 34 : 52)) { gset.push(u); return false; } return true; }); groups.push(gset); }
      var glide = !f.snap && !FX.calm, lab = []; groups.forEach(function (s) {
        var mx = s.reduce(function (a, p) { return a + p.q[0]; }, 0) / s.length, my = s.reduce(function (a, p) { return a + p.q[1]; }, 0) / s.length, was = s.map(function (p) { return f.lab[p.w]; }).filter(Boolean)[0], r = mx >= W / 2 + (glide && was ? (was.r ? -40 : 40) : 0), x = r ? Math.max.apply(null, s.map(function (p) { return p.q[0]; })) + 18 : Math.min.apply(null, s.map(function (p) { return p.q[0]; })) - 18;
        s.sort(function (a, b) { return rank(a) - rank(b); }); s.forEach(function (p, i) { lab.push({ p: p, r: r, x: x, y: my + (i - (s.length - 1) / 2) * 25 }); });
      });
      /* names keep their order until the words have clearly traded places */
      function rank(p) { var m = glide && f.lab[p.w]; return p.q[1] + 0.9 * (m ? m.y : p.q[1]); }
      lab.sort(function (a, b) { return a.y - b.y; }); 
      for (var it = 0; it < 30; it++) for (i = 0; i < lab.length; i++) {
        var A = lab[i]; for (var j = i + 1; j < lab.length; j++) { var B = lab[j]; if (Math.abs((A.x + (A.r ? 32 : -32)) - (B.x + (B.r ? 32 : -32))) < 74 && Math.abs(B.y - A.y) < 25) { var d = (25 - Math.abs(B.y - A.y)) / 2, s = B.y >= A.y ? 1 : -1; A.y -= d * s; B.y += d * s; } }
        A.y = FX.clamp(A.y, 13, H - 13);
      }
      lab.forEach(function (l) {
        /* a name is tied to its dot. When its side is taken it fades over to the other one */
        var q = l.p.q, sd = f.side('d' + l.p.w, l.r); if (sd.v === l.r && sd.now) delete f.lb['l' + l.p.w];
        var o = sd.v === l.r ? f.near('l' + l.p.w, l.x - q[0], l.y - q[1]) : f.lb['l' + l.p.w] || [0, 0], m = f.lab[l.p.w] = { r: sd.v, x: q[0] + o[0], y: q[1] + o[1] }; l.r = sd.v;
        g.globalAlpha = (l.p.isNew ? S.showNew : 1) * sd.a; if (l.p.isNew) FX.pen(g, l.p.w, m.x, m.y, { align: l.r ? 'left' : 'right', weight: 600, in: f }); else FX.text(g, l.p.w, m.x, m.y, { align: l.r ? 'left' : 'right', size: 17, halo: 4, in: f, col: l.p.g === 'animals' ? C.mute : C.ink });
        g.globalAlpha = 1;
      });
      panel(f, S);
    }
  });
  function panel(f, S) {
    var E = S.snap.E, h = '';
    f.$('#stepNow').textContent = Math.round(S.n).toLocaleString('en-US') + (S.n === 1 ? ' step' : ' steps');
    ROWS.forEach(function (w) {
      var i = IDX[w] * 3, hid = w === NEW && S.showNew < 0.5;
      h += '<tr' + (hid ? ' style="visibility:hidden"' : '') + '><th scope="row">' + (w === NEW ? '<mark>' + w + '</mark>' : w) + '</th><td>' + FX.num(E[i], 2) + '</td><td>' + FX.num(E[i + 1], 2) + '</td><td>' + FX.num(E[i + 2], 2) + '</td></tr>';
    });
    if (h !== f.vh) { f.vh = h; f.$('#vecRows').innerHTML = h; }
    var L = S.snap.last, ss = S.snap.sents, mine = ss.filter(function (s) { return s.group === 'new'; }), show = mine.length ? mine : ss.filter(function (s, i) { return i % 5 === 0 || i % 5 === 3; }).slice(1, 6);
    if (!mine.length && L) show = [ss[L[2]]].concat(show.filter(function (s) { return s !== ss[L[2]]; })).slice(0, 5);
    var key = (S.snap.where || '') + (L && !mine.length ? L[2] + '-' + L[3] : '');
    if (key !== f.ck && (!f.ct || mine.length || performance.now() - f.ct > 160)) {
      f.ck = key; f.ct = performance.now();
      f.$('#corp').innerHTML = show.map(function (s) {
        var on = L && s === ss[L[2]] && !mine.length;
        return '<li>' + s.text.split(' ').map(function (w, i) { return w === NEW ? '<mark>' + w + '</mark>' : on && (i === L[3] || i === L[3] + 1) ? '<b>' + w + '</b>' : w; }).join(' ') + '</li>';
      }).join('');
      f.$('#corpH').innerHTML = mine.length ? 'Everywhere <em>blicket</em> appears' : 'A few of the ' + ss.length + ' sentences';
    }
    f.$$('[data-where]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.where === S.snap.where); });
  }
  /* Lines of equal height over the words, as on a map of islands. Words that come close share a shore. */
  var LEVELS = [0.1, 0.22, 0.4, 0.64, 0.95, 1.35, 1.9, 2.6];
  function shore(f, g, ws, S, nar) {
    var cell = nar ? 5 : 7, nx = Math.ceil(f.W / cell) + 1, ny = Math.ceil(f.H / cell) + 1, F = f.field, sg = FX.clamp(Math.min(f.W, f.H) * 0.066, 18, 36), cut = sg * 3.2, i, j, l;
    if (!F || F.length !== nx * ny) F = f.field = new Float32Array(nx * ny); else F.fill(0);
    ws.forEach(function (p) {
      var a = p.isNew ? S.showNew : 1, x0 = Math.max(0, Math.ceil((p.q[0] - cut) / cell)), x1 = Math.min(nx - 1, Math.floor((p.q[0] + cut) / cell)), y0 = Math.max(0, Math.ceil((p.q[1] - cut) / cell)), y1 = Math.min(ny - 1, Math.floor((p.q[1] + cut) / cell));
      for (j = y0; j <= y1; j++) for (i = x0; i <= x1; i++) { var dx = i * cell - p.q[0], dy = j * cell - p.q[1]; F[j * nx + i] += a * Math.exp(-(dx * dx + dy * dy) / (2 * sg * sg)); }
    });
    for (l = 0; l < LEVELS.length; l++) {
      var v = LEVELS[l]; g.beginPath();
      for (j = 0; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
        var o = j * nx + i, a = F[o] - v, b = F[o + 1] - v, c = F[o + nx + 1] - v, d = F[o + nx] - v, m = (a > 0) + 2 * (b > 0) + 4 * (c > 0) + 8 * (d > 0); if (!m || m === 15) continue;
        var x = i * cell, y = j * cell, T = [x + cell * a / (a - b), y], R = [x + cell, y + cell * b / (b - c)], B = [x + cell * d / (d - c), y + cell], L = [x, y + cell * a / (a - d)];
        var s = { 1: [L, T], 2: [T, R], 3: [L, R], 4: [R, B], 5: [L, T, R, B], 6: [T, B], 7: [L, B], 8: [B, L], 9: [T, B], 10: [T, R, B, L], 11: [R, B], 12: [R, L], 13: [R, T], 14: [T, L] }[m];
        g.moveTo(s[0][0], s[0][1]); g.lineTo(s[1][0], s[1][1]); if (s[2]) { g.moveTo(s[2][0], s[2][1]); g.lineTo(s[3][0], s[3][1]); }
      }
      g.strokeStyle = FX.rgba(C.ink, 0.22 + 0.06 * l); g.lineWidth = 0.8 + 0.1 * l; g.stroke();
    }
  }
  function ask(go) {
    WORK('learn', { seed: seed, learn: LEARN, total: TOTAL }, function (d) {
      rec = d; base = d.base; var m = new MODELS.WordModel(seed); before = m.sentences; m.setCorpus('time'); after = m.sentences; f.ck = null; trace(); f.give(d); if (go) f.to(0);
    });
  }
  ask();
})();
