// A sun coming down a hill, photographed at every step. The hill is the error
// of the post's model, and the steps are gradient descent, the way it
// learns: measure the slope under you, step downhill in proportion to it,
// repeat. Steps are even on the long arms and shrink in the bowl. Pick the sun up, put it anywhere, and it walks
// back to the same place, because the curve has only one lowest point.
// A trained model keeps where it ended and nothing of how it got there, so once
// the essay has been read the steps go, first to last, and the sun stays.

import { STRIDE } from './dots.js?v=5';

// How far from the words the steps begin to thin out, in pixels.
const QUIET = 36;

// For the 150 training samples, the loss above the minimum and its slope,
// as the bias moves one unit at a time either side of its best value while both
// weights stay at theirs. The arms are uneven because the samples are: 58
// malignant, 92 benign.
const FIRST = -22;
const LOSS = [
  6.2908, 5.9043, 5.5180, 5.1325, 4.7482, 4.3656, 3.9850, 3.6064, 3.2311, 2.8624,
  2.5050, 2.1645, 1.8444, 1.5460, 1.2692, 1.0134, 0.7788, 0.5670, 0.3811, 0.2253,
  0.1054, 0.0278, 0.0000, 0.0309, 0.1292, 0.3022, 0.5535, 0.8832, 1.2864, 1.7530,
  2.2697, 2.8231, 3.4014, 3.9952, 4.5975, 5.2044, 5.8142
];
const SLOPE = [
  -0.3866, -0.3864, -0.3860, -0.3851, -0.3835, -0.3816, -0.3797, -0.3773, -0.3727, -0.3640,
  -0.3498, -0.3307, -0.3093, -0.2875, -0.2662, -0.2454, -0.2236, -0.1994, -0.1717, -0.1389,
  -0.0999, -0.0541, 0.0000, 0.0632, 0.1347, 0.2118, 0.2909, 0.3677, 0.4370, 0.4940,
  0.5372, 0.5676, 0.5875, 0.5989, 0.6050, 0.6085, 0.6109
];

// The learning rate.
const RATE = 4.4;
const PAUSE = 0.13;
const REACH = 95;
const GRAVITY = 3400;
const BOUNCE = 0.26;

const hash = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

// The loss and its slope at a bias, smoothly between the values above and
// straight on beyond them.
const errorAt = (bias) => {
  const place = Math.min(Math.max(bias - FIRST, 0), LOSS.length - 1);
  const i = Math.min(Math.floor(place), LOSS.length - 2);
  const t = place - i;
  const rise = LOSS[i + 1] - LOSS[i];
  const bend = SLOPE[i] + SLOPE[i + 1] - 2 * rise;
  const turn = 3 * rise - 2 * SLOPE[i] - SLOPE[i + 1];
  const slope = SLOPE[i] + (2 * turn + 3 * bend * t) * t;
  return { loss: LOSS[i] + (SLOPE[i] + (turn + bend * t) * t) * t + (bias - FIRST - place) * slope, slope };
};

export const makeDescent = ({ discs: [sun] }) => {
  let page = null;
  let cell = 8;
  let columns = 0;
  let rows = 0;
  let home = new Float32Array();
  let push = new Float32Array();
  let speed = new Float32Array();
  let tone = new Float32Array();
  let goal = new Float32Array();
  let earth = new Float32Array();
  let clear = new Float32Array();
  let luck = new Float32Array();
  let prints = [];
  let from = 0;
  let to = 0;
  let glide = 1;
  let walking = false;
  let floating = false;
  let spread = 0;
  let fading = false;
  let redraw = false;
  let lifted = false;
  let trained = false;
  let wait = 0;
  let falling = false;
  const scene = { marks: new Float32Array(), falls: true };

  // Its lowest point, how many pixels one unit of bias covers, and how many
  // pixels one unit of loss climbs. The bias grows towards the left.
  const hill = { x: 0, y: 0, wide: 1, tall: 1 };
  const biasAt = (x) => (hill.x - x) / hill.wide;
  const ground = (x) => hill.y - hill.tall * errorAt(biasAt(x)).loss;
  const lean = (x) => (hill.tall / hill.wide) * errorAt(biasAt(x)).slope;

  // Where the sun's middle is when it touches the hill at x.
  const rest = (x) => {
    const tilt = lean(x);
    const length = Math.hypot(1, tilt);
    return [x + (tilt / length) * sun.r, ground(x) - sun.r / length];
  };

  // The spot on the hill a sun whose middle is at x would land on.
  const below = (x) => {
    let spot = x;
    for (let i = 0; i < 12; i += 1) spot += (x - rest(spot)[0]) * 0.7;
    return spot;
  };

  const stepFrom = (x) => x + RATE * errorAt(biasAt(x)).slope * hill.wide;

  const trail = (start) => {
    const steps = [start];
    for (let i = 0; i < 40; i += 1) {
      const x = stepFrom(steps[steps.length - 1]);
      if (Math.abs(x - steps[steps.length - 1]) < 0.4) break;
      steps.push(x);
    }
    return steps;
  };

  const bounds = (x, y, radius) => ({
    left: Math.max(0, Math.floor((x - radius) / cell)),
    right: Math.min(columns, Math.ceil((x + radius) / cell)),
    top: Math.max(0, Math.floor((y - radius) / cell)),
    bottom: Math.min(rows, Math.ceil((y + radius) / cell))
  });

  // How dark each spot is: the hill, plus a crescent for every print.
  const expose = () => {
    const spots = prints.map((x) => rest(x));
    const rim = sun.r - cell * 0.6;
    goal.set(earth);
    // Later prints cover earlier ones. Visit just the cells in each print's
    // bounding box and leave cells already covered by the hill or a print alone.
    for (let p = spots.length - 1; p >= 0; p -= 1) {
      const [x, y] = spots[p];
      const { left, right, top, bottom } = bounds(x, y, rim);
      for (let row = top; row < bottom; row += 1) {
        const dy = (row + 0.5) * cell - y;
        for (let col = left; col < right; col += 1) {
          const i = row * columns + col;
          if (goal[i]) continue;
          const dx = (col + 0.5) * cell - x;
          const square = dx * dx + dy * dy;
          if (square >= rim * rim) continue;
          goal[i] = 0.16 + 0.72 * (Math.sqrt(square) / rim) ** 5 + 0.1 * (p / spots.length);
        }
      }
    }
    // Between two prints, shade the ground the sun passed over. The height
    // of this line only needs to be worked out once per column.
    for (let p = 1; p < spots.length; p += 1) {
      const [ax, ay] = spots[p - 1];
      const [bx, by] = spots[p];
      for (let col = 0; col < columns; col += 1) {
        const share = ((col + 0.5) * cell - ax) / (bx - ax);
        if (!(share > -0.6 && share < 1.6)) continue;
        const y = ay + (by - ay) * share;
        for (let row = Math.max(0, Math.floor(y / cell)); row < rows; row += 1) {
          const i = row * columns + col;
          if (earth[i]) break;
          if (!goal[i] && (row + 0.5) * cell > y) goal[i] = 0.42;
        }
      }
    }
    if (prints.length) for (let i = 0; i < goal.length; i += 1) if (!earth[i]) goal[i] *= clear[i];
    fading = true;
  };

  const walk = (start) => {
    prints = [start];
    from = start;
    to = stepFrom(start);
    glide = 0;
    walking = true;
    expose();
  };

  scene.layout = (next) => {
    page = next;
    const { width, height, narrow, bottom } = page;
    const room = narrow ? height - bottom : height;
    sun.r = Math.min(room * 0.2, width * (narrow ? 0.21 : 0.13));
    // The sun comes to rest on the left edge of the essay below.
    hill.x = page.edge + sun.r;
    hill.y = height - room * 0.1;
    hill.wide = Math.max(sun.r * 0.46, width * 0.038);
    // As steep as the page allows: the first print stays on it, and the slope
    // on the left stays under the words.
    const start = narrow ? width : width * 0.965;
    const most = (x, top) => Math.max(hill.y - top, 0) / errorAt(biasAt(x)).loss;
    hill.tall = Math.min(most(start, sun.r * 2.1 + (narrow ? bottom : height * 0.03)), most(0, bottom + 12));
    cell = 8;
    if (narrow && width < 600) cell = 6;
    if (width > 1800) cell = 10;

    columns = Math.ceil(width / cell) + 1;
    rows = Math.ceil(height / cell) + 1;
    const count = columns * rows;
    home = new Float32Array(count * 2);
    push = new Float32Array(count * 2);
    speed = new Float32Array(count * 2);
    tone = new Float32Array(count);
    goal = new Float32Array(count);
    earth = new Float32Array(count);
    clear = new Float32Array(count).fill(1);
    luck = new Float32Array(count);
    scene.marks = new Float32Array(count * STRIDE);
    spread = 0;
    // How dark the hill is at each cell, 0 above it, which never changes.
    const tops = Array.from({ length: columns }, (_, col) => ground((col + 0.5) * cell));
    const [red, green, blue] = page.color.dot;
    for (let i = 0; i < count; i += 1) {
      const col = i % columns;
      const y = (Math.floor(i / columns) + 0.5) * cell;
      home[i * 2] = (col + 0.5) * cell;
      home[i * 2 + 1] = y;
      const under = y - tops[col];
      if (under > 0) earth[i] = 0.95 * Math.exp(-under / (height * 0.5));
      // Steps thin out before they reach the words, for a sun dropped beside them.
      // On a narrow page the hill never climbs that high.
      if (!narrow) {
        const away = Math.hypot(Math.max(home[i * 2] - page.right, 0), Math.max(y - bottom, 0));
        const share = Math.min(away / QUIET, 1);
        clear[i] = share * share * (3 - 2 * share);
      }
      luck[i] = hash(i * 2);
      scene.marks[i * STRIDE + 6] = red;
      scene.marks[i * STRIDE + 7] = green;
      scene.marks[i * STRIDE + 8] = blue;
    }

    prints = trail(start);
    to = prints[prints.length - 1];
    from = to;
    [sun.x, sun.y] = rest(to);
    if (trained) prints = [];
    walking = false;
    falling = false;
    lifted = false;
    sun.vx = 0;
    sun.vy = 0;
    expose();
    tone.set(goal);
    fading = false;
    redraw = true;
  };

  scene.begin = () => walk(prints[0]);

  const blow = (x, y, vx, vy) => {
    // Include cells that have drifted into reach from outside the circle.
    const { left, right, top, bottom } = bounds(x, y, REACH + spread);
    for (let row = top; row < bottom; row += 1) {
      for (let col = left; col < right; col += 1) {
        const i = row * columns + col;
        const k = i * 2;
        const ax = home[k] + push[k] - x;
        const ay = home[k + 1] + push[k + 1] - y;
        const square = ax * ax + ay * ay;
        if (square > REACH * REACH) continue;
        const near = (1 - Math.sqrt(square) / REACH) * (0.35 + luck[i] * 0.65);
        const spin = (hash(k + 7) - 0.5) * 0.9;
        speed[k] += (vx - vy * spin) * near;
        speed[k + 1] += (vy + vx * spin) * near;
      }
    }
    floating = true;
  };

  scene.touch = (x, y, dx, dy) => blow(x, y, dx * 5, dy * 5);

  scene.press = (x, y) => {
    for (let turn = 0; turn < 6; turn += 1) blow(x + Math.cos(turn) * 40, y + Math.sin(turn) * 40, Math.cos(turn) * 160, Math.sin(turn) * 160);
  };

  scene.finish = (still) => {
    trained = true;
    wait = 0.7;
    if (!still) return;
    prints = [];
    expose();
    tone.set(goal);
  };

  scene.step = (seconds) => {
    if (sun.held) {
      lifted = true;
      walking = false;
      if (prints.length) {
        prints = [];
        expose();
      }
    } else if (lifted) {
      lifted = false;
      falling = true;
    }

    // It drops, throws up cells where it lands, and starts to walk.
    if (falling) {
      sun.vy += GRAVITY * seconds;
      sun.x = Math.min(Math.max(sun.x + sun.vx * seconds, sun.r), page.width - sun.r);
      sun.y += sun.vy * seconds;
      const spot = below(sun.x);
      const [, y] = rest(spot);
      if (sun.y >= y) {
        const hit = sun.vy;
        // Let go inside the hill, it only has to rise to the surface.
        if (sun.y - y < sun.r * 0.5) sun.y = y;
        if (hit > 260) blow(spot, ground(spot), sun.vx * 0.2, -hit * 0.24);
        sun.vy = -hit * BOUNCE;
        sun.vx *= 0.5;
        if (hit < 320 || sun.y > y) {
          sun.vx = 0;
          sun.vy = 0;
          falling = false;
          walk(spot);
        }
      }
    }

    if (walking && seconds > 0) {
      glide += seconds / (PAUSE + 0.06);
      if (glide >= 1) {
        prints.push(to);
        from = to;
        to = stepFrom(from);
        glide = 0;
        expose();
        if (Math.abs(to - from) < 0.4) {
          walking = false;
          wait = 0.7;
        }
      }
      const t = walking ? Math.min(glide * 1.5, 1) : 0;
      const [x, y] = rest(from + (to - from) * t * t * (3 - 2 * t));
      const catchUp = 1 - Math.exp(-seconds * 26);
      sun.x += (x - sun.x) * catchUp;
      sun.y += (y - sun.y) * catchUp;
    } else if (!sun.held && !falling) {
      const [x, y] = rest(from || to);
      sun.x += (x - sun.x) * 0.3;
      sun.y += (y - sun.y) * 0.3;
    }

    const forgetting = trained && !walking && !falling && !sun.held && prints.length > 0;
    if (forgetting) {
      wait -= seconds;
      if (wait <= 0) {
        wait = 0.12;
        prints.shift();
        expose();
      }
    }

    // The sun moves independently of the grid.
    scene.same = !redraw && !floating && !fading;
    if (scene.same) return walking || falling || forgetting;
    redraw = false;
    const drag = Math.exp(-seconds * 1.5);
    const develop = 1 - Math.exp(-seconds * 9);
    let most = 0;
    let change = 0;
    let d = 0;
    for (let i = 0, k = 0; i < tone.length; i += 1, k += 2) {
      if (floating && (push[k] || push[k + 1] || speed[k] || speed[k + 1])) {
        const pull = (2.6 + luck[i] * 1.6) * seconds;
        speed[k] = (speed[k] - push[k] * pull) * drag;
        speed[k + 1] = (speed[k + 1] - push[k + 1] * pull) * drag;
        push[k] += speed[k] * seconds;
        push[k + 1] += speed[k + 1] * seconds;
        most = Math.max(most, Math.abs(push[k]), Math.abs(push[k + 1]), Math.abs(speed[k]) * 0.3, Math.abs(speed[k + 1]) * 0.3);
      }
      if (fading) {
        const gap = goal[i] - tone[i];
        tone[i] += gap * develop;
        change = Math.max(change, Math.abs(gap));
      }
      // Empty cells are not handed over to be painted.
      if (tone[i] < 1e-5) continue;
      const size = Math.sqrt(tone[i]) * cell * 0.96;
      scene.marks[d] = home[k] + push[k];
      scene.marks[d + 1] = home[k + 1] + push[k + 1];
      scene.marks[d + 2] = size;
      scene.marks[d + 3] = size;
      // A cell knocked out of the grid tumbles, and squares up as it returns.
      scene.marks[d + 4] = (push[k] + push[k + 1] * 0.6) * (0.02 + luck[i] * 0.03);
      d += STRIDE;
    }
    scene.count = d / STRIDE;
    spread = most;
    if (floating && seconds > 0 && most < 0.15) {
      push.fill(0);
      speed.fill(0);
      floating = false;
      redraw = true;
    }
    if (fading && change < 0.004) fading = false;
    return floating || fading || walking || falling || forgetting;
  };

  return scene;
};
