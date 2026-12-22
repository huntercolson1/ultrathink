// Still water under an empty sky. A paper stands upside down in the water, title
// nearest you, the way anything on the horizon would be reflected. Nothing is
// standing on the horizon. Touch it and the page
// breaks up; behind the ripple is a different paper, just as clear,
// the way a model asked twice can cite two sources that do not exist. The page is
// never drawn: each point of each line looks up along the angle of the surface,
// and the line swells where it "sees" print. One line of water is one line of text.
// Someone who has read the essay looks again, and sees water.

import { STRIDE } from './dots.js?v=4';

const ROWS = 78;
const COLUMNS = 200;
const TICK = 1 / 60;
const LONGEST = 64;
// How fast a ripple crosses the surface, in columns a second, and how wide the
// band is in which one paper gives way to the next.
const FRONT = 24;
const BAND = 9;
// Water can squeeze its lines together but never fold them over each other.
const CLOSEST = 0.3;
// The larger of two numbers, rounding the corner where they meet when they are
// within soft of each other. Lines at rest are further apart than that.
const larger = (a, b, soft) => {
  const more = a - b;
  if (more >= soft) return a;
  if (more <= -soft) return b;
  const near = soft - Math.abs(more);
  return (more > 0 ? a : b) + (near * near) / (soft * 4);
};
// How far a stroke may stray from the curve it stands for, in pixels.
const STRAY = 0.1;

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

// What the water can show. x runs from -1 to 1 across the page, line counts down
// from its top, tall is how many lines the page has, and down is how far the line
// is below the page's middle, measured like x.
const ANSWERS = [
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
  // Ask a third time and it is not even a paper. The moon in the water is the
  // old picture of a thing seen clearly that is not there.
  (x, line, tall, down) => {
    const half = 0.92 * 0.92 - down * down;
    return half > 0 ? Math.sqrt(half) - Math.abs(x) : NONE;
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
  let from = ANSWERS[0];
  let to = ANSWERS[0];
  let turn = 1;
  let pace = 1.6;
  // Where the last splash was, on the surface, and how far its ripple has to go.
  let source = { column: 0, row: 0 };
  let far = 0;
  let tops = new Float32Array();
  let pushed = new Float32Array();
  let lifted = new Float32Array();
  let unrest = 0;
  let height = new Float32Array(ROWS * COLUMNS);
  // The middle of the reflected page, half its width, and its first line.
  const seen = { x: 0, y: 0, r: 0, first: 0, tall: 0, down: [] };
  const speed = new Float32Array(ROWS * COLUMNS);
  const scene = { marks: new Float32Array() };

  // Rows sit close together at the horizon and spread out towards you.
  const depth = (line) => ((line + 0.6) / (lines - 1)) ** 1.55;
  const rowAt = (y) => Math.max((y - horizon) / (page.height - horizon), 0) ** (1 / 1.55) * (ROWS - 1);

  // The next paper spreads from here, just behind the ripple.
  const spread = (x, y) => {
    source = { column: (x / page.width) * (COLUMNS - 1), row: rowAt(y) };
    const across = (Math.abs(x - seen.x) + seen.r) / page.width * (COLUMNS - 1);
    far = Math.hypot(across, Math.max(source.row, ROWS - source.row)) + BAND;
    pace = far / FRONT;
    turn = 0;
  };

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
      to = ANSWERS[(ANSWERS.indexOf(to) + 1) % ANSWERS.length];
      spread(x, y);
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
    seen.down = Array.from({ length: seen.tall }, (_, line) => (seen.y - horizon - deep * depth(seen.first + seen.tall - 1 - line)) / seen.r);
    // Its left edge, round ends included, is the left edge of the essay below.
    seen.x = page.edge + seen.r + 3;
    // Look closely where the page is and less so elsewhere.
    const fine = seen.r * 1.5;
    places = [0];
    while (places[places.length - 1] < width) {
      const x = places[places.length - 1];
      places.push(Math.min(x + (Math.abs(x - seen.x) < fine ? 2.5 : 6), width));
    }
    const across = places.map((x) => Math.min(Math.max((x / width) * (COLUMNS - 1), 1), COLUMNS - 2.001));
    cells = Int16Array.from(across, Math.floor);
    parts = Float32Array.from(across, (place) => place - Math.floor(place));
    scene.marks = new Float32Array(lines * (places.length * 2) * STRIDE);
    tops = new Float32Array(lines * places.length);
    pushed = new Float32Array(lines * places.length);
    lifted = new Float32Array(places.length);
    fresh = true;
  };

  // Where each line of water runs, squeezed where it would cross another: once
  // from the horizon down, once from the near edge up, and halfway between.
  const settleLines = (deep) => {
    const many = places.length;
    const last = (lines - 1) * many;
    for (let line = 0; line < lines; line += 1) {
      const near = depth(line);
      const swell = 3 + near * 14;
      const y = horizon + deep * near;
      const space = line > 0 ? deep * (near - depth(line - 1)) : 0;
      const j = Math.min(Math.max(Math.round((line / (lines - 1)) * (ROWS - 1)), 1), ROWS - 2) * COLUMNS;
      for (let column = 0; column < many; column += 1) {
        const cell = j + cells[column];
        const at = line * many + column;
        const top = y - (height[cell] * (1 - parts[column]) + height[cell + 1] * parts[column]) * swell;
        tops[at] = top;
        pushed[at] = line > 0 ? larger(top, pushed[at - many] + space * CLOSEST, space * 0.65) : top;
      }
    }
    // Going up, each line needs the one below before the two are averaged.
    for (let column = 0; column < many; column += 1) {
      lifted[column] = tops[last + column];
      tops[last + column] = (lifted[column] + pushed[last + column]) / 2;
    }
    for (let line = lines - 2; line >= 0; line -= 1) {
      const space = deep * (depth(line + 1) - depth(line));
      for (let column = 0; column < many; column += 1) {
        const at = line * many + column;
        const top = -larger(-tops[at], space * CLOSEST - lifted[column], space * 0.65);
        lifted[column] = top;
        tops[at] = (top + pushed[at]) / 2;
      }
    }
  };

  scene.begin = () => drop(seen.x - seen.r * 0.4, seen.y, 2.2, 7);

  scene.touch = (x, y, dx, dy, distance = Math.hypot(dx, dy)) => {
    if (y > horizon) drop(x, y, Math.min(distance * 0.022, 0.6), 3.5);
  };

  scene.press = (x, y) => { if (y > horizon) drop(x, y, 3.2, 6); };

  scene.finish = (still) => {
    from = to;
    to = nothing;
    fresh = true;
    turn = 1;
    if (still) return;
    drop(seen.x, seen.y, 1.4, 9);
    spread(seen.x, seen.y);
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
    const deep = page.height - horizon;
    const reach = turn * far;
    const many = places.length;
    const { marks } = scene;
    settleLines(deep);
    // Thin water fills the list from the front and print from the back, so
    // that print is always painted over water.
    let front = 0;
    let back = marks.length;
    for (let line = 0; line < lines; line += 1) {
      const near = depth(line);
      const gap = deep * (depth(line + 1) - near);
      const row = Math.min(Math.max(Math.round((line / (lines - 1)) * (ROWS - 1)), 1), ROWS - 2);
      const j = row * COLUMNS;
      const thinnest = 0.5 + near * 0.6;
      const facing = seen.first + seen.tall - 1 - line;
      const above = line > 0 ? -many : 0;
      const below = line < lines - 1 ? many : 0;
      // The stroke being drawn: where it starts, whether it is print, whether it
      // carries on from another, and the slopes that would keep it on the curve.
      let startX = 0;
      let startY = tops[line * many];
      let print = false;
      let joined = false;
      let wide = 0;
      let bright = 0;
      // The water just before, for a crumb of print to turn back into.
      let waterWide = thinnest;
      let waterBright = 0;
      let low = -Infinity;
      let high = Infinity;
      let lastX = startX;
      let lastY = startY;
      let before = NONE;

      const finishStroke = (x, y, goesOn) => {
        const long = x - startX;
        if (long > 0) {
          let d = front;
          // A crumb of print, shorter than it is thick, is not worth reading.
          if (print && !joined && !goesOn && long < wide * 1.5) {
            print = false;
            wide = Math.min(wide, waterWide);
            bright = waterBright;
          }
          if (!print) {
            waterWide = wide;
            waterBright = bright;
          }
          if (print) {
            back -= STRIDE;
            d = back;
          } else front += STRIDE;
          const lean = y - startY;
          marks[d] = (x + startX) / 2;
          marks[d + 1] = (y + startY) / 2;
          marks[d + 2] = Math.sqrt(long * long + lean * lean) + wide;
          marks[d + 3] = wide;
          marks[d + 4] = lean === 0 ? 0 : Math.atan2(lean, long);
          // Water always runs on, under the round ends of the print.
          marks[d + 5] = 1 + (joined || !print ? 2 : 0) + (goesOn || !print ? 4 : 0);
          // Print has the light's colour. A crest is only paler water.
          for (let i = 0; i < 3; i += 1) {
            marks[d + 6 + i] = print ? color.light[i] : color.dot[i] + (1 - color.dot[i]) * bright;
          }
        }
        startX = x;
        startY = y;
        joined = goesOn;
        low = -Infinity;
        high = Infinity;
      };

      for (let column = 0; column < many; column += 1) {
        const x = places[column];
        const at = j + cells[column];
        const part = parts[column];
        const rest = 1 - part;
        const tiltY = (height[at + COLUMNS] - height[at - COLUMNS]) * rest
          + (height[at + COLUMNS + 1] - height[at - COLUMNS + 1]) * part;
        const lookX = (x - seen.x) / seen.r + (height[at + 1] - height[at]) * 2.6;
        const lookLine = facing + Math.round(tiltY * 9);
        // Every paper lies between -1 and 1, so past its edges there is only water.
        let inside = NONE;
        if (lookX > -1.1 && lookX < 1.1 && lookLine >= 0 && lookLine < seen.tall) {
          let mix = 1;
          if (turn < 1) {
            const away = Math.hypot(cells[column] + part - source.column, row - source.row);
            mix = Math.min(Math.max((reach - away) / BAND, 0), 1);
          }
          if (mix > 0) inside = to(lookX, lookLine, seen.tall, seen.down[lookLine]);
          if (mix < 1) inside = from(lookX, lookLine, seen.tall, seen.down[lookLine]) * (1 - mix) + inside * mix;
        }
        const light = inside > 0;
        const y = tops[line * many + column];
        const slope = column > 0 ? (y - lastY) / (x - lastX) : 0;
        // Squeezed lines are thinner, measured across the line and not down it.
        let room = gap;
        if (above) room = Math.min(room, y - tops[line * many + column + above]);
        if (below) room = Math.min(room, tops[line * many + column + below] - y);
        if (slope > 0.05 || slope < -0.05) room /= Math.sqrt(1 + slope * slope);
        const crest = Math.min(Math.max(-tiltY * 1.6, 0), 1);
        const thick = light ? Math.max(room * 0.66, 0.8) : Math.min(thinnest + crest * gap * 0.35, Math.max(room * 0.6, 0.5));
        const pale = crest * 0.7;
        if (column > 0) {
          if (light !== print) {
            // The edge of the print is somewhere between two columns.
            const share = before > -0.3 && inside > -0.3 ? before / (before - inside) : 0.5;
            finishStroke(lastX + (x - lastX) * share, lastY + (y - lastY) * share, false);
            print = light;
            wide = thick;
            bright = pale;
          } else if (x - startX > LONGEST || Math.abs(thick - wide) > STRAY || Math.abs(pale - bright) > 0.04
            || (y - startY) / (x - startX) < low || (y - startY) / (x - startX) > high) {
            finishStroke(lastX, lastY, true);
            wide = thick;
            bright = pale;
          }
          low = Math.max(low, (y - STRAY - startY) / (x - startX));
          high = Math.min(high, (y + STRAY - startY) / (x - startX));
        } else {
          print = light;
          wide = thick;
          bright = pale;
        }
        lastX = x;
        lastY = y;
        before = inside;
      }
      finishStroke(lastX, lastY, false);
    }
    // Close the gap between water and print.
    marks.copyWithin(front, back);
    scene.count = (front + marks.length - back) / STRIDE;
    return !calm;
  };

  return scene;
};
