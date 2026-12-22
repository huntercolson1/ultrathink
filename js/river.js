// A river stopped mid-swirl. Dots enter on the left in straight lines, pass
// the stones, and are pulled into the spinning eddies the stones shed behind
// them. Every stone also bleeds its own colour into the water, in the marks its
// essay is drawn with: strokes, cells or dots. Time only runs
// while someone is touching the drawing, and coasts to a stop after.
// On arrival the river first rushes in from the left and fills the page.

import { STRIDE } from './dots.js';
import { isMoving } from './weight.js';

// The mark each essay's page is drawn with: width, height, roundness.
const SHAPES = { dot: [3.7, 3.7, 1], stroke: [8, 2, 1], cell: [3.9, 3.9, 0] };

const GAP = 6;
const LINE = 8;
const STEP = 6;
const CORE = 0.38;

// x, y as shares of the free space, r as a share of its smaller side.
const WIDE = [[0.27, 0.36, 0.125], [0.42, 0.79, 0.07], [0.62, 0.14, 0.04], [0.1, 0.72, 0.035], [0.72, 0.62, 0.035], [0.08, 0.12, 0.03]];
const NARROW = [[0.3, 0.3, 0.14], [0.52, 0.76, 0.08], [0.76, 0.12, 0.05], [0.12, 0.62, 0.04], [0.8, 0.5, 0.04], [0.1, 0.9, 0.035]];

const ease = (from, to, value) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

export const makeRiver = ({ discs, still }) => {
  let page = null;
  let stones = [];
  let eddies = [];
  let count = 0;
  let plain = 0;
  let next = 0;
  let bleed = 0;
  let lines = 0;
  let spot = new Float32Array();
  let was = new Float32Array();
  let dye = new Float32Array();
  let owner = new Int8Array();
  let angle = new Float32Array();
  let pace = 0;
  let owed = 0;
  let flush = 0;
  let filling = 0;
  let finger = null;
  const scene = { marks: new Float32Array(), slow: true };
  const flow = [0, 0];

  // Speed of the water at (x, y): the steady current, bent round each stone,
  // plus the spin of every eddy and of its mirror image inside its own stone.
  const flowAt = (x, y, skip) => {
    let u = 1;
    let v = 0;
    for (let s = 0; s < stones.length; s += 1) {
      const { disc, r } = stones[s];
      const dx = x - disc.x;
      const dy = y - disc.y;
      const square = Math.max(dx * dx + dy * dy, r * r);
      const pull = (r * r) / (square * square);
      // The bend is undone downstream, where the wake fills in behind.
      const fade = dx > 0 ? 1 / (1 + (dx / (r * 2.5)) ** 2) : 1;
      u -= pull * (dx * dx - dy * dy) * fade;
      v -= pull * 2 * dx * dy * fade;
    }
    for (let e = 0; e < eddies.length; e += 1) {
      if (e === skip) continue;
      const eddy = eddies[e];
      const dx = x - eddy.x;
      const dy = y - eddy.y;
      const spin = eddy.spin / (dx * dx + dy * dy + eddy.core);
      u -= dy * spin;
      v += dx * spin;
    }
    flow[0] = u;
    flow[1] = v;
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

  const tick = () => {
    shed();
    const moves = eddies.map((eddy, i) => {
      flowAt(eddy.x, eddy.y, i);
      return [flow[0], flow[1]];
    });
    eddies.forEach((eddy, i) => {
      eddy.x += Math.min(Math.max(moves[i][0], 0.35), 1.3) * STEP * 0.86;
      eddy.y += Math.min(Math.max(moves[i][1], -0.6), 0.6) * STEP;
      eddy.age += 1;
      eddy.spin += (eddy.full - eddy.spin) * 0.09;
      eddy.core *= 1.004;
    });
    eddies = eddies.filter(({ x }) => x < page.width + 260);

    const end = page.width + 60;
    for (let i = 0, k = 0; i < count; i += 1, k += 2) {
      if (spot[k] < -900 || spot[k] > end) continue;
      flowAt(spot[k], spot[k + 1], -1);
      // Leaning on the previous speed keeps dots circling an eddy; without it
      // every turn throws them slightly outward and the eddies empty.
      const u = was[k] === 0 ? flow[0] : was[k];
      const v = was[k] === 0 ? flow[1] : was[k + 1];
      was[k] = flow[0];
      was[k + 1] = flow[1];
      let x = spot[k] + (1.5 * flow[0] - 0.5 * u) * STEP;
      let y = spot[k + 1] + (1.5 * flow[1] - 0.5 * v) * STEP;
      for (let s = 0; s < stones.length; s += 1) {
        const { disc, r } = stones[s];
        const dx = x - disc.x;
        const dy = y - disc.y;
        const away = Math.hypot(dx, dy) || 1;
        if (away < r) {
          x = disc.x + (dx / away) * r;
          y = disc.y + (dy / away) * r;
          was[k] = 0;
        }
        if (s < discs.length && away < r * 1.3) {
          const wet = ease(r * 1.3, r * 1.04, away);
          if (wet > dye[i] || owner[i] !== s) {
            dye[i] = Math.max(wet, owner[i] === s ? dye[i] : 0);
            owner[i] = s;
          }
        }
      }
      if (owner[i] >= 0) angle[i] = Math.atan2(y - spot[k + 1], x - spot[k]);
      spot[k] = x;
      spot[k + 1] = y;
      dye[i] *= 0.9988;
    }
    // One new dot on every line; the oldest dots are the ones replaced.
    for (let line = 0; line < lines; line += 1) {
      spot[next * 2] = -20;
      spot[next * 2 + 1] = (line + 0.5) * LINE - page.height * 0.15 - 60;
      was[next * 2] = 0;
      dye[next] = 0;
      owner[next] = -1;
      next = (next + 1) % plain;
    }
    // Colour leaves from the back half of each stone.
    stones.forEach((stone, s) => {
      if (s >= discs.length) return;
      const { r } = stone;
      const drops = (r / 11) * (1 + stone.pour * 2);
      stone.pour *= 0.98;
      for (let i = Math.random(); i < drops; i += 1) {
        const at = plain + bleed;
        const around = (Math.random() * 2 - 1) * 1.9;
        const out = r * (1 + Math.random() * 0.05);
        spot[at * 2] = stones[s].disc.x + Math.cos(around) * out;
        spot[at * 2 + 1] = stones[s].disc.y + Math.sin(around) * out;
        was[at * 2] = 0;
        dye[at] = 1;
        owner[at] = s;
        bleed = (bleed + 1) % (count - plain);
      }
    });
  };

  const draw = () => {
    const { width, narrow, right, bottom, color, shapes } = page;
    for (let i = 0, k = 0, d = 0; i < count; i += 1, k += 2, d += STRIDE) {
      const x = spot[k];
      const y = spot[k + 1];
      const show = narrow
        ? ease(bottom + 6, bottom + 110, y)
        : ease(right, right + Math.min(width * 0.14, 200), x - 30 + 30 * Math.sin(y * 0.006 + 1));
      const stain = owner[i] >= 0 ? dye[i] : 0;
      const pigment = stain > 0 ? color.discs[owner[i]] : color.dot;
      const form = stain > 0 ? SHAPES[shapes[owner[i]]] : SHAPES.dot;
      const { marks } = scene;
      marks[d] = x;
      marks[d + 1] = y;
      marks[d + 2] = (2.3 + stain * (form[0] - 2.3)) * show;
      marks[d + 3] = (2.3 + stain * (form[1] - 2.3)) * show;
      marks[d + 4] = angle[i];
      marks[d + 5] = 1 + stain * (form[2] - 1);
      for (let c = 0; c < 3; c += 1) marks[d + 6 + c] = color.dot[c] + (pigment[c] - color.dot[c]) * Math.min(stain * 1.6, 1);
    }
  };

  scene.layout = (now) => {
    const same = page && page.width === now.width && page.height === now.height;
    page = now;
    if (same) return;
    const { width, height, narrow, right, bottom } = page;
    const free = narrow
      ? { x: 0, y: bottom, w: width, h: height - bottom }
      : { x: right, y: 0, w: width - right, h: height };
    const side = Math.min(free.w, free.h * 1.1);
    stones = discs.map((disc, i) => {
      const [x, y, r] = (narrow ? NARROW : WIDE)[i % WIDE.length];
      disc.x = free.x + free.w * x;
      disc.y = free.y + free.h * y;
      disc.r = side * r;
      return { disc, r: disc.r + GAP, wait: i * 60, side: i % 2 ? 1 : -1, pour: 0 };
    });
    lines = Math.ceil((height * 1.3 + 120) / LINE);
    const steps = Math.ceil((width * 1.4) / STEP);
    plain = lines * steps;
    count = plain + Math.ceil(discs.reduce((sum, { r }) => sum + r / 11 + 1, 0) * steps);
    spot = new Float32Array(count * 2).fill(-999);
    was = new Float32Array(count * 2);
    dye = new Float32Array(count);
    owner = new Int8Array(count).fill(-1);
    angle = new Float32Array(count);
    scene.marks = new Float32Array(count * STRIDE);
    eddies = [];
    next = 0;
    bleed = 0;
    filling = Math.round(steps * 1.1);
  };

  scene.begin = () => {};

  scene.touch = (x, y, dx, dy) => {
    pace = Math.min(pace + Math.hypot(dx, dy) * 0.5, 60);
    finger = { x, y, dx, dy };
  };

  scene.press = () => { pace = 90; };

  // The water picks up, and this stone's colour runs.
  scene.stir = (i) => {
    pace = Math.max(pace, 55);
    stones[i].pour = 1;
  };

  scene.step = (seconds) => {
    if (filling > 0) {
      const enough = performance.now() + 11;
      while (filling > 0 && performance.now() < enough) {
        tick();
        filling -= 1;
      }
      if (filling === 0) pace = still ? 0 : 60;
      // Without motion, show the river only once it is full.
      if (!still || filling === 0) draw();
      return true;
    }
    // After a stone is moved, run on until the gap it left has washed away.
    if (discs.some(isMoving)) flush = 1.8;
    if (flush > 0) {
      flush -= seconds;
      pace = 60;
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
        spot[k] += near * dx * 0.6 - ay * near * 0.12;
        spot[k + 1] += near * dy * 0.6 + ax * near * 0.12;
      }
      finger = null;
    }
    owed += pace * seconds;
    for (let i = 0; i < 3 && owed >= 1; i += 1) {
      owed -= 1;
      tick();
    }
    owed = Math.min(owed, 1);
    pace *= Math.exp(-seconds * 1.3);
    if (pace < 2) pace = 0;
    draw();
    return pace > 0;
  };

  return scene;
};
