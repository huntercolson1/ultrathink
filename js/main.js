import { startDrawing } from './dots.js?v=3';

// Only load the code for the drawing on this page.
const DRAWINGS = {
  river: async () => {
    const [{ makeRiver, placeStones, RIVER_STRIDE, makeInlet }, { background }, { openThroughStones }] = await Promise.all([
      import('./river.js?v=4'), import('./flow.js?v=4'), import('./open.js')
    ]);
    openThroughStones(document.querySelector('[data-home]'));
    return background(makeRiver, placeStones, RIVER_STRIDE, makeInlet);
  },
  water: async () => {
    const [{ makeWater }, { background }] = await Promise.all([import('./water.js'), import('./flow.js?v=4')]);
    return background(makeWater);
  },
  descent: () => import('./descent.js').then((module) => module.makeDescent),
  compass: () => import('./compass.js').then((module) => module.makeCompass)
};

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

const host = document.querySelector('[data-drawing]');
if (host) {
  const makeScene = await DRAWINGS[host.dataset.drawing]();
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finish = startDrawing(host, makeScene, { still, intro: meet() && !still });

  // An essay changes its drawing once, when it has been read.
  const prose = document.querySelector('[data-prose]');
  if (prose) {
    const { followLine } = await import('./line.js');
    followLine(document.querySelector('[data-line]'), prose, finish);
  }
}
