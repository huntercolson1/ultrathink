/* The three slow calculations. They run in a worker, so the page never waits for them. */
var JOBS_SRC = function (root) {
  'use strict';
  var M = root.MODELS;
  root.JOBS = {
    bpe: function (a) { return M.trainBPE(a.text); },
    /* A recording of the real packing simulation, so the reader can go both ways through it. */
    room: function (a) {
      function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * t * (t * (6 * t - 15) + 10); }
      var P = new root.Pack(M.rng(5)), F = [], k, due = [[2.4, 0], [3.1, 1], [4.4, 2], [6.4, 3], [14, 4], [14.5, 5], [17, 6], [22, 7], [22.3, 8], [22.6, 9], [22.9, 10], [23.2, 11]];
      for (k = 0; k <= a.dur * a.fps; k++) {
        var t = k / a.fps;
        while (due.length && due[0][0] <= t) { var d = due.shift()[1]; P.add(a.names[d], (d % 2 ? 1 : -1) * 4.6 * (d === 2 ? -1 : 1) * (d === 3 ? -1 : 1)); }
        P.dim = 1 + ease((t - 9.5) / 3) + ease((t - 19) / 2.5);
        P.step(); P.step();
        F.push({ dim: P.dim, b: P.b.map(function (o) { return { n: o.n, p: o.p.slice() }; }) });
      }
      return F;
    },
    learn: function (a) {
      var m = new M.WordModel(a.seed), n = m.V * 3, E = new Float32Array((a.total + 1) * n), last = new Int16Array((a.total + 1) * 4).fill(-1), base;
      E.set(m.E, 0);
      for (var i = 0; i < a.total; i++) {
        if (i === a.learn) { base = { E: m.E.slice(), U: m.U.slice(), step: m.step }; m.setCorpus('time'); }
        m.train(0.5, 16); E.set(m.E, (i + 1) * n); last.set(m.last, (i + 1) * 4);
      }
      return { E: E, last: last, base: base, end: { E: m.E.slice(), U: m.U.slice(), step: m.step }, seed: a.seed };
    }
  };
};
JOBS_SRC(typeof window !== 'undefined' ? window : globalThis);
var WORK = (function () {
  'use strict';
  var wait = {}, id = 0, w = null;
  function here(k) { var j = wait[k]; if (!j) return; delete wait[k]; setTimeout(function () { j.done(JOBS[j.job](j.arg)); }, 0); }
  function fall() { w = null; Object.keys(wait).forEach(here); }
  try {
    var src = '(' + MODELS_SRC + ')(self);(' + PACK_SRC + ')(self);(' + JOBS_SRC + ')(self);onmessage=function(e){postMessage({id:e.data.id,out:self.JOBS[e.data.job](e.data.arg)});};';
    w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    w.onmessage = function (e) { var j = wait[e.data.id]; delete wait[e.data.id]; if (j) j.done(e.data.out); };
    w.onerror = function (e) { e.preventDefault(); fall(); };
  } catch (x) { w = null; }
  return function (job, arg, done) { var k = ++id; wait[k] = { job: job, arg: arg, done: done }; if (w) w.postMessage({ id: k, job: job, arg: arg }); else here(k); };
})();
