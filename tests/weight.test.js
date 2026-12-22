import assert from 'node:assert/strict';
import { isMoving, moveDiscs } from '../js/weight.js';

const box = { width: 2000, height: 1000 };
const disc = (x, r, more) => ({ x, y: 500, r, vx: 0, vy: 0, held: false, hand: { x, y: 500 }, ...more });
const run = (discs, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) moveDiscs(discs, 1 / 60, box); };

// Both reach the hand in the end; the big one is behind on the way.
const small = disc(400, 40, { held: true, hand: { x: 900, y: 500 } });
const big = disc(400, 130, { held: true, hand: { x: 900, y: 500 } });
run([small], 0.12);
run([big], 0.12);
assert.ok(small.x > big.x + 40, 'a big disc trails further behind the hand');
run([small], 1.5);
run([big], 1.5);
[small, big].forEach(({ x }) => assert.ok(Math.abs(x - 900) < 1, 'a held disc reaches the hand'));

// Let go at the same speed, the big one goes further, and both stop.
const [light, heavy] = [40, 130].map((r) => disc(400, r, { vx: 700 }));
run([light], 6);
run([heavy], 6);
assert.ok(heavy.x > light.x + 20, 'a big disc is harder to stop');
[light, heavy].forEach((one) => assert.ok(!isMoving(one), 'a thrown disc comes to rest'));

// A big disc shoves a small one, and hardly notices.
const boulder = disc(400, 130, { vx: 900 });
const pebble = disc(620, 40);
run([boulder, pebble], 6);
assert.ok(pebble.x - boulder.x >= 169, 'discs do not overlap');
assert.ok(pebble.x > 700, 'the small one was moved');

// Nothing leaves the page.
const thrown = disc(1800, 60, { vx: 9000, vy: -9000 });
run([thrown], 6);
assert.ok(thrown.x <= 1940 && thrown.y >= 60, 'a thrown disc stays on the page');

// A small change in refresh time should not add a whole extra physics step.
const oneTick = disc(400, 70, { held: true, hand: { x: 900, y: 500 } });
const justOver = structuredClone(oneTick);
moveDiscs([oneTick], 1 / 120, box);
moveDiscs([justOver], 0.0084, box);
assert.ok(Math.abs(oneTick.x - justOver.x) < 0.5, 'dragging is smooth across a tick boundary');

console.log('weight: all passed');
