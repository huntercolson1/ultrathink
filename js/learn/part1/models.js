/* Real algorithms behind figures 1 and 4. No drawing code in here. */
var MODELS_SRC = function (root) {
  'use strict';

  /* ---------- seeded random numbers ---------- */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  }

  /* ---------- byte-pair encoding ----------
     Split text into words that keep their leading space, then repeatedly fuse
     the most frequent adjacent pair. For every word we record the merge step at
     which each internal wall disappears, so any moment can be replayed exactly. */
  function splitWords(text) {
    return text.match(/ ?[A-Za-z']+| ?[0-9]+| ?[^\sA-Za-z0-9']+|\s/g) || [];
  }
  function trainBPE(text) {
    var words = splitWords(text), index = {}, uniq = [];
    words.forEach(function (w) {
      if (!Object.prototype.hasOwnProperty.call(index, w)) {
        index[w] = uniq.length;
        uniq.push({ w: w, n: 0, parts: Array.from(w), walls: null });
      }
      uniq[index[w]].n++;
    });
    var chars = 0, base = {};
    uniq.forEach(function (u) {
      u.walls = new Array(Math.max(0, u.parts.length - 1)).fill(Infinity);
      chars += u.n * u.parts.length;
      u.parts.forEach(function (c) { base[c] = 1; });
    });
    var vocab = Object.keys(base).sort(), merges = [], tokens = [chars];
    for (;;) {
      var count = new Map();
      uniq.forEach(function (u) {
        for (var i = 0; i + 1 < u.parts.length; i++) {
          var k = u.parts[i] + '\u0001' + u.parts[i + 1];
          count.set(k, (count.get(k) || 0) + u.n);
        }
      });
      var best = null, bn = 1;
      count.forEach(function (n, k) {
        if (n > bn || (n === bn && best !== null && k < best)) { bn = n; best = k; }
      });
      if (best === null) break;
      var ab = best.split('\u0001'), step = merges.length + 1, saved = 0;
      uniq.forEach(function (u) { saved += u.n * applyMerge(u, ab[0], ab[1], step); });
      merges.push({ a: ab[0], b: ab[1], n: bn });
      vocab.push(ab[0] + ab[1]);
      tokens.push(tokens[tokens.length - 1] - saved);
    }
    return { words: words, index: index, uniq: uniq, merges: merges, tokens: tokens, vocab: vocab };
  }
  function applyMerge(u, a, b, step) {
    var out = [], pos = 0, hits = 0;
    for (var i = 0; i < u.parts.length; i++) {
      var p = u.parts[i];
      if (p === a && u.parts[i + 1] === b) {
        u.walls[pos + p.length - 1] = step;
        out.push(p + b); pos += p.length + b.length; i++; hits++;
      } else { out.push(p); pos += p.length; }
    }
    if (hits) u.parts = out;
    return hits;
  }
  function encode(model, text, steps) {
    var out = [];
    splitWords(text).forEach(function (w) {
      var u = { parts: Array.from(w), walls: new Array(Math.max(0, w.length - 1)).fill(Infinity) };
      for (var s = 0; s < steps && u.parts.length > 1; s++) applyMerge(u, model.merges[s].a, model.merges[s].b, s + 1);
      out = out.concat(u.parts);
    });
    return out;
  }

  /* ---------- tiny word-vector model ----------
     Three numbers per word. Trained by plain gradient descent on -log p(neighbour). */
  var GROUPS = {
    time: ['hours', 'days', 'weeks'],
    money: ['money', 'cash', 'dollars'],
    animals: ['dog', 'cat', 'horse']
  };
  var FRAMES = {
    time: ['we spend X waiting', 'we waste X waiting', 'it took X', 'X passed slowly', 'after X'],
    money: ['we spend X shopping', 'we waste X shopping', 'they earn X', 'they borrow X', 'X buys lunch'],
    animals: ['we feed the X', 'the X sleeps', 'we walk the X', 'the X runs', 'the X eats']
  };
  var EXTRA = ['hours later', 'days ago', 'weeks early', 'money talks', 'cash only', 'dollars each', 'dog barks', 'cat purrs', 'horse gallops'];
  var NEW_WORD = 'blicket';
  function corpus(where) {
    var s = [];
    Object.keys(GROUPS).forEach(function (g) {
      GROUPS[g].forEach(function (w) {
        FRAMES[g].forEach(function (f) { s.push({ text: f.replace('X', w), group: g }); });
      });
    });
    EXTRA.forEach(function (e) { s.push({ text: e, group: 'extra' }); });
    if (where) FRAMES[where].forEach(function (f) { s.push({ text: f.replace('X', NEW_WORD), group: 'new' }); });
    return s;
  }
  function WordModel(seed) {
    var r = rng(seed), self = this;
    this.r = r; this.step = 0;
    this.vocab = []; this.id = {};
    corpus('time').concat(corpus('money'), corpus('animals')).forEach(function (s) {
      s.text.split(' ').forEach(function (w) {
        if (!(w in self.id)) { self.id[w] = self.vocab.length; self.vocab.push(w); }
      });
    });
    var V = this.vocab.length;
    this.V = V;
    this.E = new Float64Array(V * 3); this.U = new Float64Array(V * 3);
    for (var i = 0; i < V * 3; i++) { this.E[i] = 0.3 * gauss(r); this.U[i] = 0.3 * gauss(r); }
    /* give the new word a visible, repeatable random start */
    this.setCorpus(null);
  }
  WordModel.prototype.setCorpus = function (where) {
    var pairs = [], id = this.id;
    this.where = where;
    this.sentences = corpus(where);
    this.sentences.forEach(function (s, si) {
      var w = s.text.split(' ');
      for (var i = 0; i + 1 < w.length; i++) {
        pairs.push([id[w[i]], id[w[i + 1]], si, i]);
        pairs.push([id[w[i + 1]], id[w[i]], si, i]);
      }
    });
    this.pairs = pairs;
  };
  WordModel.prototype.train = function (lr, batch) {
    var E = this.E, U = this.U, V = this.V, gE = new Float64Array(V * 3), gU = new Float64Array(V * 3);
    var p = new Float64Array(V), loss = 0, last;
    for (var b = 0; b < batch; b++) {
      last = this.pairs[(this.r() * this.pairs.length) | 0];
      var a = last[0] * 3, t = last[1], m = -1e9, Z = 0, j;
      for (j = 0; j < V; j++) {
        p[j] = U[j * 3] * E[a] + U[j * 3 + 1] * E[a + 1] + U[j * 3 + 2] * E[a + 2];
        if (p[j] > m) m = p[j];
      }
      for (j = 0; j < V; j++) { p[j] = Math.exp(p[j] - m); Z += p[j]; }
      for (j = 0; j < V; j++) {
        p[j] /= Z;
        var g = p[j] - (j === t ? 1 : 0);
        for (var d = 0; d < 3; d++) { gU[j * 3 + d] += g * E[a + d]; gE[a + d] += g * U[j * 3 + d]; }
      }
      loss -= Math.log(p[t]);
    }
    for (var i = 0; i < V * 3; i++) { E[i] -= lr / batch * gE[i]; U[i] -= lr / batch * gU[i]; }
    this.step++; this.last = last;
    return loss / batch;
  };
  WordModel.prototype.vec = function (w) { var i = this.id[w] * 3; return [this.E[i], this.E[i + 1], this.E[i + 2]]; };

  var api = { rng: rng, gauss: gauss, trainBPE: trainBPE, encode: encode, splitWords: splitWords,
    WordModel: WordModel, GROUPS: GROUPS, NEW_WORD: NEW_WORD, corpus: corpus };
  root.MODELS = api;
  if (typeof module !== 'undefined') module.exports = api;
};
MODELS_SRC(typeof window !== 'undefined' ? window : globalThis);
