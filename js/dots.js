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

// The home page object: random stipple dots on an orb or in a ring, turning left to right.
// "orb": dots on a sphere, shaded by a fixed light, with a surface pattern that turns with it.
// "ring": dots in a tilted ring; inner dots orbit faster than outer ones, like a disc of dust.
const initField = (canvas) => {
  const kind = canvas.dataset.field || 'orb';
  // A post banner passes its title as the seed, so it keeps its shape on every visit;
  // the home band gets a new one each load.
  const titled = canvas.dataset.seed != null;
  const seed = titled ? seedOf(canvas.dataset.seed) : Math.floor(Math.random() * 99999);
  const rnd = (() => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  const FPS = 30;
  const t0 = performance.now();
  let W = 0, H = 0, dpr = 1, ctx = null, raf = 0, last = 0, visible = true;
  let P = null; // per dot: [a, b, c, q] (meaning depends on kind)

  const build = () => {
    if (kind === 'band') return; // built in setup, since it depends on size
    const n = kind === 'orb' ? 26000 : 16000;
    P = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      if (kind === 'orb') {
        // Uniform point on the sphere, plus a pattern value that travels with the surface.
        const z = rnd() * 2 - 1, phi = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
        const x = r * Math.cos(phi), y = z, zz = r * Math.sin(phi);
        const pat = fbm(x * 1.6 + 5, y * 1.6 + zz * 1.3, seed + 40);
        P.set([phi, y, pat, rnd()], i * 4);
      } else {
        // Ring radius from 0.55 to 1 (denser in bands), angle, small thickness.
        let rr = 0.55 + rnd() * 0.45;
        rr += (fbm(rr * 9, 0.5, seed + 3) - 0.5) * 0.06;
        P.set([rr, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.035, rnd()], i * 4);
      }
    }
  };

  const setup = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx = canvas.getContext('2d');
    if (kind === 'band') buildBand();
  };

  // Band: dots placed by the old field's density (dense ground, thin top, clouds),
  // each drifting left to right at its own speed and bobbing on a slow current.
  const buildBand = () => {
    const n = Math.round((W * H) / 60);
    P = new Float32Array(n * 4);
    // Banners use the post's seeded composition (cloud, edge, band...) and drift slowly,
    // so the shape holds while it moves; the home band is a dense ground that thins upward.
    const r = (m) => hash(seed, m, 977);
    const comp = titled ? COMPOSITIONS[NAMES[Math.floor(r(0) * NAMES.length)]]((m) => r(10 + m)) : null;
    const cloud = 0.25 + r(4) * 0.35, cs = (70 + r(5) * 120) * (W / REF_W);
    const density = titled
      ? (x, y) => clamp(comp(x / W, y / H) + cloud * (fbm(x / cs, y / cs, seed + 40) - 0.5) * 2.2) * 0.8 * smooth(0, 0.12, Math.min(y / H, 1 - y / H))
      : (x, y) => {
        const v = y / H;
        return clamp(Math.pow(v, 1.3) * 1.05 + (fbm(x / 260, y / 260, seed + 40) - 0.5) * 1.1 - 0.04) * smooth(0, 0.18, 1 - v) * smooth(0, 0.22, v);
      };
    const speed = titled ? [1.5, 4] : [6, 14];
    let k = 0, guard = 0;
    while (k < n && guard++ < n * 20) {
      const x = rnd() * W, y = rnd() * H;
      if (rnd() > density(x, y)) continue;
      P.set([x, y, speed[0] + rnd() * speed[1], rnd() * 100], k * 4);
      k++;
    }
    P = P.subarray(0, k * 4);
    O = new Float32Array(k * 4); // per dot: offset x, offset y, velocity x, velocity y
  };

  // Interaction, like a hand through water: a moving pointer drags nearby dots along
  // with it (a soft Gaussian falloff, so there's no hard hole), a click or tap sends a
  // gentle swell outward, and loose springs let every dot drift back into the current.
  let O = null;
  const pointer = { x: 0, y: 0, vx: 0, vy: 0, on: false, t: 0 };
  const ripples = [];
  const SIGMA = 40, DRAG = 0.03, SPRING = 0.022, DAMP = 0.9;
  const SWELL_SPEED = 240, SWELL_WIDTH = 34, SWELL_LIFE = 1.8, SWELL_PUSH = 0.65;
  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  if (kind === 'band') {
    canvas.addEventListener('pointermove', (e) => {
      const [x, y] = local(e), now = performance.now();
      if (pointer.on) {
        const dt = Math.max(8, now - pointer.t) / 33; // velocity in px per frame at 30fps
        pointer.vx = pointer.vx * 0.5 + ((x - pointer.x) / dt) * 0.5;
        pointer.vy = pointer.vy * 0.5 + ((y - pointer.y) / dt) * 0.5;
        const sp = Math.hypot(pointer.vx, pointer.vy), cap = 14;
        if (sp > cap) { pointer.vx *= cap / sp; pointer.vy *= cap / sp; }
      }
      pointer.x = x; pointer.y = y; pointer.t = now; pointer.on = true;
    }, { passive: true });
    const off = () => { pointer.on = false; pointer.vx = pointer.vy = 0; };
    canvas.addEventListener('pointerleave', off);
    canvas.addEventListener('pointercancel', off);
    canvas.addEventListener('pointerdown', (e) => {
      const [x, y] = local(e);
      ripples.push({ x, y, t: performance.now() });
      if (ripples.length > 3) ripples.shift();
    }, { passive: true });
  }

  // Moves dot j (base position x, y) by its offset and returns the drawn position.
  const nudge = (j, x, y, now) => {
    let ox = O[j], oy = O[j + 1], vx = O[j + 2], vy = O[j + 3];
    if (pointer.on && (pointer.vx || pointer.vy)) {
      const dx = x + ox - pointer.x, dy = y + oy - pointer.y, d2 = dx * dx + dy * dy;
      if (d2 < 9 * SIGMA * SIGMA) {
        const g = Math.exp(-d2 / (2 * SIGMA * SIGMA)) * DRAG;
        vx += pointer.vx * g; vy += pointer.vy * g;
      }
    }
    for (const r of ripples) {
      const age = (now - r.t) / 1000, front = age * SWELL_SPEED;
      const dx = x + ox - r.x, dy = y + oy - r.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      const gap = (d - front) / SWELL_WIDTH;
      if (gap > -1 && gap < 1) {
        const crest = Math.cos(gap * Math.PI / 2) ** 2; // one smooth bump, no hard edge
        const k = crest * (1 - age / SWELL_LIFE) ** 2 * SWELL_PUSH;
        vx += (dx / d) * k; vy += (dy / d) * k;
      }
    }
    vx = (vx - ox * SPRING) * DAMP; vy = (vy - oy * SPRING) * DAMP;
    ox += vx; oy += vy;
    if (Math.abs(ox) + Math.abs(oy) + Math.abs(vx) + Math.abs(vy) < 0.02) ox = oy = vx = vy = 0;
    O[j] = ox; O[j + 1] = oy; O[j + 2] = vx; O[j + 3] = vy;
    return [x + ox, y + oy];
  };

  const draw = (now) => {
    if (!ctx) return;
    if (kind === 'band') {
      const time = reducedMotion.matches ? 0 : (now - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = ink;
      while (ripples.length && (now - ripples[0].t) / 1000 > SWELL_LIFE) ripples.shift();
      pointer.vx *= 0.8; pointer.vy *= 0.8; // a still pointer stops stirring
      if (Math.abs(pointer.vx) + Math.abs(pointer.vy) < 0.01) pointer.vx = pointer.vy = 0;
      const live = !reducedMotion.matches;
      ctx.beginPath();
      for (let i = 0; i < P.length; i += 4) {
        const sp = P[i + 2], ph = P[i + 3];
        const x0 = P[i] + sp * time;
        const flow = vnoise(x0 / 180, P[i + 1] / 90 + time * 0.05, seed + 7) - 0.5;
        let x = ((x0 + flow * 30) % W + W) % W;
        let y = P[i + 1] + flow * 22 + Math.sin(time * 0.6 + ph) * 3;
        if (live) [x, y] = nudge(i, x, y, now);
        ctx.rect(x - 0.6, y - 0.6, 1.2, 1.2);
      }
      ctx.fill();
      return;
    }
    const time = reducedMotion.matches ? 6 : (now - t0) / 1000;
    const cx = W / 2, cy = H / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const back = new window.Path2D(), front = new window.Path2D();
    const d = 1.2;
    if (kind === 'orb') {
      const R = Math.min(W, H) * 0.4, spin = time * (Math.PI * 2 / 48);
      const lx = -0.55, ly = -0.45, lz = 0.7; // light from upper left, in front
      for (let i = 0; i < P.length; i += 4) {
        const phi = P[i] + spin, y = P[i + 1], rr = Math.sqrt(1 - y * y);
        const x = rr * Math.cos(phi), z = rr * Math.sin(phi);
        if (z < 0) continue; // far side hidden
        const shade = clamp(x * lx + y * ly + z * lz);
        const t = clamp(0.08 + Math.pow(1 - shade, 1.3) * 0.75 + (P[i + 2] - 0.5) * 0.55);
        if (P[i + 3] > t) continue;
        front.rect(cx + x * R - d / 2, cy + y * R - d / 2, d, d);
      }
    } else {
      const R = Math.min(W * 0.44, H * 0.95), tilt = 0.4; // ellipse squash
      for (let i = 0; i < P.length; i += 4) {
        const rr = P[i], a = P[i + 1] + time * 0.22 * Math.pow(rr, -1.5);
        const x = rr * Math.cos(a), z = rr * Math.sin(a);
        // Patchy density that travels with the dust.
        const dens = 0.35 + 0.65 * smooth(0.35, 0.7, fbm(rr * 4 + Math.cos(P[i + 1]) * 1.5, Math.sin(P[i + 1]) * 1.5, seed + 9));
        if (P[i + 3] > dens) continue;
        const px = cx + x * R, py = cy + (z * tilt + P[i + 2]) * R;
        (z < 0 ? back : front).rect(px - d / 2, py - d / 2, d, d);
      }
    }
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.35;
    ctx.fill(back);
    ctx.globalAlpha = 1;
    ctx.fill(front);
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

  build();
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
