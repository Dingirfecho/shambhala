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
  if (kind === 'pine') {
    w.box(x, y, z, 0.12 * s, 0.25 * s, 0.12 * s, 'wood');
    w.lathe(x, y, z, [[0.38 * s, 0.2 * s], [0.12 * s, 0.75 * s]], 'pine', 6, hash(x, z));
    w.lathe(x, y, z, [[0.28 * s, 0.6 * s], [0, 1.2 * s]], 'pine', 6, hash(x, z));
    return;
  }
  w.box(x, y, z, 0.14 * s, 0.5 * s, 0.14 * s, 'wood');
  w.lathe(x, y, z, [[0.12 * s, 0.4 * s], [0.42 * s, 0.6 * s], [0.46 * s, 0.85 * s], [0.28 * s, 1.15 * s], [0, 1.25 * s]], kind, 7, hash(x, z));
}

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

// --------------------------------------------------------------------------
// The kingdom: an eight-petalled lotus inside a ring of snow mountains.
export function kingdom() {
  const w = new World(), R = 25, rand = rng(108);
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
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8;
    for (const [s, ls] of rows) for (const l of ls) {
      cities.push({ x: Math.round(s * Math.cos(a) - l * Math.sin(a)), z: Math.round(s * Math.sin(a) + l * Math.cos(a)), k });
    }
  }
  const isCity = new Set(cities.map((c) => `${c.x},${c.z}`));

  const green = [];
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
    const { r, d, s, l } = petal(x, z);
    if (r > R - 0.3 + hash(x, z, 3) * 0.6) continue;
    if (r <= 4.4) {
      w.setTile(x, z, { h: 2, top: r > 3.6 ? 'grass' : 'pearl', side: 'lotusCliff', place: 'kalapa', terrain: r > 3.6 ? 'meadow' : 'city' });
    } else if (r <= 7) {
      mountain(w, x, z, 1, (a, b) => range(a, b, 4.2, 7.3, 2.7, 10, 1), 'innerRing');
    } else if (r > 20.4) {
      mountain(w, x, z, 1, (a, b) => range(a, b, 20, 25.4, 5.4, 22, 2), 'snowRing');
    } else {
      const inside = petalWidth(s) - Math.abs(l);
      const gap = r * Math.sin(TAU / 16 - Math.abs(d));
      if (inside > 0) {
        const rim = inside < 0.95, road = Math.abs(l) < 0.45 && !rim;
        const top = isCity.has(`${x},${z}`) ? 'path' : rim ? 'lotus' : road ? 'path' : hash(x, z) > 0.72 ? 'meadow' : 'grass';
        w.setTile(x, z, { h: rim ? 1.5 : 1.25, top, side: 'lotusCliff', place: isCity.has(`${x},${z}`) ? 'principalities' : 'petals', terrain: rim ? 'lotus' : road ? 'path' : 'meadow' });
        if (!rim && !road && !isCity.has(`${x},${z}`)) green.push([x, z]);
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
  }
  for (const [x, z] of green) {
    const v = hash(x, z, 7), y = 1.25;
    if (v < 0.26) {
      house(w, x - 0.18, y, z - 0.1, 0.32, 'roofRed', v < 0.13);
      house(w, x + 0.24, y, z + 0.22, 0.27, 'roofGold', v > 0.13);
      w.tile(x, z).place = 'villages';
      w.solid('villages', x, y, z, 0.9, 0.5, 0.9);
    } else if (v < 0.62) tree(w, x + (v - 0.45), y, z + (rand() - 0.5) * 0.4, v < 0.4 ? 'blossom' : 'leaf', 0.62 + rand() * 0.25);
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

  w.finish();
  return {
    world: w, radius: R + 1, lift: 1,
    places: [
      { id: 'kalapa', at: [0, 5.6, 0], enter: 'kalapa', zoom: 2 },
      { id: 'snowRing', at: [-22, 5.6, -4], zoom: 1 },
      { id: 'petals', at: [0, 1.6, 14], zoom: 1 },
      { id: 'principalities', at: [cities[17].x, 2.7, cities[17].z], zoom: 2 },
      { id: 'villages', at: villageSpot(w), zoom: 3 },
      { id: 'rivers', at: [15.2, 0.6, 6.3], zoom: 2 },
      { id: 'innerRing', at: [-5.7, 3.7, 0], zoom: 2 },
    ],
    actors: [
      ...cities.filter((_, i) => i % 8 === 1).map((c, i) => ({ kind: ['man', 'woman', 'manRed', 'womanWhite'][i % 4], at: [c.x, c.z], walk: 'land', scale: 0.62 })),
    ],
    walkable: (t) => t && !t.c && Math.abs(t.h - 1.25) < 0.01 && !isCity.has(`${t.x},${t.z}`) && t.place !== 'villages',
  };
}

function villageSpot(w) {
  let best = null, score = Infinity;
  for (const t of w.tiles.values()) {
    if (t.place !== 'villages') continue;
    const d = Math.hypot(t.x - 9, t.z + 9);
    if (d < score) { score = d; best = t; }
  }
  return [best.x, 2.1, best.z];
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
      for (const p of peaks) h = Math.max(h, LAND + p.h - Math.max(0, Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) - 0.9) * (1.1 + hash(x, z) * 0.4));
      h = Math.round(h * 2) / 2;
      const top = h > 4.4 ? 'snow' : h > 2.9 ? 'snowRock' : h > 1.6 ? 'rock' : 'grass';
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
      if (grove ? v > 0.22 : v > 0.72) trees.push([x, z, grove ? 'sandal' : v > 0.86 ? 'blossom' : 'leaf']);
    }
  }
  const blocked = new Set();
  for (const [x, z, k] of trees) {
    const t = w.tile(x, z);
    tree(w, x + (hash(x, z, 1) - 0.5) * 0.4, t.h, z + (hash(x, z, 2) - 0.5) * 0.4, k, (k === 'sandal' ? 1.15 : 0.9) + hash(x, z, 3) * 0.35);
    blocked.add(`${x},${z}`);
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
    w.solid('walls', x, G, z, px ? 4.4 : 1.8, 4.6, pz ? 4.4 : 1.8);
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
      if (t && t.terrain === 'garden' && hash(x + a, z + b, 13) > 0.35) tree(w, x + a * 1.12, G, z + b * 1.12, hash(x, z, 14) > 0.5 ? 'blossom' : 'leaf', 0.55);
    }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) blocked.add(`${x + a},${z + b}`);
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
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { blocked.add(`${x + a},${z + b}`); w.tile(x + a, z + b).place = 'treasures'; }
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
  for (let a = -2; a <= 2; a++) for (let b = 6; b <= 9; b++) { blocked.add(`${a},${b}`); if (Math.abs(a) < 2) w.tile(a, b).place = 'king'; }

  // The great mandala of Suchandra and two later ones
  mandala(w, 0, LAND, 20, 1, 'mandala');
  mandala(w, -9, LAND, 18, 0.38, 'mandala');
  mandala(w, 9, LAND, 18, 0.38, 'mandala');

  // Ten bodhisattvas on their peaks
  const bodies = ['gold', 'emerald', 'lapis', 'white', 'yellow', 'coral', 'silver', 'turquoise', 'red', 'gold'];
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

  w.finish();
  const gate = CITY + 0.5;
  return {
    world: w, radius: R + 1, lift: 1.6,
    lamp: [0, 9, 0],
    places: [
      { id: 'palace', at: [0, 13.6, 0], look: [0, 5, 0], zoom: 1 },
      { id: 'king', at: [0, 4.9, 7.4], zoom: 3 },
      { id: 'walls', at: [0, 7, 12], zoom: 2 },
      { id: 'pavilions', at: [7, 4.9, 7], zoom: 2 },
      { id: 'treasures', at: [tree0[0], 5.6, tree0[1]], zoom: 3 },
      { id: 'nearLake', at: [19, 2.2, 0], zoom: 2 },
      { id: 'lotusLake', at: [-19, 2.2, 0], zoom: 2 },
      { id: 'grove', at: [-12, 3, 16], zoom: 2 },
      { id: 'mandala', at: [0, 6.4, 20], zoom: 2 },
      { id: 'peaks', at: [0, 9, -23], look: [0, 4, -20], zoom: 1 },
      { id: 'innerRing', at: [-27, 5, -4], zoom: 1 },
    ],
    actors: [
      { kind: 'king', at: [0, 7.45], y: G + 0.75, scale: 1.1 },
      { kind: 'guard', at: [-1.9, gate + 0.8], y: LAND }, { kind: 'guard', at: [1.9, gate + 0.8], y: LAND },
      { kind: 'guard', at: [gate + 0.8, 1.9], y: LAND }, { kind: 'guard', at: [-gate - 0.8, 1.9], y: LAND },
      { kind: 'guard', at: [-1.9, 5.4] }, { kind: 'guard', at: [1.9, 5.4] },
      ...[-3, -2, 2, 3].flatMap((k) => [
        { kind: 'dancer', at: [k * 0.95, 3.85], y: P + 0.62, scale: 0.72, dance: true },
        { kind: 'dancer', at: [3.85, k * 0.95], y: P + 0.62, scale: 0.72, dance: true },
      ]),
      { kind: 'elephant', at: [-4, 9.6 + 4], walk: 'land' }, { kind: 'elephant', at: [3, 10], walk: 'city' },
      { kind: 'man', at: [0, 11], walk: 'city' }, { kind: 'woman', at: [9, 0], walk: 'city' }, { kind: 'manRed', at: [-8, 1], walk: 'city' },
      { kind: 'womanWhite', at: [1, -9], walk: 'city' }, { kind: 'woman', at: [-10, -1], walk: 'city' }, { kind: 'man', at: [10, 1], walk: 'city' },
      { kind: 'man', at: [4, 16], walk: 'land' }, { kind: 'womanWhite', at: [-4, 17], walk: 'land' }, { kind: 'manRed', at: [0, 14], walk: 'land' },
      { kind: 'deer', at: [-5, 24], walk: 'land' }, { kind: 'deer', at: [5, 24], walk: 'land' }, { kind: 'deer', at: [14, 12], walk: 'land' },
      { kind: 'boat', orbit: [18.3, 0, 2.2, 6.2], y: LAND - 0.45, speed: 0.05 }, { kind: 'boat', orbit: [18.6, 0, 1.6, 3.6], y: LAND - 0.45, speed: -0.07 },
      { kind: 'boat', orbit: [-18.3, 0, 2.2, 6], y: LAND - 0.45, speed: -0.05 }, { kind: 'boat', orbit: [-18.6, 0, 1.6, 3.4], y: LAND - 0.45, speed: 0.06 },
    ],
    walkable: (t, zone) => t && !t.c && !blocked.has(`${t.x},${t.z}`) && (zone === 'city'
      ? t.terrain === 'road'
      : ['meadow', 'path', 'grove'].includes(t.terrain) && t.h === LAND),
  };
}
