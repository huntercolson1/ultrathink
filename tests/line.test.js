import assert from 'node:assert/strict';
import { makeReader, wordsAbove } from '../js/line.js';

const sections = [{ top: 100, words: 50 }, { top: 200, words: 300 }, { top: 500, words: 150 }];

assert.equal(wordsAbove(0, sections, 800), 0, 'above the text');
assert.equal(wordsAbove(150, sections, 800), 25, 'halfway through the first section');
assert.equal(wordsAbove(200, sections, 800), 50, 'at a section boundary');
assert.equal(wordsAbove(350, sections, 800), 200, 'halfway through the second section');
assert.equal(wordsAbove(9999, sections, 800), 500, 'past the end');
assert.equal(wordsAbove(10, [{ top: 10, words: 5 }], 10), 0, 'empty section does not divide by zero');

const reader = makeReader();
assert.equal(reader(0, sections, 800), false, 'has only arrived');
assert.equal(reader(900, sections, 800), false, 'jumping to the end is not reading');
assert.equal(reader(600, sections, 800), false, 'one section is still unread');
assert.equal(reader(300, sections, 800), true, 'every section, and the end');
const flick = makeReader();
flick(150, sections, 800);
assert.equal(flick(600, sections, 800), false, 'not at the end yet');
assert.equal(flick(900, sections, 800), true, 'a flick past a short section still counts');
const jumper = makeReader();
jumper(0, sections, 800);
[250, 400, 550, 700].forEach((y) => assert.equal(jumper(y, sections, 800, true), false, 'gliding'));
assert.equal(jumper(700, sections, 800), false, 'only the section landed on is read');
assert.equal(jumper(900, sections, 800), false, 'nor does the end count for what was glided past');
assert.equal(jumper(300, sections, 800), true, 'until the rest is read');

console.log('line: all passed');
