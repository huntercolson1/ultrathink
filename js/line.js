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
// the end or through the line, does not count as reading what it skipped.
export const makeReader = () => {
  const seen = new Set();
  let last = 0;
  return (y, sections, end) => {
    const at = y >= end ? sections.length : Math.max(sections.filter(({ top }) => top <= y).length - 1, 0);
    const near = Math.abs(at - last) <= 2 ? last : at;
    for (let i = Math.min(at, near); i <= Math.max(at, near); i += 1) seen.add(i);
    last = at;
    return seen.size === sections.length + 1;
  };
};

export const followLine = (line, prose, onFinish) => {
  const segments = [...line.querySelectorAll('[data-words]')];
  const read = makeReader();
  let queued = false;
  let finished = false;

  const update = () => {
    queued = false;
    const box = prose.getBoundingClientRect();
    const sections = segments.map(({ dataset }, i) => ({
      top: i === 0 ? box.top : document.getElementById(dataset.id).getBoundingClientRect().top,
      words: Number(dataset.words)
    }));
    // The reading point slides from the top of the window to the bottom, so
    // the line is empty at the start of the page and full at the end.
    const range = document.documentElement.scrollHeight - window.innerHeight;
    const y = window.innerHeight * Math.min(window.scrollY / Math.max(range, 1), 1);
    line.style.setProperty('--read', wordsAbove(y, sections, box.bottom));
    if (!finished && read(y, sections, box.bottom)) {
      finished = true;
      onFinish();
    }
  };

  window.addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(update);
  }, { passive: true });
};
