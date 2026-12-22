// What makes a disc feel like an object. A held disc is pulled along by the
// hand, and the bigger it is the further it trails. Let go and it keeps the
// speed it had, slowing in the water, big ones last. Discs do not pass through
// each other: a big one shoves a small one aside.

const TICK = 1 / 120;
const SLOWEST = 4;

// disc: { x, y, r, vx, vy, held, hand: { x, y } }. Moves it one tick.
const carry = (disc, { width, height }, seconds) => {
  const { hand, r } = disc;
  if (disc.held) {
    const grip = 30 * Math.sqrt(30 / Math.max(r, 30));
    disc.vx += ((hand.x - disc.x) * grip * grip - 2 * grip * disc.vx) * seconds;
    disc.vy += ((hand.y - disc.y) * grip * grip - 2 * grip * disc.vy) * seconds;
  } else {
    const slow = Math.exp(-seconds * 4.5 * Math.sqrt(60 / Math.max(r, 30)));
    disc.vx *= slow;
    disc.vy *= slow;
    if (Math.hypot(disc.vx, disc.vy) < SLOWEST) {
      disc.vx = 0;
      disc.vy = 0;
    }
  }
  disc.x += disc.vx * seconds;
  disc.y += disc.vy * seconds;
  // The edge of the page is a bank: most of the speed goes into it.
  const x = Math.min(Math.max(disc.x, r), width - r);
  const y = Math.min(Math.max(disc.y, r), height - r);
  if (x !== disc.x) disc.vx *= -0.3;
  if (y !== disc.y) disc.vy *= -0.3;
  disc.x = x;
  disc.y = y;
};

const collide = (a, b) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const away = Math.hypot(dx, dy) || 1;
  const overlap = a.r + b.r - away;
  if (overlap <= 0) return;
  const nx = dx / away;
  const ny = dy / away;
  // A held disc gives way to nothing.
  const heft = ({ r, held }) => (held ? 0 : 1 / (r * r));
  const all = heft(a) + heft(b);
  if (all === 0) return;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  const knock = (Math.max(closing, 0) * 1.3) / all;
  [[a, -1], [b, 1]].forEach(([disc, way]) => {
    const share = heft(disc);
    disc.x += way * nx * overlap * (share / all);
    disc.y += way * ny * overlap * (share / all);
    disc.vx += way * nx * knock * share;
    disc.vy += way * ny * knock * share;
  });
};

export const isMoving = ({ held, vx, vy }) => held || vx !== 0 || vy !== 0;

export const moveDiscs = (discs, seconds, box) => {
  if (!discs.some(isMoving)) return;
  for (let left = seconds; left > 1e-6; left -= TICK) {
    // A refresh interval is rarely an exact multiple of a tick. Rounding
    // the last slice up makes the stones jerk on high refresh rate screens.
    const delta = Math.min(left, TICK);
    for (const disc of discs) if (isMoving(disc)) carry(disc, box, delta);
    for (let i = 0; i < discs.length; i += 1) {
      for (let j = i + 1; j < discs.length; j += 1) collide(discs[i], discs[j]);
    }
  }
};
