/* Figure 2 physics: every word is pulled against "hours"; no two words may overlap. */
var PACK_SRC = function (root) {
  'use strict';
  function Pack(rand) { this.b = []; this.dim = 1; this.r = rand; }
  Pack.prototype.add = function (name, x) { this.b.push({ n: name, p: [x, 0, 0] }); };
  Pack.prototype.step = function (held) {
    var b = this.b, r = this.r, n = b.length, i, j, k, it, D = this.dim;
    var lim = [99, Math.min(1, Math.max(0, D - 1)) * 1.7, Math.min(1, Math.max(0, D - 2)) * 1.7], hot = D > 1 ? 0.007 : 0.0;
    for (i = 0; i < n; i++) {
      if (i === held) continue;
      var p = b[i].p, L = Math.hypot(p[0], p[1], p[2]) || 1e-6, pull = Math.min(0.05, Math.max(0, L - 1));
      var jam = L > 1.03 ? 4 : 1;
      for (k = 0; k < 3; k++) if (lim[k] > 0) p[k] += -p[k] / L * pull + (r() - 0.5) * hot * jam;
      /* neighbours already touching "hours" spread out evenly, which opens gaps for the rest */
      if (D > 1) for (j = 0; j < n; j++) if (j !== i) {
        var q = b[j].p, dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], d2 = dx * dx + dy * dy + dz * dz + 0.01;
        if (d2 < 6) { var s = 0.006 / (d2 * d2); p[0] += dx * s; if (lim[1]) p[1] += dy * s; if (lim[2]) p[2] += dz * s; }
      }
    }
    /* Twelve is all that fits in space. Any word past that gives way, so it waits outside and squashes nobody. */
    var late = {}; if (D > 2.9 && n > 12) b.map(function (o, m) { return [m === held ? 0 : Math.hypot(o.p[0], o.p[1], o.p[2]), m]; }).sort(function (x, y) { return y[0] - x[0]; }).slice(0, n - 12).forEach(function (x) {
      late[x[1]] = 1; /* and it waits at the side, where it can be seen */
      var o = b[x[1]].p, e = this.side, s; if (e && x[1] !== held) { s = o[0] * e[0] + o[1] * e[1] + o[2] * e[2] < 0 ? -0.03 : 0.03; for (var m = 0; m < 3; m++) o[m] += e[m] * s; }
    }, this);
    for (it = 0; it < 24; it++) {
      for (i = 0; i < n; i++) {
        p = b[i].p;
        for (j = i + 1; j < n; j++) {
          q = b[j].p; dx = p[0] - q[0]; dy = p[1] - q[1]; dz = p[2] - q[2];
          var d = Math.hypot(dx, dy, dz);
          if (d < 0.972) {
            if (d < 1e-5) { dx = 1e-3; d = 1e-3; }
            var f = (0.972 - d) / d, wi = i === held ? 0 : j === held ? 1 : late[i] && !late[j] ? 1 : late[j] && !late[i] ? 0 : 0.5;
            p[0] += dx * f * wi; p[1] += dy * f * wi; p[2] += dz * f * wi;
            q[0] -= dx * f * (1 - wi); q[1] -= dy * f * (1 - wi); q[2] -= dz * f * (1 - wi);
          }
        }
        L = Math.hypot(p[0], p[1], p[2]) || 1e-6;
        if (L < 1) { if (L < 1e-3) { p[0] = 1; L = 1; } for (k = 0; k < 3; k++) p[k] /= L; }
        for (k = 1; k < 3; k++) p[k] = Math.max(-lim[k], Math.min(lim[k], p[k]));
        if (D <= 1) { L = Math.abs(p[0]); if (L < 1) p[0] = p[0] < 0 ? -1 : 1; }
      }
    }
  };
  root.Pack = Pack;
  if (typeof module !== 'undefined') module.exports = Pack;
};
PACK_SRC(typeof window !== 'undefined' ? window : globalThis);
