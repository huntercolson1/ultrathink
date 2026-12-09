import { initBlogTags } from './blog-tags.js';
import { initDots } from './dots.js';

const initExternalLinksInMain = () => {
  const main = document.querySelector('main');
  if (!main) return;
  main.querySelectorAll('a[href]').forEach((link) => {
    let parsed;
    try {
      parsed = new window.URL(link.getAttribute('href'), window.location.href);
    } catch {
      return;
    }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin === window.location.origin) return;
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
  });
};

const boot = () => {
  try {
    initDots();
    initBlogTags();
    initExternalLinksInMain();
  } catch (error) {
    console.error('main.js: boot failed', error);
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
