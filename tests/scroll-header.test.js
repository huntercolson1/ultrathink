import assert from 'node:assert/strict';
import { initScrollHeader } from '../js/ui.js';

// Exercise real scroll handling with controlled scroll, focus, and frame inputs.
const events = new Map();
const classes = new Set();
let keyboardFocus = false;
let pointerFocus = false;
const header = {
  classList: {
    toggle(name, on) { on ? classes.add(name) : classes.delete(name); },
    remove(name) { classes.delete(name); }
  },
  querySelector(selector) {
    return selector === ':focus-visible' && keyboardFocus ? {} : null;
  },
  matches(selector) { return selector === ':focus-within' && (pointerFocus || keyboardFocus); },
  addEventListener(name, callback) { events.set(name, callback); }
};
globalThis.window = {
  scrollY: 0,
  innerHeight: 800,
  requestAnimationFrame(callback) { events.set('frame', callback); },
  addEventListener(name, callback) { events.set(name, callback); }
};
globalThis.document = {
  documentElement: { scrollHeight: 4000 },
  addEventListener(name, callback) { events.set(name, callback); }
};
initScrollHeader(header);
const scroll = (y) => {
  window.scrollY = y;
  events.get('scroll')();
  events.get('frame')();
};

pointerFocus = true; // A theme button clicked with a mouse must not pin the bar.
scroll(650);
assert.ok(classes.has('is-hidden'));
scroll(500);
assert.ok(!classes.has('is-hidden'));
keyboardFocus = true;
events.get('focusin')();
scroll(700);
assert.ok(!classes.has('is-hidden'), 'keyboard-focused controls stay visible');
keyboardFocus = false;
scroll(703);
scroll(706);
scroll(709);
assert.ok(classes.has('is-hidden'), 'small scroll deltas accumulate');
scroll(3300);
scroll(3200);
assert.ok(classes.has('is-hidden'), 'bottom bounce does not reveal the bar');
scroll(0);
assert.ok(!classes.has('is-hidden'));
assert.ok(!classes.has('is-condensed'));
console.log('scroll-header.test.js passed');
