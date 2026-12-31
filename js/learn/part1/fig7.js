/* 7. Every possible h. Each dot is one real pick from softmax, seen down the one direction that can't matter. */
(function () {
  'use strict';
  var C = FX.C, N = ['hours', 'days', 'money'], E = 4.6, H0 = [2, 1, 1], PICKS = 1000, EDGE = 3.65;
  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  /* hours is a full dot in green, days a smaller one in ink, and money a ring */
  var FS = 'precision highp float;uniform vec4 inv;uniform vec2 cen;uniform float s,H,dpr,zoom,amt,avg,lift,seed,h2;uniform vec3 c0,c1,c2;const float E=4.6;const float G=0.115;' +
    'float hs(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}' +
    'vec3 pr(vec2 h){vec3 z=vec3(h.x+h2,h2+h.y,h2-h.x);z-=max(z.x,max(z.y,z.z));vec3 e=exp(z);return e/(e.x+e.y+e.z);}' +
    'void main(){vec2 p=vec2(gl_FragCoord.x/dpr,H-gl_FragCoord.y/dpr);float a=(p.x-cen.x)/s,b=(cen.y-p.y)/s-lift;vec2 q=vec2(inv.x*a+inv.y*b,inv.z*a+inv.w*b);' +
    'if(abs(q.x)>E||abs(q.y)>E){gl_FragColor=vec4(0.);return;}vec2 id=floor((q+E)/G);float r=hs(id+7.7+seed);if(r>amt){gl_FragColor=vec4(0.);return;}' +
    'vec2 m=(id+.5)*G-E;vec3 P=pr(m*zoom);vec3 u=vec3(hs(id+31.1+seed*1.7),hs(id+171.3+seed*2.3),hs(id+411.9+seed*3.1));vec3 g=log(max(P,1e-30))-log(-log(clamp(u,1e-6,.999999)));' +
    'float w=g.x>g.y&&g.x>g.z?0.:(g.y>g.z?1.:2.);vec3 col=w<.5?c0:c1;float R=w<.5?.47:(w<1.5?.3:.36);float px=1./(G*s*dpr);float d=length(q-m)/G;float al=1.-smoothstep(R-px*.5,R+px*.7,d);' +
    'if(w>1.5){float th=max(.07,px);al*=smoothstep(R-th-px*.7,R-th+px*.5,d);}' +
    'vec3 Q=pr(q*zoom);vec3 sm=Q.x*c0+Q.y*c1+Q.z*c2;col=mix(col,sm,avg);al=mix(al,1.,avg);gl_FragColor=vec4(col*al,al);}';
  function scores(h, T) { return [(h[0] + h[1]) / T, (h[1] + h[2]) / T, (h[1] - h[0]) / T]; }
  var rr = MODELS.rng(77), U = [], i; for (i = 0; i < PICKS; i++) U.push(rr());
  function pick(p, u) { return u < p[0] ? 0 : u < p[0] + p[1] ? 1 : 2; }
  function dye(f) { if (f.gl) [C.pen, C.ink, C.rest].forEach(function (c, i) { var n = FX.rgb(c); f.gl.uniform3f(f.u['c' + i], n[0] / 255, n[1] / 255, n[2] / 255); }); }
  FX.figure('map', {
    dur: 44, state: { h: H0.slice(), T: 1, yaw: 0.5, pitch: 0.5, amt: 1, avg: 0, zoom: 1, terr: 1, seed: 0, avgT: 0, n: 0, zw: 1 },
    blend: { h: 0, T: 1, zoom: 1, yaw: 0, pitch: 0, amt: 0, avg: 0, terr: 0 },
    /* when the picture in each step starts moving, and when it has stopped */
    play: [[0, 0], [8.98, 8.98], [9.4, 14.9], [15.4, 19.1], [19.5, 21.1], [25.3, 27.1], [30, 32.1], [35, 38.1], [41, 43.5]],
    caps: [
      [0, 'Each dot is scored by the rulers, passed through softmax, and marked with one sampled word.'],
      [6, 'Green dots are <em>hours</em>, small dots are <em>days</em>, and rings are <em>money</em>.'],
      [9, 'Moving <em>h</em> along “spend” adds the same amount to all three logits, so the probabilities don’t change.'],
      [15, 'Looking straight down “spend” flattens 3D space into 2D without losing anything about the probabilities.'],
      [19.5, 'Now it works like a flat map. The direction of <em>h</em> decides which word is most likely, and moving farther out in that direction makes the model more confident.'],
      [25, 'A temperature of 0.5 doubles every logit, which has the same effect as pushing <em>h</em> twice as far out.'],
      [30, 'A temperature of 4 divides every logit by 4, like pulling <em>h</em> a quarter as far from the center, where the probabilities even out.'],
      [35, 'At temperature 0.1, the arrow reaches ten times farther out. Zooming out to keep it in view makes the borders between words look sharp.'],
      [41, 'You can move <em>h</em> across a border now to see the probabilities shift.']
    ],
    freeCap: 'You can drag <em>h</em> across the map, adjust the temperature, or switch to exact probabilities below.',
    theme: dye,
    init: function (f, S) {
      f.cam = new FX.Cam(); f.gc = f.$('canvas.gl'); f.lens = f.$('#lens'); f.tip = [0, 0];
      var gl = f.gc.getContext('webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true }); f.gl = gl;
      if (!gl) f.$('#noGL').hidden = false;
      else {
        var P = gl.createProgram(); [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (x) { var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); gl.attachShader(P, s); });
        gl.linkProgram(P); gl.useProgram(P); var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'a'), 2, gl.FLOAT, false, 0, 0);
        f.u = {}; ['inv', 'cen', 's', 'H', 'dpr', 'zoom', 'amt', 'avg', 'lift', 'seed', 'h2', 'c0', 'c1', 'c2'].forEach(function (n) { f.u[n] = gl.getUniformLocation(P, n); }); dye(f);
      }
      f.sl = f.slide('#mapT', function (v) { var r = S.zoom / fit(S); S.T = Math.pow(10, v); S.zw = fit(S); S.zoom = Math.max(1, S.zw * r); }, function () { return S.T.toFixed(2) + ', hours ' + FX.pct(FX.softmax(scores(S.h, S.T))[0]); });
      f.hs = f.slide('#m1', function (v) { S.h = [S.h[0], v, S.h[2]]; if (S.top) view(0); }, function (v) { return FX.num(v, 1); });
      f.press('#mapView', function () { view(S.top ? 0 : 1); }); f.press('#mapAvg', function () { S.avgT = S.avgT ? 0 : 1; });
      f.press('#mapRoll', function () { S.seed = (S.seed + 13) % 97; for (var i = 0; i < PICKS; i++) U[i] = Math.random(); f.lk = ''; });
      f.press('#mapReset', function () { S.zw = 1; f.go2({ h: H0.slice(), T: 1 }, 0.45); });
      FX.drag(f, {
        hit: function (p) { var d = Math.hypot(f.tip[0] - p.x, f.tip[1] - p.y), near = d < (p.touch ? 48 : 34); if (p.touch && S.top && !near) return null; return S.top || near ? { tip: 1, keep: 1, near: near } : { spin: 1 }; },
        /* taken by its ring it moves with the hand. Called from far away it glides over. */
        start: function (k, p) { if (!k.tip) return; delete f.mo.h; S.zw = S.zoom; k.p = p; k.far = !k.near; k.o = [f.tip[0] - p.x, f.tip[1] - p.y]; },
        end: function (k) { if (k.far && Math.hypot(k.o[0], k.o[1]) > 1) f.go2({ h: spot(f, S, k.p.x, k.p.y) }, 0.25); },
        move: function (k, p, dx, dy) { if (k.spin) turn(dx * 0.008, dy * 0.006); else { k.p = p; S.h = spot(f, S, p.x + k.o[0], p.y + k.o[1]); } },
        keys: function (x, y) { if (S.top) { var far = EDGE * S.zoom * S.T, was = f.mo.h ? f.mo.h.b : S.h; f.go2({ h: [FX.clamp(was[0] + x * 0.25 * S.zoom * S.T, -far, far), S.h[1], FX.clamp(was[2] - y * 0.25 * S.zoom * S.T, -far, far)] }, 0.12); } else turn(x * 0.12, y * 0.1); }
      });
      f.tap(function (p) { if (p.touch && S.top && Math.hypot(f.tip[0] - p.x, f.tip[1] - p.y) > 24 && f.take()) { S.zw = S.zoom; f.go2({ h: spot(f, S, p.x, p.y) }, 0.35); } });
      function turn(x, y) { S.top = 0; S.yaw += x; S.pitch = FX.clamp(S.pitch + y, 0.2, Math.max(1.3, S.pitch)); }
      function view(top) { S.top = top; f.go2({ yaw: top ? 0 : 0.45, pitch: top ? Math.PI / 2 : 0.5 }, 0.8); }
      f.view = view;
    },
    resize: function (f) { f.gc.width = f.cv.width; f.gc.height = f.cv.height; var r = f.lens.getBoundingClientRect(); f.lens.width = Math.round(r.width * f.dpr); f.lens.height = Math.round(r.width * 0.4 * f.dpr); f.lk = ''; },
    at: function (f, t, S) {
      S.amt = FX.clamp(t < 0.4 ? 0.0002 : 0.0002 + Math.pow((t - 0.4) / 4.6, 2.4), 0, 1);
      S.h = [2, 1 + 2.4 * (FX.ramp(t, 9.5, 12) - FX.ramp(t, 12.6, 14.8)), 1]; S.avg = S.avgT = 0; S.seed = 0;
      var u = FX.ramp(t, 15.4, 19); S.pitch = FX.lerp(0.5, Math.PI / 2, u); S.yaw = FX.lerp(0.4, 0, u); S.terr = FX.ramp(t, 19.5, 21); S.top = t > 17 ? 1 : 0;
      S.T = Math.exp(FX.kf(t, [[25.4, 0], [27, Math.log(0.5)], [30, Math.log(0.5)], [32, Math.log(4)], [35, Math.log(4)], [38, Math.log(0.1)], [41, Math.log(0.1)], [43.4, 0]])); S.zoom = S.zw = fit(S);
    },
    take: function (f, S) { S.amt = 1; S.terr = 1; S.zw = S.zoom; if (S.pitch > 0.52 && S.pitch < Math.PI / 2 - 0.003) f.view(S.top); },
    tick: function (f, dt, S) {
      var ch = false, e = 1 - Math.exp(-dt * 6), k = f.held;
      if (k && k.tip && (f.mo.pitch || Math.hypot(k.o[0], k.o[1]) > 0.3 && k.far)) { if (k.far) { k.w = (k.w || 0) + dt; var u = Math.exp(-dt * Math.min(15, k.w * 110)); k.o = [k.o[0] * u, k.o[1] * u]; } S.h = spot(f, S, k.p.x + k.o[0], k.p.y + k.o[1]); ch = true; }
      /* only the temperature changes how far out the map is, so h always stays where it was put */
      if (S.zoom !== S.zw) { S.zoom *= Math.exp(Math.log(S.zw / S.zoom) * (1 - Math.exp(-dt * 9))); if (Math.abs(S.zw / S.zoom - 1) < 0.002) S.zoom = S.zw; ch = true; }
      if (S.avg !== S.avgT) { S.avg += (S.avgT - S.avg) * e; if (Math.abs(S.avg - S.avgT) < 0.004) S.avg = S.avgT; ch = true; }
      return ch;
    },
    draw: function (f, g, S) {
      var c = f.cam, q = [S.h[0] / S.T, S.h[2] / S.T], Z = S.zoom, over = FX.ramp(S.pitch, 0.6, 1.5), small = f.W < 460 || f.H < 460;
      var y = S.h[1] / S.T / Z; var side = Math.min(f.H - 60, f.W) / (2 * E + 0.02); c.s = FX.lerp(Math.min(side * 1.04, f.W / 12.9), side, over); c.cx = f.W / 2; c.cy = FX.lerp(f.H * 0.63, f.H / 2, over); c.yaw = S.yaw; c.pitch = S.pitch; c.set();
      var det = c.r[0] * c.u[2] - c.r[2] * c.u[0], gl = f.gl, lv = FX.clamp(y, -1.2, 4.4), flat = FX.clamp((over - 0.5) * 2, 0, 1) * (1 - Math.min(1, Math.abs(S.yaw) * 4));
      if (gl) {
        gl.viewport(0, 0, f.gc.width, f.gc.height); gl.uniform4f(f.u.inv, c.u[2] / det, -c.r[2] / det, -c.u[0] / det, c.r[0] / det); gl.uniform2f(f.u.cen, c.cx, c.cy);
        gl.uniform1f(f.u.s, c.s); gl.uniform1f(f.u.H, f.H); gl.uniform1f(f.u.dpr, f.gc.height / f.H); gl.uniform1f(f.u.zoom, Z); gl.uniform1f(f.u.amt, S.amt); gl.uniform1f(f.u.avg, S.avg); gl.uniform1f(f.u.lift, c.u[1] * lv); gl.uniform1f(f.u.seed, S.seed); gl.uniform1f(f.u.h2, S.h[1] / S.T);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      var P = function (a, b) { return c.p([a / Z, lv, b / Z]); }, D = function (a, b) { return c.p([a, lv, b]); }, O = c.p([0, 0, 0]), M = D(0, 0), sq = [[-E, -E], [E, -E], [E, E], [-E, E]];
      g.strokeStyle = C.rest; g.lineWidth = 1; g.beginPath(); sq.forEach(function (k, i) { var p = D(k[0], k[1]); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.closePath(); g.stroke();
      if (over < 0.98) {
        g.globalAlpha = 1 - over; var top = c.p([0, 5.2, 0]); FX.line(g, O, c.p([0, Math.max(lv, 0), 0]), C.mute, 1, [2, 4]); FX.arrow(g, lv > 0 ? M : O, top, C.ink, 1);
        FX.text(g, 'spend', top[0], top[1] - 14, { size: 15 }); g.globalAlpha = 1;
        g.globalAlpha = 1 - Math.min(1, flat * 2); FX.text(g, 'time', D(E + 0.5, 0)[0], D(E + 0.5, 0)[1], { size: 15, col: C.mute, in: f }); FX.text(g, 'longer', D(0, E + 0.5)[0], D(0, E + 0.5)[1], { size: 15, col: C.mute, in: f }); g.globalAlpha = 1;
      }
      if (flat > 0.5) { var e1 = D(E, 0), e3 = D(0, E); g.globalAlpha = flat * 2 - 1; FX.text(g, 'time →', e1[0], D(0, -E)[1] + 16, { align: 'right', size: 15, col: C.mute, in: f }); FX.text(g, 'longer ↑', D(-E, 0)[0], e3[1] - 16, { align: 'left', size: 15, col: C.mute, in: f }); g.globalAlpha = 1; }
      if (S.terr > 0) {
        g.globalAlpha = S.terr; [[E, E], [-E, E], [0, -E]].forEach(function (k) { FX.line(g, M, D(k[0], k[1]), C.paper, 4); FX.line(g, M, D(k[0], k[1]), C.ink, 1); });
        [[2.9, -2.6], [-1.6, 3.3], [-3.1, -1.6]].forEach(function (k, i) { var p = D(k[0], k[1]); tag(g, N[i], p[0], p[1], 'center', small ? 17 : 24, 600, over > 0.9 && { x: M[0], y: M[1], g: 0.115 * c.s, u: FX.ramp(over, 0.9, 1) }); }); g.globalAlpha = 1;
      }
      /* h, and where it was before the temperature moved it */
      var tip = P(q[0], q[1]), was = P(S.h[0], S.h[2]); f.tip = tip;
      var warm = FX.clamp(Math.abs(Math.log(S.T)) / 0.25, 0, 1); if (warm > 0) { g.globalAlpha = warm;
        var far = P(q[0] * 30, q[1] * 30), len = Math.hypot(far[0] - M[0], far[1] - M[1]) || 1, to = [M[0] + (far[0] - M[0]) / len * 900, M[1] + (far[1] - M[1]) / len * 900];
        g.save(); g.beginPath(); sq.forEach(function (k) { var p = D(k[0], k[1]); g.lineTo(p[0], p[1]); }); g.clip(); FX.line(g, M, to, C.paper, 4); FX.line(g, M, to, C.ink, 1, [3, 5]); g.restore(); FX.dot(g, was, 7, C.paper, C.ink, 1, [3, 3]); g.globalAlpha = 1;
      }
      var from = over > 0.6 ? M : O; FX.line(g, from, tip, C.paper, 9); FX.line(g, from, tip, C.ink, 4); FX.dot(g, tip, 13, C.paper); FX.ring(g, tip, (f.held && f.held.tip) || (f.hot && f.hot.near), 9);
/* the name stays on the far side of h from the middle, and swings around when h crosses over */
      var nm = Math.abs(S.T - 1) < 0.01 ? 'h' : 'h ÷ ' + (S.T < 1 ? S.T.toFixed(2).replace(/0$/, '') : S.T.toFixed(1).replace('.0', '')), vx = tip[0] - from[0], vy = tip[1] - from[1], vl = Math.hypot(vx, vy); if (vl > 24 || !f.dir) f.dir = vl > 1 ? [vx / vl, vy / vl] : [0.7, -0.7];
      g.font = FX.font(17, 600); var at = f.near('h', f.dir[0] * (g.measureText(nm).width / 2 + 24), f.dir[1] * 34); tag(g, nm, tip[0] + at[0], tip[1] + at[1], 'center', 17, 600, null, f);
      if (Z > 1.05) { g.globalAlpha = FX.ramp(Z, 1.05, 1.2); FX.text(g, 'zoomed out ' + Z.toFixed(1) + '×', D(-E, 0)[0], D(0, -E)[1] + 16, { align: 'left', size: 15, in: f }); g.globalAlpha = 1; }
      panel(f, S);
    }
  });
  function tag(g, s, x, y, al, size, weight, grid, box) { size = size || 15; g.font = FX.font(size, weight); var w = g.measureText(s).width + 12, l = al === 'left' ? x : al === 'right' ? x - w : x - w / 2; if (box) { l = FX.clamp(l, 1, box.W - w - 1); y = FX.clamp(y, size, box.H - size); } g.fillStyle = C.paper; var t = y - size * 0.8, b = y + size * 0.8, e = l + w;
    if (grid) { var q = function (v, o, up) { return FX.lerp(v, o + (up ? Math.ceil : Math.floor)((v - o) / grid.g) * grid.g, grid.u); }; t = q(t, grid.y); b = q(b, grid.y, 1); var L0 = q(l, grid.x); e = q(e, grid.x, 1); g.fillRect(L0, t, e - L0, b - t); } else g.fillRect(l, t, w, b - t); FX.text(g, s, l + w / 2, y + 0.5, { size: size, weight: weight, halo: 0 }); }
  /* the h that sits under a point on the screen */
  function spot(f, S, px, py) {
    var c = f.cam, det = c.r[0] * c.u[2] - c.r[2] * c.u[0], lv = FX.clamp(S.h[1] / S.T / S.zoom, -1.2, 4.4), a = (px - c.cx) / c.s, b = (c.cy - py) / c.s - c.u[1] * lv;
    var x = FX.clamp((c.u[2] * a - c.r[2] * b) / det, -EDGE, EDGE), y = FX.clamp((-c.u[0] * a + c.r[0] * b) / det, -EDGE, EDGE), k = S.zoom * S.T; return [x * k, S.h[1], y * k];
  }
  function fit(S) { return Math.max(1, Math.max(Math.abs(S.h[0]), Math.abs(S.h[2])) / S.T / 3.7); }
  function panel(f, S) {
    var raw = scores(S.h, 1), p = FX.softmax(scores(S.h, S.T)), key = raw.concat(S.T, S.seed).map(function (v) { return v.toFixed(3); }).join();
    f.$('#mapView').setAttribute('aria-pressed', !!S.top); f.$('#mapAvg').setAttribute('aria-pressed', !!S.avgT);
    if (key === f.lk) return; f.lk = key;
    var g = f.lens.getContext('2d'), d = f.lens.width / 50, n = [0, 0, 0]; g.clearRect(0, 0, f.lens.width, f.lens.height);
    for (var i = 0; i < PICKS; i++) { var k = pick(p, U[i]), x = (i % 50 + 0.5) * d, y = (Math.floor(i / 50) + 0.5) * d, L = FX.look(k); n[k]++; if (k === 2) FX.dot(g, [x, y], d * 0.34, null, C.ink, f.dpr); else FX.dot(g, [x, y], d * (k ? 0.3 : 0.42), L.fill, k ? null : C.green, f.dpr * 0.75); }
    f.$$('.odds tbody tr').forEach(function (r, i) { r.children[1].textContent = FX.num(raw[i], 1); r.children[2].textContent = FX.pct(p[i]); r.children[3].textContent = n[i]; });
    f.hs(S.h[1]); f.$('#mv1').textContent = FX.num(S.h[1], 1);
    var hi = Math.max.apply(null, p), winners = N.filter(function (w, i) { return hi - p[i] < 1e-4; }); f.$('#likely').innerHTML = winners.length === 1 ? '<em>' + winners[0].charAt(0).toUpperCase() + winners[0].slice(1) + '</em> is the most likely next word.' : 'There’s a tie for the most likely next word.';
    f.$('#mapTo').textContent = S.T.toFixed(S.T < 1 ? 2 : 1); f.sl(Math.log10(S.T));
    f.$('#roll').textContent = N[pick(p, U[0])];
  }
})();
