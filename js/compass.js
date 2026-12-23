// A field of compass needles for the page that does not exist. They would all
// point at the link home, but there is a magnet on the table, and the nearer a
// needle is the more it believes the magnet. Drag it away and they recover.

import { STRIDE } from './dots.js?v=5';

const BRUSH = 110;

const hash = (n) => {
  const s = Math.sin(n * 91.7) * 43758.5453;
  return s - Math.floor(s);
};

export const makeCompass = ({ discs: [magnet] }) => {
  let field;
  let count = 0;
  let gap = 0;
  let magnetX;
  let magnetY;
  let redraw = false;
  const scene = { marks: new Float32Array() };

  // The target direction and the space cleared around the magnet change only
  // when it moves. The needles can keep swinging for several seconds after.
  const aim = () => {
    magnetX = magnet.x;
    magnetY = magnet.y;
    const reach = magnet.r * 3.1;
    for (let i = 0; i < count; i += 1) {
      const dx = magnetX - field.x[i];
      const dy = magnetY - field.y[i];
      const distance = Math.hypot(dx, dy);
      const away = distance || 1;
      const strength = (reach / away) ** 3 / away;
      field.goal[i] = Math.atan2(field.homeY[i] + dy * strength, field.homeX[i] + dx * strength);
      const room = Math.min((distance - magnet.r) / gap - 0.1, 1);
      field.size[i] = room < 0.45 ? 0 : field.length[i] * room;
    }
    redraw = true;
  };

  scene.layout = ({ width, height, narrow, right, bottom, goal, color }) => {
    const side = Math.sqrt(width * height);
    gap = Math.min(Math.max(side / 38, 20), 34);
    magnet.r = Math.min(Math.max(side * 0.085, 48), 130);
    magnet.x = narrow ? width * 0.62 : right + (width - right) * 0.47;
    magnet.y = narrow ? bottom + (height - bottom) * 0.56 : height * 0.6;
    const columns = Math.round(width / gap);
    const rows = Math.round(height / gap);
    const values = () => new Float64Array(rows * columns);
    field = {
      x: values(), y: values(), length: values(), weight: values(),
      home: values(), homeX: values(), homeY: values(), goal: values(),
      size: values(), angle: values(), speed: values(), wait: values()
    };
    count = 0;
    for (let row = 0; row < rows; row += 1) {
      const y = ((row + 0.5) * height) / rows;
      for (let column = 0; column < columns; column += 1) {
        const x = ((column + 0.5) * width) / columns;
        // Needles shrink to nothing as they near the words.
        const beside = narrow ? 0 : Math.max(x - right + gap * 2, 0);
        const size = Math.min(Math.hypot(beside, Math.max(y - bottom + gap, 0)) / (gap * 5), 1);
        if (size < 0.15) continue;
        const home = Math.atan2(goal.y - y, goal.x - x);
        field.x[count] = x;
        field.y[count] = y;
        field.length[count] = gap * size;
        field.weight[count] = 0.8 + hash(count) * 0.4;
        field.home[count] = home;
        field.homeX[count] = Math.cos(home);
        field.homeY[count] = Math.sin(home);
        count += 1;
      }
    }
    aim();
    field.angle.set(field.goal);
    scene.marks = new Float32Array(count * 2 * STRIDE);
    for (let d = 0; d < scene.marks.length; d += 2 * STRIDE) {
      scene.marks.set(color.light, d + 6);
      scene.marks.set(color.dot, d + STRIDE + 6);
    }
  };

  // On arrival they all point home. Then the magnet reaches them, nearest first.
  scene.begin = () => {
    field.angle.set(field.home);
    for (let i = 0; i < count; i += 1) {
      field.wait[i] = 0.5 + Math.hypot(field.x[i] - magnet.x, field.y[i] - magnet.y) / 900;
    }
    redraw = true;
  };

  // A hand passing over brushes the needles the way it is going.
  scene.touch = (x, y, dx, dy) => {
    for (let i = 0; i < count; i += 1) {
      const ax = field.x[i] - x;
      const ay = field.y[i] - y;
      if (ax * ax + ay * ay >= BRUSH * BRUSH) continue;
      const near = 1 - Math.hypot(ax, ay) / BRUSH;
      const push = Math.cos(field.angle[i]) * dy - Math.sin(field.angle[i]) * dx;
      field.speed[i] += Math.min(Math.max(push, -30), 30) * near * 0.22;
    }
  };

  // A knock sets the nearest ones spinning.
  scene.press = (x, y) => {
    const radius = BRUSH * 2.5;
    for (let i = 0; i < count; i += 1) {
      const ax = field.x[i] - x;
      const ay = field.y[i] - y;
      if (ax * ax + ay * ay >= radius * radius) continue;
      const near = 1 - Math.hypot(ax, ay) / radius;
      field.speed[i] += near * 26 * (hash(field.x[i] + field.y[i]) > 0.5 ? 1 : -1);
    }
  };

  scene.step = (seconds) => {
    if (magnet.x !== magnetX || magnet.y !== magnetY) aim();
    const drag = Math.exp(-seconds * 2.6);
    const { marks } = scene;
    let moving = false;
    scene.same = true;
    for (let i = 0; i < count; i += 1) {
      const goal = field.goal[i];
      if (field.wait[i] > 0) {
        field.wait[i] -= seconds;
        moving = true;
        if (!redraw) continue;
      } else {
        if (!redraw && field.angle[i] === goal && field.speed[i] === 0) continue;
        const delta = goal - field.angle[i];
        let turn = Math.sin(delta) * 34;
        // Exactly backwards, a needle has no reason to turn either way.
        if (Math.cos(delta) < -0.98) turn += 3;
        field.speed[i] = (field.speed[i] + (turn / field.weight[i]) * seconds) * drag;
        field.angle[i] += field.speed[i] * seconds;
        const off = Math.abs(Math.sin((goal - field.angle[i]) / 2));
        if (off > 0.004 || Math.abs(field.speed[i]) > 0.02) moving = true;
        else {
          field.angle[i] = goal;
          field.speed[i] = 0;
        }
      }
      // Write the two halves directly. A settled needle keeps its last marks.
      scene.same = false;
      const size = field.size[i];
      const dx = Math.cos(field.angle[i]) * 0.21 * size;
      const dy = Math.sin(field.angle[i]) * 0.21 * size;
      const tip = i * 2 * STRIDE;
      const tail = tip + STRIDE;
      marks[tip] = field.x[i] + dx;
      marks[tip + 1] = field.y[i] + dy;
      marks[tail] = field.x[i] - dx;
      marks[tail + 1] = field.y[i] - dy;
      marks[tip + 2] = marks[tail + 2] = size * 0.42;
      marks[tip + 3] = marks[tail + 3] = size * 0.135;
      marks[tip + 4] = marks[tail + 4] = field.angle[i];
    }
    redraw = false;
    return moving;
  };

  return scene;
};
