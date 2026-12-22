// Still water under an empty sky. A paper stands upside down in the water, title
// nearest you, the way anything on the horizon would be reflected. Nothing is
// standing on the horizon. Touch it and the page
// breaks up; when the water calms it shows a different paper, just as clearly,
// the way a model asked twice can cite two sources that do not exist. The page is
// never drawn: each point of each line looks up along the angle of the surface,
// and the line swells where it "sees" print. One line of water is one line of text.
// Someone who has read the essay looks again, and sees water.

import { STRIDE } from './dots.js';

const ROWS = 78;
const COLUMNS = 200;
const TICK = 1 / 60;
const LONGEST = 64;

// Asked for with whole numbers only, tens of thousands of times a frame.
const CHANCE = Array.from({ length: 256 }, (_, n) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
});
const hash = (n) => CHANCE[n];

// How far x is inside a run of print from a to b (positive is inside).
const run = (x, a, b) => Math.min(x - a, b - x);
const NONE = -1;

// Lines of prose between a and b. Paragraphs end short, and begin after a gap.
const prose = (x, line, a, b, long, seed) => {
  const place = line % (long + 1);
  if (place === long) return NONE;
  const end = place === long - 1 ? a + (b - a) * (0.35 + hash(line + seed) * 0.4) : b;
  return run(x, a, end);
};
const columns = (x, line, long, seed) => (x < 0
  ? prose(x, line, -1, -0.1, long, seed)
  : prose(x, line + 3, 0.1, 1, long, seed + 9));

// Papers. x runs from -1 to 1 across the page, line counts down from its top,
// and tall is how many lines the page has.
const PAPERS = [
  // Title, authors, two columns.
  (x, line) => {
    if (line < 2) return run(x, -0.86 + line * 0.3, 0.86 - line * 0.3);
    if (line === 3) return run(x, -0.34, 0.34);
    return line < 5 ? NONE : columns(x, line - 5, 7, 1);
  },
  // A list of references, each hanging from its first line.
  (x, line) => {
    if (line === 0) return run(x, -1, -0.3);
    if (line < 2) return NONE;
    const place = (line - 2) % 3;
    if (place === 2) return NONE;
    return place === 0 ? run(x, -1, 0.9 + hash(line) * 0.1) : run(x, -0.84, -0.2 + hash(line) * 0.9);
  },
  // A chart above its caption and two columns.
  (x, line, tall) => {
    const chart = Math.round(tall * 0.42);
    if (line < chart) {
      const bar = Math.min(Math.floor((x + 1) * 3.5), 6);
      const high = [0.3, 0.45, 0.4, 0.62, 0.75, 0.7, 1][bar] ?? 0;
      return line >= chart * (1 - high) ? run(x, -1 + bar / 3.5 + 0.03, -1 + (bar + 1) / 3.5 - 0.03) : NONE;
    }
    if (line === chart + 1) return run(x, -0.6, 0.6);
    return line < chart + 3 ? NONE : columns(x, line - chart - 3, 6, 4);
  },
  // A letter: address, one wide column, a name at the end.
  (x, line, tall) => {
    if (line < 3) return run(x, 0.3, 0.72 + hash(line + 5) * 0.28);
    if (line < 5) return NONE;
    if (line >= tall - 3) return line === tall - 1 ? run(x, -1, -0.45) : NONE;
    return prose(x, line - 5, -1, 0.94 + hash(line) * 0.06, 6, 2);
  },
  // A table.
  (x, line) => {
    if (line === 0) return run(x, -1, 0.5);
    if (line < 2) return NONE;
    if ((line - 2) % 2 || x > 1) return NONE;
    if (x < -0.3) return run(x, -1, -0.75 + hash(line) * 0.3);
    const column = Math.floor((x + 0.3) / 0.44);
    return run(x, -0.18 + column * 0.44, 0.06 + column * 0.44);
  }
];

// What is really there.
const nothing = () => NONE;

export const makeWater = () => {
  let page = null;
  let horizon = 0;
  let places = [];
  // For each place, the column of the surface left of it and how far past it is.
  let cells = new Int16Array();
  let parts = new Float32Array();
  let lines = 0;
  let calm = true;
  let spare = 0;
  let fresh = true;
  let from = PAPERS[0];
  let to = PAPERS[0];
  let turn = 1;
  let pace = 1.6;
  let unrest = 0;
  let height = new Float32Array(ROWS * COLUMNS);
  // The middle of the reflected page, half its width, and its first line.
  const seen = { x: 0, y: 0, r: 0, first: 0, tall: 0 };
  const speed = new Float32Array(ROWS * COLUMNS);
  const scene = { marks: new Float32Array() };

  // Rows sit close together at the horizon and spread out towards you.
  const depth = (line) => ((line + 0.6) / (lines - 1)) ** 1.55;
  const rowAt = (y) => Math.max((y - horizon) / (page.height - horizon), 0) ** (1 / 1.55) * (ROWS - 1);

  const drop = (x, y, strength, size) => {
    const row = rowAt(y);
    const column = (x / page.width) * (COLUMNS - 1);
    for (let j = Math.max(Math.ceil(row - size), 1); j <= Math.min(row + size, ROWS - 2); j += 1) {
      for (let i = Math.max(Math.ceil(column - size), 1); i <= Math.min(column + size, COLUMNS - 2); i += 1) {
        const away = Math.hypot(i - column, j - row) / size;
        if (away < 1) speed[j * COLUMNS + i] -= strength * (1 + Math.cos(away * Math.PI)) * 0.5;
      }
    }
    calm = false;
    // Enough disturbance, and the water settles on a different answer.
    if (Math.hypot(x - seen.x, y - seen.y) < seen.r * 2.4) unrest += strength;
    if (unrest > 2.4 && turn === 1 && to !== nothing) {
      from = to;
      to = PAPERS[(PAPERS.indexOf(to) + 1) % PAPERS.length];
      turn = 0;
      unrest = 0;
    }
  };

  const ripple = () => {
    let most = 0;
    for (let j = 1; j < ROWS - 1; j += 1) {
      for (let i = 1; i < COLUMNS - 1; i += 1) {
        const at = j * COLUMNS + i;
        const around = height[at - 1] + height[at + 1] + height[at - COLUMNS] + height[at + COLUMNS];
        speed[at] = (speed[at] + (around / 4 - height[at]) * 0.42) * 0.986;
      }
    }
    for (let at = 0; at < height.length; at += 1) {
      height[at] = (height[at] + speed[at]) * 0.992;
      most = Math.max(most, Math.abs(height[at]), Math.abs(speed[at]));
    }
    turn = Math.min(turn + TICK / pace, 1);
    unrest *= 0.99;
    if (most < 0.02 && turn === 1) {
      height = new Float32Array(ROWS * COLUMNS);
      speed.fill(0);
      calm = true;
    }
  };

  scene.layout = (next) => {
    page = next;
    const { width, narrow, bottom } = page;
    horizon = narrow ? bottom + (page.height - bottom) * 0.14 : Math.max(page.height * 0.3, bottom);
    const deep = page.height - horizon;
    lines = Math.min(Math.max(Math.round(deep / 8.5), 26), 76);
    // The foot of the page is at the horizon and its title is nearest you.
    seen.first = 2;
    seen.tall = Math.round(lines * 0.86) - seen.first;
    const top = horizon + deep * depth(seen.first);
    const foot = horizon + deep * depth(seen.first + seen.tall);
    seen.y = (top + foot) / 2;
    seen.r = Math.min((foot - top) * 0.5, width * (narrow ? 0.38 : 0.2));
    // Its left edge, round ends included, is the left edge of the essay below.
    seen.x = page.edge + seen.r + 3;
    // Look closely where the page is and less so elsewhere.
    const fine = seen.r * 1.5;
    places = [0];
    while (places[places.length - 1] < width) {
      const x = places[places.length - 1];
      places.push(Math.min(x + (Math.abs(x - seen.x) < fine ? 1.5 : 4.5), width));
    }
    const across = places.map((x) => Math.min(Math.max((x / width) * (COLUMNS - 1), 1), COLUMNS - 2.001));
    cells = Int16Array.from(across, Math.floor);
    parts = Float32Array.from(across, (place) => place - Math.floor(place));
    scene.marks = new Float32Array(lines * (places.length - 1) * STRIDE);
    fresh = true;
  };

  scene.begin = () => drop(seen.x - seen.r * 0.4, seen.y, 2.2, 7);

  scene.touch = (x, y, dx, dy) => {
    if (y > horizon) drop(x, y, Math.min(Math.hypot(dx, dy) * 0.022, 0.6), 3.5);
  };

  scene.press = (x, y) => { if (y > horizon) drop(x, y, 3.2, 6); };

  scene.finish = (still) => {
    from = to;
    to = nothing;
    turn = still ? 1 : 0;
    pace = 4.5;
    fresh = true;
    if (!still) drop(seen.x, seen.y, 0.9, 9);
  };

  scene.step = (seconds) => {
    let moved = fresh || seconds === 0;
    spare += seconds;
    while (spare >= TICK) {
      spare -= TICK;
      if (!calm) {
        ripple();
        moved = true;
      }
    }
    // On a fast screen some frames fall between two ripples: nothing to paint.
    scene.same = !moved;
    if (scene.same) return !calm;
    fresh = false;

    const { color } = page;
    const [dotR, dotG, dotB] = color.dot;
    const [lightR, lightG, lightB] = color.light;
    const deep = page.height - horizon;
    const mix = turn * turn * (3 - 2 * turn);
    const { marks } = scene;
    // Thin water fills the list from the front and print from the back, so
    // that print is always painted over water.
    let front = 0;
    let back = marks.length;
    for (let line = 0; line < lines; line += 1) {
      const near = depth(line);
      const gap = deep * (depth(line + 1) - near);
      const row = Math.round((line / (lines - 1)) * (ROWS - 1));
      const y = horizon + deep * near;
      const j = Math.min(Math.max(row, 1), ROWS - 2) * COLUMNS;
      const swell = 3 + near * 14;
      const thinnest = 0.5 + near * 0.6;
      const facing = seen.first + seen.tall - 1 - line;
      // The stroke being drawn: its place in the list, start and shape so far.
      let d = 0;
      let startX = 0;
      let startY = 0;
      let long = 0;
      let lean = 0;
      let wide = 0;
      let lastX = 0;
      let lastY = 0;
      for (let column = 0; column < places.length; column += 1) {
        const x = places[column];
        const at = j + cells[column];
        const part = parts[column];
        const rest = 1 - part;
        const level = height[at] * rest + height[at + 1] * part;
        const tiltY = height[at + COLUMNS] * rest + height[at + COLUMNS + 1] * part
          - height[at - COLUMNS] * rest - height[at - COLUMNS + 1] * part;
        const lookX = (x - seen.x) / seen.r + (height[at + 1] - height[at]) * 2.6;
        const lookLine = facing + Math.round(tiltY * 9);
        // Every paper lies between -1 and 1, so past its edges there is only water.
        let light = 0;
        if (lookX > -1 && lookX < 1 && lookLine >= 0 && lookLine < seen.tall) {
          let inside = to(lookX, lookLine, seen.tall);
          if (mix < 1) inside = from(lookX, lookLine, seen.tall) * (1 - mix) + inside * mix;
          if (inside > 0) light = 1;
        }
        const crest = Math.min(Math.max(-tiltY * 1.6, 0), 1);
        const top = y - level * swell;
        const thin = thinnest + crest * gap * 0.35;
        const thick = light ? gap * 0.66 : thin;
        // A straight stretch is one stroke. Many short ones, overlapping, would
        // darken each other's soft edges and look beaded.
        const same = long > 0 && long < LONGEST && Math.abs(thick - wide) < 0.02 && Math.abs(top - lastY) < 0.02 && Math.abs(lean) < 0.02;
        if (column > 0) {
          if (!same) {
            startX = lastX;
            startY = lastY;
            if (light) {
              back -= STRIDE;
              d = back;
            } else {
              d = front;
              front += STRIDE;
            }
          }
          lean = top - startY;
          wide = thick;
          long = x - startX;
          marks[d] = (x + startX) / 2;
          marks[d + 1] = (top + startY) / 2;
          marks[d + 2] = Math.sqrt(long * long + lean * lean) + thick;
          marks[d + 3] = thick;
          marks[d + 4] = lean === 0 ? 0 : Math.atan2(lean, long);
          marks[d + 5] = 1;
          const bright = light || crest * 0.6;
          marks[d + 6] = dotR + (lightR - dotR) * bright;
          marks[d + 7] = dotG + (lightG - dotG) * bright;
          marks[d + 8] = dotB + (lightB - dotB) * bright;
        }
        lastX = x;
        lastY = top;
      }
    }
    // Close the gap between water and print.
    marks.copyWithin(front, back);
    scene.count = (front + marks.length - back) / STRIDE;
    return !calm;
  };

  return scene;
};
