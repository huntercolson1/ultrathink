import assert from 'node:assert/strict';
import { background } from '../js/flow.js';
import { makeRiver, placeStones, RIVER_STRIDE } from '../js/river.js';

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
const make = background(makeRiver, placeStones, RIVER_STRIDE);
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
worker.onerror();
for (let i = 0; i < 300 && fallback.step(1 / 60); i += 1) { /* settle */ }
assert.ok(frames.at(-1).marks.length > 0 && frames.at(-1).count > 1000);
console.log('flow: all passed');
