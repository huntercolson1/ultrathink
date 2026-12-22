import assert from 'node:assert/strict';
import { makeCompass } from '../js/compass.js';
import { makeDescent } from '../js/descent.js';
import { STRIDE } from '../js/dots.js';
import { makeRiver } from '../js/river.js';
import { makeWater } from '../js/water.js';
import { isMoving } from '../js/weight.js';

const color = { ground: [1, 1, 1], dot: [0, 0, 0], light: [1, 1, 0], discs: [[0, 0, 1], [1, 0, 0]] };
const page = { width: 1000, height: 700, narrow: false, right: 300, edge: 300, bottom: 210, goal: { x: 60, y: 190 }, color, shapes: ['stroke', 'cell'] };
const newDisc = () => ({ x: 0, y: 0, r: 0, vx: 0, vy: 0, held: false, hand: { x: 0, y: 0 } });

const settle = (scene, name) => {
  for (let i = 0; i < 6000; i += 1) if (!scene.step(1 / 60)) return i;
  return assert.fail(`${name} never comes to rest`);
};
// The marks that are painted: those up to scene.count.
const painted = ({ marks, stride = STRIDE, count = marks.length / stride }) => marks.subarray(0, count * stride);
const finite = (scene, name) => assert.ok(painted(scene).every(Number.isFinite), `${name} has a dot with no position`);

// The first visit reveals a moving river on the display clock, even when
// all the physical steps fit into a single batch. Resizing skips the intro.
const entrance = makeRiver({ discs: [newDisc(), newDisc()], still: false, budget: Infinity });
entrance.layout(page);
entrance.begin();
assert.ok(entrance.step(0));
const counts = [entrance.count];
for (let i = 0; i < 34; i += 1) {
  assert.ok(entrance.step(1 / 60));
  counts.push(entrance.count);
}
const full = counts.at(-1);
assert.ok(full > 1000 && counts[0] < full * 0.05);
assert.ok(counts[10] > 0 && counts[10] < counts[16] && counts[16] < full * 0.8);
assert.ok(counts.slice(1).every((count, i) => Math.abs(count - counts[i]) < full * 0.12),
  'the entrance never jumps to a partially computed frame');
entrance.layout({ ...page, width: 1030 });
entrance.step(0);
assert.ok(entrance.count > full * 0.9, 'the entrance does not replay on resize');

// Left alone, the river slows to an even drift and never stops.
const steps = (seconds) => {
  let taken = 0;
  for (let i = 0; i < seconds * 60; i += 1) {
    assert.ok(entrance.step(1 / 60), 'the river flows on');
    if (!entrance.reuse) taken += 1;
  }
  return taken / seconds;
};
entrance.press(600, 300);
steps(8);
const drift = steps(4);
assert.ok(drift > 5 && drift < 12, `the river drifts at ${drift} steps a second`);
finite(entrance, 'the drifting river');
assert.ok(entrance.calm, 'a drifting river says so, to save power');
// Between two steps a mark turns the short way round.
for (let i = 0; i < entrance.count * entrance.stride; i += entrance.stride) {
  assert.ok(Math.abs(entrance.marks[i + 4] - entrance.marks[i + STRIDE + 2]) <= Math.PI + 0.001, 'a stroke spins the long way round');
}

entrance.touch(600, 300, 60, 0);
entrance.step(1 / 60);
assert.ok(!entrance.calm, 'a touch hurries it');

// With less motion asked for, it stops by itself and stays still. It never runs
// through a stone.
const stones = [newDisc(), newDisc()];
const river = makeRiver({ discs: stones, still: true });
river.layout(page);
settle(river, 'river');
finite(river, 'river');
const frozen = river.marks.slice();
river.step(1 / 60);
assert.deepEqual(river.marks, frozen, 'a river at rest does not move');
assert.ok(river.same, 'and is not painted again');
assert.ok(river.count > 1000, 'the river is full of dots');
for (let i = 0; i < river.count * river.stride; i += river.stride) {
  stones.forEach(({ x, y, r }) => assert.ok(Math.hypot(river.marks[i] - x, river.marks[i + 1] - y) > r, 'a dot is inside a stone'));
}
river.touch(600, 300, 20, 0);
assert.ok(river.step(1 / 60), 'touching the river starts the clock');
settle(river, 'river');

// A fading current advances between physical steps, reusing the same GPU
// buffer. At high refresh rates it must not freeze until the next whole tick.
river.stir(0);
let reused = 0;
let lastBack = river.back;
for (let i = 0; i < 120; i += 1) {
  assert.ok(river.step(1 / 120));
  assert.ok(!river.same, 'the current advances on every refresh');
  if (river.reuse) {
    assert.ok(river.back < lastBack, 'interpolation moves forward');
    reused += 1;
  }
  lastBack = river.back;
}
assert.ok(reused > 75, 'most intermediate frames need no new upload');
settle(river, 'river');
river.step(1 / 120);
assert.ok(river.same, 'the GPU can sleep when the current stops');

// A light touch disturbs the reflection but the same one returns. A real
// splash and it comes back as something else.
const water = makeWater();
water.layout(page);
settle(water, 'water');
const lit = () => painted(water).filter((_, i) => i % STRIDE === 3).map((size) => (size > 2.5 ? 1 : 0));
const first = lit();
water.touch(20, 690, 3, 0);
settle(water, 'water');
assert.deepEqual(lit(), first, 'a light touch does not change the reflection');
water.press(420, 480);
settle(water, 'water');
assert.notDeepEqual(lit(), first, 'a splash changes the reflection');
finite(water, 'water');

// Water squeezes its lines but never folds them over each other, and a line made
// of many strokes has no gaps in it.
water.press(420, 480);
for (let i = 0; i < 40; i += 1) {
  water.step(1 / 60);
  const strokes = [];
  for (let k = 0; k < water.count * STRIDE; k += STRIDE) {
    const [x, y, length, thick, angle, ends] = water.marks.subarray(k, k + 6);
    const half = ((length - thick) / 2) * Math.cos(angle);
    assert.ok(Math.abs(angle) < Math.PI / 2, 'no stroke runs backwards');
    if (x - half <= 430 && x + half > 430) strokes.push([y + Math.tan(angle) * (430 - x), thick, ends]);
  }
  strokes.sort(([a], [b]) => a - b);
  assert.ok(strokes.length > 20, 'every line crosses the page');
  strokes.slice(1).forEach(([y], n) => assert.ok(y - strokes[n][0] > 0.2, `lines ${n} and ${n + 1} touch`));
}
settle(water, 'water');

// Every answer stays inside the page's margins.
for (let sheet = 0; sheet < 6; sheet += 1) {
  water.press(420, 480);
  settle(water, 'water');
  for (let i = 0; i < water.count * STRIDE; i += STRIDE) {
    if (water.marks[i + 3] < 2.5) continue;
    const [left, right] = [-0.5, 0.5].map((side) => water.marks[i] + side * water.marks[i + 2]);
    assert.ok(left > 292 && right < 715, `paper ${sheet} runs from ${left} to ${right}`);
  }
}

// Read the essay and nothing is there, however hard it is splashed.
water.finish(false);
settle(water, 'water');
water.press(420, 480);
settle(water, 'water');
assert.ok(!lit().includes(1), 'the paper is gone');

// Wherever the sun is dropped, it walks to the same lowest point.
const sun = newDisc();
const descent = makeDescent({ discs: [sun] });
descent.layout(page);
settle(descent, 'descent');
const bottom = [sun.x, sun.y];
[[80, 100], [900, 60], [500, 400], [440, 200]].forEach(([x, y]) => {
  sun.held = true;
  sun.x = x;
  sun.y = y;
  descent.step(1 / 60);
  sun.held = false;
  settle(descent, 'descent');
  assert.ok(Math.hypot(sun.x - bottom[0], sun.y - bottom[1]) < 4, `dropped at ${x},${y} it ended at ${sun.x},${sun.y}, not ${bottom}`);
});
finite(descent, 'descent');

// Resizing the window while the sun is falling leaves nothing moving.
sun.held = true;
sun.x = 700;
sun.y = 60;
descent.step(1 / 60);
sun.held = false;
sun.vx = 300;
descent.step(1 / 60);
assert.ok(isMoving(sun), 'the sun is falling');
descent.layout({ ...page, width: 900 });
settle(descent, 'descent');
assert.ok(!isMoving(sun), 'a resized drawing comes to rest');
descent.layout(page);
settle(descent, 'descent');

// Read the essay and the steps go, but the sun and the hill stay.
const inked = () => painted(descent).filter((_, i) => i % STRIDE === 2 && descent.marks[i] > 2).length;
const withSteps = inked();
const where = [sun.x, sun.y];
descent.finish(false);
settle(descent, 'descent');
assert.ok(inked() < withSteps * 0.9 && inked() > 0, 'the steps are gone and the hill is not');
assert.ok(Math.hypot(sun.x - where[0], sun.y - where[1]) < 1, 'the sun has not moved');

// A magnet pulls the needles near it. Brushed, they all settle back, and those
// the magnet leaves behind find the link home.
const magnet = newDisc();
const compass = makeCompass({ discs: [magnet] });
compass.layout(page);
settle(compass, 'compass');
const lured = compass.marks.slice();
compass.begin();
compass.touch(600, 400, 20, 8);
for (let i = 0; i < 90; i += 1) compass.step(1 / 60);
assert.notDeepEqual(compass.marks, lured, 'the needles move');
settle(compass, 'compass');
compass.marks.forEach((value, i) => {
  const turn = i % STRIDE === 4 ? Math.sin((value - lured[i]) / 2) : value - lured[i];
  assert.ok(Math.abs(turn) < 0.2, 'every needle settles back');
});
finite(compass, 'compass');
// Needles pointing somewhere other than home, within and beyond the magnet's reach.
const strays = () => {
  const count = { near: 0, far: 0 };
  for (let i = 0; i < compass.marks.length; i += STRIDE * 2) {
    const [x, y, wide, , angle] = compass.marks.subarray(i, i + 5);
    const home = Math.atan2(page.goal.y - y, page.goal.x - x);
    const where = Math.hypot(x - magnet.x, y - magnet.y) > magnet.r * 5 ? 'far' : 'near';
    if (wide > 0 && Math.cos(angle - home) < 0.9) count[where] += 1;
  }
  return count;
};
assert.ok(strays().near > 50, 'the magnet misleads the needles near it');
assert.equal(strays().far, 0, 'and none of the others');
magnet.x = page.width - magnet.r;
magnet.y = page.height - magnet.r;
settle(compass, 'compass');
assert.equal(strays().far, 0, 'the needles it leaves behind find home again');

console.log('drawings: all passed');
