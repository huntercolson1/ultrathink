export const qs = (selector, scope = document) => scope.querySelector(selector);
export const qsa = (selector, scope = document) =>
  Array.from(scope.querySelectorAll(selector));

export const lockScroll = (shouldLock) => {
  document.documentElement.style.overflow = shouldLock ? 'hidden' : '';
};

export const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const trapFocus = (container, modal = container) => {
  // Make background content unavailable to keyboard and assistive technology.
  const background = [];
  for (let branch = modal; branch.parentElement; branch = branch.parentElement) {
    for (const sibling of branch.parentElement.children) {
      if (sibling !== branch && !sibling.inert && sibling instanceof HTMLElement) {
        sibling.inert = true;
        background.push(sibling);
      }
    }
    if (branch.parentElement === document.body) break;
  }
  const focusableSelectors =
    'a[href], button, textarea, input, select, [tabindex]:not([tabindex="-1"])';
  const elements = qsa(focusableSelectors, container).filter((el) =>
    !el.disabled && !el.closest('[hidden], [inert]') && el.getClientRects().length
  );
  if (!elements.length) {
    return () => background.forEach((el) => { el.inert = false; });
  }

  const first = elements[0];
  const last = elements.at(-1);

  const handleKey = (event) => {
    if (event.key !== 'Tab') return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  container.addEventListener('keydown', handleKey);
  first.focus();

  return () => {
    container.removeEventListener('keydown', handleKey);
    background.forEach((el) => { el.inert = false; });
  };
};
