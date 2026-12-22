import { isMoving } from './weight.js';

// Apply the same inputs in the same order when a worker is unavailable.
export const advance = (scene, { page, begin, touch, press, stir, finish, seconds }) => {
  if (page) scene.layout(page);
  if (begin) scene.begin();
  if (touch) scene.touch(...touch);
  if (press) scene.press(...press);
  if (stir !== undefined) scene.stir(stir);
  if (finish !== undefined) scene.finish(finish);
  return scene.step(page ? 0 : seconds);
};

// Keep input, links and the stones on the page. Send the more expensive water
// simulation to a worker. Transfer the same buffer back and forth, never copy it.
export const background = (makeScene, place, stride) => ({ discs, still, render, host }) => {
  let worker;
  try {
    worker = new window.Worker(new window.URL('./flow-worker.js?v=3', import.meta.url), {
      type: 'module', name: host.dataset.drawing
    });
  } catch {
    return makeScene({ discs, still });
  }

  let page;
  let local;
  let pending;
  let inFlight;
  let moving = false;
  let elapsed = 0;
  let marks;

  const fallback = () => {
    worker.terminate();
    local = makeScene({ discs, still });
    pending = { ...inFlight, ...pending, page };
    inFlight = null;
  };

  worker.onerror = fallback;
  worker.onmessage = ({ data }) => {
    if (!data) return fallback();
    inFlight = null;
    moving = data.moving;
    marks = data.marks;
    scene.calm = data.calm;
    // A resize or theme change may have superseded this frame.
    if (!pending?.page && !data.same) render(data);
  };

  const scene = {
    stride,
    slow: Boolean(place),
    same: true,
    layout(next) {
      if (page?.width !== next.width || page.height !== next.height) place?.(discs, next);
      page = next;
      (pending ??= {}).page = next;
    },
    begin() { (pending ??= {}).begin = true; },
    finish(reduced) { (pending ??= {}).finish = reduced; },
    touch(x, y, dx, dy) {
      // Keep the latest pointer position and all the distance travelled.
      pending ??= {};
      const distance = (pending.touch?.[4] ?? 0) + Math.hypot(dx, dy);
      pending.touch = [x, y, dx, dy, distance];
    },
    press(...args) { (pending ??= {}).press = args; },
    stir(i) { (pending ??= {}).stir = i; },
    step(seconds) {
      // At most one frame in flight. A slow frame must never build up a
      // backlog of old pointer positions.
      elapsed = Math.min(elapsed + seconds, 1 / 30);
      if (inFlight) return true;
      if (!moving && !pending && !discs.some(isMoving)) {
        elapsed = 0;
        return false;
      }
      const frame = { ...pending, seconds: elapsed };
      pending = null;
      elapsed = 0;
      if (local) {
        moving = advance(local, frame);
        scene.calm = local.calm;
        if (!local.same) render(local);
        return moving;
      }
      worker.postMessage({ ...frame, discs, still, marks }, marks ? [marks.buffer] : []);
      inFlight = frame;
      return true;
    }
  };
  return scene;
};
