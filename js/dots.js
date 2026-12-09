// Dot textures after Noise Lab: a drifting stipple field on the home page,
// one seeded texture per post, and the pixel-dot wordmark.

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
const clamp = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

let ink = '#000';
const readInk = () => {
  ink = window.getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#000';
};
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// A string's seed, so a post gets the same texture on every visit.
const seedOf = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) % 99991;
};

// Each seed picks a composition, then varies it. Values are densities 0..1 at (u, v) in 0..1.
const COMPOSITIONS = {
  // Dense ground, thinning upward.
  horizon: (r) => (u, v) => Math.pow(v, 1.2 + r(1)),
  // One soft cloud somewhere in the frame.
  cloud: (r) => {
    const cx = 0.2 + r(1) * 0.6, cy = 0.3 + r(2) * 0.4, rad = 0.25 + r(3) * 0.2;
    return (u, v) => 1 - smooth(0, rad, Math.hypot((u - cx) * 1.8, v - cy));
  },
  // A band across the frame at an angle.
  band: (r) => {
    const a = (r(1) - 0.5) * 0.9, pos = 0.35 + r(2) * 0.3, w = 0.12 + r(3) * 0.12;
    return (u, v) => 1 - smooth(0, w, Math.abs((v - pos) * Math.cos(a) - (u - 0.5) * Math.sin(a) * 0.35));
  },
  // Empty field with a dense edge on one side.
  edge: (r) => {
    const side = Math.floor(r(1) * 4), reach = 0.35 + r(2) * 0.3;
    return (u, v) => {
      const d = [u, 1 - u, v, 1 - v][side];
      return Math.pow(1 - clamp(d / reach), 1.6);
    };
  },
  // A diagonal ramp.
  diagonal: (r) => {
    const flip = r(1) > 0.5;
    return (u, v) => Math.pow(clamp((flip ? 1 - u : u) * 0.6 + v * 0.55 - 0.1), 1.4);
  }
};
const NAMES = Object.keys(COMPOSITIONS);

const REF_W = 712; // CSS width a banner's structure is designed at

// Paint a post's texture. Thumbnails reuse the banner's layout scaled down, so they match.
const paintTexture = (canvas) => {
  const key = canvas.dataset.texture || '';
  if (key === 'random' && !canvas.dataset.rand) canvas.dataset.rand = String(Math.random());
  const seed = seedOf(key === 'random' ? canvas.dataset.rand : key);
  const r = (n) => hash(seed, n, 977);
  const comp = COMPOSITIONS[NAMES[Math.floor(r(0) * NAMES.length)]]((n) => r(10 + n));
  const cloud = 0.25 + r(4) * 0.35, cloudS = 70 + r(5) * 120, grit = 0.25 + r(6) * 0.4;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d');
  const scale = w / REF_W; // structure scale relative to a full banner
  const d = Math.max(dpr * 0.9, 1.5 * dpr * Math.max(scale, 0.5)); // dot pitch in device px
  const dot = Math.max(1, d * 0.42);
  const cs = cloudS * dpr * scale, taper = 0.1;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = ink;
  ctx.beginPath();
  const cols = Math.ceil(W / d), rows = Math.ceil(H / d);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const px = (i + 0.5 + (hash(i, j, seed + 1) - 0.5) * 0.9) * d;
      const py = (j + 0.5 + (hash(i, j, seed + 2) - 0.5) * 0.9) * d;
      const u = px / W, v = py / H;
      let t = comp(u, v) + cloud * (fbm(px / cs, py / cs, seed + 40) - 0.5) * 2.2;
      t = clamp(t) * 0.75 * smooth(0, taper, Math.min(u, 1 - u, v, 1 - v));
      if (t <= 0.004) continue;
      let q = hash(i, j, seed + 3);
      q = q * (1 - grit) + grit * smooth(0.2, 0.8, vnoise(i / 2.3, j / 2.3, seed + 5));
      if (q < t) ctx.rect(px - dot / 2, py - dot / 2, dot, dot);
    }
  }
  ctx.fill();
};

// The home page field: a fixed lattice of dots that clouds drift through, slowly.
// Dots stay clear of the text laid over it ([data-field-clear]).
const initField = (canvas) => {
  const seed = Math.floor(Math.random() * 99999);
  const D = 4.2, NC = 28, FPS = 24;
  let W = 0, H = 0, dpr = 1, cells = null, g = null, gx = 0, gy = 0, clear = [];
  let raf = 0, last = 0, visible = true, ctx = null;

  const setup = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx = canvas.getContext('2d');
    const cols = Math.ceil(W / D), rows = Math.ceil(H / D);
    cells = new Float32Array(cols * rows * 3);
    let n = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      cells[n++] = (i + 0.5 + (hash(i, j, seed + 1) - 0.5) * 0.9) * D;
      cells[n++] = (j + 0.5 + (hash(i, j, seed + 2) - 0.5) * 0.9) * D;
      cells[n++] = hash(i, j, seed + 3) * 0.65 + 0.35 * smooth(0.2, 0.8, vnoise(i / 2.3, j / 2.3, seed + 5));
    }
    gx = Math.ceil(W / NC) + 2; gy = Math.ceil(H / NC) + 2;
    g = new Float32Array(gx * gy);
    const box = canvas.getBoundingClientRect();
    clear = Array.from(canvas.parentElement.querySelectorAll('[data-field-clear]')).map((el) => {
      const b = el.getBoundingClientRect(), pad = 28;
      return { x0: b.left - box.left - pad, y0: b.top - box.top - pad, x1: b.right - box.left + pad, y1: b.bottom - box.top + pad };
    });
  };

  const draw = (now) => {
    if (!cells) return;
    const drift = reducedMotion.matches ? 0 : now / 1000 * 0.018;
    for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++) g[y * gx + x] = fbm(x / 14 + drift, y / 14 - drift * 0.4, seed + 40);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (let n = 0; n < cells.length; n += 3) {
      const x = cells[n], y = cells[n + 1];
      const fx = x / NC, fy = y / NC, ix = fx | 0, iy = fy | 0, ux = fx - ix, uy = fy - iy, o = iy * gx + ix;
      const cl = g[o] + (g[o + 1] - g[o]) * ux + (g[o + gx] - g[o]) * uy + (g[o] - g[o + 1] - g[o + gx] + g[o + gx + 1]) * ux * uy;
      let t = Math.pow(y / H, 1.4) * 1.05 + (cl - 0.5) * 1.2 - 0.06;
      t *= smooth(0, 0.12, 1 - y / H);
      for (const c of clear) {
        const dx = Math.max(c.x0 - x, 0, x - c.x1), dy = Math.max(c.y0 - y, 0, y - c.y1);
        t *= smooth(0, 36, Math.hypot(dx, dy));
      }
      if (cells[n + 2] < t * 0.8) ctx.rect(x - 0.6, y - 0.6, 1.2, 1.2);
    }
    ctx.fill();
  };

  const loop = (now) => {
    raf = 0;
    if (!visible || document.hidden || reducedMotion.matches) return;
    if (now - last >= 1000 / FPS) { last = now; draw(now); }
    raf = requestAnimationFrame(loop);
  };
  const start = () => {
    draw(performance.now());
    if (!raf && !reducedMotion.matches) raf = requestAnimationFrame(loop);
  };

  setup();
  start();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
  reducedMotion.addEventListener('change', start);
  let rt = 0, lastW = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === lastW) return; // ignore mobile URL-bar height changes
    lastW = window.innerWidth;
    clearTimeout(rt);
    rt = setTimeout(() => { setup(); start(); }, 150);
  });
  return start;
};

// Pixel wordmark: rasterise the text in Pixelify Sans and redraw each pixel as a square dot.
const initWordmark = (canvas) => {
  const text = canvas.dataset.wordmark || '';
  const still = reducedMotion.matches;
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
    ctx.fillStyle = ink;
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
  readInk();
  const textures = Array.from(document.querySelectorAll('canvas[data-texture]'));
  const fields = Array.from(document.querySelectorAll('canvas[data-field]')).map(initField);
  const marks = Array.from(document.querySelectorAll('canvas[data-wordmark]')).map(initWordmark);
  const repaint = () => textures.forEach(paintTexture);
  repaint();

  let timer = 0, lastW = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    clearTimeout(timer);
    timer = setTimeout(repaint, 150);
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    readInk();
    repaint();
    marks.forEach((m) => m());
    fields.forEach((f) => f());
  });
};
