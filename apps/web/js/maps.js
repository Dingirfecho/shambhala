// The two maps. +x is east, +z is south, one unit is one tile.
import { World } from './world.js';
import { rng } from './textures.js';

const TAU = Math.PI * 2;
const hash = (x, z, s = 0) => {
  const v = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

// Height of a ring of mountains at a point: one long ridge broken into separate peaks.
function range(x, z, r0, r1, height, peaks, seed) {
  const r = Math.hypot(x, z), t = (r - r0) / (r1 - r0);
  if (t <= 0 || t >= 1) return 0;
  const a = Math.atan2(z, x);
  const crest = Math.pow(Math.sin(Math.PI * t), 0.9);
  const p = 0.42 + 0.58 * Math.abs(Math.sin(a * peaks * 0.5 + Math.sin(a * 3 + seed) * 0.8));
  return height * crest * p * (0.82 + hash(x, z, seed) * 0.36);
}

function mountain(world, x, z, base, fn, place, terrain = 'snow') {
  const c = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([a, b]) => base + fn(x + a, z + b));
  const avg = (c[0] + c[1] + c[2] + c[3]) / 4 - base;
  const top = avg > 1.5 ? 'snow' : avg > 0.7 ? 'snowRock' : 'rock';
  world.setTile(x, z, { h: base, c, top, side: 'snowRock', ring: true, place, terrain: avg > 0.7 ? terrain : 'rock' });
}

function tree(w, x, y, z, kind, s = 1) {
  const spin = hash(x, z) * 6;
  if (kind === 'pine') {
    w.box(x, y, z, 0.1 * s, 0.3 * s, 0.1 * s, 'wood');
    for (const [r, h, t] of [[0.36, 0.18, 0.55], [0.28, 0.48, 0.5], [0.18, 0.78, 0.5]]) {
      w.lathe(x, y, z, [[r * 0.72 * s, h * s], [0.02, (h + t) * s]], 'pine', 6, spin);
      for (let i = 0; i < 3; i++) w.card('pineCard', x, y + (h - 0.1) * s, z, r * 2.5 * s, t * 1.25 * s, spin + (i * Math.PI) / 3, 0, 0.98);
    }
    return;
  }
  w.lathe(x, y, z, [[0.1 * s, 0], [0.055 * s, 0.25 * s], [0.06 * s, 0.62 * s]], 'wood', 5, spin);
  w.lathe(x, y, z, [[0.1 * s, 0.5 * s], [0.31 * s, 0.68 * s], [0.34 * s, 0.9 * s], [0.18 * s, 1.14 * s], [0, 1.2 * s]], kind, 7, spin);
  const card = kind === 'jewelLeaf' ? 'jewelCard' : `${kind}Card`;
  for (let i = 0; i < 7; i++) {
    const a = spin + i * 0.9, r = i < 6 ? 0.19 * s : 0;
    w.card(card, x + Math.cos(a) * r, y + (0.42 + (i % 3) * 0.13) * s, z + Math.sin(a) * r, 0.82 * s, 0.74 * s, a + 1.2, 0.12 * ((i % 3) - 1), 0.92 + (i % 3) * 0.07);
  }
}

const tuft = (w, x, y, z, s = 1) => { for (const a of [0.4, 2.0]) w.card('tuft', x, y - 0.02, z, 0.34 * s, 0.24 * s, a + hash(x, z) * 3); };

function lantern(w, x, y, z, s = 1) {
  w.box(x, y, z, 0.24 * s, 0.1 * s, 0.24 * s, 'terrace');
  w.box(x, y + 0.1 * s, z, 0.09 * s, 0.42 * s, 0.09 * s, 'red');
  w.box(x, y + 0.52 * s, z, 0.2 * s, 0.2 * s, 0.2 * s, 'facadeGold', 'gold');
  w.roof(x, y + 0.72 * s, z, 0.2 * s, 0.2 * s, 'roofTeal', 0.2 * s, 0.06 * s);
}

// Prayer flags between two poles.
function flags(w, x0, z0, x1, z1, y, tall = 1.5) {
  for (const [x, z] of [[x0, z0], [x1, z1]]) { w.box(x, y, z, 0.07, tall, 0.07, 'wood'); w.lathe(x, y + tall, z, [[0.07, 0], [0, 0.14]], 'gold', 6); }
  const n = 4, dir = Math.atan2(z1 - z0, x1 - x0), len = Math.hypot(x1 - x0, z1 - z0) / n;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, sag = Math.sin(t * Math.PI) * 0.22;
    w.card('flags', x0 + (x1 - x0) * t, y + tall - 0.36 - sag, z0 + (z1 - z0) * t, len, 0.3, dir, 0.12);
  }
}

// Small landmarks the walker can stop at.
const THINGS = {
  wheel(w, x, y, z) {
    w.box(x, y, z, 0.8, 0.14, 0.8, 'terrace');
    for (const s of [-1, 1]) w.box(x + s * 0.34, y + 0.14, z, 0.08, 1.05, 0.08, 'red');
    w.lathe(x, y + 0.26, z, [[0.05, 0], [0.24, 0.05], [0.24, 0.62], [0.05, 0.68], [0.03, 0.9]], 'gold', 12);
    w.roof(x, y + 1.18, z, 0.8, 0.5, 'roofRed', 0.4, 0.12);
  },
  stupa(w, x, y, z) { stupa(w, x, y, z, 0.8); },
  spring(w, x, y, z) {
    w.lathe(x, y, z, [[0.5, 0], [0.52, 0.16], [0.42, 0.17], [0.4, 0.1]], 'terrace', 10);
    w.lathe(x, y, z, [[0.42, 0.11], [0, 0.12]], 'river', 10);
    w.lathe(x - 0.1, y, z - 0.42, [[0.3, 0], [0.26, 0.4], [0.12, 0.7], [0, 0.75]], 'rock', 6);
    w.box(x - 0.05, y + 0.42, z - 0.14, 0.1, 0.06, 0.22, 'emerald');
  },
  cave(w, x, y, z) {
    w.frustum(x, y, z - 0.1, 1.5, 1.2, 1, 0.8, 0.8, 'rock', null); w.frustum(x, y + 0.8, z - 0.1, 1, 0.8, 0.2, 0.2, 0.55, 'snowRock', null);
    w.box(x, y, z + 0.42, 0.5, 0.58, 0.16, 'black'); w.box(x, y + 0.58, z + 0.44, 0.7, 0.1, 0.2, 'wood');
  },
  bed(w, x, y, z) {
    w.box(x, y, z, 1.1, 0.12, 1.7, 'pearl'); w.box(x, y + 0.12, z, 0.72, 0.14, 1.45, 'red', 'coral'); w.box(x, y + 0.26, z - 0.56, 0.5, 0.09, 0.26, 'white');
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { w.box(x + a * 0.52, y + 0.12, z + b * 0.8, 0.07, b < 0 ? 1 : 0.55, 0.07, 'gold'); w.lathe(x + a * 0.52, y + (b < 0 ? 1.12 : 0.67), z + b * 0.8, [[0.07, 0], [0.08, 0.06], [0, 0.18]], 'turquoise', 8); }
    w.box(x, y + 0.35, z - 0.8, 1, 0.55, 0.05, 'lapis', 'gold');
  },
  nap(w, x, y, z) {
    w.box(x, y, z, 0.9, 0.16, 1.2, 'wood'); w.box(x, y + 0.16, z, 0.74, 0.1, 1.05, 'turquoise', 'yellow'); w.box(x, y + 0.26, z - 0.38, 0.5, 0.08, 0.22, 'white');
    for (const s of [-1, 1]) w.box(x + s * 0.44, y, z - 0.55, 0.07, 1.4, 0.07, 'wood');
    w.frustum(x, y + 1.36, z - 0.1, 1.1, 1.2, 0.9, 0.2, 0.3, 'roofBlue', 'roofBlue');
  },
  moon(w, x, y, z) {
    w.lathe(x, y, z, [[0.42, 0], [0.38, 0.12], [0.2, 0.18]], 'terrace', 8);
    for (let i = 0; i < 9; i++) { const a = 0.6 + (i / 8) * 4.2, r = 0.34, k = Math.sin((i / 8) * Math.PI); w.box(x + Math.cos(a) * r, y + 0.64 + Math.sin(a) * r, z, 0.09 + k * 0.1, 0.09 + k * 0.1, 0.1, 'silver'); }
  },
  flags(w, x, y, z) { w.lathe(x, y, z, [[0.4, 0], [0.32, 0.2], [0.14, 0.36], [0, 0.4]], 'rock', 7); flags(w, x - 1.1, z - 0.7, x + 1.1, z + 0.5, y, 1.5); },
  arch(w, x, y, z) {
    for (const s of [-1, 1]) { w.box(x + s * 0.7, y, z, 0.26, 1.7, 0.26, 'red'); w.box(x + s * 0.7, y, z, 0.36, 0.2, 0.36, 'terrace'); }
    w.box(x, y + 1.7, z, 1.9, 0.2, 0.34, 'gold'); w.roof(x, y + 1.9, z, 1.7, 0.4, 'roofTeal', 0.5, 0.2); wheel(w, x, y + 2.36, z, 0.55, false);
  },
  bell(w, x, y, z) {
    w.box(x, y, z, 1, 0.14, 1, 'terrace');
    for (const s of [-1, 1]) w.box(x + s * 0.4, y + 0.14, z, 0.1, 1.3, 0.1, 'red');
    w.box(x, y + 1.4, z, 1.1, 0.12, 0.16, 'red'); w.roof(x, y + 1.52, z, 1, 0.5, 'roofGold', 0.4, 0.14);
    w.lathe(x, y + 0.5, z, [[0.3, 0], [0.26, 0.1], [0.22, 0.55], [0.1, 0.74], [0, 0.78]], 'emerald', 12);
  },
  lamps(w, x, y, z) {
    w.box(x, y, z, 1, 0.5, 0.6, 'red', 'gold');
    for (let i = 0; i < 6; i++) { const a = x - 0.35 + (i % 3) * 0.35, b = z - 0.14 + Math.floor(i / 3) * 0.28; w.lathe(a, y + 0.5, b, [[0.07, 0], [0.03, 0.05], [0.09, 0.14]], 'gold', 7); }
  },
  statue(w, x, y, z) { stupa(w, x, y, z, 0.6); },
};

function house(w, x, y, z, s, roof, turn) {
  const a = turn ? [s, s * 0.72] : [s * 0.72, s];
  w.box(x, y, z, a[0], s * 0.55, a[1], 'white');
  w.box(x, y + s * 0.55, z, a[0] * 0.86, s * 0.42, a[1] * 0.86, 'white');
  w.box(x, y + s * 0.55, z, a[0] * 1.06, 0.03, a[1] * 1.06, 'wood');
  w.frustum(x, y + s * 0.97, z, a[0] * 1.12, a[1] * 1.12, a[0] * 0.3, a[1] * 0.3, s * 0.3, roof);
  // two little doors and windows, one per side facing out
  w.box(x, y, z, a[0] + 0.02, s * 0.26, s * 0.16, 'wood');
  w.box(x, y + s * 0.62, z, s * 0.2, s * 0.18, a[1] * 0.86 + 0.02, 'lapis');
}

// Dharma wheel facing the four directions, with the pair of deer.
function wheel(w, x, y, z, s, deer = true) {
  w.box(x, y, z, 0.5 * s, 0.1 * s, 0.5 * s, 'gold');
  for (const [a, b] of [[1, 0], [0, 1]]) {
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * TAU, u = Math.cos(t) * 0.34 * s, v = Math.sin(t) * 0.34 * s;
      w.box(x + u * a, y + 0.5 * s + v - 0.07 * s, z + u * b, (a ? 0.2 : 0.09) * s, 0.14 * s, (b ? 0.2 : 0.09) * s, 'gold');
    }
    w.box(x, y + 0.12 * s, z, (a ? 0.7 : 0.05) * s, 0.05 * s, (b ? 0.7 : 0.05) * s, 'gold');
  }
  w.box(x, y + 0.1 * s, z, 0.06 * s, 0.75 * s, 0.06 * s, 'gold');
  if (!deer) return;
  for (const d of [-1, 1]) {
    w.box(x + d * 0.75 * s, y, z, 0.34 * s, 0.24 * s, 0.2 * s, 'gold');
    w.box(x + d * 0.62 * s, y + 0.24 * s, z, 0.13 * s, 0.22 * s, 0.13 * s, 'gold');
  }
}

function spire(w, x, y, z, s, tex = 'gold') {
  w.lathe(x, y, z, [[0.16 * s, 0], [0.2 * s, 0.12 * s], [0.08 * s, 0.24 * s], [0.12 * s, 0.34 * s], [0.03 * s, 0.5 * s], [0, 0.95 * s]], tex, 6);
}

function stupa(w, x, y, z, s) {
  w.box(x, y, z, 1.2 * s, 0.2 * s, 1.2 * s, 'white');
  w.box(x, y + 0.2 * s, z, 0.95 * s, 0.18 * s, 0.95 * s, 'white');
  w.lathe(x, y + 0.38 * s, z, [[0.32 * s, 0], [0.44 * s, 0.4 * s], [0.34 * s, 0.6 * s], [0.12 * s, 0.68 * s]], 'white', 8);
  w.box(x, y + 1.02 * s, z, 0.24 * s, 0.16 * s, 0.24 * s, 'gold');
  spire(w, x, y + 1.18 * s, z, 0.9 * s);
}

// Three-dimensional Kalachakra mandala palace: stacked squares with four gates.
function mandala(w, x, y, z, s, place) {
  const tiers = [
    [8, 0.35, 'terrace', 'pearl'], [6.8, 0.75, 'black', 'yellow'], [5, 0.7, 'red', 'white'], [3.4, 0.65, 'yellow', 'emerald'], [2.1, 0.6, 'white', 'lapis'],
  ];
  // The four faces carry the four colours of the directions: east black, south red, west yellow, north white.
  const faces = [[1, 0, 'black'], [0, 1, 'red'], [-1, 0, 'yellow'], [0, -1, 'white']];
  let h = y;
  tiers.forEach(([size, tall, , top], i) => {
    const q = size * s, th = tall * s;
    w.box(x, h, z, q, th, q, i ? 'gold' : 'terrace', top);
    if (i) {
      for (const [dx, dz, col] of faces) {
        w.box(x + dx * (q / 2), h + th * 0.12, z + dz * (q / 2), dx ? 0.06 : q * 0.94, th * 0.7, dz ? 0.06 : q * 0.94, col);
        // gate
        const gx = x + dx * (q / 2 + 0.14 * s), gz = z + dz * (q / 2 + 0.14 * s);
        w.box(gx, h, gz, dx ? 0.34 * s : 0.95 * s, th * 1.1, dz ? 0.34 * s : 0.95 * s, 'gold');
        w.box(gx + dx * 0.05, h, gz + dz * 0.05, dx ? 0.34 * s : 0.45 * s, th * 0.72, dz ? 0.34 * s : 0.45 * s, col === 'white' ? 'lapis' : 'white');
        if (i < 3) w.box(gx, h + th * 1.1, gz, dx ? 0.26 * s : 1.15 * s, 0.09 * s, dz ? 0.26 * s : 1.15 * s, 'coral');
      }
    }
    h += th;
  });
  w.roof(x, h, z, 1.3 * s, 1.3 * s, 'roofGold', 0.9 * s, 0.2 * s);
  spire(w, x, h + 0.75 * s, z, 0.9 * s);
  w.solid(place, x, y, z, 7 * s, h - y + 1, 7 * s);
}

// People met on the way. Skins, clothes and hair are indexes into people.js.
const who = (robe, color, trim, hair, hairColor, skin, more = {}) => ({ robe, color, trim, hair, hairColor, skin, mala: false, ...more });

// id, petal (0 is east, then clockwise: 2 south, 4 west, 6 north), distance from the centre, sideways, details
export const KINGDOM_SPOTS = [
  ['guardian', 2, 20.4, 1.2, { onPath: true, who: who('chuba', 7, 3, 'topknot', 0, 3, { armor: true, spear: true, beard: 'short' }) }],
  ['flute', 2, 17.6, 1.2, { onPath: true, who: who('tunic', 4, 3, 'curly', 2, 2, { holds: 'lute' }), act: 'music' }],
  ['shepherd', 2, 14, -2, { who: who('tunic', 5, 1, 'short', 1, 3, { hat: 'felt', holds: 'staff' }) }],
  ['villages', 2, 11.8, 1.6, { place: true, who: who('dress', 6, 0, 'braids', 0, 2, { lady: true, holds: 'basket' }) }],
  ['innerRing', 2, 8, 1.2, { place: true, onPath: true, who: who('chuba', 9, 1, 'bob', 6, 1, { holds: 'staff', beard: 'long' }) }],
  ['bridge', 1.62, 13.8, 0, { onPath: true, who: who('dress', 8, 3, 'bun', 4, 1, { lady: true }) }],
  ['weaver', 1, 14, 2, { who: who('dress', 1, 3, 'bun', 6, 2, { lady: true }) }],
  ['principalities', 1, 11.8, 0, { place: true, onPath: true, who: who('chuba', 3, 2, 'topknot', 0, 1, { hat: 'crown', beard: 'short' }) }],
  ['wheel', 0, 11.6, -1.6, { thing: 'wheel', act: 'wheel' }],
  ['breath', 0, 16, 1, { thing: 'spring', act: 'breathe' }],
  ['motive', 7, 14, 1, { thing: 'stupa', act: 'bell' }],
  ['petals', 7, 11.6, -1, { place: true, who: who('monk', 2, 3, 'shaved', 0, 2) }],
  ['flags', 6, 14, -2, { thing: 'flags' }],
  ['snowRing', 6, 17.4, 0, { place: true, onPath: true, who: who('chuba', 0, 6, 'long', 7, 0, { hat: 'hood', lady: true }) }],
  ['cave', 5, 14.2, 2, { thing: 'cave' }],
  ['yogini', 5, 14.2, -2, { who: who('yogi', 0, 1, 'long', 0, 3, { lady: true }), pose: 'sit' }],
  ['moon', 4, 15, -2, { thing: 'moon' }],
  ['rivers', 4, 11.6, -1.6, { place: true, who: who('tunic', 6, 0, 'short', 3, 1, { holds: 'staff' }) }],
  ['nap', 3, 14, 1.6, { thing: 'nap', act: 'night' }],
  ['kalapa', 2, 3.6, 0, { place: true, thing: null, enter: 'kalapa', onPath: true }],
];

export const KALAPA_SPOTS = [
  ['walls', 2, 14, { place: true, who: who('chuba', 1, 3, 'short', 0, 2, { hat: 'helmet', armor: true, spear: true }) }],
  ['malaMaker', 2, 11, { who: who('chuba', 5, 3, 'shaved', 6, 3, { beard: 'long', mala: true, beads: 1 }), gift: 'mala' }],
  ['crystalKeeper', -2, 11, { who: who('dress', 0, 7, 'long', 7, 1, { lady: true, mala: true, stone: 0 }), gift: 'crystal' }],
  ['maskMaker', 11, 2, { who: who('dress', 7, 8, 'bun', 1, 2, { lady: true }), gift: 'mask' }],
  ['king', -2, 8, { place: true, mark: [0, 4.3, 7.5] }],
  ['minister', -3, 6, { who: who('chuba', 2, 3, 'topknot', 6, 1, { beard: 'long', holds: 'book' }) }],
  ['palace', 0, 5, { place: true }],
  ['pavilions', -3, 9, { place: true, who: who('dress', 8, 4, 'bob', 0, 1, { lady: true, hat: 'flowers' }) }],
  ['dancer', 6, 2, { who: who('dress', 5, 3, 'topknot', 0, 2, { lady: true, hat: 'crown' }), pose: 'dance', act: 'dance' }],
  ['child', 9, 2, { who: who('tunic', 3, 1, 'curly', 1, 3), scale: 0.72 }],
  ['scribe', -11, 2, { who: who('chuba', 6, 0, 'bun', 0, 2, { holds: 'book', lady: true }), act: 'journal' }],
  ['stargazer', -6, -2, { who: who('chuba', 9, 3, 'long', 6, 0, { beard: 'long', hat: 'felt' }), act: 'daynight' }],
  ['musician', -2, -11, { who: who('chuba', 4, 3, 'short', 0, 4, { holds: 'lute' }), act: 'music' }],
  ['tailor', 2, -11, { who: who('dress', 3, 6, 'braids', 3, 1, { lady: true }), act: 'look' }],
  ['bell', 3, -9, { thing: 'bell', act: 'bell' }],
  ['lamps', -3, -9, { thing: 'lamps', act: 'lamps' }],
  ['treasures', 9, -9, { place: true, mark: [10, 5.4, -10] }],
  ['vase', 11, -9, {}],
  ['nearLake', 14, 2, { place: true, who: who('tunic', 6, 3, 'short', 0, 3, { hat: 'felt', holds: 'staff' }), act: 'ferry', to: [-14, 1] }],
  ['lotusLake', -14, 2, { place: true, who: who('tunic', 5, 0, 'braids', 0, 2, { lady: true, holds: 'staff' }), act: 'ferry', to: [14, 1] }],
  ['elephant', -4, 13, { who: who('tunic', 0, 1, 'short', 0, 4, { holds: 'staff' }) }],
  ['grove', 3, 15, { place: true, who: who('monk', 2, 3, 'shaved', 6, 3, { beard: 'short' }) }],
  ['mandala', 0, 16, { place: true, act: 'sit', mark: [0, 6.4, 20] }],
  ['laterMandalas', -9, 20, { mark: [-9, 3, 18] }],
  ['dream', 0, 25, { thing: 'bed', act: 'practice', big: true }],
  ['peaks', 1, -14, { place: true, who: who('yogi', 0, 1, 'topknot', 0, 3, { beard: 'long' }) }],
  ['bhadrapala', -9, -17, { up: 2.2 }], ['manjushri', -5, -19, { up: 2.2 }], ['tara', 0, -18, { up: 2.2 }], ['vajrapani', 5, -19, { up: 2.2 }], ['maitreya', 9, -17, { up: 2.2 }],
  ['stupa', 16, -12, { act: 'sit', mark: [16, 3.6, -13] }],
  ['leave', -19, 12, { thing: 'arch', enter: 'kingdom' }],
];

export const PASS_SPOTS = [
  ['cairn', 2, 9, { thing: 'flags' }],
  ['threshold', 0, -17, { thing: 'arch', enter: 'kingdom' }],
];

// --------------------------------------------------------------------------
// The pass: a road that climbs between two walls of snow, and the arch where Shambhala begins.
export function pass() {
  const w = new World(), SWAY = 2.6, BEND = 0.24, LONG = 24;
  w.along = [SWAY, BEND];
  const mid = (z) => SWAY * Math.sin(z * BEND), slope = (z) => 1 + (LONG - z) / 32, rise = (z) => 1 + Math.round((LONG - z) / 8) * 0.25;
  for (let z = -LONG; z <= LONG; z++) for (let x = -12; x <= 12; x++) {
    const off = x - mid(z), d = Math.abs(off), edge = 9.6 + hash(x, z, 5) * 0.8 - Math.max(0, Math.abs(z) - 18) * 0.7;
    if (d > edge) continue;
    const h = rise(z);
    if (d < 1.5) w.setTile(x, z, { h, top: 'path', side: 'rock', place: 'threshold', terrain: 'path' });
    else if (d < 2.6) w.setTile(x, z, { h, top: hash(x, z) > 0.45 ? 'snowRock' : 'snow', side: 'snowRock', place: null, terrain: 'meadow' });
    else {
      // two ridges, higher on the way up and broken into peaks
      const top = (a, b) => {
        const q = a - mid(b), t = (Math.abs(q) - 2.1) / 7.6;
        const base = slope(b) - h;
        if (t <= 0 || t >= 1) return base;
        const peak = 0.5 + 0.5 * Math.abs(Math.sin(b * 0.36 + (q > 0 ? 1.3 : 0)));
        return base + 6.6 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9) * peak * (0.8 + hash(a, b, 6) * 0.38);
      };
      mountain(w, x, z, h, top, null);
    }
  }
  const spots = PASS_SPOTS.map(([id, x, z, more]) => {
    const at = [Math.round(mid(z)) + x, z];
    w.tile(...at).spot = id;
    return { id, at, ...more };
  });
  for (let z = -LONG + 1; z < LONG; z++) for (const s of [-1, 1]) {
    const x = Math.round(mid(z) + s * 2.1), t = w.tile(x, z), v = hash(x, z, 4);
    if (!t || t.c || t.spot || t.terrain !== 'meadow' || spots.some((q) => Math.hypot(q.at[0] - x, q.at[1] - z) < 2.2)) continue;
    if (v > 0.62) { t.block = true; tree(w, x, t.h, z, 'pine', 0.9 + hash(x, z, 2) * 0.6); }
    else if (v > 0.5) { t.block = true; w.lathe(x, t.h, z, [[0.4, 0], [0.34, 0.24], [0.16, 0.42], [0, 0.46]], 'snowRock', 6, v * 9); }
  }
  for (const z of [-3, -11]) { const x = mid(z), y = rise(z); flags(w, x - 2.4, z, x + 2.4, z, y, 2.5); }
  for (const s of [-1, 1]) lantern(w, Math.round(mid(-16)) + s * 1.35, rise(-16), -16);
  for (const s of spots) THINGS[s.thing](w, s.at[0], w.tile(...s.at).h, s.at[1]);
  w.finish();
  return { world: w, radius: LONG + 1, lift: 1, scale: 1, start: [Math.round(mid(21)), 21], startFacing: Math.PI, spots, actors: [], meet: [Math.round(mid(3)), 3], crest: [Math.round(mid(-15)), -15] };
}

// --------------------------------------------------------------------------
// The kingdom: an eight-petalled lotus inside a ring of snow mountains.
export function kingdom() {
  const w = new World(), R = 25, rand = rng(108);
  const P = (k, s, l) => { const a = (k * TAU) / 8; return [Math.round(s * Math.cos(a) - l * Math.sin(a)), Math.round(s * Math.sin(a) + l * Math.cos(a))]; };
  const petalWidth = (s) => {
    const t = (s - 6.4) / 14.2;
    if (t <= 0 || t >= 1) return -1;
    return Math.min(6.1 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 0.85), s * 0.4142 - 0.7);
  };
  const petal = (x, z) => {
    const r = Math.hypot(x, z), a = Math.atan2(z, x);
    const k = Math.round(a / (TAU / 8)), d = a - k * (TAU / 8);
    return { r, k: ((k % 8) + 8) % 8, d, s: r * Math.cos(d), l: r * Math.sin(d) };
  };

  const cities = [];
  const rows = [[8.9, [0]], [10.8, [-1.35, 1.35]], [12.9, [-2.7, 0, 2.7]], [15, [-2.6, 0, 2.6]], [17, [-1.4, 1.4]], [18.9, [0]]];
  // the southern petal keeps its road clear, from the pass to the capital
  const arrivalRows = [[8.9, [-2]], [10.8, [-2.3, 2.3]], [12.9, [-3.6, -1.8, 2.7]], [15, [-3.6, -1.8, 2.7]], [17, [-1.9, 1.9]], [18.9, [-2]]];
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8;
    for (const [s, ls] of k === 2 ? arrivalRows : rows) for (const l of ls) {
      cities.push({ x: Math.round(s * Math.cos(a) - l * Math.sin(a)), z: Math.round(s * Math.sin(a) + l * Math.cos(a)), k });
    }
  }
  const isCity = new Set(cities.map((c) => `${c.x},${c.z}`));

  const green = [];
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
    const { r, k, d, s, l } = petal(x, z);
    if (r > R - 0.3 + hash(x, z, 3) * 0.6) continue;
    if (r <= 4.4) {
      w.setTile(x, z, { h: 2, top: r > 3.6 ? 'grass' : 'pearl', side: 'lotusCliff', place: 'kalapa', terrain: r > 3.6 ? 'meadow' : 'city' });
    } else if (r <= 7 && Math.abs(l) < 0.8) {
      // a pass through the inner mountains, one from every petal
      w.setTile(x, z, { h: Math.round((1.25 + 0.75 * Math.min(1, (7.2 - r) / 2.6)) * 4) / 4, top: 'path', side: 'rock', place: 'innerRing', terrain: 'path' });
    } else if (r <= 7) {
      mountain(w, x, z, 1, (a, b) => range(a, b, 4.2, 7.3, 2.7, 10, 1), 'innerRing');
    } else if (r > 19.6 && r < 23.4 && k === 2 && Math.abs(l) < 1.6) {
      // the threshold: the only pass through the outer mountains
      w.setTile(x, z, { h: 1.25, top: 'path', side: 'rock', place: 'snowRing', terrain: 'path' });
    } else if (r > 20.4) {
      mountain(w, x, z, 1, (a, b) => range(a, b, 20, 25.4, 5.4, 22, 2), 'snowRing');
    } else {
      const inside = petalWidth(s) - Math.abs(l);
      const gap = r * Math.sin(TAU / 16 - Math.abs(d));
      if (inside > 0) {
        const rim = inside < 0.95, road = Math.abs(l) < 0.8 && (!rim || s < 9);
        const top = isCity.has(`${x},${z}`) ? 'path' : road ? 'path' : rim ? 'lotus' : hash(x, z) > 0.72 ? 'meadow' : 'grass';
        w.setTile(x, z, { h: rim && !road ? 1.5 : 1.25, top, side: 'lotusCliff', place: isCity.has(`${x},${z}`) ? 'principalities' : 'petals', terrain: road ? 'path' : rim ? 'lotus' : 'meadow' });
        if (!rim && !road && !isCity.has(`${x},${z}`)) green.push([x, z]);
      } else if (Math.abs(r - 13.8) < 0.8) {
        // a road around the lotus, with a bridge over each river
        w.setTile(x, z, gap < 0.75 ? { h: 1.25, top: 'wood', side: 'wood', place: 'rivers', terrain: 'bridge' } : { h: 1.25, top: 'path', side: 'cliff', place: 'rivers', terrain: 'path' });
      } else if (gap < 0.62) {
        w.setTile(x, z, { h: 0.4, top: 'river', side: 'cliff', place: 'rivers', terrain: 'river' });
      } else {
        // low ranges between one petal and the next
        const h = 0.7 + Math.round(hash(x, z, 9) * 3) * 0.3;
        w.setTile(x, z, { h, top: 'forest', side: 'hill', place: 'rivers', terrain: h > 1.3 ? 'rock' : 'forest' });
        if (h > 1.3) {
          w.frustum(x, h, z, 1.5, 1.4, 0.7, 0.6, 0.75, 'rock', null);
          w.frustum(x, h + 0.75, z, 0.7, 0.6, 0.08, 0.08, 0.6, 'snow', null);
        }
        if (h < 1.3) {
          tree(w, x - 0.2, h, z + 0.15, 'pine', 0.7 + hash(x, z, 4) * 0.35);
          if (hash(x, z, 5) > 0.5) tree(w, x + 0.25, h, z - 0.22, 'pine', 0.6);
        }
      }
    }
  }

  // Places to stop at. Each takes the nearest free tile to where it is wanted.
  const spots = KINGDOM_SPOTS.map(([id, k, s, l, more]) => {
    const [x, z] = P(k, s, l);
    let best = null, far = Infinity;
    for (const t of w.tiles.values()) {
      const d = Math.hypot(t.x - x, t.z - z);
      if (d < far && !t.c && !t.spot && !isCity.has(`${t.x},${t.z}`) && ['meadow', 'path', 'lotus'].includes(t.terrain) && (t.terrain !== 'path' || more.onPath)) { far = d; best = t; }
    }
    best[more.who || more.thing ? 'spot' : 'stand'] = id;
    return { id, at: [best.x, best.z], ...more };
  });
  const near = new Set(spots.flatMap(({ at: [x, z] }) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => `${x + a},${z + b}`)));

  // ninety-six principalities, twelve to a petal
  const roofs = ['roofTeal', 'roofRed', 'roofBlue', 'roofGold'];
  for (const c of cities) {
    const y = 1.25, r = roofs[c.k % 4], f = hash(c.x, c.z) > 0.5 ? 1 : -1;
    w.box(c.x - 0.12 * f, y, c.z - 0.12, 0.62, 0.12, 0.62, 'terrace');
    w.box(c.x - 0.12 * f, y + 0.12, c.z - 0.12, 0.44, 0.5, 0.44, 'white');
    w.roof(c.x - 0.12 * f, y + 0.62, c.z - 0.12, 0.4, 0.4, r, 0.3, 0.08);
    w.box(c.x - 0.12 * f, y + 0.84, c.z - 0.12, 0.24, 0.24, 0.24, 'red');
    w.roof(c.x - 0.12 * f, y + 1.06, c.z - 0.12, 0.22, 0.22, 'roofGold', 0.3, 0.07);
    house(w, c.x + 0.32 * f, y, c.z + 0.3, 0.3, r, true);
    house(w, c.x - 0.3 * f, y, c.z + 0.38, 0.26, r, false);
    w.solid('principalities', c.x, y, c.z, 0.9, 1.3, 0.9);
    w.tile(c.x, c.z).block = true;
  }
  for (const [x, z] of green) {
    if (near.has(`${x},${z}`)) continue;
    const v = hash(x, z, 7), y = 1.25, t = w.tile(x, z);
    if (v < 0.5) t.block = true;
    if (v < 0.24) {
      house(w, x - 0.18, y, z - 0.1, 0.32, 'roofRed', v < 0.13);
      house(w, x + 0.24, y, z + 0.22, 0.27, 'roofGold', v > 0.13);
      w.tile(x, z).place = 'villages';
      w.solid('villages', x, y, z, 0.9, 0.5, 0.9);
    } else if (v < 0.5) tree(w, x + (rand() - 0.5) * 0.3, y, z + (rand() - 0.5) * 0.3, v < 0.38 ? 'blossom' : 'leaf', 0.72 + rand() * 0.25);
    else for (let i = 0; i < 2; i++) tuft(w, x + (rand() - 0.5) * 0.8, y, z + (rand() - 0.5) * 0.8, 0.8);
  }

  // Kalapa in miniature
  const y = 2;
  for (const s of [-1, 1]) {
    w.box(0, y, s * 2.5, 5.2, 0.4, 0.22, 'ruby');
    w.box(s * 2.5, y, 0, 0.22, 0.4, 5.2, 'ruby');
    w.box(0, y, s * 2.5, 0.8, 0.6, 0.4, 'gold'); w.roof(0, y + 0.6, s * 2.5, 0.7, 0.4, 'roofTeal', 0.4, 0.1);
    w.box(s * 2.5, y, 0, 0.4, 0.6, 0.8, 'gold'); w.roof(s * 2.5, y + 0.6, 0, 0.4, 0.7, 'roofTeal', 0.4, 0.1);
    for (const q of [-1, 1]) {
      w.box(s * 1.75, y, q * 1.75, 0.6, 0.5, 0.6, 'white'); w.roof(s * 1.75, y + 0.5, q * 1.75, 0.55, 0.55, 'roofRed', 0.45, 0.1);
    }
  }
  let h = y;
  [[2.4, 0.3, 'terrace'], [1.9, 0.8, 'facadeWhite'], [1.45, 0.75, 'facadeRed'], [1, 0.7, 'facadeGold']].forEach(([s, t, tex], i) => {
    w.box(0, h, 0, s, t, s, tex, 'pearl');
    if (i) w.frustum(0, h + t - 0.06, 0, s + 0.3, s + 0.3, s * 0.8, s * 0.8, 0.18, 'roofGold');
    h += t;
  });
  w.roof(0, h, 0, 1, 1, 'roofGold', 0.8, 0.2);
  spire(w, 0, h + 0.8, 0, 0.8);
  w.solid('kalapa', 0, 2, 0, 5.4, 3.4, 5.4);

  for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) if (w.tile(x, z) && Math.max(Math.abs(x), Math.abs(z)) <= 2) w.tile(x, z).block = true;
  for (const s of spots) if (s.thing) THINGS[s.thing](w, s.at[0], w.tile(...s.at).h, s.at[1]);
  for (let k = 0; k < 8; k++) { const [a, b] = P(k, 8, 1.6); if (w.tile(a, b)?.top === 'lotus') lantern(w, a, 1.5, b, 0.7); }

  w.finish();
  return {
    world: w, radius: R + 1, lift: 1, scale: 0.6, start: P(2, 19.6, 0), startFacing: Math.PI, spots,
    actors: cities.filter((_, i) => i % 5 === 1).map((c, i) => ({ look: i, at: [c.x + (i % 2 ? 1 : -1), c.z], walk: true })),
  };
}

// --------------------------------------------------------------------------
// Kalapa: the capital, with a lake on either side, the grove to the south and the peaks to the north.
export function kalapa() {
  const w = new World(), R = 30;
  const CITY = 12, G = 1.5; // half-size of the walls, height of the city floor
  const LAND = 1;
  const peaks = [];
  [[-9, -17.5, 2.6], [-4.6, -18.6, 3.4], [0, -17.8, 3], [4.6, -18.6, 3.4], [9, -17.5, 2.6],
    [-11.5, -21.6, 4.2], [-6.4, -23, 5], [0, -23.2, 5.6], [6.4, -23, 5], [11.5, -21.6, 4.2]].forEach(([x, z, h]) => peaks.push({ x: Math.round(x), z: Math.round(z), h }));
  const moon = (x, z, side) => { const u = side * x - 14.2; return u >= 0 ? 9.8 - Math.hypot(u, z) : -1; };
  const slots = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const a of [4, 7, 10]) for (const b of [4, 7, 10]) if (a + b > 8) slots.push([sx * a, sz * b]);
  const treasure = slots.findIndex(([x, z]) => x === 10 && z === -10);
  const [tree0] = slots.splice(treasure, 1); // thirty-one pavilions remain

  const trees = [];
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
    const r = Math.hypot(x, z), ax = Math.abs(x), az = Math.abs(z), m = Math.max(ax, az);
    if (r > R - 0.3 + hash(x, z, 5) * 0.6) continue;
    if (r > 25.6) { mountain(w, x, z, LAND, (a, b) => range(a, b, 25.2, 30.6, 4.6, 26, 4), 'innerRing'); continue; }
    if (m <= CITY) {
      const road = ax <= 1 || az <= 1;
      const court = m <= 5;
      const canal = !court && m < 11 && !road && ((ax + 1) % 3 === 0 && ax >= 5);
      const paved = court || road || m === CITY;
      w.setTile(x, z, canal
        ? { h: G - 0.25, top: 'river', side: 'terrace', place: 'pavilions', terrain: 'stream' }
        : {
          h: m <= 5 ? G + 0.25 : G, top: m <= 5 ? 'pearl' : road ? 'road' : paved ? 'terrace' : hash(x, z) > 0.45 ? 'meadow' : 'grass',
          side: 'terrace', place: m <= 5 ? 'palace' : m === CITY ? 'walls' : 'pavilions', terrain: m <= 5 ? 'pearl' : road ? 'road' : paved ? 'wall' : 'garden',
        });
      continue;
    }
    const e = moon(x, z, 1), o = moon(x, z, -1);
    if (e > 0.9 || o > 0.9) {
      w.setTile(x, z, { h: LAND - 0.45, top: e > 0 ? 'water' : 'lotusLake', side: 'cliff', place: e > 0 ? 'nearLake' : 'lotusLake', terrain: 'lake' });
      continue;
    }
    if (e > 0 || o > 0) { w.setTile(x, z, { h: LAND - 0.15, top: 'sand', side: 'cliff', place: e > 0 ? 'nearLake' : 'lotusLake', terrain: 'shore' }); continue; }
    // terraces of the northern peaks
    if (z <= -14 && ax < 15) {
      let h = LAND;
      for (const p of peaks) h = Math.max(h, LAND + p.h - Math.max(0, Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) - 0.9) * 1);
      h = Math.round(h * 2) / 2;
      const top = h > 4.4 ? 'snow' : h > 2.9 ? 'snowRock' : h > 1.6 ? 'hill' : 'grass';
      w.setTile(x, z, { h, top, side: h > 3 ? 'snowRock' : 'rock', place: 'peaks', terrain: h > 4.4 ? 'snow' : h > 1.6 ? 'rock' : 'meadow' });
      if (h <= 1.6 && hash(x, z, 8) > 0.6) trees.push([x, z, 'pine']);
      continue;
    }
    const southRoad = ax <= 1 && z > 0, grove = z >= 14 && ax < 17;
    const plaza = Math.max(ax, Math.abs(z - 20)) <= 4;
    const side1 = Math.max(Math.abs(ax - 9), Math.abs(z - 18)) <= 1.6;
    const approach = (az <= 1 && ax < 15) || (ax <= 1 && az < 15);
    w.setTile(x, z, {
      h: LAND, side: 'cliff',
      top: plaza || side1 ? 'terrace' : southRoad || approach || (z === 18 && ax < 9) ? 'path' : grove ? 'forest' : hash(x, z) > 0.75 ? 'meadow' : 'grass',
      place: plaza || side1 ? 'mandala' : grove ? 'grove' : null,
      terrain: plaza || side1 ? 'terrace' : southRoad || approach ? 'path' : grove ? 'grove' : 'meadow',
    });
    if (!plaza && !side1 && !southRoad && !approach && !(z === 18 && ax < 9)) {
      const v = hash(x, z, 6);
      if (grove ? v > 0.45 : v > 0.76) trees.push([x, z, grove ? 'sandal' : v > 0.86 ? 'blossom' : 'leaf']);
    }
  }
  const spots = KALAPA_SPOTS.map(([id, x, z, more]) => {
    w.tile(x, z)[more.who || more.thing ? 'spot' : 'stand'] = id;
    return { id, at: [x, z], ...more };
  });
  const open = new Set(spots.flatMap(({ at: [x, z] }) => [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => `${x + a},${z + b}`))));
  for (const [x, z, k] of trees) {
    const t = w.tile(x, z);
    if (open.has(`${x},${z}`)) continue;
    t.block = true;
    tree(w, x + (hash(x, z, 1) - 0.5) * 0.4, t.h, z + (hash(x, z, 2) - 0.5) * 0.4, k, (k === 'sandal' ? 1.15 : 0.9) + hash(x, z, 3) * 0.35);
  }

  // Ruby walls and four jewelled gates
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) {
      const len = CITY - 1.5, mid = q * (1.5 + len / 2);
      w.box(mid, G, s * CITY, len, 1.5, 0.8, 'ruby', 'road');
      w.box(s * CITY, G, mid, 0.8, 1.5, len, 'ruby', 'road');
      w.solid('walls', mid, G, s * CITY, len, 1.7, 0.8);
      w.solid('walls', s * CITY, G, mid, 0.8, 1.7, len);
      for (let i = 0; i < len; i += 1) {
        const c = q * (2 + i);
        for (const e of [-0.32, 0.32]) {
          w.box(c, G + 1.5, s * CITY + e, 0.5, 0.25, 0.14, 'gold');
          w.box(s * CITY + e, G + 1.5, c, 0.14, 0.25, 0.5, 'gold');
        }
      }
      // corner towers
      w.box(s * CITY, G, q * CITY, 1.7, 2.3, 1.7, 'ruby');
      w.roof(s * CITY, G + 2.3, q * CITY, 1.5, 1.5, 'roofTeal', 1, 0.25);
      spire(w, s * CITY, G + 3.25, q * CITY, 0.5);
    }
  }
  const gates = [[0, 1, 'coral'], [1, 0, 'lapis'], [0, -1, 'emerald'], [-1, 0, 'yellow']];
  for (const [dx, dz, tex] of gates) {
    const x = dx * CITY, z = dz * CITY, px = dz ? 1 : 0, pz = dx ? 1 : 0;
    for (const s of [-1, 1]) w.box(x + s * px * 1.5, G, z + s * pz * 1.5, px ? 1 : 1.5, 2.2, pz ? 1 : 1.5, tex);
    w.box(x, G + 2.2, z, px ? 4.2 : 1.6, 0.8, pz ? 4.2 : 1.6, 'facadeGold', 'gold');
    w.roof(x, G + 3, z, px ? 3.8 : 1.5, pz ? 3.8 : 1.5, 'roofGold', 1.1, 0.35);
    wheel(w, x, G + 4.02, z, 0.8, false);
    w.solid('walls', x, G, z, px ? 4.4 : 1.8, 4.6, pz ? 4.4 : 1.8, true);
  }

  // Thirty-one pavilions among gardens and streams
  const looks = [['facadeWhite', 'roofRed'], ['facadeCoral', 'roofTeal'], ['facadePearl', 'roofBlue'], ['facadeTurq', 'roofGold']];
  for (const [x, z] of slots) {
    const [wall, roof] = looks[Math.floor(hash(x, z, 11) * 4)], tall = hash(x, z, 12) > 0.4;
    w.box(x, G, z, 1.72, 0.2, 1.72, 'terrace');
    w.box(x, G + 0.2, z, 1.3, 1, 1.3, wall, 'pearl');
    w.roof(x, G + 1.2, z, 1.3, 1.3, roof, tall ? 0.7 : 1, 0.24);
    if (tall) { w.box(x, G + 1.5, z, 0.8, 0.7, 0.8, wall); w.roof(x, G + 2.2, z, 0.8, 0.8, 'roofGold', 0.8, 0.2); }
    spire(w, x, G + (tall ? 2.95 : 2.2), z, 0.45);
    w.solid('pavilions', x, G, z, 1.8, tall ? 3 : 2.2, 1.8);
    for (const [a, b] of [[-1, -1], [1, 1]]) {
      const t = w.tile(x + a, z + b);
      if (t && t.terrain === 'garden' && hash(x + a, z + b, 13) > 0.6 && !open.has(`${x + a},${z + b}`)) tree(w, x + a * 1.12, G, z + b * 1.12, hash(x, z, 14) > 0.5 ? 'blossom' : 'leaf', 0.55);
    }
  }

  // The wish-granting tree and the inexhaustible vase
  {
    const [x, z] = tree0;
    w.box(x, G, z, 2.6, 0.18, 2.6, 'pearl');
    w.box(x, G + 0.18, z, 2, 0.14, 2, 'gold');
    w.lathe(x, G + 0.3, z, [[0.3, 0], [0.16, 0.5], [0.2, 1.3]], 'gold', 7);
    w.lathe(x, G + 1.3, z, [[0.2, 0], [1.15, 0.35], [1.25, 0.8], [0.8, 1.3], [0, 1.55]], 'jewelLeaf', 9);
    w.lathe(x, G + 2.5, z, [[0.5, 0], [0.7, 0.3], [0.45, 0.8], [0, 1]], 'jewelLeaf', 8);
    w.lathe(x + 0.85, G + 0.32, z + 0.85, [[0.12, 0], [0.32, 0.25], [0.3, 0.42], [0.12, 0.55], [0.22, 0.66], [0, 0.74]], 'turquoise', 8);
    w.solid('treasures', x, G, z, 2.6, 3.6, 2.6);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) w.tile(x + a, z + b).place = 'treasures';
  }

  // The palace: nine storeys on a pearl platform
  const P = G + 0.25;
  w.box(0, P, 0, 8.6, 0.4, 8.6, 'white', 'pearl');
  w.box(0, P + 0.4, 0, 8.1, 0.22, 8.1, 'coral');
  const storeys = [[7.2, 'facadeWhite'], [6.6, 'facadeWhite'], [6, 'facadeRed'], [5.3, 'facadeWhite'], [4.6, 'facadeTurq'], [3.9, 'facadeRed'], [3.2, 'facadePearl'], [2.5, 'facadeLapis'], [1.8, 'facadeGold']];
  let y = P + 0.62;
  storeys.forEach(([s, tex], i) => {
    w.box(0, y, 0, s, 1, s, tex, 'pearl');
    y += 1;
    if (i < 8) {
      w.box(0, y - 0.04, 0, s + 0.5, 0.06, s + 0.5, 'gold');
      w.frustum(0, y + 0.02, 0, s + 0.5, s + 0.5, s * 0.86, s * 0.86, 0.26, i % 2 ? 'roofTeal' : 'roofGold');
    }
    if (i === 1 || i === 4) for (const a of [-1, 1]) for (const b of [-1, 1]) spire(w, a * s * 0.47, y + 0.1, b * s * 0.47, 0.6);
  });
  w.roof(0, y, 0, 1.8, 1.8, 'roofGold', 1.5, 0.45);
  w.lathe(0, y + 1.5, 0, [[0.2, 0], [0.24, 0.5], [0.3, 0.55], [0.1, 0.75], [0, 1.1]], 'gold', 8); // victory banner
  for (const [dx, dz] of gates) {
    const q = 3.6, px = dz ? 1 : 0, pz = dx ? 1 : 0;
    // stairs
    for (let i = 0; i < 3; i++) w.box(dx * (4.75 - i * 0.22), P, dz * (4.75 - i * 0.22), px ? 2 : 0.5, 0.2 * (i + 1), pz ? 2 : 0.5, 'pearl');
    for (const s of [-1, 1]) w.lathe(dx * (q + 0.55) + s * px * 0.85, P + 0.62, dz * (q + 0.55) + s * pz * 0.85, [[0.16, 0], [0.11, 0.15], [0.11, 1.25], [0.18, 1.4]], 'coral', 6);
    w.box(dx * (q + 0.02), P + 0.62, dz * (q + 0.02), px ? 1 : 0.12, 1.2, pz ? 1 : 0.12, 'emerald');
    w.box(dx * (q + 0.3), P + 2.02, dz * (q + 0.3), px ? 2.3 : 0.9, 0.16, pz ? 2.3 : 0.9, 'turquoise');
    w.roof(dx * (q + 0.3), P + 2.18, dz * (q + 0.3), px ? 2 : 0.7, pz ? 2 : 0.7, 'roofGold', 0.6, 0.18);
    if (px) wheel(w, 0, P + 2.75, dz * (q + 0.3), 0.9);
  }
  w.solid('palace', 0, P, 0, 7.4, 4.6, 7.4);
  w.solid('palace', 0, P + 4.6, 0, 4.8, 6.4, 4.8);

  // The throne before the south door
  w.box(0, G, 7.6, 2.4, 0.3, 1.8, 'lapis', 'red');
  w.box(0, G + 0.3, 7.4, 1.5, 0.45, 1, 'gold', 'red');
  w.box(0, G + 0.75, 6.95, 1.5, 1, 0.16, 'gold');
  w.lathe(0, G + 1.75, 6.95, [[0.4, 0], [0.3, 0.25], [0, 0.5]], 'turquoise', 6);
  for (const s of [-0.62, -0.2, 0.2, 0.62]) for (const f of [7.95]) { w.box(s, G + 0.3, f, 0.2, 0.2, 0.26, 'yellow'); w.box(s, G + 0.44, f + 0.1, 0.2, 0.18, 0.16, 'gold'); }
  for (const s of [-1, 1]) {
    w.lathe(s * 1.5, G, 7.9, [[0.05, 0], [0.05, 1.7]], 'gold', 5);
    w.lathe(s * 1.5, G + 1.5, 7.9, [[0.24, 0], [0.2, 0.3], [0, 0.45]], 'red', 6);
  }
  w.solid('king', 0, G, 7.5, 2.6, 2.2, 2.2);
  for (let a = -2; a <= 2; a++) for (let b = 6; b <= 9; b++) if (Math.abs(a) < 2) w.tile(a, b).place = 'king';

  // The great mandala of Suchandra and two later ones
  mandala(w, 0, LAND, 20, 1, 'mandala');
  mandala(w, -9, LAND, 18, 0.38, 'mandala');
  mandala(w, 9, LAND, 18, 0.38, 'mandala');

  // Ten bodhisattvas on their peaks
  const bodies = ['silver', 'gold', 'emerald', 'lapis', 'yellow', 'coral', 'white', 'turquoise', 'red', 'gold'];
  peaks.forEach((p, i) => {
    const h = w.tile(p.x, p.z).h, x = p.x, z = p.z;
    w.lathe(x, h, z, [[0.62, 0], [0.75, 0.16], [0.5, 0.26]], 'coral', 8);
    w.lathe(x, h + 0.26, z, [[0.56, 0], [0.6, 0.14], [0.3, 0.3], [0.26, 0.42], [0.38, 0.7], [0.12, 0.84]], bodies[i], 8);
    w.lathe(x, h + 1.06, z, [[0.1, 0], [0.19, 0.12], [0.17, 0.3], [0.08, 0.38], [0, 0.6]], bodies[i] === 'gold' ? 'yellow' : bodies[i], 7);
    w.box(x, h + 0.95, z - 0.26, 0.9, 0.7, 0.05, 'gold');
    w.box(x, h + 0.85, z - 0.26, 0.66, 0.95, 0.05, 'gold');
    w.solid('peaks', x, h, z, 1.4, 1.8, 1.4);
  });
  stupa(w, -16, w.heightAt(-16, -13), -13, 1.1);
  stupa(w, 16, w.heightAt(16, -13), -13, 1.1);

  // White lotuses on the western lake
  for (const t of w.tiles.values()) {
    if (t.top !== 'lotusLake' || hash(t.x, t.z, 21) < 0.62) continue;
    const s = 0.36 + hash(t.x, t.z, 22) * 0.14;
    w.lathe(t.x - 0.25, t.h, t.z + 0.2, [[0.36, 0.02], [0, 0.04]], 'leaf', 7);
    w.lathe(t.x, t.h, t.z, [[s * 0.4, 0.02], [s, s * 0.8], [s * 0.25, s * 0.5]], 'white', 6);
    w.lathe(t.x, t.h, t.z, [[s * 0.3, s * 0.4], [0, s * 0.75]], 'yellow', 5);
  }

  // lanterns along the roads, flags by the lakes, grass everywhere else
  for (const s of [-1, 1]) for (const k of [6.6, 9.4]) for (const q of [-1, 1]) { lantern(w, s * 1.75, G, q * k); lantern(w, q * k, G, s * 1.75); }
  for (const s of [-1, 1]) { flags(w, s * 13.6, 9.6, s * 16.6, 11.4, LAND); flags(w, s * 13.4, -9.4, s * 16.4, -11, LAND); }
  for (const t of w.tiles.values()) {
    if (t.ring || t.block || !['meadow', 'garden', 'grove'].includes(t.terrain) || hash(t.x, t.z, 31) < 0.35) continue;
    for (let i = 0; i < 3; i++) tuft(w, t.x + hash(t.x, t.z, 32 + i) - 0.5, t.h, t.z + hash(t.x, t.z, 36 + i) - 0.5, 1);
  }
  // Nobody walks through walls: close every tile whose centre lies inside a building.
  for (const s of w.solids) {
    if (s.soft) continue;
    for (let x = Math.ceil(s.min[0]); x <= s.max[0]; x++) for (let z = Math.ceil(s.min[2]); z <= s.max[2]; z++) { const t = w.tile(x, z); if (t && s.min[1] < t.h + 1.2) t.block = true; }
  }
  for (const t of w.tiles.values()) if (Math.max(Math.abs(t.x), Math.abs(t.z)) === CITY && t.x && t.z) t.block = true;
  for (const s of spots) if (s.thing) THINGS[s.thing](w, s.at[0], w.tile(...s.at).h, s.at[1]);

  w.finish();
  return {
    world: w, radius: R + 1, lift: 1.6, scale: 1, start: [1, 14], startFacing: Math.PI, spots, throne: [0, G + 0.72, 7.5],
    lamp: [0, 9, 0],
    actors: [
      ...[-1.9, 1.9].flatMap((q) => [{ guard: 1, at: [q, 5.4], turn: 0 }, { guard: 1, at: [q, 13.4], turn: 0 }, { guard: 1, at: [13.4, q], turn: Math.PI / 2 }, { guard: 1, at: [-13.4, q], turn: -Math.PI / 2 }]),
      ...[-3, -2, 2, 3].flatMap((k) => [
        { dancer: 1, at: [k * 0.98, 3.86], y: P + 0.62, turn: 0, scale: 0.6 }, { dancer: 1, at: [3.86, k * 0.98], y: P + 0.62, turn: Math.PI / 2, scale: 0.6 },
      ]),
      ...[[0, 11], [9, 0], [-8, 1], [1, -9], [-10, -1], [10, 1], [4, 14], [-6, 15], [1, 13], [-12, 14], [14, -8], [-15, -9]].map((at, i) => ({ look: i + 3, at, walk: true })),
      { beast: 'elephant', at: [-6, 13], walk: true }, { beast: 'deer', at: [-6, 24], walk: true }, { beast: 'deer', at: [6, 24], walk: true }, { beast: 'deer', at: [15, -9], walk: true },
      { beast: 'boat', orbit: [18.3, 0, 2, 5.6], y: LAND - 0.5, speed: 0.05 }, { beast: 'boat', orbit: [18.6, 0, 1.2, 3], y: LAND - 0.5, speed: -0.07 },
      { beast: 'boat', orbit: [-18.3, 0, 2, 5.4], y: LAND - 0.5, speed: -0.05 },
    ],
  };
}
