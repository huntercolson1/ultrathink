// Runs a drawing: a few solid discs (page elements) and thousands of small
// marks (WebGL). A mark is a rounded box, so it can be a dot, a stroke or
// a cell. A drawing is still until someone touches it, then runs until its
// marks have settled. river.js, water.js, descent.js and compass.js decide how they behave.

import { isMoving, moveDiscs } from './weight.js';

// Nine numbers per mark: x, y, width, height, angle, roundness (0 is square,
// 1 is fully round), red, green, blue. A stroke adds 2 for a join on the
// left and 4 for a join on the right. River dots also carry their last x, y, angle.
export const STRIDE = 9;

// A long, thin stroke wastes most of a square WebGL point. Fit a tight
// rectangle around each mark instead, keeping points as a fallback.
const VARYINGS = `
varying vec3 color;
varying vec2 reach;
varying vec2 turn;
varying float corner;
#ifdef WATER
varying vec2 cut;
#endif
#ifdef QUADS
varying vec2 offset;
#else
varying float side;
#endif`;

const VERTEX = `
attribute vec4 place;
attribute vec2 form;
attribute vec3 tint;
attribute vec2 vertex;
attribute vec3 previous;
uniform float back;
uniform vec2 size;
uniform float ratio;
${VARYINGS}
void main() {
  vec2 center = mix(place.xy, previous.xy, back);
  float angle = mix(form.x, previous.z, back);
  turn = vec2(cos(angle), sin(angle));
  reach = place.zw * ratio * .5;
  corner = min(reach.x, reach.y) * min(form.y, 1.);
#ifdef WATER
  float joined = floor(max(form.y - 1., 0.) * .5 + .25);
  float along = (place.z - place.w) * .5 * turn.x;
  cut = vec2(-1e5, 1e5);
  if (mod(joined, 2.) > .5) cut.x = floor((place.x - along) * ratio + .31);
  if (joined > 1.5) cut.y = floor((place.x + along) * ratio + .31);
  // Enclose both round ends, including the vertical cut through a slope.
  vec2 bounds = abs(turn) * (reach.x - reach.y) + reach.y + 1.;
  if (joined > .5) bounds.y = (abs(along * turn.y) * ratio + reach.y + 1.) / max(turn.x, .1);
#endif
#ifdef QUADS
  offset = vertex * bounds;
  center += offset / ratio;
#else
  side = place.z > 0. ? (length(reach - corner) + corner) * 2. + 2. : 0.;
#ifdef WATER
  side = max(side, 2. * bounds.y);
#endif
  gl_PointSize = side;
#endif
  gl_Position = vec4(center.x / size.x * 2. - 1., 1. - center.y / size.y * 2., 0., 1.);
  color = tint;
}`;

const FRAGMENT = `
precision highp float;
${VARYINGS}
void main() {
#ifdef QUADS
  vec2 at = offset;
#else
  vec2 at = (gl_PointCoord - .5) * side;
#endif
  at = vec2(at.x * turn.x + at.y * turn.y, at.y * turn.x - at.x * turn.y);
#ifdef WATER
  if (gl_FragCoord.x < cut.x || gl_FragCoord.x > cut.y) discard;
  // Past a joint the next stroke carries on, so there is no end to round off.
  if (at.x < 0. ? cut.x > -1e4 : cut.y < 1e4) at.x = 0.;
#endif
  at = abs(at);
  vec2 past = at - reach + corner;
  float beyond = length(max(past, 0.)) + min(max(past.x, past.y), 0.) - corner;
  float ink = clamp(.5 - beyond, 0., 1.) * min(min(reach.x, reach.y) * 2., 1.);
  gl_FragColor = vec4(color * ink, ink);
}`;

const connect = (canvas, stride) => {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, depth: false });
  if (!gl) return null;
  const water = canvas.parentElement.dataset.drawing === 'water';
  const quads = water && gl.getExtension('ANGLE_instanced_arrays');
  const defines = (water ? '#define WATER\n' : '') + (quads ? '#define QUADS\n' : '');
  const program = gl.createProgram();
  [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, defines + source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  });
  gl.bindAttribLocation(program, 0, quads ? 'vertex' : 'place');
  gl.linkProgram(program);
  gl.useProgram(program);
  if (quads) {
    // One shared strip. Only the existing nine numbers vary per mark.
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const attributes = [['place', 4, 0], ['form', 2, 4], ['tint', 3, 6]];
  if (stride > STRIDE) attributes.push(['previous', 3, STRIDE]);
  attributes.forEach(([name, parts, from]) => {
    const slot = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, parts, gl.FLOAT, false, stride * 4, from * 4);
    if (quads) quads.vertexAttribDivisorANGLE(slot, 1);
  });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return {
    gl,
    draw: quads
      ? (count) => quads.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, count)
      : (count) => gl.drawArrays(gl.POINTS, 0, count),
    back: gl.getUniformLocation(program, 'back'),
    size: gl.getUniformLocation(program, 'size'),
    ratio: gl.getUniformLocation(program, 'ratio')
  };
};

// The two illustrated essays use only square cells and strokes. Keep their
// drawings and gestures available when the browser disables WebGL.
const drawOnPaper = (ctx, marks, count, ratio) => {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.lineCap = 'round';
  let last = -1;
  for (let i = 0; i < count * STRIDE; i += STRIDE) {
    const r = Math.round(marks[i + 6] * 255);
    const g = Math.round(marks[i + 7] * 255);
    const b = Math.round(marks[i + 8] * 255);
    const ink = (r << 16) + (g << 8) + b;
    if (ink !== last) {
      ctx.strokeStyle = ctx.fillStyle = `rgb(${r},${g},${b})`;
      last = ink;
    }
    const x = marks[i], y = marks[i + 1], w = marks[i + 2], h = marks[i + 3];
    const sin = Math.sin(marks[i + 4]) * ratio;
    const cos = Math.cos(marks[i + 4]) * ratio;
    ctx.setTransform(cos, sin, -sin, cos, x * ratio, y * ratio);
    if (marks[i + 5]) {
      ctx.lineWidth = h;
      ctx.beginPath();
      ctx.moveTo((h - w) / 2, 0);
      ctx.lineTo((w - h) / 2, 0);
      ctx.stroke();
    } else ctx.fillRect(-w / 2, -h / 2, w, h);
  }
};

// Colours live in the stylesheet as hex variables.
const read = (element, name) => window.getComputedStyle(element).getPropertyValue(name).trim();
const readColor = (element, name) => {
  const short = read(element, name);
  const hex = short.length === 4 ? short.replace(/\w/g, '$&$&') : short;
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
};

const quietOf = (host) => host.parentElement.querySelector('[data-quiet]') ?? host;

// The window a drawing has, and the words it leaves room for.
export const measure = (host) => {
  const box = host.getBoundingClientRect();
  const words = quietOf(host).getBoundingClientRect();
  return {
    width: box.width,
    height: box.height,
    narrow: read(host, '--stacked') === '1',
    right: words.right - box.left,
    bottom: words.bottom - box.top
  };
};

export const seat = (element, { x, y, r }) => {
  element.style.width = `${r * 2}px`;
  element.style.translate = `${x - r}px ${y - r}px`;
};

export const startDrawing = (host, makeScene, { intro, still }) => {
  const canvas = host.querySelector('canvas');
  const elements = [...host.querySelectorAll('[data-disc]')];
  const quiet = quietOf(host);
  const discs = elements.map(() => ({ x: 0, y: 0, r: 0, vx: 0, vy: 0, held: false, hand: { x: 0, y: 0 } }));
  let screen;
  let width = 0;
  let height = 0;
  let running = false;
  let last = 0;
  let shown = true;
  let roused = false;
  const positions = elements.map(() => ({}));

  // The river can deliver its marks asynchronously. The stones always move
  // with the hand, even if a new set of marks hasn't arrived yet.
  const render = ({ marks, count = marks.length / STRIDE, back = 0, reuse = false }) => {
    if (screen === undefined) screen = connect(canvas, scene.stride ?? STRIDE);
    const gl = screen?.gl;
    if (!gl && !host.closest('.water, .descent')) return;
    const ratio = Math.min(window.devicePixelRatio, 2);
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl?.viewport(0, 0, w, h);
    }
    if (!gl) {
      const ctx = canvas.getContext('2d');
      if (ctx) drawOnPaper(ctx, marks, count, ratio);
      return;
    }
    gl.uniform2f(screen.size, width, height);
    gl.uniform1f(screen.ratio, ratio);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!count) return;
    gl.uniform1f(screen.back, back);
    if (!reuse) {
      const used = count * (scene.stride ?? STRIDE);
      gl.bufferData(gl.ARRAY_BUFFER, marks.subarray(0, used), gl.STREAM_DRAW);
    }
    screen.draw(count);
  };

  const scene = makeScene({ discs, still, render, host });
  const paint = () => {
    discs.forEach(({ x, y, r }, i) => {
      const last = positions[i];
      if (last.x === x && last.y === y && last.r === r) return;
      seat(elements[i], discs[i]);
      last.x = x;
      last.y = y;
      last.r = r;
    });
    if (!scene.same) render(scene);
  };

  const frame = (now) => {
    if (!shown) {
      running = false;
      return;
    }
    // A slow drift looks the same at 60 pictures a second as at 120, for half
    // the power. A touch is answered at full speed.
    if (scene.calm && !roused && now - last < 12) {
      window.requestAnimationFrame(frame);
      return;
    }
    roused = false;
    const seconds = Math.min(Math.max(now - last, 0) / 1000, 1 / 30);
    last = now;
    // Compile the shaders while the worker prepares the first frame.
    if (screen === undefined && !scene.marks) screen = connect(canvas, scene.stride ?? STRIDE);
    // A drawing that moves its own disc says so with scene.falls.
    moveDiscs(scene.falls ? discs.filter(({ held }) => held) : discs, seconds, { width, height });
    running = scene.step(seconds) || discs.some(isMoving);
    paint();
    if (running) window.requestAnimationFrame(frame);
  };

  const wake = () => {
    roused = true;
    if (running || !shown) return;
    running = true;
    last = performance.now();
    window.requestAnimationFrame(frame);
  };

  const layout = () => {
    const box = host.getBoundingClientRect();
    const words = quiet.getBoundingClientRect();
    const link = quiet.querySelector('[data-goal]')?.getBoundingClientRect() ?? words;
    const page = measure(host);
    ({ width, height } = page);
    scene.layout({
      ...page,
      // The left edge of the essay below, which its drawing lines up with.
      edge: (document.querySelector('[data-prose]')?.getBoundingClientRect().left ?? words.right) - box.left,
      goal: { x: link.left + link.width / 2 - box.left, y: link.top + link.height / 2 - box.top },
      color: {
        ground: readColor(host, '--ground'),
        dot: readColor(host, '--dot'),
        light: readColor(host, '--disc'),
        discs: elements.map((element) => readColor(element, '--disc'))
      },
      shapes: elements.map((element) => read(element, '--mark'))
    });
    if (intro) {
      scene.begin();
      intro = false;
    }
    const moving = scene.step(0);
    paint();
    if (moving) wake();
  };

  let pointer = null;
  window.addEventListener('pointermove', (event) => {
    if (!shown || (still && !event.buttons) || discs.some(({ held }) => held)) {
      pointer = null;
      return;
    }
    const box = host.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const before = pointer ?? { x, y };
    pointer = { x, y };
    if (y < 0 || y > height) return;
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
      if (!('moved' in element.dataset)) element.dataset.moved = '';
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
    element.addEventListener('lostpointercapture', drop);
  });

  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    screen = connect(canvas, scene.stride ?? STRIDE);
    canvas.width = 0;
    if (scene.marks) {
      render({ ...scene, reuse: false });
    } else {
      layout();
    }
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', layout);
  // The river takes a second to fill, so it waits until resizing has stopped.
  let settling = 0;
  new window.ResizeObserver(() => {
    const box = host.getBoundingClientRect();
    if (box.width === width && box.height === height) return;
    window.clearTimeout(settling);
    if (scene.slow) settling = window.setTimeout(layout, 100);
    else layout();
  }).observe(host);

  // Nothing runs while the drawing is scrolled out of sight.
  new window.IntersectionObserver((entries) => {
    // A quick scroll can report leaving and coming back at once: the last counts.
    shown = entries[entries.length - 1].isIntersecting;
    wake();
  }).observe(host);

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) wake();
  });
  layout();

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
