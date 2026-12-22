import assert from 'node:assert/strict';
import { background } from '../js/flow.js';
import { makeRiver, placeStones, RIVER_STRIDE, makeInlet } from '../js/river.js';

// Use the real worker handler, including transfer/detachment, but decide when
// each reply arrives. A busy worker must not queue a frame per pointer event.
let worker;
let sent;
class Worker {
  constructor() { worker = this; }
  postMessage(frame, transfer) {
    assert.equal(sent, undefined, 'only one frame can be in flight');
    sent = structuredClone(frame, { transfer });
  }
  terminate() {}
}
globalThis.window = { Worker, URL };
globalThis.name = 'river';
globalThis.postMessage = (frame, transfer) => {
  assert.ok(frame);
  worker.onmessage({ data: structuredClone(frame, { transfer }) });
};
await import('../js/flow-worker.js');
const reply = async () => {
  const data = sent;
  sent = undefined;
  await globalThis.onmessage({ data });
};

const page = {
  width: 390, height: 844, narrow: true, bottom: 490,
  shapes: ['stroke'], color: { dot: [0, 0, 0], discs: [[0, 0, 1]] }
};
const frames = [];
const options = {
  discs: [{ x: 0, y: 0, vx: 0, vy: 0, held: false }], still: true,
  host: { dataset: { drawing: 'river' } }, render: (frame) => frames.push(frame)
};
const make = background(makeRiver, placeStones, RIVER_STRIDE, makeInlet);
const view = make(options);
view.layout(page);
assert.ok(options.discs[0].r > 0, 'links have geometry before the worker finishes');
view.step(0);
view.layout({ ...page, width: 420 });
view.step(0);
await reply();
assert.equal(frames.length, 0, 'do not paint obsolete sizes');
for (let i = 0; i < 300 && view.step(1 / 60); i += 1) await reply();
assert.equal(frames.length, 1, 'show only the full river with reduced motion');
assert.ok(frames[0].count > 1000);

view.press();
view.step(1 / 60);
view.touch(80, 510, 10, 0);
view.touch(100, 510, 20, 0);
view.step(1 / 60);
await reply();
view.step(1 / 60);
assert.deepEqual(sent.touch, [100, 510, 20, 0, 30]);
await reply();

// An error loading the worker falls back to the same local drawing.
const fallback = make(options);
fallback.layout(page);
fallback.step(0);
sent = undefined;
worker.onerror();
for (let i = 0; i < 300 && fallback.step(1 / 60); i += 1) { /* settle */ }
assert.ok(frames.at(-1).marks.length > 0 && frames.at(-1).count > 1000);

// Withhold the worker reply for a full second on a 4K display. Real marks
// must already cover the page and move before any reply, and need no new GPU
// uploads after the first. Keep pointer input queued until the worker is ready.
const large = { ...page, width: 3840, height: 2160, narrow: false, right: 396 };
const opening = [];
const early = make({
  ...options, still: false,
  render: ({ marks, count, reuse, back }) => {
    assert.ok(count > 0 && count * RIVER_STRIDE <= marks.length);
    let far = 0;
    for (let i = 0; i < count * RIVER_STRIDE; i += RIVER_STRIDE) far = Math.max(far, marks[i]);
    opening.push({ far, count, reuse, back });
  }
});
early.layout(large);
early.begin();
early.step(0);
assert.equal(opening.length, 1);
assert.ok(opening[0].count > 1000 && opening[0].far > large.width - 8, 'the first paint fills the page');
const request = sent;
for (let frame = 0; frame < 60; frame += 1) early.step(1 / 60);
assert.equal(opening.length, 61);
assert.ok(opening.slice(1).every(({ reuse }) => reuse));
assert.notEqual(opening.at(-1).back, opening.at(-2).back);
assert.equal(sent, request, 'painting the inlet never queues another job');
early.touch(640, 320, 15, 0);
early.layout(page);
early.step(0);
const resized = opening.at(-1);
assert.ok(resized.count < opening[0].count);
worker.onmessage({ data: { marks: new Float32Array(), same: false, moving: true } });
assert.equal(opening.at(-1), resized, 'the previous size cannot replace the inlet');
sent = undefined;
early.step(1 / 60);
assert.deepEqual(sent.touch, [640, 320, 15, 0, 15]);

// A wave that has crossed the inlet uses the original frame unchanged.
const inlet = makeInlet(page, options.discs);
const wave = { count: 1, marks: new Float32Array(8000 * RIVER_STRIDE), front: 10 };
wave.marks[0] = 7;
assert.ok(inlet(0, wave).count > wave.count);
assert.equal(wave.marks[0], 7);
assert.equal(inlet(0, { ...wave, front: page.width * 1.32 }), null);

// On a big window the past is worked out in double strides. It must end with
// every dot level, seen or not: a row a step ahead would show as a seam, at once
// or when it drifts into view.
const calm = makeRiver({ discs: [{ x: 0, y: 0 }], still: true, budget: Infinity });
calm.layout(large);
calm.step(0);
const widest = () => {
  const line = [];
  for (let i = 0; i < calm.count * RIVER_STRIDE; i += RIVER_STRIDE) {
    // The bottom of the page, before the stone, hardly bends.
    if (calm.marks[i + 1] > large.height - 14 && calm.marks[i + 1] < large.height - 6 && calm.marks[i] < 800) line.push(calm.marks[i]);
  }
  line.sort((a, b) => a - b);
  assert.ok(line.length > 40);
  return Math.max(...line.slice(1).map((x, i) => x - line[i]));
};
assert.ok(widest() < 8, 'no seams between the rows');
calm.press();
for (let i = 0; i < 60; i += 1) calm.step(1 / 60);
assert.ok(widest() < 8, 'no seams drift into view');
console.log('flow: all passed');
