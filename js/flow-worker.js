import { advance } from './flow.js?v=7';

const discs = [];
let scene;

// Install the handler before importing the drawing so its first message
// cannot arrive while the module is still loading.
globalThis.onmessage = async ({ data }) => {
  try {
    if (!scene) {
      const makeScene = globalThis.name === 'river'
        ? (await import('./river.js?v=7')).makeRiver
        : (await import('./water.js')).makeWater;
      discs.push(...data.discs.map(() => ({})));
      scene = makeScene({ discs, still: data.still, budget: globalThis.name === 'river' ? 2000 : 64 });
    }
    if (data.marks) scene.marks = data.marks;
    discs.forEach((disc, i) => Object.assign(disc, data.discs[i]));
    const moving = advance(scene, data);
    const { marks, count, same, back, reuse, calm, front } = scene;
    globalThis.postMessage({ marks, count, same, moving, back, reuse, calm, front }, [marks.buffer]);
  } catch {
    // The page already has the module and can continue locally.
    globalThis.postMessage(null);
  }
};
