# huntercolson.dev

This repository contains the source for [huntercolson.dev](https://huntercolson.dev), Hunter Colson's personal website.

The site is a static Jekyll project. There is no application backend or database; Jekyll turns the Markdown, layouts, data files, CSS, JavaScript, and assets in this repository into the public site.

## What Is Here

- Essays, posts, and tutorials written in Markdown.
- Jekyll layouts and includes that define the site structure.
- Small browser scripts for the reading line and the dot drawings.
- Site styles, icons, and downloads.
- Lightweight validation scripts for checking posts and front-end code.

## Repository Map

```text
_config.yml        Jekyll configuration, collections, and build excludes
_data/             Bio and contact links
_includes/         Shared Jekyll partials
_layouts/          Page and post layouts
_posts/            Published blog posts
_tutorials/        Published tutorials
assets/            Downloads and icons
css/               Site stylesheets
js/                Browser modules for the reading line and the dot drawings
pages/             Redirects from old addresses
tests/             JavaScript unit checks
tools/             Validation helpers
```

## Local Inspection

To run the site locally:

```bash
npm install
bundle config set --local path vendor/bundle
bundle install
bundle exec jekyll serve --host 127.0.0.1 --port 4000
```

Then open `http://127.0.0.1:4000`.

Local dependency folders such as `vendor/bundle`, `.bundle`, and generated build output are ignored by git.

## Checks

Useful checks for the source:

```bash
npm run prepublish:posts
npm test
bundle exec jekyll build
```

## Front-end responsibilities

The site is a home page plus the posts it lists. `/blog/`, `/tutorials/` and
`/about/` redirect home. Type is the system font at one size; colour belongs to
the drawings.

## The idea

1. A drawing is an argument: the page's subject in a form you can touch. If it
   could sit on another page, it is the wrong drawing.
2. Empty space (*ma*) comes first. It is where the reading happens.
3. Nothing performs. Left alone, each thing does what it does in the world: the
   river drifts on, the water goes still, the sun stays where it landed, the
   needles settle. A hand hurries it or disturbs it, and then it goes back.
   Essays come to rest, so that there is stillness to read in.
4. Writing leads. An essay starts on the first screen, under its drawing.
5. A drawing has one ground, one mark and one light, and the light stays small,
   around a twentieth of the picture. Colours come from the subject.
6. Reading changes the picture, once. After the last line the drawing shows what
   the essay taught: the paper in the water is gone; the sun stays and the steps
   that led there do not.

| Page | What it is | Mark | Where the colours come from |
| --- | --- | --- | --- |
| Home (`river.js`) | Water passing stones. Each stone is an essay and bleeds its colour and mark into the river. On arrival it is a raked garden, until the first eddies cross it. Touch hurries it; it never stops, unless the reader has asked for less motion. | dots | Paper, ink, and whatever the essays bring |
| Hallucinations (`water.js`) | The reflection, upside down, of a paper that is not there. Splash it and a different paper appears; splash it again and it is the moon. | strokes | `#0000ee`, the web's blue for a link nobody has opened |
| Logistic regression (`descent.js`) | A sun walking downhill by gradient descent, every step still showing. The hill is the workbook's own error curve, from its 150 samples. | cells | The workbook's yellow (current values) and red (next values), at full strength |
| 404 (`compass.js`) | Compass needles that would all point at the link home, and a magnet that misleads the ones near it. Drag it away and they recover. | needles | Safety orange, worn so that lost people can be found |

### The system

- Type: one size, 17px on a 26px line, in two weights (400, 600). Grey only for
  what can be skipped.
- Space: `--step` is one line, 26px. Vertical gaps are a half, 1, 2, 3 or 4 steps.
- Columns: a margin (`--edge`, 32px, or 24px on small screens), the words
  (`--words`, 396px) and the reading column (`--measure`, 584px), which moves to
  the middle of a window with room for it. A drawing's subject lines up with the
  reading column.
- Paper and ink: unbleached paper (`#faf6ec`) and a soft, warm black (`#1f1a15`).
  In the dark, black and the colour of lamplight (`#f6eddc`). They are where the
  site's warmth comes from, so the drawings can stay at full strength.
- Colour: each page has a ground, words, marks and a light. No page gets a fifth.
  `tests/colour.test.js` checks contrast, and that no two essays are close in hue.

Colours held for essays that earn them. They are not in the stylesheet until then:

| From | Ground | Words | Marks | Light | Tint (light, dark) |
| --- | --- | --- | --- | --- | --- |
| The operating room: green, because eyes full of red see green | `#7adfb0` | `#00281b` | `#00764f` | `#ff4b3a` | `#00704b`, `#5fcf9f` |
| Iodine, and the blue-black it turns when it finds starch | `#f5a300` | `#2e1200` | `#9c4200` | `#1b1464` | `#955400`, `#f5a300` |
| Copper sulfate, and the copper that comes out of it | `#5fc9f2` | `#00243d` | `#0067b0` | `#d95f26` | `#0067a8`, `#5fc9f2` |

### Patterns

- The site is the water and an essay is a stone. The stone is the same one
  everywhere: in the river, beside the title, opening to fill the window, and in
  the browser tab. The site's own icon is a stone made of particles, in black and
  white (white on dark tabs), because colour belongs to essays.
- An essay's icon is two discs: its ground, and its light where it sits in the
  drawing. Nothing else survives at 16 pixels.
- The object is the control. Drag what looks like a thing, press or stroke what
  looks like a surface. No buttons, no instructions, and nothing needed to read
  is behind them.
- Pointing at a title stirs its stone, and pointing at a stone marks its title.
  Keyboard focus does the same as pointing.
- Things have weight (`js/weight.js`), and size is mass. Big discs trail the
  hand, are harder to stop, and shove small ones aside. The sun falls. Weight is
  shown by movement, never by shadows.
- Texture comes from marks. No grain laid over things, no gradients, blur or shadows.
- Nothing imitates a hand. The one hand-drawn thing is the mark that signs each
  essay, an H and a C sharing a stroke. The movement is Hunter's, kept in
  `tools/mark.json`, with the tremor smoothed; only the grain is computed. It
  appears nowhere else. A sketch in an essay would have to be a real one too.
- The frame never varies: type, spacing, columns, where the title sits. The
  drawing always does: subject, colours, mark and physics.
- One drawing to a page, then writing.

There is no wordmark. The name in plain type and the drawings do that work.

`js/dots.js` runs a drawing: marks (WebGL), dragging, resizing, stopping.
`js/open.js` opens an essay: its colour grows from its stone, or from the dot
beside its title, then draws back to the essay's drawing. `js/close.js` closes
the drawing into its stone again on the way home, and `js/arrive.js` makes sure
the stones are there in time. The movement between pages is in `css/site.css`,
under "stone".

### Adding a post

`npm test` fails until a new post has all of these:

- `drawing: name` in its front matter, used by no other page, with
  `js/name.js` (returns `marks`, `layout`, `begin`, `touch`, `step` and, for
  what reading it changes, `finish`), listed
  in `js/main.js`
- its colours and mark in `css/site.css`, under a class of the same name
- `picture:`, a sentence describing the drawing for people who cannot see it
- `assets/icons/name.svg`, the tab icon: its ground and its light, as two discs
- `assets/share/post-name.png`, the picture shown when the post is shared. With
  the site running, `npm run share` makes these from the drawings.

- `_includes/line.html` and `js/line.js` make the line at the top of a post: one
  segment per section, sized by word count, filled by scroll position.

MathJax loads only on pages that contain equations.

Run the complete validation before publishing:

```bash
sh tools/validate.sh
```

This runs lint and regression tests, builds Jekyll, validates the generated HTML,
and checks local links, fragment targets, fonts, and module imports. It requires
Node, the Ruby dependencies above, and Python 3. `npm run lint:html` and
`npm run check:site` require a fresh build. `npm run build` only builds locally;
it does not publish. GitHub Pages publishes the root of `main`.

For UI changes, also check both themes at phone and desktop widths, scrolling
after clicking the theme button, keyboard focus, Escape/overlay drawer dismissal,
contents jumps, tag filters with Back/Forward, and reduced-motion rendering.
