// A field of compass needles for the page that does not exist. They would all
// point at the link home, but there is a magnet on the table, and the nearer a
// needle is the more it believes the magnet. Drag it away and they recover.

import { STRIDE } from './dots.js';

const BRUSH = 110;

const hash = (n) => {
  const s = Math.sin(n * 91.7) * 43758.5453;
  return s - Math.floor(s);
};

export const makeCompass = ({ discs: [magnet] }) => {
  let needles = [];
  let gap = 0;
  // How far out the magnet and home pull equally hard.
  let reach = 0;
  const scene = { marks: new Float32Array() };

  scene.layout = ({ width, height, narrow, right, bottom, goal, color }) => {
    gap = Math.min(Math.max(Math.sqrt(width * height) / 38, 20), 34);
    magnet.r = Math.min(Math.max(Math.sqrt(width * height) * 0.085, 48), 130);
    magnet.x = narrow ? width * 0.62 : right + (width - right) * 0.47;
    magnet.y = narrow ? bottom + (height - bottom) * 0.56 : height * 0.6;
    reach = magnet.r * 3.1;
    const columns = Math.round(width / gap);
    const rows = Math.round(height / gap);
    needles = [];
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const x = ((column + 0.5) * width) / columns;
        const y = ((row + 0.5) * height) / rows;
        // Needles shrink to nothing as they near the words.
        const beside = narrow ? 0 : Math.max(x - right + gap * 2, 0);
        const size = Math.min(Math.hypot(beside, Math.max(y - bottom + gap, 0)) / (gap * 5), 1);
        if (size < 0.15) continue;
        const home = Math.atan2(goal.y - y, goal.x - x);
        needles.push({ x, y, size, home, angle: home, speed: 0, wait: 0, weight: 0.8 + hash(needles.length) * 0.4 });
      }
    }
    needles.forEach((needle) => { needle.angle = pull(needle); });
    scene.marks = new Float32Array(needles.length * 2 * STRIDE);
    needles.forEach((needle, i) => {
      // Two halves: the end that points, and the end that does not.
      [color.light, color.dot].forEach((tint, half) => scene.marks.set(tint, (i * 2 + half) * STRIDE + 6));
    });
  };

  // Where a needle wants to point: home, bent towards the magnet.
  const pull = ({ x, y, home }) => {
    const dx = magnet.x - x;
    const dy = magnet.y - y;
    const away = Math.hypot(dx, dy) || 1;
    const strength = (reach / away) ** 3 / away;
    return Math.atan2(Math.sin(home) + dy * strength, Math.cos(home) + dx * strength);
  };

  // On arrival they all point home. Then the magnet reaches them, nearest first.
  scene.begin = () => needles.forEach((needle) => {
    needle.angle = needle.home;
    needle.wait = 0.5 + Math.hypot(needle.x - magnet.x, needle.y - magnet.y) / 900;
  });

  // A hand passing over brushes the needles the way it is going.
  scene.touch = (x, y, dx, dy) => needles.forEach((needle) => {
    const near = 1 - Math.hypot(needle.x - x, needle.y - y) / BRUSH;
    if (near <= 0) return;
    const push = Math.cos(needle.angle) * dy - Math.sin(needle.angle) * dx;
    needle.speed += Math.min(Math.max(push, -30), 30) * near * 0.22;
  });

  // A knock sets the nearest ones spinning.
  scene.press = (x, y) => needles.forEach((needle) => {
    const near = 1 - Math.hypot(needle.x - x, needle.y - y) / (BRUSH * 2.5);
    if (near > 0) needle.speed += near * 26 * (hash(needle.x + needle.y) > 0.5 ? 1 : -1);
  });

  scene.step = (seconds) => {
    let moving = false;
    needles.forEach((needle, i) => {
      if (needle.wait > 0) {
        needle.wait -= seconds;
        moving = true;
      } else {
        const goal = pull(needle);
        let turn = Math.sin(goal - needle.angle) * 34;
        // Exactly backwards, a needle has no reason to turn either way.
        if (Math.cos(goal - needle.angle) < -0.98) turn += 3;
        needle.speed = (needle.speed + (turn / needle.weight) * seconds) * Math.exp(-seconds * 2.6);
        needle.angle += needle.speed * seconds;
        const off = Math.abs(Math.sin((goal - needle.angle) / 2));
        if (off > 0.004 || Math.abs(needle.speed) > 0.02) moving = true;
        else {
          needle.angle = goal;
          needle.speed = 0;
        }
      }
      // The magnet clears a space around itself.
      const clear = Math.hypot(needle.x - magnet.x, needle.y - magnet.y) - magnet.r;
      const room = Math.min(clear / gap - 0.1, 1);
      const size = room < 0.45 ? 0 : gap * needle.size * room;
      const cos = Math.cos(needle.angle);
      const sin = Math.sin(needle.angle);
      [0.21, -0.21].forEach((along, half) => {
        const d = (i * 2 + half) * STRIDE;
        scene.marks[d] = needle.x + cos * along * size;
        scene.marks[d + 1] = needle.y + sin * along * size;
        scene.marks[d + 2] = size * 0.42;
        scene.marks[d + 3] = size * 0.135;
        scene.marks[d + 4] = needle.angle;
      });
    });
    return moving;
  };

  return scene;
};
