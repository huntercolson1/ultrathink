/* 1. A tokenizer, really trained on this post. */
(function () {
  'use strict';
  var C = FX.C, M = null, LAST = 0, ids = {};
  function show(s) { return s.replace(/ /g, '\u00b7').replace(/\n/g, '\u21b5'); }
  function stepAt(t) {
    if (t < 6) return 0;
    if (t < 9) return 1;
    if (t < 9.3) return 2;
    return Math.round(2 + (LAST - 2) * Math.pow(FX.clamp((t - 9.3) / 9.2, 0, 1), 2.6));
  }
  var f = FX.figure('vocab', {
    dur: 22, needs: true, state: { step: 0, spot: 0 },
    /* when the picture in each step starts moving, and when it has stopped */
    play: [[0, 0], [3, 3.4], [6, 6.9], [9.2, 14.98], [15, 18.7], [19, 20.5]],
    caps: [
      [0, 'At the start, every character in the post is its own token, with dots marking the spaces.'],
      [3, 'The most common pair is a space followed by <em>t</em>, which shows up 464 times.'],
      [6, 'Every occurrence joins into one token. Next, the most common pair is that new token followed by <em>h</em>, which appears 271 times.'],
      [9, 'The tokenizer keeps running that loop, even though nobody ever told it what a word is.'],
      [15, 'After 114 joins, <em>hours</em> (with its leading space) becomes a single token.'],
      [19, 'The shaded words ended up as single tokens, while the underlined ones didn’t show up often enough and stayed split into smaller pieces.']
    ],
    freeCap: 'Tap any word to see how it splits, or type your own below.',
    init: function (f, S) {
      /* The first few hundred joins matter most, so they get most of the line. */
      f.sl = f.slide('#mergeRange', function (v) { S.step = Math.round(LAST * Math.pow(v / 1000, 1.7)); S.spot = 0; sync(f); }, function () { return S.step + ' pairs joined'; });
      function word(p) { var A = f.lay, x = p.x / A.cw, y = Math.floor(p.y / A.lh); return A.L.filter(function (o) { return o.y === y && x >= o.x && x < o.x + o.w.length; })[0] || null; }
      f.cv.addEventListener('pointermove', function (e) { if (!f.lay || e.pointerType === 'touch') return; var r = f.cv.getBoundingClientRect(), o = word({ x: e.clientX - r.left, y: e.clientY - r.top }); f.cv.style.cursor = o ? 'pointer' : ''; if (o !== S.over) { S.over = o; f.dirty = true; } });
      f.cv.addEventListener('pointerleave', function () { if (S.over) { S.over = null; f.dirty = true; } });
      f.tap(function (p) { var o = f.lay && word(p); if (o && f.take()) { S.pick = o.u; f.inp.value = o.w; bench(f); f.tell(story(o)); } });
      /* why this word did or didn’t make it */
      function story(o) {
        var w = o.u.walls, end = w.length ? Math.max.apply(null, w) : 0, left = w.filter(function (v) { return v > LAST; }).length + 1, name = '<code>' + show(o.w).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</code>', n = o.u.n === 1 ? 'once' : o.u.n === 2 ? 'twice' : o.u.n + ' times';
        return name + ' shows up ' + n + (!w.length ? ' and was a single token from the start.' : end <= LAST ? ' and became a single token on join ' + end + '.' : '. That wasn’t often enough to become a single token, so it stays split into ' + left + ' pieces.');
      }
      f.inp = f.$('#tokInput'); f.inp.oninput = function () { if (M) bench(f); };
    },
    got: function (f, d) { M = d; LAST = M.merges.length; M.vocab.forEach(function (v, i) { if (!Object.prototype.hasOwnProperty.call(ids, v)) ids[v] = i; }); f.last = -1; },
    resize: function (f) {
      var small = f.W < 460, size = small ? 14 : 16; f.g.setTransform(1, 0, 0, 1, 0, 0); f.g.font = FX.font(size, 500, 1);
      var cw = f.g.measureText('m').width + (small ? 0.6 : 1.1), lh = 26, cols = Math.floor(f.W / cw), rows = Math.floor(f.H / lh), x = 0, y = 0, L = [];
      for (var i = 0; i < M.words.length && y < rows; i++) {
        var w = M.words[i];
        if (w === '\n') { x = 0; y++; continue; }
        if (x + w.length > cols) { x = 0; y++; if (y >= rows) break; }
        L.push({ u: M.uniq[M.index[w]], w: w, x: x, y: y }); x += w.length;
      }
      f.lay = { L: L, cw: cw, lh: lh, size: size };
    },
    at: function (f, t, S) { S.step = stepAt(t); S.spot = (t > 3.2 && t < 6) || (t > 6.7 && t < 9) ? 1 : 0; S.flash = t < 18.6 ? 1 : 0; S.done = FX.ramp(t, 19, 20.5); sync(f); },
    take: function (f, S) { S.flash = 0; S.pick = null; S.done = S.done || 0; },
    draw: function (f, g, S) {
      var A = f.lay; if (!A) return;
      var cw = A.cw, h = A.lh - 5, recent = S.flash ? Math.max(1, S.step * 0.05) : 0, nx = M.merges[S.step], part = FX.rgba(C.ink, 0.09 * (1 - (S.done || 0))), all = FX.rgba(C.ink, 0.15 + 0.03 * (S.done || 0));
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = FX.font(A.size, 500, 1);
      A.L.forEach(function (o) {
        var y = o.y * A.lh + 1, s = 0, n = o.w.length, walls = o.u.walls;
        for (var i = 0; i < n; i++) {
          if (i < n - 1 && walls[i] <= S.step) continue;
          var len = i - s + 1, x = (o.x + s) * cw, lit = false, k;
          for (k = s; k < i; k++) if (walls[k] > S.step - recent && S.flash) lit = true;
          if (S.spot && nx && ((o.w.substr(s, len) === nx.a && o.w.substr(i + 1, nx.b.length) === nx.b && walls[i] === S.step + 1) || (s > 0 && walls[s - 1] === S.step + 1))) lit = true;
          if (f.free && S.pick ? o.u === S.pick : o.w === ' hours' && len === n) lit = true;
          if (lit || len > 1) { g.fillStyle = lit ? C.pen : len === n ? all : part; g.fillRect(x, y, len * cw - 2, h); }
          g.fillStyle = lit ? C.onPen : len > 1 ? C.ink : C.rest; g.fillRect(x, y + h - (lit || len > 1 ? 2 : 1), len * cw - 2, lit || len > 1 ? 2 : 1);
          for (k = s; k <= i; k++) { var ch = o.w[k]; g.fillStyle = lit ? C.onPen : ch === ' ' ? C.mute : C.ink; g.fillText(ch === ' ' ? '\u00b7' : ch, (o.x + k + 0.5) * cw - 1, y + h / 2); }
          s = i + 1;
        }
        if (o === S.over) { g.fillStyle = C.green; g.fillRect(o.x * cw, y + h - 1, n * cw - 2, 4); }
      });
    }
  });
  function sync(f) {
    var S = f.S; if (f.last === S.step) return; f.last = S.step;
    f.$('#tokCount').textContent = M.tokens[S.step].toLocaleString('en-US') + ' tokens';
    var m = M.merges[S.step - 1], q = function (s) { return '<code>' + show(s).replace(/</g, '&lt;') + '</code>'; };
    f.$('#mergeNow').innerHTML = m ? 'Join ' + S.step + ' combined ' + q(m.a) + ' and ' + q(m.b) + ', which appeared ' + m.n + ' times' : 'Nothing joined yet';
    f.sl(1000 * Math.pow(S.step / LAST, 1 / 1.7)); bench(f);
  }
  function bench(f) {
    var box = f.$('#toks'); box.textContent = '';
    MODELS.splitWords(f.inp.value.slice(0, 40)).forEach(function (w) {
      MODELS.encode(M, w, f.S.step).forEach(function (p) {
        var s = document.createElement('span'), b = document.createElement('b'), n = document.createElement('small');
        b.textContent = show(p); n.textContent = p in ids ? ids[p] : 'none'; s.appendChild(b); s.appendChild(n); box.appendChild(s);
      });
    });
  }
  WORK('bpe', { text: ESSAY_TEXT }, f.give);
})();
