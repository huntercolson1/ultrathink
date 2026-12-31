import { startDrawing } from './dots.js?v=5';

// Only load the code for the drawing on this page.
const DRAWINGS = {
  river: async () => {
    const [{ makeRiver, placeStones, RIVER_STRIDE, makeInlet }, { background }] = await Promise.all([
      import('./river.js?v=6'), import('./flow.js?v=6')
    ]);
    return background(makeRiver, placeStones, RIVER_STRIDE, makeInlet);
  },
  water: async () => {
    const [{ makeWater }, { background }] = await Promise.all([import('./water.js'), import('./flow.js?v=6')]);
    return background(makeWater);
  },
  descent: () => import('./descent.js').then((module) => module.makeDescent),
  compass: () => import('./compass.js').then((module) => module.makeCompass),
  // Not made of marks, so it runs itself.
  learn: () => import('./learn.js').then((module) => ({ start: module.startLearn }))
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

// Nothing waits for this: until it is ready, a link is only a link.
if (document.querySelector('[data-opens]')) {
  import('./open.js?v=3').then(({ openThroughStones }) => openThroughStones());
}

const host = document.querySelector('[data-drawing]');
if (host) {
  const makeScene = await DRAWINGS[host.dataset.drawing]();
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const options = { still, intro: meet() && !still };
  const finish = makeScene.start ? makeScene.start(host, options) : startDrawing(host, makeScene, options);

  // An essay changes its drawing once, when it has been read.
  const prose = document.querySelector('[data-prose]');
  if (prose) {
    const { followLine } = await import('./line.js');
    followLine(document.querySelector('[data-line]'), prose, finish);
  }

  // After the essay its cover comes back, and changes in front of the reader.
  // It is made just before it is needed.
  const again = document.querySelector('[data-again]');
  if (again) {
    const near = new window.IntersectionObserver((entries) => {
      if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
      near.disconnect();
      const last = { still, intro: false, again: true };
      const change = makeScene.start ? makeScene.start(again, last) : startDrawing(again, makeScene, last);
      // The picture is below its note, so it waits until nearly all is in view,
      // or as much as a small window can hold.
      const seen = new window.IntersectionObserver((views) => {
        const { intersectionRatio, intersectionRect, rootBounds } = views[views.length - 1];
        if (intersectionRatio < 0.85 && intersectionRect.height < (rootBounds?.height ?? window.innerHeight) * 0.85) return;
        seen.disconnect();
        change();
      }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
      seen.observe(again);
    }, { rootMargin: '100% 0px' });
    near.observe(again);
  }
}
