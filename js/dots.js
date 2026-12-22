// Runs a drawing: a few solid discs (page elements) and thousands of small
// marks (WebGL points). A mark is a rounded box, so it can be a dot, a stroke or
// a cell. A drawing is still until someone touches it, then runs until its
// marks have settled. river.js, water.js, descent.js and compass.js decide how they behave.

import { isMoving, moveDiscs } from './weight.js';

// Nine numbers per mark: x, y, width, height, angle, roundness (0 is square,
// 1 is fully round), red, green, blue. A round stroke that carries on into the
// next one adds 2 if it is joined on its left and 4 on its right: both are cut
// at the same pixel, so that a line made of many strokes shows no joints.
export const STRIDE = 9;

const VERTEX = `
attribute vec4 place;
attribute vec2 form;
attribute vec3 tint;
uniform vec2 size;
uniform float ratio;
varying vec3 color;
varying vec2 reach;
varying vec2 turn;
varying float corner;
varying float side;
varying vec2 cut;
void main() {
  gl_Position = vec4(place.x / size.x * 2. - 1., 1. - place.y / size.y * 2., 0., 1.);
  reach = place.zw * ratio * .5;
  turn = vec2(cos(form.x), sin(form.x));
  corner = min(reach.x, reach.y) * min(form.y, 1.);
  side = place.z > 0. ? length(reach) * 2. + 2. : 0.;
  float joined = floor(max(form.y - 1., 0.) * .5 + .25);
  float along = (place.z - place.w) * .5 * turn.x;
  cut = vec2(-1e5, 1e5);
  if (mod(joined, 2.) > .5) cut.x = floor((place.x - along) * ratio + .31);
  if (joined > 1.5) cut.y = floor((place.x + along) * ratio + .31);
  // On a slope, a stroke cut upright reaches further up and down.
  if (joined > .5) side = max(side, (abs(along * turn.y) + reach.y / ratio) / max(turn.x, .1) * ratio * 2. + 2.);
  gl_PointSize = side;
  color = tint;
}`;

const FRAGMENT = `
precision highp float;
varying vec3 color;
varying vec2 reach;
varying vec2 turn;
varying float corner;
varying float side;
varying vec2 cut;
void main() {
  if (gl_FragCoord.x < cut.x || gl_FragCoord.x > cut.y) discard;
  vec2 at = (gl_PointCoord - .5) * side;
  at = vec2(at.x * turn.x + at.y * turn.y, at.y * turn.x - at.x * turn.y);
  // Past a joint the next stroke carries on, so there is no end to round off.
  if (at.x < 0. ? cut.x > -1e4 : cut.y < 1e4) at.x = 0.;
  at = abs(at);
  vec2 past = at - reach + corner;
  float beyond = length(max(past, 0.)) + min(max(past.x, past.y), 0.) - corner;
  float ink = clamp(.5 - beyond, 0., 1.) * min(min(reach.x, reach.y) * 2., 1.);
  gl_FragColor = vec4(color * ink, ink);
}`;

const connect = (canvas) => {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, depth: false });
  if (!gl) return null;
  const program = gl.createProgram();
  [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  });
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  [['place', 4, 0], ['form', 2, 4], ['tint', 3, 6]].forEach(([name, parts, from]) => {
    const slot = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, parts, gl.FLOAT, false, STRIDE * 4, from * 4);
  });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return {
    gl,
    size: gl.getUniformLocation(program, 'size'),
    ratio: gl.getUniformLocation(program, 'ratio')
  };
};

// Colours live in the stylesheet as hex variables.
const read = (element, name) => window.getComputedStyle(element).getPropertyValue(name).trim();
const readColor = (element, name) => {
  const short = read(element, name);
  const hex = short.length === 4 ? short.replace(/\w/g, '$&$&') : short;
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
};

export const startDrawing = (host, makeScene, { intro, still }) => {
  const canvas = host.querySelector('canvas');
  const elements = [...host.querySelectorAll('[data-disc]')];
  const quiet = host.parentElement.querySelector('[data-quiet]') ?? host;
  const discs = elements.map(() => ({ x: 0, y: 0, r: 0, vx: 0, vy: 0, held: false, hand: { x: 0, y: 0 } }));
  const scene = makeScene({ discs, still });
  let screen = connect(canvas);
  let width = 0;
  let height = 0;
  let running = false;
  let last = 0;
  let shown = true;
  const widths = [];

  const paint = () => {
    discs.forEach(({ x, y, r }, i) => {
      if (widths[i] !== r) elements[i].style.width = `${r * 2}px`;
      widths[i] = r;
      elements[i].style.translate = `${x - r}px ${y - r}px`;
    });
    if (!screen || scene.same) return;
    const { gl } = screen;
    const ratio = Math.min(window.devicePixelRatio, 2);
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(screen.size, width, height);
    gl.uniform1f(screen.ratio, ratio);
    gl.clear(gl.COLOR_BUFFER_BIT);
    // The marks up to scene.count, or all of them.
    const count = scene.count ?? scene.marks.length / STRIDE;
    gl.bufferData(gl.ARRAY_BUFFER, scene.marks.subarray(0, count * STRIDE), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, count);
  };

  const frame = (now) => {
    if (!shown) {
      running = false;
      return;
    }
    const seconds = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    // A drawing that moves its own disc says so with scene.falls.
    moveDiscs(scene.falls ? discs.filter(({ held }) => held) : discs, seconds, { width, height });
    running = scene.step(seconds) || discs.some(isMoving);
    paint();
    if (running) window.requestAnimationFrame(frame);
  };

  const wake = () => {
    if (running || !shown) return;
    running = true;
    last = performance.now();
    window.requestAnimationFrame(frame);
  };

  const layout = () => {
    const box = host.getBoundingClientRect();
    const words = quiet.getBoundingClientRect();
    const link = quiet.querySelector('[data-goal]')?.getBoundingClientRect() ?? words;
    width = box.width;
    height = box.height;
    const narrow = read(host, '--stacked') === '1';
    scene.layout({
      width,
      height,
      narrow,
      right: words.right - box.left,
      bottom: words.bottom - box.top,
      edge: (narrow ? words.left + parseFloat(read(quiet, 'padding-left')) : words.right) - box.left,
      goal: { x: link.left + link.width / 2 - box.left, y: link.top + link.height / 2 - box.top },
      color: {
        ground: readColor(host, '--ground'),
        dot: readColor(host, '--dot'),
        light: readColor(host, '--disc'),
        discs: elements.map((element) => readColor(element, '--disc'))
      },
      shapes: elements.map((element) => read(element, '--mark'))
    });
    const moving = scene.step(0);
    paint();
    if (moving) wake();
  };

  let pointer = null;
  window.addEventListener('pointermove', (event) => {
    const box = host.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const before = pointer ?? { x, y };
    pointer = { x, y };
    if (y < 0 || y > height || discs.some(({ held }) => held)) return;
    scene.touch(x, y, x - before.x, y - before.y);
    wake();
  });
  document.documentElement.addEventListener('pointerleave', () => { pointer = null; });
  // A finger that lifts, or starts scrolling, comes back somewhere else.
  ['pointerup', 'pointercancel'].forEach((name) => {
    window.addEventListener(name, (event) => { if (event.pointerType !== 'mouse') pointer = null; });
  });
  host.addEventListener('pointerdown', (event) => {
    if (event.target !== canvas) return;
    const box = host.getBoundingClientRect();
    scene.press?.(event.clientX - box.left, event.clientY - box.top);
    wake();
  });

  elements.forEach((element, i) => {
    const disc = discs[i];
    let grip = null;
    element.addEventListener('dragstart', (event) => event.preventDefault());
    element.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      grip = { dx: disc.x - event.clientX, dy: disc.y - event.clientY, x: event.clientX, y: event.clientY };
      delete element.dataset.moved;
      element.setPointerCapture(event.pointerId);
    });
    element.addEventListener('pointermove', (event) => {
      if (!grip) return;
      const far = Math.hypot(event.clientX - grip.x, event.clientY - grip.y);
      if (!disc.held && far < 6) return;
      disc.held = true;
      disc.hand = { x: event.clientX + grip.dx, y: event.clientY + grip.dy };
      element.dataset.moved = '';
      if (still) {
        disc.x = Math.min(Math.max(disc.hand.x, disc.r), width - disc.r);
        disc.y = Math.min(Math.max(disc.hand.y, disc.r), height - disc.r);
      }
      wake();
    });
    const drop = () => {
      if (!grip) return;
      grip = null;
      disc.held = false;
      if (still) {
        disc.vx = 0;
        disc.vy = 0;
      }
      wake();
    };
    // Its title is being pointed at, or has the keyboard's focus.
    element.addEventListener('stir', () => {
      if (still) return;
      scene.stir?.(i);
      wake();
    });
    element.addEventListener('pointerup', drop);
    element.addEventListener('pointercancel', drop);
  });

  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    screen = connect(canvas);
    canvas.width = 0;
    scene.same = false;
    paint();
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', layout);
  // The river takes a second to fill, so it waits until resizing has stopped.
  let settling = 0;
  new window.ResizeObserver(() => {
    const box = host.getBoundingClientRect();
    if (box.width === width && box.height === height) return;
    window.clearTimeout(settling);
    if (scene.slow) settling = window.setTimeout(layout, 180);
    else layout();
  }).observe(host);

  // Nothing runs while the drawing is scrolled out of sight.
  new window.IntersectionObserver((entries) => {
    // A quick scroll can report leaving and coming back at once: the last counts.
    shown = entries[entries.length - 1].isIntersecting;
    wake();
  }).observe(host);

  layout();
  if (intro) {
    scene.begin();
    scene.step(0);
    paint();
    wake();
  }

  // The essay has been read. Its drawing changes when it is next in view, so
  // that the change is seen.
  return () => {
    const watch = new window.IntersectionObserver(([{ isIntersecting }]) => {
      if (!isIntersecting) return;
      watch.disconnect();
      scene.finish?.(still);
      wake();
    }, { threshold: 0.5 });
    watch.observe(host);
  };
};
