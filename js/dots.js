// Dot textures and the pixel-dot wordmark, after Noise Lab's stipple renderer.

const hash = (x, y, s) => {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
};
const vnoise = (x, y, s) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const fbm = (x, y, s) => {
  let sum = 0, amp = 1, f = 1, norm = 0;
  for (let i = 0; i < 4; i++) {
    sum += amp * vnoise(x * f + i * 17.3, y * f - i * 9.1, s + i * 101);
    norm += amp;
    amp *= 0.55;
    f *= 2.03;
  }
  return sum / norm;
};
const smooth = (a, b, x) => {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
};

// 0 = paper, 1 = full ink. Values follow Noise Lab's presets.
const PRESETS = {
  fade: { dir: 'linear', angle: 90, g0: 0.05, g1: 1, fall: 1.2, dot: 1.5, dens: 0.85, cloud: 0.25, cloudS: 520, grit: 0.4 },
  strip: { dir: 'linear', angle: 0, g0: 0, g1: 1, fall: 1.6, dot: 1.25, dens: 0.8, cloud: 0.45, cloudS: 300, grit: 0.5 },
  glow: { dir: 'radial', g0: 0.1, g1: 1, fall: 1.4, dot: 1.5, dens: 0.9, cloud: 0.2, cloudS: 400, grit: 0.3, rev: true },
  dust: { dir: 'even', dot: 1.25, dens: 0.35, cloud: 0.6, cloudS: 260, grit: 0.8 }
};

const gradient = (P, W, H) => {
  if (P.dir === 'even') return () => 1;
  const a = ((P.angle || 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  const cx = W / 2, cy = H / 2, L = Math.abs(W * ca) + Math.abs(H * sa), R = Math.hypot(W, H) / 2;
  const s0 = Math.min(P.g0, P.g1), s1 = Math.max(P.g1, s0 + 0.001);
  return (x, y) => {
    let t = P.dir === 'radial' ? Math.hypot(x - cx, y - cy) / R : ((x - cx) * ca + (y - cy) * sa) / L + 0.5;
    t = (t - s0) / (s1 - s0);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    if (P.rev) t = 1 - t;
    return Math.pow(t, P.fall);
  };
};

const stipple = (ctx, P, W, H, k, ink, seed) => stippleWith(ctx, P, W, H, k, ink, seed, gradient(P, W, H));

const stippleWith = (ctx, P, W, H, k, ink, seed, grad) => {
  const d = Math.max(0.6, P.dot * k), cs = P.cloudS * k;
  const cols = Math.ceil(W / d), rows = Math.ceil(H / d), r = d * 0.62;
  ctx.fillStyle = ink;
  ctx.beginPath();
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const px = (i + 0.5 + (hash(i, j, seed + 1) - 0.5) * 0.9) * d;
      const py = (j + 0.5 + (hash(i, j, seed + 2) - 0.5) * 0.9) * d;
      let t = grad(px, py);
      if (P.cloud > 0) t += P.cloud * (fbm(px / cs, py / cs, seed + 40) - 0.5) * 2.4;
      t = (t < 0 ? 0 : t > 1 ? 1 : t) * P.dens;
      if (t <= 0) continue;
      let q = hash(i, j, seed + 3);
      if (P.grit > 0) q = q * (1 - P.grit) + P.grit * smooth(0.2, 0.8, vnoise(i / 2.3, j / 2.3, seed + 5));
      if (q >= t) continue;
      ctx.rect(px - r, py - r, r * 2, r * 2);
    }
  }
  ctx.fill();
};

const inkColor = () => window.getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#111';

const paintStipple = (canvas) => {
  const P = Object.assign({}, PRESETS[canvas.dataset.preset] || PRESETS.fade);
  const seed = Number(canvas.dataset.seed || 7);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  stipple(ctx, P, canvas.width, canvas.height, dpr, inkColor(), seed);
};

// A string's seed, so each post gets the same texture every visit.
export const seedOf = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) % 99991;
};

// Deterministic texture settings for a seed: one family of looks, never two alike.
const bannerParams = (seed) => {
  const r = (n) => hash(seed, n, 977);
  const kinds = ['linear', 'linear', 'radial', 'mesh'];
  return {
    dir: kinds[Math.floor(r(1) * kinds.length)],
    angle: Math.round(r(2) * 360),
    g0: r(3) * 0.25,
    g1: 0.8 + r(4) * 0.2,
    fall: 0.9 + r(5) * 0.9,
    dot: 1.1 + r(6) * 0.9,
    dens: 0.75 + r(7) * 0.2,
    cloud: 0.15 + r(8) * 0.5,
    cloudS: 180 + r(9) * 420,
    grit: 0.2 + r(10) * 0.6,
    rev: r(11) > 0.6,
    mpts: 3 + Math.floor(r(12) * 4),
    hShape: ['circle', 'circle', 'square', 'line'][Math.floor(r(13) * 4)],
    hCell: 7 + Math.round(r(14) * 9),
    hAngle: Math.round(r(15) * 90)
  };
};

const meshGrad = (P, W, H, seed) => {
  const pts = [];
  for (let i = 0; i < P.mpts; i++) pts.push({ x: hash(i, 1, seed) * W, y: hash(i, 2, seed) * H, v: i % 2 ? 1 : hash(i, 3, seed) * 0.25 });
  const sc = Math.hypot(W, H) * 0.18;
  return (x, y) => {
    let sw = 0, sv = 0;
    for (const p of pts) {
      const dx = (x - p.x) / sc, dy = (y - p.y) / sc, w = 1 / Math.pow(dx * dx + dy * dy + 0.05, 1.6);
      sw += w; sv += w * p.v;
    }
    let t = sv / sw;
    if (P.rev) t = 1 - t;
    return Math.pow(t, P.fall);
  };
};

const halftone = (ctx, P, W, H, k, ink, seed, grad) => {
  const c = Math.max(2, P.hCell * k), a = (P.hAngle * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  const cx = W / 2, cy = H / 2, n = Math.ceil(Math.hypot(W, H) / 2 / c) + 1, cs = P.cloudS * k;
  ctx.fillStyle = ink;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(a);
  ctx.beginPath();
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      const u = i * c, v = j * c, wx = cx + u * ca - v * sa, wy = cy + u * sa + v * ca;
      if (wx < -c || wy < -c || wx > W + c || wy > H + c) continue;
      let t = grad(wx, wy);
      if (P.cloud > 0) t += P.cloud * (fbm(wx / cs, wy / cs, seed + 40) - 0.5) * 2.4;
      t = (t < 0 ? 0 : t > 1 ? 1 : t) * P.dens;
      if (t < 0.02) continue;
      if (P.hShape === 'square') { const q = c * Math.sqrt(t); ctx.rect(u - q / 2, v - q / 2, q, q); }
      else if (P.hShape === 'line') ctx.rect(u - c / 2 - 0.5, v - (c * t) / 2, c + 1, c * t);
      else { const rr = c * 0.5 * Math.sqrt(t) * 1.3; ctx.moveTo(u + rr, v); ctx.arc(u, v, rr, 0, 6.2832); }
    }
  }
  ctx.fill();
  ctx.restore();
};

// Paint a post's banner from its title: stipple, or halftone when data-style says so.
const paintBanner = (canvas) => {
  const key = canvas.dataset.banner || '';
  if (key === 'random' && !canvas.dataset.rand) canvas.dataset.rand = String(Math.random());
  const seed = seedOf(key === 'random' ? canvas.dataset.rand : key);
  const P = bannerParams(seed);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const k = dpr * (canvas.dataset.scale ? Number(canvas.dataset.scale) : 1);
  const grad = P.dir === 'mesh' ? meshGrad(P, W, H, seed) : gradient(P, W, H);
  if (canvas.dataset.style === 'halftone') halftone(ctx, P, W, H, k, inkColor(), seed, grad);
  else stippleWith(ctx, P, W, H, k, inkColor(), seed, grad);
  const label = canvas.parentElement && canvas.parentElement.querySelector('[data-banner-seed]');
  if (label) label.textContent = String(seed).padStart(5, '0');
};

// A live dot field: clouds drift through a fixed grid of dots; the pointer can stir it.
const initField = (canvas) => {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mode = canvas.dataset.field || 'drift';
  const seed = Number(canvas.dataset.seed || Math.floor(Math.random() * 99999));
  const D = mode === 'cursor' ? 5 : 3.2; // CSS px between dots
  let W = 0, H = 0, dpr = 1, cells = null, raf = 0, last = 0, visible = true;
  const ptr = { x: -1e4, y: -1e4, sx: -1e4, sy: -1e4, on: false };
  const NC = 28; // noise lattice size in CSS px

  const setup = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const cols = Math.ceil(W / D), rows = Math.ceil(H / D);
    cells = new Float32Array(cols * rows * 3);
    let n = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      cells[n++] = (i + 0.5 + (hash(i, j, seed + 1) - 0.5) * 0.9) * D;
      cells[n++] = (j + 0.5 + (hash(i, j, seed + 2) - 0.5) * 0.9) * D;
      let q = hash(i, j, seed + 3);
      q = q * 0.6 + 0.4 * smooth(0.2, 0.8, vnoise(i / 2.3, j / 2.3, seed + 5));
      cells[n++] = q;
    }
  };

  const frame = (now) => {
    raf = 0;
    if (!cells) return;
    const time = still ? 0 : now / 1000;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // Low-resolution cloud field for this frame, sampled bilinearly per dot.
    const gx = Math.ceil(W / NC) + 2, gy = Math.ceil(H / NC) + 2, g = new Float32Array(gx * gy);
    const drift = time * 0.06, sc = mode === 'cursor' ? 9 : 14;
    for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++) g[y * gx + x] = fbm(x / sc + drift, y / sc - drift * 0.4, seed + 40);
    ptr.sx += (ptr.x - ptr.sx) * 0.12; ptr.sy += (ptr.y - ptr.sy) * 0.12;
    const R2 = Math.pow(Math.min(W, H) * 0.22, 2);
    ctx.fillStyle = inkColor();
    ctx.beginPath();
    const r = mode === 'cursor' ? 1 : 0.8;
    for (let n = 0; n < cells.length; n += 3) {
      const x = cells[n], y = cells[n + 1];
      const fx = x / NC, fy = y / NC, ix = fx | 0, iy = fy | 0, ux = fx - ix, uy = fy - iy, o = iy * gx + ix;
      const cl = g[o] + (g[o + 1] - g[o]) * ux + (g[o + gx] - g[o]) * uy + (g[o] - g[o + 1] - g[o + gx] + g[o + gx + 1]) * ux * uy;
      let t;
      if (mode === 'cursor') {
        t = 0.06 + (cl - 0.5) * 0.5;
        const dx = x - ptr.sx, dy = y - ptr.sy;
        t += 0.85 * Math.exp(-(dx * dx + dy * dy) / R2);
      } else {
        t = Math.pow(y / H, 1.5) * 1.05 + (cl - 0.5) * 1.3 - 0.05;
      }
      if (cells[n + 2] < t) ctx.rect(x - r, y - r, r * 2, r * 2);
    }
    ctx.fill();
    const moving = !still && visible && (mode === 'drift' || Math.abs(ptr.x - ptr.sx) + Math.abs(ptr.y - ptr.sy) > 0.5 || ptr.on);
    if (moving) raf = requestAnimationFrame((t) => { if (t - last > 33) { last = t; frame(t); } else { raf = requestAnimationFrame(frame); } });
  };

  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  setup();
  if (mode === 'cursor' && still) { ptr.x = ptr.sx = W * 0.7; ptr.y = ptr.sy = H * 0.35; }
  kick();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }).observe(canvas);
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { setup(); kick(); }, 150); });
  if (mode === 'cursor') {
    const box = () => canvas.getBoundingClientRect();
    window.addEventListener('pointermove', (e) => { const b = box(); ptr.x = e.clientX - b.left; ptr.y = e.clientY - b.top; ptr.on = true; kick(); });
    document.addEventListener('pointerleave', () => { ptr.on = false; ptr.x = -1e4; ptr.y = -1e4; kick(); });
  }
  return kick;
};

// Pixel wordmark: rasterise the text in Pixelify Sans and redraw each pixel as a square dot.
const initWordmark = (canvas) => {
  const text = canvas.dataset.wordmark || '';
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cells = [], cols = 0, rows = 0, unit = 3, raf = 0, scramble = 0;
  const pad = 2;

  const build = () => {
    const size = 200, probe = document.createElement('canvas');
    const pc = probe.getContext('2d', { willReadFrequently: true });
    const font = `400 ${size}px "Pixelify Sans", monospace`;
    pc.font = font;
    probe.width = Math.ceil(pc.measureText(text).width) + 40;
    probe.height = Math.ceil(size * 1.5);
    pc.font = font;
    pc.fillText(text, 20, size * 1.1);
    const W = probe.width, Hh = probe.height, data = pc.getImageData(0, 0, W, Hh).data;
    const on = (x, y) => x >= 0 && y >= 0 && x < W && y < Hh && data[(y * W + x) * 4 + 3] > 127;
    // Find the font's pixel size from horizontal runs of ink, then its grid origin.
    const runs = [];
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let y = 0; y < Hh; y++) {
      let n = 0;
      for (let x = 0; x <= W; x++) {
        if (x < W && on(x, y)) {
          n++;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        } else if (n) { runs.push(n); n = 0; }
      }
    }
    if (!runs.length) return;
    const u0 = Math.min(...runs.filter((n) => n > 3));
    let num = 0, den = 0;
    for (const n of runs) { const k = Math.round(n / u0); if (k >= 2) { num += n; den += k; } }
    const u = den ? num / den : u0;
    // Sample each glyph on its own grid: Pixelify glyphs don't share one grid across a word.
    rows = Math.round((y1 - y0 + 1) / u);
    cells = [];
    let col = 0, acc = '';
    for (const ch of text) {
      const start = 20 + pc.measureText(acc).width;
      acc += ch;
      const end = 20 + pc.measureText(acc).width;
      if (ch === ' ') { col += 3; continue; }
      let gx0 = 1e9, gx1 = -1;
      for (let x = Math.floor(start) - 2; x <= Math.ceil(end) + 2; x++) {
        for (let y = y0; y <= y1; y++) if (on(x, y)) { gx0 = Math.min(gx0, x); gx1 = Math.max(gx1, x); break; }
      }
      if (gx1 < 0) continue;
      const w = Math.max(1, Math.round((gx1 - gx0 + 1) / u));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < w; c++) {
          if (on(Math.round(gx0 + (c + 0.5) * u), Math.round(y0 + (r + 0.5) * u))) cells.push([col + c, r]);
        }
      }
      col += w + 1;
    }
    cols = col - 1;
  };

  const draw = (now) => {
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const W = (cols * unit + pad * 2), H = (rows * unit + pad * 2);
    if (canvas.width !== W * dpr) {
      canvas.width = W * dpr; canvas.height = H * dpr;
      canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = inkColor();
    const elapsed = scramble ? now - scramble : Infinity;
    const frame = Math.floor(elapsed / 50);
    for (const [x, y] of cells) {
      const sweep = (x / cols) * 420;
      if (elapsed < sweep + 120) {
        if (hash(x, y, frame) < 0.45) ctx.fillRect(x * unit + pad, y * unit + pad, unit - 0.6, unit - 0.6);
        continue;
      }
      ctx.fillRect(x * unit + pad, y * unit + pad, unit - 0.6, unit - 0.6);
    }
    // Extra noise pixels in empty cells while scrambling.
    if (elapsed < 540) {
      for (let x = 0; x < cols; x++) {
        if (elapsed > (x / cols) * 420 + 120) continue;
        for (let y = 0; y < rows; y++) if (hash(x, y, frame + 99) < 0.12) ctx.fillRect(x * unit + pad, y * unit + pad, unit - 0.6, unit - 0.6);
      }
      raf = requestAnimationFrame(draw);
    } else {
      raf = 0;
      scramble = 0;
    }
  };

  const start = () => {
    build();
    unit = 2;
    if (!cells.length) return;
    if (!still) scramble = performance.now();
    raf = requestAnimationFrame(draw);
  };

  const ready = document.fonts ? document.fonts.load('400 64px "Pixelify Sans"') : Promise.resolve();
  Promise.race([ready, new Promise((r) => setTimeout(r, 2000))]).then(start, start);
  canvas.closest('a')?.addEventListener('pointerenter', () => {
    if (still || scramble || !cells.length) return;
    scramble = performance.now();
    if (!raf) raf = requestAnimationFrame(draw);
  });
  return () => draw(Infinity);
};

export const initDots = () => {
  const plates = Array.from(document.querySelectorAll('canvas[data-stipple]'));
  const banners = Array.from(document.querySelectorAll('canvas[data-banner]'));
  const fields = Array.from(document.querySelectorAll('canvas[data-field]')).map(initField);
  const marks = Array.from(document.querySelectorAll('canvas[data-wordmark]')).map(initWordmark);
  const repaint = () => { plates.forEach(paintStipple); banners.forEach(paintBanner); };
  repaint();

  let timer = 0, lastW = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    clearTimeout(timer);
    timer = setTimeout(repaint, 150);
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    repaint();
    marks.forEach((m) => m());
    fields.forEach((f) => f());
  });

  const btn = document.querySelector('[data-reseed]');
  const out = document.querySelector('[data-seed]');
  if (btn && plates[0]) {
    btn.addEventListener('click', () => {
      const seed = Math.floor(Math.random() * 99999);
      plates[0].dataset.seed = String(seed);
      if (out) out.textContent = String(seed);
      paintStipple(plates[0]);
    });
  }
};
