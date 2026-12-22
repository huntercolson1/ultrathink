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
export const background = (makeScene, place, stride, makeInlet) => ({ discs, still, render, host }) => {
  let worker;
  let local;
  try {
    worker = new window.Worker(new window.URL('./flow-worker.js?v=5', import.meta.url), {
      type: 'module', name: host.dataset.drawing
    });
  } catch {
    local = makeScene({ discs, still });
  }

  let page;
  let pending;
  let inFlight;
  let moving = false;
  let elapsed = 0;
  let marks;

  let inlet;
  let waiting = false;
  let age = 0;
  const showInlet = () => {
    inlet ??= makeInlet(page, discs);
    render(inlet(age));
  };

  const present = (data) => {
    waiting = false;
    if (inlet) {
      const mixed = inlet(age, data);
      if (mixed) return render(mixed);
      inlet = null;
    }
    render(data);
  };

  const fallback = () => {
    worker.terminate();
    local = makeScene({ discs, still });
    pending = { ...inFlight, ...pending, page };
    inFlight = null;
  };

  const receive = ({ data }) => {
    if (!data) return fallback();
    inFlight = null;
    moving = data.moving;
    marks = data.marks;
    scene.calm = data.calm;
    // A resize or theme change may have superseded this frame.
    if (!pending?.page && !data.same) present(data);
  };

  if (worker) {
    worker.onerror = fallback;
    worker.onmessage = receive;
  }

  const scene = {
    stride,
    slow: Boolean(place),
    same: true,
    layout(next) {
      const resized = page?.width !== next.width || page.height !== next.height;
      if (resized) place?.(discs, next);
      // Begin immediately on a fresh page. A resize keeps its old canvas.
      waiting = !still && Boolean(makeInlet) && (!page || waiting);
      inlet = inlet && !resized ? makeInlet(next, discs) : null;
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
      // The inlet runs on the display clock, even during a long worker step.
      if (inlet) age += seconds;
      elapsed = Math.min(elapsed + seconds, 1 / 30);
      if (waiting && (inFlight || local)) showInlet();
      // At most one frame in flight. A slow frame must never build up a
      // backlog of old pointer positions.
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
        if (!local.same) present(local);
        return moving;
      }
      worker.postMessage({ ...frame, discs, still, marks }, marks ? [marks.buffer] : []);
      inFlight = frame;
      if (waiting) showInlet();
      return true;
    }
  };
  return scene;
};
