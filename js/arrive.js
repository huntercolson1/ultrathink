// The first frame of the home page waits for this file when it is reached from
// another page of the site, so that the stones are in place to be closed into.
// main.js starts the river as usual, and puts them in the same places.

import './close.js';
import { measure, seat } from './dots.js?v=5';
import { placeStones } from './river.js?v=6';

const arrive = () => {
  const host = document.querySelector('[data-drawing="river"]');
  if (!host) return;
  const elements = [...host.querySelectorAll('[data-disc]')];
  const discs = elements.map(() => ({}));
  placeStones(discs, measure(host));
  elements.forEach((element, i) => seat(element, discs[i]));
};

if (document.readyState === 'loading') document.addEventListener('readystatechange', arrive, { once: true });
else arrive();
