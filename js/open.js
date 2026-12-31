// Every essay opens the same way. Its colour grows from its stone, or from the
// dot beside its title, until it fills the window, then draws back to become
// the essay's drawing. Going home, the drawing closes into its stone again.
// The second half of each is a view transition: see "stone" in site.css.

import './close.js';

export const openThroughStones = () => {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const entryOf = (path) => [...document.querySelectorAll('.entry')].find(({ dataset }) => dataset.post === path);
  const stoneOf = (path) => [...document.querySelectorAll('.stone')].find(({ dataset }) => dataset.opens === path);
  const groundOf = (element) => window.getComputedStyle(element).getPropertyValue('--ground').trim();
  let restore;

  // Escape can come either while the colour grows or while the page loads.
  window.addEventListener('keydown', ({ key }) => {
    if (key !== 'Escape' || !restore) return;
    if (root.dataset.opening === 'done') window.stop();
    restore?.();
  });
  window.addEventListener('popstate', () => restore?.());
  window.addEventListener('pageshow', ({ persisted }) => { if (persisted) restore?.(); });

  // Where the colour starts from.
  const circle = (stone, entry) => {
    if (stone?.offsetWidth) {
      const box = stone.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2, r: box.width / 2 };
    }
    const box = entry.querySelector('.title').getBoundingClientRect();
    return { x: box.left + 6.5, y: box.top + 13.5, r: 6.5 };
  };

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-opens]');
    if (!link) return;
    const entry = entryOf(link.dataset.opens);
    const stone = stoneOf(link.dataset.opens);
    if (link === stone && 'moved' in stone.dataset) {
      event.preventDefault();
      return;
    }
    if (!entry || still.matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if ('opening' in root.dataset) return;
    // Use the time the colour takes to grow to fetch the chosen essay.
    const next = document.createElement('link');
    next.rel = 'prefetch';
    next.href = link.href;
    document.head.append(next);

    const { x, y, r } = circle(stone, entry);
    const curtain = document.createElement('div');
    curtain.className = 'curtain';
    curtain.style.background = groundOf(entry);
    (stone?.parentElement ?? document.querySelector('main')).append(curtain);
    const { width, height } = curtain.getBoundingClientRect();
    const corner = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    root.dataset.opening = '';
    entry.classList.add('is-opening');
    const opening = curtain.animate(
      { clipPath: [r, corner + 2].map((size) => `circle(${size}px at ${x}px ${y}px)`) },
      { duration: 500, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'both' }
    );
    let timer;
    const reset = () => {
      if (restore !== reset) return;
      restore = null;
      window.clearTimeout(timer);
      opening.onfinish = null;
      opening.cancel();
      next.remove();
      curtain.remove();
      entry.classList.remove('is-opening');
      delete root.dataset.opening;
    };
    restore = reset;
    opening.onfinish = () => {
      root.dataset.opening = 'done';
      // Stop can leave the old page in place. Some browsers give no signal,
      // so uncover it after a short wait even if the request is still going.
      window.navigation?.addEventListener('navigate', ({ signal }) => {
        signal.addEventListener('abort', reset, { once: true });
      }, { once: true });
      timer = window.setTimeout(reset, 2000);
      window.location.href = link.href;
    };
  });

  // A stone has no label of its own, so pointing at it marks its title.
  document.querySelectorAll('.stone').forEach((stone) => {
    const entry = entryOf(stone.dataset.opens);
    stone.addEventListener('pointerenter', () => entry.classList.add('is-near'));
    stone.addEventListener('pointerleave', () => entry.classList.remove('is-near'));
    // And pointing at a title stirs its stone.
    const title = entry.querySelector('a');
    ['pointerenter', 'focus'].forEach((name) => title.addEventListener(name, () => stone.dispatchEvent(new window.CustomEvent('stir'))));
  });
};
