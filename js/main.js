import { initPostEnhancements } from './post.js?v=quality-20260905b';
import { initBlogTags } from './blog-tags.js?v=quality-20260905b';
import { initHeroScramble } from './hero-scramble.js?v=quality-20260905b';
import { initHomeLab } from './home-lab.js?v=quality-20260905b';
import {
  initNav,
  initScrollHeader,
  initScrollBehavior,
  initThemeToggle
} from './ui.js?v=quality-20260905b';

const initExternalLinksInMain = () => {
  const main = document.querySelector('main');
  if (!main) return;

  const links = main.querySelectorAll('a[href]');
  links.forEach((link) => {
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#')) return;

    let parsed;
    try {
      parsed = new window.URL(href, window.location.href);
    } catch {
      return;
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) return;
    if (parsed.origin === window.location.origin) return;

    if (link.getAttribute('target') !== '_blank') {
      link.setAttribute('target', '_blank');
    }

    const relValues = new Set(
      (link.getAttribute('rel') || '')
        .split(/\s+/)
        .filter(Boolean)
        .map((value) => value.toLowerCase())
    );
    relValues.add('noopener');
    relValues.add('noreferrer');
    link.setAttribute('rel', Array.from(relValues).join(' '));
  });
};

const boot = () => {
  try {
    const header = document.querySelector('.pin-nav');
    if (header) {
      initNav(header);
      initScrollHeader(header);
    }
    initScrollBehavior();
    initBlogTags();
    initPostEnhancements();
    initExternalLinksInMain();
    initHeroScramble();
    initHomeLab();

    // Initialize theme toggle button
    const themeToggle = document.querySelector('[data-theme-toggle]');
    if (themeToggle) {
      initThemeToggle(themeToggle);
    }
  } catch (error) {
    console.error('Main.js: Error in boot', error);
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
