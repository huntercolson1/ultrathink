import { makeCompass } from './compass.js';
import { startDrawing } from './dots.js';
import { makeDescent } from './descent.js';
import { followLine } from './line.js';
import { openThroughStones } from './open.js';
import { makeRiver } from './river.js';
import { makeWater } from './water.js';

const DRAWINGS = { river: makeRiver, water: makeWater, descent: makeDescent, compass: makeCompass };

const home = document.querySelector('[data-home]');
if (home) openThroughStones(home);

const host = document.querySelector('[data-drawing]');
if (host) {
  // Each drawing moves once when it is first met, to show that it can. A browser
  // that blocks storage meets it afresh every time.
  const meet = () => {
    const met = `met:${window.location.pathname}`;
    try {
      const before = window.sessionStorage.getItem(met);
      window.sessionStorage.setItem(met, '1');
      return !before;
    } catch {
      return true;
    }
  };
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finish = startDrawing(host, DRAWINGS[host.dataset.drawing], { still, intro: meet() && !still });

  // An essay changes its drawing once, when it has been read.
  const prose = document.querySelector('[data-prose]');
  if (prose) followLine(document.querySelector('[data-line]'), prose, finish);
}
