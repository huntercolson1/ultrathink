// Coming home from an essay: its drawing closes into its stone. This listens
// before the first frame, because that is when the browser asks what matches.

const stoneOf = (path) => [...document.querySelectorAll('.stone')].find(({ dataset }) => dataset.opens === path);

window.addEventListener('pagereveal', ({ viewTransition }) => {
  const from = window.navigation?.activation?.from?.url;
  if (!viewTransition || !from) return;
  const stone = stoneOf(new window.URL(from).pathname);
  if (!stone?.offsetWidth) return;
  const colour = window.getComputedStyle(stone).getPropertyValue('--ground');
  document.documentElement.style.setProperty('--stone', colour);
  stone.style.viewTransitionName = 'stone';
  viewTransition.finished.finally(() => { stone.style.viewTransitionName = ''; });
});
