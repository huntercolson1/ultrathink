// The network on the cover. Give it a place in the picture and it says whether
// there is ink there: two numbers in, one logit out, and three layers of sines
// between them. header-train.js teaches it, and header-wide.js and header-tall.js
// are what it was at every stage of learning.

export const SIZES = [2, 40, 40, 40, 1];
// How fine the detail is that a layer starts out able to draw.
export const PITCH = 10;

// The two pictures there are to learn, in units of their own: one for a window
// and one for a phone. unit is how many of them the network is told are one.
export const PICTURES = {
  wide: { width: 1300, height: 460, unit: 250 },
  tall: { width: 1160, height: 700, unit: 330 }
};

// Where each layer's weights and biases sit in the one long list of numbers.
export const SHAPES = [];
let end = 0;
for (let i = 1; i < SIZES.length; i += 1) {
  const from = SIZES[i - 1];
  const to = SIZES[i];
  SHAPES.push({ from, to, weight: end, bias: end + from * to });
  end += from * to + to;
}
export const COUNT = end;

// Each stage is kept as how far every number has moved since the one before, in
// whole grains, one letter to a number: 0, -1, 1, -2, 2 and so on, from the
// letter 40 up. The few long moves of the first stage run past the plain letters.
export const GRAIN = 1 / 512;
// A backslash cannot be written plainly inside a string, nor can the controls.
const letter = (n) => {
  const code = n < 52 ? n + 40 : n + 41;
  return String.fromCharCode(code < 127 ? code : code + 34);
};
const place = (code) => {
  const n = code < 161 ? code : code - 34;
  return n < 92 ? n - 40 : n - 41;
};
export const pack = (stages) => {
  const total = new Int32Array(COUNT);
  return stages.map((numbers) => Array.from(numbers, (value, i) => {
    const move = Math.round(value / GRAIN) - total[i];
    total[i] += move;
    return letter(move < 0 ? -2 * move - 1 : 2 * move);
  }).join(''));
};
export const unpack = (past) => {
  const total = new Int32Array(COUNT);
  return past.map((stage) => {
    for (let i = 0; i < COUNT; i += 1) {
      const n = place(stage.charCodeAt(i));
      total[i] += n & 1 ? -(n + 1) / 2 : n / 2;
    }
    return Float32Array.from(total, (grains) => grains * GRAIN);
  });
};
