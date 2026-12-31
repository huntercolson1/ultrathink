// A network learning to write. It starts as a few thousand random numbers, and is
// corrected until it can write one sentence from the essay. The sentence stands on
// a pile of what it wrote on the way there, back to the first puddle. Every sheet
// is what the real network wrote at that moment. After the first few, a sheet is
// kept only when the network is clearly less wrong than it has ever been, so the
// moments when it slipped back are not in the pile. The newest is light, the older
// ones are dark. At the end of the essay the pile builds itself in front of the
// reader, who can then take it apart.
// tools/learn-header.mjs taught it. js/learn/header-pile.js draws it.

import { PICTURES, unpack } from './learn/header-net.js';
import { makePile } from './learn/header-pile.js';

const LOAD = {
  wide: () => import('./learn/header-wide.js'),
  tall: () => import('./learn/header-tall.js')
};
// Where the words are in each picture.
const WORDS = {
  wide: { left: 58, right: 1199, top: 39, bottom: 351 },
  tall: { left: 56, right: 1044, top: 34, bottom: 607 }
};
// How deep the pile has to be before it looks like one, and the depth at which it
// falls apart into stripes, in units of the picture.
const [DEEP, DEEPEST] = [230, 330];
// The sheets lie close together under the words and further apart below.
const SPREAD = 1.3;
// Nothing comes nearer than this to the words of the page, or to the end of it.
const CLEAR = 32;
const BUILD = 4;
// Slow through the puddles, where most of it happens, and it settles at the end.
const rise = (t) => 1 - (1 - t ** 1.45) ** 1.8;

const colour = (style, name) => {
  const hex = style.getPropertyValue(name).trim().slice(1);
  const full = hex.length === 3 ? hex.replace(/./g, '$&$&') : hex;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
};

const said = (step) => {
  if (!step) return 'Before training';
  return step === 1 ? 'After 1 training step' : `After ${step.toLocaleString('en-US')} training steps`;
};

export const startLearn = (host, { still, again = false }) => {
  const canvas = host.querySelector('canvas');
  const quiet = host.parentElement.querySelector('[data-quiet]');
  const prose = document.querySelector('[data-prose]');
  let cover = null;
  let wanted = null;
  let page = null;
  let control = null;
  // How many stages up the pile the top sheet is, and how many there are.
  let at = 0;
  let top = 0;
  // How long it has been building, in seconds, and where the reader wants it.
  let time = null;
  let goal = null;
  let running = false;
  let shown = false;
  let last = 0;

  const paint = () => {
    if (!cover?.pile || !page) return;
    const [w, h] = [Math.round(page.width * page.ratio), Math.round(page.height * page.ratio)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    const down = (stage) => page.deep * ((top - stage) / top) ** SPREAD;
    const under = Math.floor(at);
    // The sheet straight under the finished sentence is ink, then they take turns.
    const pile = [];
    for (let i = Math.ceil(at) - 1; i >= 0; i -= 1) pile.push([i, down(i), (top - i) % 2 ? 1 : 0]);
    cover.pile.draw({
      view: page.view.map((value) => value * page.ratio),
      front: [under, Math.min(under + 1, top), at - under, down(at)],
      pile,
      ink: page.ink,
      paper: page.paper
    });
  };

  // The whole pile stays in the room there is for it, at every stage and not only
  // at the last, so the earliest shapes, which are the widest, count as well.
  const layout = () => {
    const box = host.getBoundingClientRect();
    if (!cover || !box.width || !box.height) return;
    const style = window.getComputedStyle(host);
    const edge = parseFloat(window.getComputedStyle(quiet).paddingLeft);
    const { left, right, top: first, bottom } = WORDS[cover.name];
    const boxes = cover.BOXES;
    const [far, wide] = [Math.min(left, ...boxes.map(([x]) => x)), Math.max(...boxes.map(([, , x]) => x))];
    // The column of the essay is only missing on the card made for sharing, where
    // the title is short and its own box is not.
    const column = prose?.getBoundingClientRect().width ? prose.getBoundingClientRect() : null;
    // Beside the words, what counts is where they end and not where their boxes do,
    // or the pile is pushed off the column by room that nothing stands in.
    const words = [...quiet.children].map((child) => {
      const range = document.createRange();
      range.selectNodeContents(child);
      return range.getBoundingClientRect();
    });
    const lines = column ? [...quiet.children].map((child) => child.getBoundingClientRect()) : words;
    const aside = Math.max(...words.map((one) => one.right)) - box.left + CLEAR;
    const under = Math.max(...lines.map((one) => one.bottom)) - box.top + CLEAR;

    const fit = (from, y) => {
      const room = box.height - CLEAR - y;
      let scale = room / (bottom - first + DEEP);
      let x = from;
      // The two depend on each other, and settle at once.
      for (let i = 0; i < 4; i += 1) {
        if (y < under) x = Math.max(from, aside + (left - far) * scale);
        scale = Math.min(scale, (box.width - edge - x) / (right - left), (box.width - 8 - x) / (wide - left));
      }
      return { x, y, room, scale };
    };
    // Beside the title the words line up with the column of the essay. Where that
    // would make them small they go under it.
    const below = fit(edge, under);
    const beside = column && cover.name === 'tall' ? below : fit(column ? column.left - box.left : edge, edge);
    const { x, y, room, scale } = below.scale > beside.scale * 1.15 ? below : beside;
    page = {
      width: box.width,
      height: box.height,
      ratio: Math.min(window.devicePixelRatio, 2),
      view: [x - left * scale, y - first * scale, scale],
      // As deep as it can be with every sheet still in the room.
      deep: Math.min(DEEPEST, ...boxes.slice(0, -1).map(([, , , low], i) => (room / scale + first - low) / ((top - i) / top) ** SPREAD)),
      ink: colour(style, '--dot'),
      paper: colour(style, '--disc')
    };
    paint();
  };

  const tell = () => {
    // While the reader has the handle it stays under their hand.
    if (!control || goal !== null || Number(control.line.value) === Math.round(at)) return;
    control.line.value = Math.round(at);
    control.speak();
  };

  const frame = (now) => {
    running = false;
    if (!shown || !cover?.pile) return;
    const seconds = Math.max(0, Math.min((now - last) / 1000, 1 / 20));
    last = now;
    const moving = time !== null || goal !== null;
    if (time !== null) {
      time = Math.min(time + seconds, BUILD);
      at = top * rise(time / BUILD);
      if (time === BUILD) time = null;
    } else if (goal !== null) {
      at += (goal - at) * (1 - Math.exp(-seconds * 16));
      if (still || Math.abs(goal - at) < 0.004) [at, goal] = [goal, null];
    }
    tell();
    paint();
    if (moving) wake();
  };
  const wake = () => {
    if (running || !shown) return;
    running = true;
    window.requestAnimationFrame(frame);
  };
  const start = () => {
    if (!running) last = performance.now();
    wake();
  };

  // The line under the note. It is the only thing here that says what the sheets are.
  const peel = () => {
    if (!control) {
      const block = document.createElement('p');
      block.className = 'peel';
      const words = document.createElement('span');
      words.setAttribute('aria-hidden', 'true');
      const line = document.createElement('input');
      line.type = 'range';
      line.min = 0;
      line.step = 1;
      line.setAttribute('aria-label', 'Training step shown on the cover');
      block.append(words, line);
      quiet.append(block);
      control = {
        line,
        speak() {
          words.textContent = said(cover.STEPS[line.value]);
          line.setAttribute('aria-valuetext', words.textContent);
        }
      };
      // It is theirs at once, even while it is still building.
      const take = () => {
        time = null;
        goal = Number(line.value);
        control.speak();
        start();
      };
      line.addEventListener('pointerdown', take);
      line.addEventListener('input', take);
    }
    control.line.max = top;
    control.line.value = Math.round(at);
    control.speak();
    // Tab can reach the cover before its artwork and slider have loaded.
    const section = host.parentElement;
    if (document.activeElement === section) control.line.focus();
    section.removeAttribute('tabindex');
  };

  // Everything is drawn before anything is shown, so that nothing stutters.
  const draw = () => {
    cover.pile = makePile(canvas, PICTURES[cover.name], cover.stages.length);
    // Without it the page shows a picture of the finished cover.
    host.toggleAttribute('data-plain', !cover.pile);
    if (again && !cover.pile) host.parentElement.removeAttribute('tabindex');
    cover.stages.forEach((numbers, i) => cover.pile?.write(i, numbers));
  };

  // A window and a phone have a picture each, and only fetch their own.
  const open = async () => {
    const stacked = window.getComputedStyle(host).getPropertyValue('--stacked').trim() === '1';
    const name = stacked || !prose?.getBoundingClientRect().width ? 'tall' : 'wide';
    if (wanted === name) return;
    wanted = name;
    let data = null;
    try {
      data = await LOAD[name]();
    } catch {
      // The picture stands in, and the next change of size tries again.
      if (wanted === name) wanted = null;
      host.toggleAttribute('data-plain', !cover);
      if (again && !cover) host.parentElement.removeAttribute('tabindex');
      return;
    }
    // The window may have changed again in the meantime.
    if (wanted !== name) return;
    const share = cover && at / top;
    cover?.pile?.end();
    cover = { ...data, name, stages: unpack(data.PAST) };
    top = cover.stages.length - 1;
    if (!again) at = top;
    else if (share !== null) at = Math.round(share * top);
    else at = still ? top : 0;
    goal = null;
    draw();
    if (!cover.pile) return;
    if (again) peel();
    layout();
    start();
  };

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    if (cover) cover.pile = null;
    host.toggleAttribute('data-plain', Math.round(at) === top);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (!cover) return;
    draw();
    layout();
    start();
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', layout);
  const sizes = new window.ResizeObserver(() => {
    open();
    layout();
  });
  [host, quiet].forEach((element) => sizes.observe(element));
  new window.IntersectionObserver((entries) => {
    shown = entries.at(-1).isIntersecting;
    if (shown) start();
  }).observe(host);

  // At the end of the essay this sets it building, unless the reader got there first.
  return () => {
    if (again && !still && goal === null && at === 0) time = 0;
    start();
  };
};
