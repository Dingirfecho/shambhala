// Every texture in the game is drawn here, pixel by pixel, at start-up.
// One world unit (one tile) is 16 texels wide.
import { CanvasTexture, NearestFilter, NearestMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from '../vendor/three.min.js';

export const TEXELS = 16;

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Wrap-around value noise, so textures repeat without a seam.
function noise(size, cells, rand) {
  const g = Array.from({ length: cells * cells }, rand);
  const at = (x, y) => g[(((y % cells) + cells) % cells) * cells + (((x % cells) + cells) % cells)];
  return (x, y) => {
    const fx = (x / size) * cells, fy = (y / size) * cells;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const a = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
    const b = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
    return a * (1 - ty) + b * ty;
  };
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47;

// Fill with a ramp of colours chosen by noise, with ordered dithering between steps.
function ground(ramp, { cells = 4, grit = 0.25, spread = 0.9 } = {}) {
  return (g, w, h, rand) => {
    const n1 = noise(w, cells, rand), n2 = noise(w, cells * 4, rand);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = n1(x, y) * (1 - grit) + n2(x, y) * grit + (dither(x, y) * spread) / ramp.length;
      g.fillStyle = ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(v * ramp.length)))];
      g.fillRect(x, y, 1, 1);
    }
  };
}

const px = (g, c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

function strata(ramp, line, topBand) {
  return (g, w, h, rand) => {
    const n = noise(w, 4, rand), m = noise(w, 8, rand);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = n(x, y * 2.4) * 0.6 + m(x * 0.6, y) * 0.4 + (dither(x, y) * 0.8) / ramp.length;
      px(g, ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(v * ramp.length)))], x, y);
    }
    for (let i = 0; i < 9; i++) {
      let x = Math.floor(rand() * w), y = Math.floor(rand() * h);
      for (let k = 0; k < 5; k++) { px(g, line, x % w, y % h); y++; if (rand() < 0.5) x++; }
    }
    if (topBand) for (let x = 0; x < w; x++) px(g, topBand, x, 0, 1, 1 + Math.floor(rand() * 2));
  };
}

function flowers(base, dots, count) {
  return (g, w, h, rand) => {
    base(g, w, h, rand);
    for (let i = 0; i < count; i++) {
      const x = Math.floor(rand() * w), y = Math.floor(rand() * h), c = dots[Math.floor(rand() * dots.length)];
      px(g, c, x, y);
      if (rand() < 0.5) px(g, c, (x + 1) % w, y);
    }
  };
}

function paving(ramp, joint, bw, bh, offset = true) {
  return (g, w, h, rand) => {
    px(g, joint, 0, 0, w, h);
    for (let row = 0; row * bh < h; row++) {
      const shift = offset && row % 2 ? bw / 2 : 0;
      for (let c = -1; c * bw < w; c++) {
        const col = Math.floor(rand() * (ramp.length - 1));
        const x = c * bw + shift, y = row * bh;
        px(g, ramp[col], x, y, bw - 1, bh - 1);
        px(g, ramp[Math.min(col + 1, ramp.length - 1)], x, y, bw - 1, 1);
        if (x < 0) { px(g, ramp[col], x + w, y, bw - 1, bh - 1); px(g, ramp[Math.min(col + 1, ramp.length - 1)], x + w, y, bw - 1, 1); }
      }
    }
  };
}

// Ribbed roof: vertical tiles with an ornamented eave on the bottom rows.
function roof(ramp, eave) {
  return (g, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = x % 4, edge = (y + (x >> 2) * 2) % 8 === 0;
      px(g, edge ? ramp[0] : ramp[[1, 3, 2, 1][k]], x, y);
    }
    px(g, eave, 0, h - 1, w, 1);
  };
}

function metal(ramp) {
  return (g, w, h, rand) => {
    ground(ramp, { cells: 2, grit: 0.15 })(g, w, h, rand);
    for (let i = 0; i < w; i += 8) { px(g, ramp[ramp.length - 1], i, 0, 1, h); px(g, ramp[0], i + 7, 0, 1, h); }
    for (let y = 0; y < h; y += 8) { px(g, ramp[ramp.length - 1], 0, y, w, 1); px(g, ramp[0], 0, y + 7, w, 1); }
  };
}

// Storey of a Himalayan palace: cornice, windows, plinth. Repeats per tile.
function facade({ wall, shade, light, trim, trim2, pane, frame }) {
  return (g, w, h, rand) => {
    px(g, wall, 0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rand() < 0.1) px(g, rand() < 0.5 ? shade : light, x, y);
    for (let o = 0; o < w; o += 16) {
      px(g, trim, o, 0, 16, 2);
      for (let i = 0; i < 16; i += 2) px(g, trim2, o + i, 1);
      px(g, shade, o, 2, 16, 1);
      px(g, frame, o + 4, 4, 8, 9);
      px(g, trim, o + 3, 3, 10, 1);
      px(g, pane, o + 5, 5, 6, 7);
      px(g, frame, o + 8, 5, 1, 7);
      px(g, frame, o + 5, 8, 6, 1);
      px(g, light, o + 5, 5, 1, 1);
      px(g, shade, o, 15, 16, 1);
    }
  };
}

function waterTex(ramp, glint) {
  return (g, w, h, rand) => {
    ground(ramp, { cells: 4, grit: 0.2, spread: 1.4 })(g, w, h, rand);
    for (let i = 0; i < 10; i++) {
      const x = Math.floor(rand() * w), y = Math.floor(rand() * h), l = 2 + Math.floor(rand() * 3);
      for (let k = 0; k < l; k++) px(g, glint, (x + k) % w, y);
    }
  };
}

const GRASS = ['#3f6a35', '#4b7a3b', '#5a8a40', '#6b9a48', '#7fab52'];
const SNOW = ['#aebfd8', '#c6d4e6', '#dbe5f0', '#eef3f8', '#ffffff'];
const ROCK = ['#4d4654', '#5f5663', '#736973', '#8a7e83', '#a19590'];

const DEFS = {
  grass: [32, ground(GRASS)],
  meadow: [32, flowers(ground(['#4b7a3b', '#5a8a40', '#6b9a48', '#7fab52']), ['#f3c1d6', '#e88fb4', '#fff2f6'], 26)],
  lotus: [32, flowers(ground(['#b95f86', '#cc779a', '#dd92af', '#ebb0c5']), ['#fff0f5', '#f8d4e0', '#a64c75'], 26)],
  lotusCliff: [32, strata(['#8a4a68', '#a35c7c', '#bb7391', '#cf8ea7'], '#743a57', '#f0bfd0')],
  forest: [32, ground(['#2c5130', '#355f35', '#406e3a', '#4b7a3b'])],
  cliff: [32, strata(['#5a4537', '#6d5543', '#826850', '#977c60'], '#483529', '#6b9a48')],
  under: [32, strata(['#453a48', '#54475a', '#66566a', '#7a687a'], '#352b39')],
  rock: [32, strata(ROCK, '#3d3645')],
  hill: [32, strata(['#4a5a46', '#5d6b50', '#73795d', '#8c8a6c'], '#3a4838')],
  snow: [32, ground(SNOW, { cells: 4, grit: 0.35 })],
  snowRock: [32, (g, w, h, r) => {
    ground(SNOW, { cells: 4, grit: 0.3 })(g, w, h, r);
    const n = noise(w, 6, r);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = n(x, y) + dither(x, y) * 0.22;
      if (v > 0.68) px(g, v > 0.78 ? '#6e6a80' : '#8d8ea6', x, y);
    }
  }],
  path: [32, ground(['#a78a62', '#b99c70', '#caae80', '#d8bf92'], { cells: 8, grit: 0.5 })],
  sand: [32, ground(['#c9b487', '#d6c397', '#e2d2a9', '#ecdfbd'], { cells: 4 })],
  pearl: [32, paving(['#c9c3d1', '#d8d3dc', '#e6e2e6', '#f4f1ef', '#ffffff'], '#a9a2b6', 8, 8, false)],
  road: [32, paving(['#b9964f', '#c9a85c', '#d9ba6c', '#e9cd82'], '#8f6f37', 8, 8)],
  terrace: [32, paving(['#c4b7a6', '#d3c7b6', '#e1d6c5', '#eee5d5'], '#97897b', 16, 8)],
  ruby: [32, paving(['#7c1f36', '#92273f', '#aa344b', '#c44c5c'], '#571328', 8, 5.34)],
  coral: [32, paving(['#c55a48', '#d56f58', '#e2876c', '#efa184'], '#96392f', 8, 8)],
  gold: [16, metal(['#9a6420', '#c08a2c', '#dcab3e', '#f0c95a', '#ffe894'])],
  turquoise: [16, metal(['#17635f', '#228079', '#319c91', '#4fb9a9', '#8fdcca'])],
  lapis: [16, metal(['#1d2b66', '#283c85', '#3751a3', '#4f6dbf', '#8fa5df'])],
  emerald: [16, metal(['#155033', '#1f6b41', '#2d8752', '#48a56a', '#8fd19d'])],
  silver: [16, metal(['#737a90', '#8f97aa', '#aab2c2', '#c8cfda', '#f2f5f8'])],
  white: [16, metal(['#cfc7bd', '#ddd6cc', '#e9e3da', '#f3efe8', '#ffffff'])],
  red: [16, metal(['#6c1c20', '#862528', '#9f3232', '#b94540', '#d96a5a'])],
  yellow: [16, metal(['#a5701c', '#c48d25', '#dca833', '#efc24a', '#ffe086'])],
  black: [16, metal(['#17151f', '#22202c', '#2e2b3a', '#3b384a', '#5b576c'])],
  wood: [16, metal(['#4a2c1c', '#5e3a24', '#74492e', '#8a5a3a', '#a87450'])],
  roofGold: [16, roof(['#8a5719', '#b57e28', '#dba93c', '#f7d469'], '#ffeaa0')],
  roofTeal: [16, roof(['#124844', '#1f6c66', '#2f8c84', '#5cb8a8'], '#ffe08a')],
  roofBlue: [16, roof(['#1b2658', '#2b3e80', '#3e58a2', '#6d8aca'], '#ffe08a')],
  roofRed: [16, roof(['#5b1a1f', '#7e2829', '#a03a35', '#c65c4c'], '#ffe08a')],
  leaf: [16, ground(['#2d5a2e', '#3b7135', '#4d883c', '#69a249', '#8fbd5b'], { cells: 5, grit: 0.6, spread: 1.6 })],
  sandal: [16, ground(['#3f5a26', '#55752d', '#6f9038', '#92ab49', '#bcc96a'], { cells: 5, grit: 0.6, spread: 1.6 })],
  blossom: [16, ground(['#b4557c', '#cf7398', '#e595b2', '#f5b9cc', '#ffe2ea'], { cells: 5, grit: 0.6, spread: 1.6 })],
  pine: [16, ground(['#1c3f33', '#25513d', '#316448', '#427b54'], { cells: 5, grit: 0.6, spread: 1.6 })],
  jewelLeaf: [16, ground(['#0f6a5e', '#17806d', '#2a9f83', '#4fbf9c', '#ffd766'], { cells: 5, grit: 0.6, spread: 1.4 })],
  water: [32, waterTex(['#2a6a9c', '#347cad', '#4190bd', '#54a4cb'], '#a9dcec')],
  river: [32, waterTex(['#2f78a8', '#3c8cba', '#4fa2ca', '#68b7d8'], '#d2f0f6')],
  lotusLake: [32, waterTex(['#2b7d86', '#368f95', '#46a2a3', '#5cb5b0'], '#c4eee4')],
  facadeWhite: [16, facade({ wall: '#ece5d8', shade: '#cfc5b8', light: '#ffffff', trim: '#8f2c30', trim2: '#efc24a', pane: '#2b3e80', frame: '#5e2a22' }), true],
  facadeRed: [16, facade({ wall: '#a33a38', shade: '#7f292d', light: '#c4594d', trim: '#e9bb48', trim2: '#fff0b0', pane: '#25346e', frame: '#f0c95a' }), true],
  facadeGold: [16, facade({ wall: '#e3b244', shade: '#ba842c', light: '#ffe38c', trim: '#a33a38', trim2: '#4fb9a9', pane: '#2a3a7c', frame: '#8b2b2e' }), true],
  facadeTurq: [16, facade({ wall: '#3fa598', shade: '#2a7f77', light: '#86d6c4', trim: '#f0c95a', trim2: '#a33a38', pane: '#3b2350', frame: '#f6dd8a' }), true],
  facadeCoral: [16, facade({ wall: '#e08a70', shade: '#be6552', light: '#f7b79c', trim: '#f0c95a', trim2: '#283c85', pane: '#283c85', frame: '#fff0c0' }), true],
  facadePearl: [16, facade({ wall: '#dedbe8', shade: '#b8b3ca', light: '#ffffff', trim: '#f0c95a', trim2: '#319c91', pane: '#2d6e8c', frame: '#c08a2c' }), true],
  facadeLapis: [16, facade({ wall: '#4b67b4', shade: '#34498c', light: '#8aa2de', trim: '#f0c95a', trim2: '#e88fb4', pane: '#1c1f4c', frame: '#f6dd8a' }), true],
};

const cache = {};

function toTexture(c, srgb = true) {
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = NearestFilter;
  t.minFilter = NearestMipmapLinearFilter;
  if (srgb) t.colorSpace = SRGBColorSpace;
  return t;
}

/** Returns { map, glow, units }: units is how many tiles one repeat of the texture covers. */
export function texture(name) {
  if (cache[name]) return cache[name];
  const def = DEFS[name];
  if (!def) throw new Error(`Unknown texture: ${name}`);
  const [size, paint, glows] = def;
  const c = canvas(size, size), g = c.getContext('2d');
  let seed = 7;
  for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  paint(g, size, size, rng(seed));
  let glow = null;
  if (glows) {
    const e = canvas(size, size), eg = e.getContext('2d');
    eg.fillStyle = '#000';
    eg.fillRect(0, 0, size, size);
    for (let o = 0; o < size; o += 16) {
      px(eg, '#ffc766', o + 5, 5, 6, 7);
      px(eg, '#6b3c10', o + 8, 5, 1, 7);
      px(eg, '#6b3c10', o + 5, 8, 6, 1);
    }
    glow = toTexture(e);
  }
  return (cache[name] = { map: toTexture(c), glow, units: size / TEXELS });
}

export function spriteTexture(c) {
  const t = new CanvasTexture(c);
  t.magFilter = NearestFilter;
  t.minFilter = NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = SRGBColorSpace;
  return t;
}
export { canvas };
