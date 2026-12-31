// A river. Dots enter on the left in straight lines, pass
// the stones, and are pulled into the spinning eddies the stones shed behind
// them. Every stone also bleeds its own colour into the water, in the marks its
// essay is drawn with: strokes, cells or dots. A touch hurries the water. Left
// alone it slows to a drift but never stops, as a river does not.
// On arrival it is a raked garden, and the first eddies cross it from the left.

import { STRIDE } from './dots.js?v=5';
import { isMoving } from './weight.js';

// Upload the previous position and heading beside each mark. Between physical
// steps the GPU can move and turn every dot by changing just one uniform, even
// at 120 Hz.
export const RIVER_STRIDE = STRIDE + 3;

// The mark each essay's page is drawn with: width, height, roundness.
const SHAPES = { dot: [3.7, 3.7, 1], stroke: [8, 2, 1], cell: [3.9, 3.9, 0] };

const GAP = 6;
const LINE = 8;
const STEP = 6;
const CORE = 0.38;
// Steps a second when nobody is touching the water.
const DRIFT = 8;
// The water's speed is worked out at points at most this far apart, and read
// off between them.
const MESH = 24;
// Macro-step size used while warming up the river's past before the first frame.
const WARM_SUB = 4;

// x, y as shares of the free space, r as a share of its smaller side.
const WIDE = [[0.27, 0.36, 0.125], [0.42, 0.79, 0.07], [0.62, 0.14, 0.04], [0.1, 0.72, 0.035], [0.72, 0.62, 0.035], [0.08, 0.12, 0.03]];
const NARROW = [[0.3, 0.3, 0.14], [0.52, 0.76, 0.08], [0.76, 0.12, 0.05], [0.12, 0.62, 0.04], [0.8, 0.5, 0.04], [0.1, 0.9, 0.035]];

const ease = (from, to, value) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

export const placeStones = (discs, page) => {
  const { width, height, narrow, right, bottom } = page;
  const free = narrow
    ? { x: 0, y: bottom, w: width, h: height - bottom }
    : { x: right, y: 0, w: width - right, h: height };
  const side = Math.min(free.w, free.h * 1.1);
  discs.forEach((disc, i) => {
    const [x, y, r] = (narrow ? NARROW : WIDE)[i % WIDE.length];
    disc.x = free.x + free.w * x;
    disc.y = free.y + free.h * y;
    disc.r = side * r;
  });
};

// The incoming stream and the fully developed river use the same current.
const current = (flow, solid, n, x, y) => {
  let u = 1;
  let v = 0;
  for (let s = 0, end = n * 4; s < end; s += 4) {
    const dx = x - solid[s];
    const dy = y - solid[s + 1];
    const round = solid[s + 2];
    const square = Math.max(dx * dx + dy * dy, round);
    // The bend is undone downstream, where the wake fills in behind.
    const fade = dx > 0 ? 1 / (1 + dx * dx * solid[s + 3]) : 1;
    const pull = (round / (square * square)) * fade;
    u -= pull * (dx * dx - dy * dy);
    v -= pull * 2 * dx * dy;
  }
  flow[0] = u;
  flow[1] = v;
};

const shore = ({ narrow, right, bottom, width }, x, y) => {
  if (narrow) return y > bottom + 110 ? 1 : ease(bottom + 6, bottom + 110, y);
  const edge = right + Math.min(width * 0.14, 200);
  if (x >= edge + 60) return 1;
  return ease(right, edge, x - 30 + 30 * Math.sin(y * 0.006 + 1));
};

// Working out the eddies takes a moment. Until then the page is a raked garden:
// the same dots in calm lines that part around each stone and close behind it.
// Upstream of the stones the river looks just like this anyway. Each line is
// traced once, one segment per dot, and sliding along the segments moves it.
export const makeInlet = (page, discs) => {
  const { narrow, width, height, right, bottom, color } = page;
  const start = narrow ? 0 : right;
  const feather = (width - start) * 0.32;
  const mesh = new Float64Array(discs.length * 4);
  const flow = [0, 0];
  // A line that brushes a stone is slowed, and needs more dots to cross.
  const steps = Math.ceil(((width + 20) / STEP) * 1.2) + 24;
  const lines = Math.ceil((height * 1.3 + 120) / LINE);
  const segments = new Float32Array(lines * steps * 4);
  const marks = new Float32Array(lines * steps * RIVER_STRIDE);
  let n = 0;
  let drawn = 0;
  const trace = () => {
    n = 0;
    drawn = 0;
    discs.forEach(({ x, y, r }, i) => mesh.set([x, y, (r + GAP) ** 2, 0], 4 * i));
    for (let line = 0; line < lines; line += 1) {
      let x = -20;
      let y = (line + 0.5) * LINE - height * 0.15 - 60;
      if (narrow && y < bottom - 80) continue;
      for (let step = 0; step < steps && x < width + 8; step += 1) {
        // Aim by the speed half a step on, or each line would leave a stone
        // wider than it came and never close.
        current(flow, mesh, discs.length, x, y);
        current(flow, mesh, discs.length, x + flow[0] * STEP * 0.5, y + flow[1] * STEP * 0.5);
        if (flow[0] < 0.05 && Math.abs(flow[1]) < 0.05) break;
        const dx = flow[0] * STEP;
        const dy = flow[1] * STEP;
        if (x + dx > start && y >= -12 && y < height + 12) {
          segments[n++] = x;
          segments[n++] = y;
          segments[n++] = dx;
          segments[n++] = dy;
        }
        x += dx;
        y += dy;
      }
    }
  };
  trace();
  return (age, river) => {
    // Keep the lines attached to a stone dragged this early.
    if (discs.some(({ x, y }, i) => mesh[i * 4] !== x || mesh[i * 4 + 1] !== y)) trace();
    const phase = (age * 18) % 1;
    // As the river reaches each position, it replaces the lines there. Use the
    // same feather as its front so no boundary pops.
    const front = river?.front ?? start;
    if (river && (river.front == null || front >= width + feather)) return null;
    // Once uploaded, the lines move by changing one number.
    if (!river && drawn) return { marks, count: drawn, reuse: true, back: 1 - phase };
    let d = 0;
    for (let k = 0; k < n; k += 4) {
      const x = segments[k];
      const y = segments[k + 1];
      const nx = x + segments[k + 2];
      const ny = y + segments[k + 3];
      if (river && x <= front - feather) continue;
      const overtaken = river ? ease(front, front - feather, x) : 0;
      const size = 2.3 * shore(page, x, y) * Math.sqrt(1 - overtaken * overtaken);
      if (size <= 0) continue;
      marks[d] = river ? x + (nx - x) * phase : nx;
      marks[d + 1] = river ? y + (ny - y) * phase : ny;
      marks[d + 2] = size;
      marks[d + 3] = size;
      marks[d + 5] = 1;
      marks[d + 6] = color.dot[0];
      marks[d + 7] = color.dot[1];
      marks[d + 8] = color.dot[2];
      marks[d + STRIDE] = river ? marks[d] : x;
      marks[d + STRIDE + 1] = river ? marks[d + 1] : y;
      d += RIVER_STRIDE;
    }
    if (!river) {
      drawn = d / RIVER_STRIDE;
      return { marks, count: drawn, back: 1 - phase };
    }
    drawn = 0;
    const used = river.count * RIVER_STRIDE;
    // The visible prefix occupies only part of the worker buffer during
    // the entrance. Append there, never overwrite any simulated marks.
    if (used + d > river.marks.length) return null;
    river.marks.set(marks.subarray(0, d), used);
    return { ...river, count: river.count + d / RIVER_STRIDE };
  };
};

export const makeRiver = ({ discs, still, budget = 5 }) => {
  let page = null;
  let stones = [];
  let eddies = [];
  let count = 0;
  let plain = 0;
  let next = 0;
  let first = 0;
  let bleed = 0;
  let lines = 0;
  let minSkipX = -Infinity;
  let spot = new Float32Array();
  let was = new Float32Array();
  let dye = new Float32Array();
  let owner = new Int8Array();
  let pace = 0;
  // How far along we are between the last two physical steps.
  let progress = 1;
  let previous = new Float32Array();
  let heading = new Float32Array();
  let headed = new Float32Array();
  let flush = 0;
  let filling = 0;
  let arrival = 1;
  let rush = false;
  let clock = 0;
  let finger = null;
  const scene = { marks: new Float32Array(), stride: RIVER_STRIDE, slow: true };
  const flow = [0, 0];

  // The stones and eddies as plain numbers, copied once a tick: the water is
  // measured tens of thousands of times in between.
  const solid = new Float64Array(64);
  const whirl = new Float64Array(4096);
  const survey = () => {
    stones.forEach(({ disc, r }, s) => solid.set([disc.x, disc.y, r * r, 1 / (r * 2.5) ** 2], s * 4));
    eddies.forEach(({ x, y, spin, core }, e) => {
      whirl[e * 4] = x;
      whirl[e * 4 + 1] = y;
      whirl[e * 4 + 2] = spin;
      whirl[e * 4 + 3] = core;
    });
  };

  const flowAt = (x, y, skip) => {
    current(flow, solid, stones.length, x, y);
    let u = flow[0];
    let v = flow[1];
    for (let e = 0, end = eddies.length * 4; e < end; e += 4) {
      if (e === skip) continue;
      const dx = x - whirl[e];
      const dy = y - whirl[e + 1];
      const spin = whirl[e + 2] / (dx * dx + dy * dy + whirl[e + 3]);
      u -= dy * spin;
      v += dx * spin;
    }
    flow[0] = u;
    flow[1] = v;
  };

  // The whole river's speed, once a tick. Two numbers for every point.
  const mesh = { x: -36, y: 0, gap: MESH, across: 0, down: 0, flow: new Float32Array() };
  const chart = () => {
    for (let row = 0; row < mesh.down; row += 1) {
      const my = mesh.y + row * mesh.gap;
      for (let column = 0, at = row * mesh.across * 2; column < mesh.across; column += 1, at += 2) {
        const mx = mesh.x + column * mesh.gap;
        if (mx < minSkipX) {
          mesh.flow[at] = 1;
          mesh.flow[at + 1] = 0;
          continue;
        }
        flowAt(mx, my, -1);
        mesh.flow[at] = flow[0];
        mesh.flow[at + 1] = flow[1];
      }
    }
  };
  const shed = () => stones.forEach((stone) => {
    // Eddies leave each side in turn, one for every width and a half of travel.
    stone.wait -= STEP;
    if (stone.wait > 0) return;
    stone.side = -stone.side;
    stone.wait = stone.r * 3;
    eddies.push({
      x: stone.disc.x + stone.r * 0.95,
      y: stone.disc.y + stone.side * stone.r * 0.72,
      spin: 0,
      full: stone.side * -stone.r * 1.1,
      core: (stone.r * CORE) ** 2,
      age: 0
    });
  });

  const advanceEddies = (sub) => {
    for (let q = 0; q < sub; q += 1) {
      shed();
      survey();
      // All velocities read the same snapshot in whirl.
      eddies.forEach((eddy, i) => {
        flowAt(eddy.x, eddy.y, i * 4);
        eddy.x += Math.min(Math.max(flow[0], 0.35), 1.3) * STEP * 0.86;
        eddy.y += Math.min(Math.max(flow[1], -0.6), 0.6) * STEP;
        eddy.age += 1;
        eddy.spin += (eddy.full - eddy.spin) * 0.09;
        eddy.core *= 1.004;
      });
      eddies = eddies.filter(({ x }) => x < page.width + 260);
    }
  };

  const tick = (sub = 1) => {
    // Only the last step of the fill can appear on screen.
    if (filling <= 1) {
      previous.set(spot);
      headed.set(heading);
    }
    advanceEddies(sub);
    survey();
    chart();

    clock += sub;
    const end = page.width + 60;
    // Nobody sees which way a mark faced in the past.
    const facing = filling <= 2;
    const { flow: f, across, down, gap, x: meshX, y: meshY } = mesh;
    const invGap = 1 / gap;
    const stepStride = STEP * sub;
    const dyeDecay = sub === 1 ? 0.9988 : 0.9988 ** sub;
    const nearMul = sub > 1 ? 2.25 : 1.69;
    // Both pools fill in order. Skip their unused tails during startup.
    for (let i = first, k = i * 2; i < count; i += 1, k += 2) {
      const x0 = spot[k];
      if (x0 < -900) {
        if (i >= plain) break;
        i = plain - 1;
        k = i * 2;
        continue;
      }
      if (x0 > end) continue;
      if (x0 < minSkipX) {
        spot[k] = x0 + stepStride;
        continue;
      }
      const y0 = spot[k + 1];
      const stride = stepStride;
      // Against a stone the water turns too sharply to be read off.
      let near = -1;
      for (let s = 0; s < stones.length; s += 1) {
        const dx = x0 - solid[s * 4];
        const dy = y0 - solid[s * 4 + 1];
        if (dx * dx + dy * dy < solid[s * 4 + 2] * nearMul) near = s;
      }
      if (near >= 0 && sub > 1) {
        let x = x0;
        let y = y0;
        for (let q = 0; q < sub; q += 1) {
          flowAt(x, y, -1);
          const [fu, fv] = flow;
          const u = was[k] === 0 ? fu : was[k];
          const v = was[k] === 0 ? fv : was[k + 1];
          was[k] = fu;
          was[k + 1] = fv;
          x += (1.5 * fu - 0.5 * u) * STEP;
          y += (1.5 * fv - 0.5 * v) * STEP;
          for (let s = 0; s < stones.length; s += 1) {
            const dx = x - solid[s * 4];
            const dy = y - solid[s * 4 + 1];
            const square = dx * dx + dy * dy;
            if (square > solid[s * 4 + 2] * 1.69) continue;
            const { r } = stones[s];
            const away = Math.sqrt(square) || 1;
            if (away < r) {
              x = solid[s * 4] + (dx / away) * r;
              y = solid[s * 4 + 1] + (dy / away) * r;
              was[k] = 0;
            }
            if (s < discs.length) {
              const wet = ease(r * 1.3, r * 1.04, away);
              if (wet > dye[i] || owner[i] !== s) {
                dye[i] = Math.max(wet, owner[i] === s ? dye[i] : 0);
                owner[i] = s;
              }
            }
          }
        }
        spot[k] = x;
        spot[k + 1] = y;
        if (owner[i] >= 0) dye[i] *= dyeDecay;
        continue;
      }
      const over = (x0 - meshX) * invGap;
      const up = (y0 - meshY) * invGap;
      const column = Math.floor(over);
      const row = Math.floor(up);
      let fu;
      let fv;
      if (near >= 0 || column < 0 || row < 0 || column >= across - 1 || row >= down - 1) {
        flowAt(x0, y0, -1);
        [fu, fv] = flow;
      } else {
        const a = over - column;
        const b = up - row;
        const at = (row * across + column) * 2;
        const below = at + across * 2;
        const nw = (1 - a) * (1 - b);
        const ne = a * (1 - b);
        const sw = (1 - a) * b;
        const se = a * b;
        fu = f[at] * nw + f[at + 2] * ne + f[below] * sw + f[below + 2] * se;
        fv = f[at + 1] * nw + f[at + 3] * ne + f[below + 1] * sw + f[below + 3] * se;
      }
      // Leaning on the previous speed keeps dots circling an eddy; without it
      // every turn throws them slightly outward and the eddies empty.
      const u = was[k] === 0 ? fu : was[k];
      const v = was[k] === 0 ? fv : was[k + 1];
      was[k] = fu;
      was[k + 1] = fv;
      let x = x0 + (1.5 * fu - 0.5 * u) * stride;
      let y = y0 + (1.5 * fv - 0.5 * v) * stride;
      for (let s = 0; near >= 0 && s < stones.length; s += 1) {
        const dx = x - solid[s * 4];
        const dy = y - solid[s * 4 + 1];
        const square = dx * dx + dy * dy;
        if (square > solid[s * 4 + 2] * 1.69) continue;
        const { r } = stones[s];
        const away = Math.sqrt(square) || 1;
        if (away < r) {
          x = solid[s * 4] + (dx / away) * r;
          y = solid[s * 4 + 1] + (dy / away) * r;
          was[k] = 0;
        }
        if (s < discs.length) {
          const wet = ease(r * 1.3, r * 1.04, away);
          if (wet > dye[i] || owner[i] !== s) {
            dye[i] = Math.max(wet, owner[i] === s ? dye[i] : 0);
            owner[i] = s;
          }
        }
      }
      if (facing && owner[i] >= 0) {
        // The short way round from the last heading.
        const way = Math.atan2(y - y0, x - x0);
        heading[i] = way - Math.round((way - headed[i]) / (Math.PI * 2)) * Math.PI * 2;
      }
      spot[k] = x;
      spot[k + 1] = y;
      if (owner[i] >= 0) dye[i] *= dyeDecay;
    }
    // New dots on every line (staggered across sub steps during warmup).
    for (let q = sub - 1; q >= 0; q -= 1) {
      const xIn = -20 + q * STEP;
      for (let line = 0; line < lines; line += 1) {
        const y = (line + 0.5) * LINE - page.height * 0.15 - 60;
        spot[next * 2] = xIn;
        spot[next * 2 + 1] = y;
        previous[next * 2] = xIn;
        previous[next * 2 + 1] = y;
        was[next * 2] = 0;
        dye[next] = 0;
        owner[next] = -1;
        next = (next + 1) % plain;
      }
      if (next === 0) first = 0;
      // Colour leaves from the back half of each stone.
      stones.forEach((stone, s) => {
        if (s >= discs.length) return;
        const { r } = stone;
        const drops = (r / 11) * (1 + stone.pour * 2);
        if (q === 0) stone.pour *= 0.98;
        for (let i = Math.random(); i < drops; i += 1) {
          const at = plain + bleed;
          const around = (Math.random() * 2 - 1) * 1.9;
          const out = r * (1 + Math.random() * 0.05);
          let sx = stones[s].disc.x + Math.cos(around) * out;
          let sy = stones[s].disc.y + Math.sin(around) * out;
          if (q > 0) {
            flowAt(sx, sy, -1);
            sx += flow[0] * STEP * q;
            sy += flow[1] * STEP * q;
          }
          spot[at * 2] = sx;
          spot[at * 2 + 1] = sy;
          // It slides out from under the stone, already facing downstream.
          const under = r - GAP - 5;
          previous[at * 2] = stones[s].disc.x + Math.cos(around) * under;
          previous[at * 2 + 1] = stones[s].disc.y + Math.sin(around) * under;
          flowAt(sx, sy, -1);
          heading[at] = Math.atan2(flow[1], flow[0]);
          headed[at] = heading[at];
          was[at * 2] = 0;
          dye[at] = 1;
          owner[at] = s;
          bleed = (bleed + 1) % (count - plain);
        }
      });
    }
  };

  // Only dots that can be seen are handed over to be painted.
  const draw = () => {
    const { width, height, narrow, right, color, shapes } = page;
    const { marks } = scene;
    const [r, g, b] = color.dot;
    const start = narrow ? 0 : right;
    const front = start + (width - start) * ease(0, 1, arrival) * 1.32;
    const feather = (width - start) * 0.32;
    scene.front = front;
    const forms = shapes.map((shape) => SHAPES[shape]);
    let d = 0;
    for (let i = 0, k = 0; i < count; i += 1, k += 2) {
      const x = spot[k];
      const y = spot[k + 1];
      if (x < -8 || x > width + 8 || y < -8 || y > height + 8) continue;
      if (!narrow && x <= right) continue;
      let show = shore(page, x, y);
      if (arrival < 1) show *= ease(front, front - feather, x);
      if (show <= 0) continue;
      const stain = owner[i] >= 0 ? dye[i] : 0;
      marks[d] = x;
      marks[d + 1] = y;
      if (stain > 0) {
        const form = forms[owner[i]];
        const pigment = color.discs[owner[i]];
        const deep = Math.min(stain * 1.6, 1);
        marks[d + 2] = (2.3 + stain * (form[0] - 2.3)) * show;
        marks[d + 3] = (2.3 + stain * (form[1] - 2.3)) * show;
        marks[d + 4] = heading[i];
        marks[d + 5] = 1 + stain * (form[2] - 1);
        marks[d + 6] = r + (pigment[0] - r) * deep;
        marks[d + 7] = g + (pigment[1] - g) * deep;
        marks[d + 8] = b + (pigment[2] - b) * deep;
      } else {
        marks[d + 2] = 2.3 * show;
        marks[d + 3] = 2.3 * show;
        marks[d + 4] = 0;
        marks[d + 5] = 1;
        marks[d + 6] = r;
        marks[d + 7] = g;
        marks[d + 8] = b;
      }
      marks[d + STRIDE] = previous[k];
      marks[d + STRIDE + 1] = previous[k + 1];
      marks[d + STRIDE + 2] = stain > 0 ? headed[i] : 0;
      d += RIVER_STRIDE;
    }
    scene.count = d / RIVER_STRIDE;
  };

  scene.layout = (now) => {
    const same = page && page.width === now.width && page.height === now.height;
    page = now;
    if (same) return;
    arrival = 1;
    const { width, height } = page;
    placeStones(discs, page);
    stones = discs.map((disc, i) => ({ disc, r: disc.r + GAP, wait: i * 60, side: i % 2 ? 1 : -1, pour: 0 }));
    lines = Math.ceil((height * 1.3 + 120) / LINE);
    // Even, so that a line of dots keeps its turn when it is used again.
    const steps = Math.ceil((width * 0.7) / STEP) * 2;
    clock = 0;
    plain = lines * steps;
    count = plain + Math.ceil(discs.reduce((sum, { r }) => sum + r / 11 + 1, 0) * steps);
    spot = new Float32Array(count * 2).fill(-999);
    previous = new Float32Array(count * 2);
    heading = new Float32Array(count);
    headed = new Float32Array(count);
    progress = 1;
    pace = still ? 0 : DRIFT;
    flush = 0;
    finger = null;
    was = new Float32Array(count * 2);
    dye = new Float32Array(count);
    owner = new Int8Array(count).fill(-1);
    scene.marks = new Float32Array(count * RIVER_STRIDE);
    mesh.y = -height * 0.15 - 72;
    // Dots near a stone sample flowAt directly, so the global grid stays at MESH.
    mesh.gap = MESH;
    mesh.across = Math.ceil((width + 120) / mesh.gap) + 1;
    mesh.down = Math.ceil((height * 1.3 + 144) / mesh.gap) + 1;
    mesh.flow = new Float32Array(mesh.across * mesh.down * 2);
    minSkipX = page.narrow ? -Infinity : Math.min(page.right - 20, ...stones.map(({ disc, r }) => disc.x - r * 4));
    scene.count = 0;
    eddies = [];
    next = 0;
    bleed = 0;
    // Pre-seed the eddies across the entire river before advecting particles.
    advanceEddies(Math.ceil((width * 1.1) / STEP));
    const minStoneX = Math.min(...stones.map(({ disc, r }) => disc.x - r));
    const maxSafeCols = Math.max(0, Math.floor((minStoneX - 4) / STEP));
    const minWarm = Math.max(Math.round(steps * 0.55), Math.ceil(((width - minStoneX) / STEP) * 1.15));
    const preCols = Math.max(0, Math.min(steps - minWarm, maxSafeCols, Math.ceil((width + 240 - minWarm * STEP) / STEP)));
    filling = Math.min(Math.round(steps * 1.1), Math.max(minWarm, Math.ceil((width + 240 - preCols * STEP) / STEP)));
    for (let c = preCols - 1; c >= 0; c -= 1) {
      const x = -20 + c * STEP;
      for (let line = 0; line < lines; line += 1) {
        spot[next * 2] = x;
        spot[next * 2 + 1] = (line + 0.5) * LINE - height * 0.15 - 60;
        next = (next + 1) % plain;
      }
    }
    first = preCols > 0 ? 0 : Math.max(0, (filling - steps) * lines);
  };

  scene.begin = () => { rush = !still; };

  scene.touch = (x, y, dx, dy, distance = Math.hypot(dx, dy)) => {
    pace = Math.min(pace + distance * 0.5, 60);
    finger = { x, y, dx, dy };
  };

  scene.press = () => { pace = 90; };

  // The water picks up, and this stone's colour runs.
  scene.stir = (i) => {
    pace = Math.max(pace, 55);
    stones[i].pour = 1;
  };

  scene.step = (seconds) => {
    scene.reuse = false;
    if (filling > 0) {
      scene.back = 0;
      const enough = performance.now() + budget;
      do {
        const sub = filling > 2 ? Math.min(WARM_SUB, filling - 2) : 1;
        tick(sub);
        filling -= sub;
      } while (filling > 0 && performance.now() < enough);
      // Never show the solver catching up.
      scene.same = filling > 0;
      if (scene.same) return true;
      draw();
      return true;
    }
    // After a stone is moved, run on until the gap it left has washed away.
    if (discs.some(isMoving)) flush = 1.8;
    if (flush > 0) {
      flush -= seconds;
      pace = 60;
    }
    // The front travels on the display clock. Dots behind it are already
    // moving at the regular speed. Reloads blend directly into the drift
    // without replaying the first visit's rush.
    let changed = Boolean(finger) || seconds === 0 || arrival < 1;
    if (arrival < 1) {
      // A wide page takes longer to cross.
      const wide = Math.min(Math.max(Math.sqrt(page.width / 1440), 1), 1.7);
      arrival = Math.min(arrival + seconds / ((rush ? 0.6 : 0.4) * wide), 1);
    }
    if (finger) {
      const { x, y, dx, dy } = finger;
      const push = Math.min(Math.hypot(dx, dy), 30) / 30;
      for (let k = 0; k < spot.length; k += 2) {
        const ax = spot[k] - x;
        const ay = spot[k + 1] - y;
        const square = ax * ax + ay * ay;
        if (square > 3600) continue;
        const near = (1 - Math.sqrt(square) / 60) ** 2 * push;
        const u = near * dx * 0.6 - ay * near * 0.12;
        const v = near * dy * 0.6 + ax * near * 0.12;
        spot[k] += u;
        spot[k + 1] += v;
        previous[k] += u;
        previous[k + 1] += v;
      }
      finger = null;
    }
    // Keep the fixed physical step (and the same eddies) but draw the
    // distance travelled this frame. A dying current used to jump six pixels
    // at a time with long pauses between jumps, even on a fast display.
    const rest = still ? 0 : DRIFT;
    const flowing = (pace > 0 || rest > 0) && seconds > 0;
    if (flowing) {
      progress += pace * seconds;
      while (progress > 1) {
        tick();
        progress -= 1;
        changed = true;
      }
      pace = rest + (pace - rest) * Math.exp(-seconds * 1.3);
      if (pace < 2 && still) pace = 0;
    }
    scene.calm = !still && arrival === 1 && pace < DRIFT + 1;
    scene.back = 1 - progress;
    scene.same = !changed && !flowing;
    scene.reuse = !changed;
    if (changed) draw();
    return pace > 0 || !still;
  };

  return scene;
};
