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

const stipple = (ctx, P, W, H, k, ink, seed) => {
  const d = Math.max(0.6, P.dot * k), grad = gradient(P, W, H), cs = P.cloudS * k;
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
    unit = window.innerWidth < 600 ? 2 : 3;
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
  const marks = Array.from(document.querySelectorAll('canvas[data-wordmark]')).map(initWordmark);
  const repaint = () => plates.forEach(paintStipple);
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
