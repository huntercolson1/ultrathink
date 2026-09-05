import { lockScroll, trapFocus } from './utils.js?v=quality-20260905b';

export const initPostEnhancements = () => {
  const post = document.querySelector('.post-content');
  if (!post) return;

  const toggle = document.querySelector('[data-toc-toggle]');
  const drawer = document.querySelector('[data-toc-drawer]');
  const panel = document.querySelector('[data-toc-panel]');
  const overlay = document.querySelector('[data-toc-overlay]');
  const closeBtn = document.querySelector('[data-toc-close]');
  const list = document.querySelector('[data-post-toc-list]');

  const headings = Array.from(post.querySelectorAll('h2, h3')).filter((h) =>
    h.textContent.trim().length
  );

  // Only expose contents when there are navigable headings.
  const hasToc = headings.length > 0 && list && toggle && drawer;
  if (!hasToc && toggle) toggle.setAttribute('hidden', '');

  const slugify = (text) =>
    text
      .toLowerCase()
      .trim()
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'section';

  const usedIds = new Set(
    Array.from(post.querySelectorAll('[id]'))
      .map((node) => node.id)
      .filter(Boolean)
  );

  const getHeadingTargetId = (heading) =>
    heading.id || heading.closest('section[id]')?.id || '';

  headings.forEach((heading) => {
    if (!getHeadingTargetId(heading)) {
      const baseId = slugify(heading.textContent);
      let uniqueId = baseId;
      let suffix = 1;
      while (usedIds.has(uniqueId)) {
        uniqueId = `${baseId}-${suffix}`;
        suffix += 1;
      }
      heading.id = uniqueId;
      usedIds.add(uniqueId);
    }
  });

  // Populate the TOC list (only when we have a drawer to show it in)
  if (hasToc) {
    const fragment = document.createDocumentFragment();
    headings.forEach((heading) => {
      const level = heading.tagName === 'H3' ? 3 : 2;
      const targetId = getHeadingTargetId(heading);
      if (!targetId) return;
      const li = document.createElement('li');
      li.className = `post-toc__item post-toc__item--level-${level}`;
      const link = document.createElement('a');
      link.href = `#${targetId}`;
      link.textContent = heading.textContent.trim();
      link.dataset.tocLink = targetId;
      li.appendChild(link);
      fragment.appendChild(li);
    });
    list.innerHTML = '';
    list.appendChild(fragment);
  }

  if (hasToc) {
    toggle.removeAttribute('hidden');
  }

  // Keep the current section and reading controls in sync.
  const allLinks = list ? Array.from(list.querySelectorAll('a[data-toc-link]')) : [];
  const narrowTocViewport = window.matchMedia('(width <= 720px)');
  let lastToggleScrollY = Math.max(window.scrollY, 0);

  const syncTocToggleVisibility = () => {
    if (!toggle) return;

    const currentY = Math.max(0, Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight));
    const movedDown = currentY > lastToggleScrollY + 4;
    const movedUp = currentY < lastToggleScrollY - 4;
    const drawerOpen = drawer?.hasAttribute('data-toc-open');

    if (!narrowTocViewport.matches || currentY <= 120 || movedUp || toggle.matches(':focus-visible')) {
      toggle.classList.remove('is-reading-hidden');
    } else if (movedDown && !drawerOpen) {
      toggle.classList.add('is-reading-hidden');
    }

    if (movedDown || movedUp) lastToggleScrollY = currentY;
  };

  const setActiveLink = (id) => {
    allLinks.forEach((link) => {
      if (link.dataset.tocLink === id) {
        link.setAttribute('aria-current', 'true');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  };

  const getAnchorOffset = () => {
    const nav = document.querySelector('.pin-nav');
    const navHeight = nav ? nav.getBoundingClientRect().height : 80;
    return navHeight + 24;
  };

  const resolveActiveHeadingId = () => {
    if (!headings.length) return null;
    const threshold = window.scrollY + getAnchorOffset();
    let activeHeading = headings[0];
    headings.forEach((heading) => {
      if (heading.getBoundingClientRect().top + window.scrollY <= threshold) {
        activeHeading = heading;
      }
    });
    return activeHeading ? getHeadingTargetId(activeHeading) : null;
  };

  const syncActiveHeading = () => {
    const id = resolveActiveHeadingId();
    if (id) setActiveLink(id);
  };

  let frame = null;
  const queueSync = () => {
    if (frame !== null) return;
    frame = window.requestAnimationFrame(() => {
      frame = null;
      syncActiveHeading();
      syncTocToggleVisibility();
    });
  };

  window.addEventListener('scroll', queueSync, { passive: true });
  window.addEventListener('resize', queueSync);
  window.addEventListener('hashchange', queueSync);
  syncActiveHeading();
  syncTocToggleVisibility();

  // ───── Drawer open/close (universal) ─────
  if (!drawer || !toggle) return;

  let releaseFocus = () => {};
  const isOpen = () => drawer.hasAttribute('data-toc-open');

  const openDrawer = () => {
    if (isOpen()) return;
    drawer.removeAttribute('hidden');
    drawer.removeAttribute('inert');
    // Force reflow so the slide-in transition runs
    void drawer.offsetWidth;
    drawer.setAttribute('data-toc-open', '');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.classList.add('is-hidden');
    lockScroll(true);
    if (panel) {
      releaseFocus = trapFocus(panel, drawer);
    }
  };

  const closeDrawer = ({ restoreFocus = true } = {}) => {
    if (!isOpen()) return;
    drawer.removeAttribute('data-toc-open');
    drawer.setAttribute('inert', '');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.classList.remove('is-hidden');
    toggle.classList.remove('is-reading-hidden');
    lockScroll(false);
    releaseFocus();
    releaseFocus = () => {};
    if (restoreFocus) {
      toggle.focus({ preventScroll: true });
    }
    setTimeout(() => {
      if (!isOpen()) {
        drawer.setAttribute('hidden', '');
      }
    }, 320);
  };

  const scrollToHeading = (target) => {
    if (!target) return;

    const top = Math.max(target.getBoundingClientRect().top + window.scrollY - getAnchorOffset(), 0);
    document.dispatchEvent(new window.CustomEvent('ultrathink:anchor-scroll'));
    const previousScrollBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo({ top, behavior: 'auto' });
    document.documentElement.style.scrollBehavior = previousScrollBehavior;
    if (target.id) {
      window.history.pushState(null, '', `#${target.id}`);
    }
    if (!target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
    }
    target.focus({ preventScroll: true });
  };

  toggle.addEventListener('click', () => {
    if (isOpen()) {
      closeDrawer();
    } else {
      openDrawer();
    }
  });

  if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
  if (overlay) overlay.addEventListener('click', closeDrawer);

  if (list) {
    list.addEventListener('click', (event) => {
      const link = event.target.closest('a[data-toc-link]');
      if (!link) return;
      event.preventDefault();
      const target = document.getElementById(link.dataset.tocLink);
      closeDrawer({ restoreFocus: false });
      window.setTimeout(() => scrollToHeading(target), 80);
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) {
      closeDrawer();
    }
  });
};

