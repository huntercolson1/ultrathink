// The line on a post is measured in words. CSS draws the fill from one number,
// --read, so all this does is work that number out.

// sections: [{ top, words }] in page order. end: bottom of the last section.
// Returns how many words lie above y.
export const wordsAbove = (y, sections, end) => {
  let words = 0;
  sections.forEach((section, i) => {
    const bottom = i + 1 < sections.length ? sections[i + 1].top : end;
    const share = (y - section.top) / Math.max(bottom - section.top, 1);
    words += section.words * Math.min(Math.max(share, 0), 1);
  });
  return Math.round(words);
};

// Notes each section as it passes the reading point, and says when all of them
// have, the end included. A flick may skip a short section or two. A jump, to
// the end or through the line, does not count as reading what it skipped, even
// though the page glides past it: while gliding, only the place is kept.
export const makeReader = () => {
  const seen = new Set();
  let last = 0;
  return (y, sections, end, gliding = false) => {
    const at = y >= end ? sections.length : Math.max(sections.filter(({ top }) => top <= y).length - 1, 0);
    if (gliding) {
      last = at;
      return false;
    }
    const near = Math.abs(at - last) <= 2 ? last : at;
    for (let i = Math.min(at, near); i <= Math.max(at, near); i += 1) seen.add(i);
    last = at;
    return seen.size === sections.length + 1;
  };
};

export const followLine = (line, prose, onFinish) => {
  const sections = [...line.querySelectorAll('[data-words]')].map(({ dataset }, i) => ({
    element: i === 0 ? prose : document.getElementById(dataset.id),
    words: Number(dataset.words),
    top: 0
  }));
  let end = 0;
  let range = 1;
  let lastWords = -1;
  const read = makeReader();
  let queued = false;
  let finished = false;
  let gliding = false;
  let landing = 0;

  const update = () => {
    queued = false;
    // The reading point slides from the top of the window to the bottom, so
    // the line is empty at the start of the page and full at the end.
    const y = window.scrollY + window.innerHeight * Math.min(window.scrollY / range, 1);
    const words = wordsAbove(y, sections, end);
    if (words !== lastWords) line.style.setProperty('--read', words);
    lastWords = words;
    if (!finished && read(y, sections, end, gliding)) {
      finished = true;
      onFinish();
    }
  };

  // Measure in document coordinates. Scroll frames need no heading lookups
  // or layout reads. Re-measure when the poster, text or equations reflow.
  const measure = () => {
    const scroll = window.scrollY;
    for (const section of sections) section.top = section.element.getBoundingClientRect().top + scroll;
    end = prose.getBoundingClientRect().bottom + scroll;
    range = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    update();
  };
  const sizes = new window.ResizeObserver(measure);
  sizes.observe(prose);
  sizes.observe(document.body);
  window.addEventListener('resize', measure);
  measure();

  // A link to a place on this page glides there, and has landed once the page
  // has been still for a moment.
  const land = () => {
    window.clearTimeout(landing);
    landing = window.setTimeout(() => {
      gliding = false;
      update();
    }, 150);
  };
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href*="#"]');
    if (!link || link.pathname !== window.location.pathname) return;
    gliding = true;
    land();
  });

  window.addEventListener('scroll', () => {
    if (gliding) land();
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(update);
  }, { passive: true });
};
