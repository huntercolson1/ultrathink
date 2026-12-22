// Opening an essay from the home page: its stone grows until it fills the
// window. The essay opens on a drawing of the same colour, so the stone becomes it.

export const openThroughStones = (page) => {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');

  page.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-opens]');
    if (!link) return;
    const stone = page.querySelector(`[data-disc][data-opens="${link.dataset.opens}"]`);
    if (link === stone && 'moved' in stone.dataset) {
      event.preventDefault();
      return;
    }
    if (!stone || still.matches || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    const box = stone.getBoundingClientRect();
    if (!box.width) return;
    event.preventDefault();
    if (page.hasAttribute('data-opening')) return;
    // Use the existing expansion time to fetch the chosen essay.
    const next = document.createElement('link');
    next.rel = 'prefetch';
    next.href = link.href;
    document.head.append(next);
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const corner = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    page.dataset.opening = link.dataset.opens;
    page.querySelectorAll('.entry').forEach((entry) => {
      entry.classList.toggle('is-opening', entry.dataset.post === link.dataset.opens);
    });
    stone.classList.add('is-opening');
    stone
      .animate({ scale: [1, (corner / box.width) * 2.1] }, { duration: 620, easing: 'cubic-bezier(.6, 0, .2, 1)', fill: 'forwards' })
      .finished.then(() => { window.location.href = link.href; });
  });

  // A stone has no label of its own, so pointing at it marks its title.
  page.querySelectorAll('[data-disc][data-opens]').forEach((stone) => {
    const entry = [...page.querySelectorAll('.entry')].find(({ dataset }) => dataset.post === stone.dataset.opens);
    stone.addEventListener('pointerenter', () => entry.classList.add('is-near'));
    stone.addEventListener('pointerleave', () => entry.classList.remove('is-near'));
    // And pointing at a title stirs its stone.
    const title = entry.querySelector('a');
    ['pointerenter', 'focus'].forEach((name) => title.addEventListener(name, () => stone.dispatchEvent(new window.CustomEvent('stir'))));
  });

  // The back button can bring back this page with the stone still open.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    delete page.dataset.opening;
    page.querySelectorAll('.is-opening').forEach((element) => {
      element.classList.remove('is-opening');
      element.getAnimations().forEach((animation) => animation.cancel());
    });
  });
};
