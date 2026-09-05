import { qs, lockScroll, trapFocus, prefersReducedMotion } from './utils.js?v=quality-20260905b';

export const initNav = (header) => {
  const toggle = qs('[data-nav-toggle]', header);
  const drawer = document.querySelector('[data-nav-drawer]');
  if (!toggle || !drawer) return;

  const panel = qs('.c-drawer__panel', drawer);
  if (!panel) return;
  let releaseFocus = () => {};

  const openDrawer = () => {
    drawer.removeAttribute('inert');
    drawer.classList.add('is-active');
    toggle.classList.add('is-active');
    toggle.setAttribute('aria-expanded', 'true');
    drawer.setAttribute('aria-hidden', 'false');
    lockScroll(true);
    releaseFocus = trapFocus(panel, drawer);
  };

  const closeDrawer = ({ restoreFocus = true } = {}) => {
    if (!drawer.classList.contains('is-active')) return;
    drawer.classList.remove('is-active');
    toggle.classList.remove('is-active');
    toggle.setAttribute('aria-expanded', 'false');
    lockScroll(false);
    releaseFocus();
    releaseFocus = () => {};
    if (restoreFocus) toggle.focus({ preventScroll: true });
    drawer.setAttribute('aria-hidden', 'true');
    drawer.setAttribute('inert', '');
  };

  toggle.addEventListener('click', () => {
    if (drawer.classList.contains('is-active')) {
      closeDrawer();
    } else {
      openDrawer();
    }
  });

  drawer.addEventListener('click', (event) => {
    if (event.target === drawer) {
      closeDrawer();
    }
  });

  panel.querySelectorAll('[data-nav-close]').forEach((btn) => {
    btn.addEventListener('click', closeDrawer);
  });

  panel.querySelectorAll('a[href]').forEach((link) => {
    link.addEventListener('click', () => {
      closeDrawer();
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drawer.classList.contains('is-active')) {
      closeDrawer();
    }
  });
  window.matchMedia('(width > 900px)').addEventListener('change', (event) => {
    if (event.matches) closeDrawer({ restoreFocus: false });
  });
};

export const initScrollHeader = (header) => {
  const innerHeader = qs('.c-header', header);
  const hiddenOffset = 96;
  const scrollDelta = 6;
  let lastY = Math.max(window.scrollY, 0);
  let ticking = false;
  let forceVisibleUntil = 0;

  const setHeaderState = (isCondensed, isHidden) => {
    header.classList.toggle('is-condensed', isCondensed);
    innerHeader?.classList.toggle('is-condensed', isCondensed);
    header.classList.toggle('is-hidden', isHidden);
  };

  const toggleClass = () => {
    const currentY = Math.max(0, Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight));
    const delta = currentY - lastY;
    const isCondensed = currentY > 24;
    const isHidden =
      currentY > hiddenOffset &&
      delta > scrollDelta &&
      !header.querySelector(':focus-visible') &&
      performance.now() > forceVisibleUntil;

    if (Math.abs(delta) > scrollDelta || currentY <= hiddenOffset) {
      setHeaderState(isCondensed, isHidden);
      lastY = currentY;
    }

    ticking = false;
  };

  const queueToggle = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(toggleClass);
  };

  toggleClass();
  window.addEventListener('scroll', queueToggle, { passive: true });
  window.addEventListener('resize', queueToggle);
  header.addEventListener('focusin', () => header.classList.remove('is-hidden'));
  document.addEventListener('ultrathink:anchor-scroll', () => {
    forceVisibleUntil = performance.now() + 900;
    header.classList.remove('is-hidden');
  });
};

export const initScrollBehavior = () => {
  const getAnchorOffset = () => {
    const nav = document.querySelector('.pin-nav');
    const navHeight = nav ? nav.getBoundingClientRect().height : 80;
    return navHeight + 24;
  };

  const scrollToTarget = (target, shouldUpdateHistory = true) => {
    if (!target) return;

    const targetTop = target.getBoundingClientRect().top + window.scrollY;
    const top = Math.max(targetTop - getAnchorOffset(), 0);
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';

    document.dispatchEvent(new window.CustomEvent('ultrathink:anchor-scroll'));
    window.scrollTo({ top, behavior });

    if (shouldUpdateHistory && target.id) {
      window.history.pushState(null, '', `#${target.id}`);
    }

    if (!target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
    }
    target.focus({ preventScroll: true });
  };

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    if (link.matches('[data-toc-link]')) return;

    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;

    let target;
    try {
      target = document.getElementById(decodeURIComponent(hash.slice(1)));
    } catch {
      return;
    }

    if (!target) return;
    event.preventDefault();
    scrollToTarget(target);
  });

  if (window.location.hash) {
    window.requestAnimationFrame(() => {
      let target = null;
      try {
        target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      } catch {
        return;
      }
      if (target) scrollToTarget(target, false);
    });
  }
};

export const initThemeToggle = (node) => {
  const root = document.documentElement;

  const syncThemeColor = (theme) => {
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) {
      themeColor.setAttribute('content', theme === 'light' ? '#ffffff' : '#0a0a0a');
    }
  };
  
  const updateAriaLabel = (theme) => {
    node.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  };
  
  // Initialize aria-label based on current theme
  const initialTheme = root.getAttribute('data-theme') || 'dark';
  updateAriaLabel(initialTheme);
  syncThemeColor(initialTheme);
  
  node.addEventListener('click', () => {
    const currentTheme = root.getAttribute('data-theme') || 'dark';
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', newTheme);
    try {
      localStorage.setItem('ultrathink-theme', newTheme);
    } catch {
      // Keep the visual theme even when storage is unavailable.
    }
    updateAriaLabel(newTheme);
    syncThemeColor(newTheme);
  });
};
