import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const css = readFileSync('css/site.css', 'utf8');

const channels = (hex) => {
  const long = hex.length === 4 ? hex.replace(/\w/g, '$&$&') : hex;
  return [1, 3, 5].map((i) => {
    const v = parseInt(long.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
};
const contrast = (a, b) => {
  const [dark, bright] = [a, b].map(channels).map(([r, g, u]) => 0.2126 * r + 0.7152 * g + 0.0722 * u).sort((p, q) => p - q);
  return (bright + 0.05) / (dark + 0.05);
};
// Hue in OKLCH, where equal angles look about equally different.
const hue = (hex) => {
  const [r, g, u] = channels(hex);
  const l = Math.cbrt(0.41222 * r + 0.53633 * g + 0.05145 * u);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * u);
  const s = Math.cbrt(0.0883 * r + 0.28172 * g + 0.62998 * u);
  return (Math.atan2(0.0259 * l + 0.78277 * m - 0.80868 * s, 1.978 * l - 2.42859 * m + 0.45059 * s) * 180) / Math.PI;
};

// The page itself, in light and in dark.
const [paper, night] = [...css.matchAll(/--paper: (#\w+);\s+--ink: (#\w+);\s+--mute: (#\w+)/g)].map(([, page, ink, mute]) => ({ page, ink, mute }));
[paper, night].forEach(({ page, ink, mute }) => {
  assert.ok(contrast(ink, page) >= 12, 'the words are hard to read on the page');
  assert.ok(contrast(mute, page) >= 4.5, 'the grey words are hard to read on the page');
});

// A drawing's colours, by name; its dark tint is in a second block.
const colours = (name) => {
  const blocks = [...css.matchAll(new RegExp(`\\.${name} \\{([^}]*)\\}`, 'g'))].map(([, body]) => Object.fromEntries([...body.matchAll(/--(\w+): (#\w+)/g)].map(([, key, value]) => [key, value])));
  return { ...blocks[0], dark: blocks[1]?.tint };
};
const posts = ['_posts', '_tutorials'].flatMap((folder) => readdirSync(folder).filter((file) => file.endsWith('.md')).map((file) => readFileSync(`${folder}/${file}`, 'utf8').match(/^drawing: (\w+)/m)[1]));

[...posts, 'compass'].forEach((name) => {
  const { ground, on, dot, tint, dark } = colours(name);
  assert.ok(contrast(on, ground) >= 4.5, `${name}: the words are hard to read on the ground`);
  assert.ok(contrast(dot, ground) >= 2.5, `${name}: the marks are lost on the ground`);
  assert.ok(contrast(tint, paper.page) >= 4.5, `${name}: --tint is hard to see on the paper`);
  assert.ok(contrast(dark, night.page) >= 4.5, `${name}: the dark --tint is hard to see on black`);
});

// Stones on the home page are told apart by colour.
posts.forEach((a, i) => posts.slice(i + 1).forEach((b) => {
  const apart = Math.abs(((hue(colours(a).ground) - hue(colours(b).ground) + 540) % 360) - 180);
  assert.ok(apart >= 30, `${a} and ${b} are too close in colour (${Math.round(apart)} degrees)`);
}));

console.log('colour: all passed');
