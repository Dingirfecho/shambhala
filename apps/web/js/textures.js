// Every texture is painted here, in code, at start-up.
// One world unit (one tile) is 64 texels wide.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from '../vendor/three.min.js';

export const TEXELS = 64;

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const smooth = (t) => t * t * (3 - 2 * t);

// Wrap-around value noise, so textures repeat without a seam.
function noise(size, cells, rand) {
  const g = Float32Array.from({ length: cells * cells }, rand);
  const at = (x, y) => g[(((y % cells) + cells) % cells) * cells + (((x % cells) + cells) % cells)];
  return (x, y) => {
    const fx = (x / size) * cells, fy = (y / size) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = smooth(fx - x0), ty = smooth(fy - y0);
    const a = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx, b = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
    return a * (1 - ty) + b * ty;
  };
}
function fbm(size, cells, rand, octaves = 4) {
  const ns = Array.from({ length: octaves }, (_, i) => noise(size, cells << i, rand));
  return (x, y) => { let v = 0, a = 0.5, t = 0; for (const n of ns) { v += n(x, y) * a; t += a; a *= 0.55; } return v / t; };
}

// Paint per pixel: f(x, y) gives 0..1 along the ramp, or [value, light].
function fill(g, w, h, ramp, f) {
  const img = g.createImageData(w, h), d = img.data, cs = ramp.map(rgb), n = cs.length - 1;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    let v = f(x, y), l = 1;
    if (v.length) [v, l] = v;
    v = Math.max(0, Math.min(0.9999, v)) * n;
    const k = Math.floor(v), t = v - k, a = cs[k], b = cs[k + 1];
    for (let c = 0; c < 3; c++) d[i + c] = (a[c] + (b[c] - a[c]) * t) * l;
    d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// Multiply everything by soft grain so flat areas look hand-painted.
function grain(g, w, h, rand, amount = 0.14, cells = 8) {
  const n = fbm(w, cells, rand, 4), img = g.getImageData(0, 0, w, h), d = img.data;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const k = 1 + (n(x, y) - 0.5) * 2 * amount;
    d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
  }
  g.putImageData(img, 0, 0);
}

// Draw at x, y and at the wrapped copies.
function wrap(g, w, h, x, y, r, draw) {
  for (const ox of [0, -w, w]) for (const oy of [0, -h, h]) {
    if (x + ox < -r || x + ox > w + r || y + oy < -r || y + oy > h + r) continue;
    g.save(); g.translate(x + ox, y + oy); draw(g); g.restore();
  }
}

function dabs(g, w, h, rand, colors, count, len, thick, angle = null, alpha = 0.4) {
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const a = angle === null ? rand() * 6.28 : angle + (rand() - 0.5) * 0.9, l = len * (0.5 + rand()), c = colors[Math.floor(rand() * colors.length)];
    g.globalAlpha = alpha * (0.5 + rand() * 0.5);
    g.strokeStyle = c;
    g.lineWidth = thick * (0.6 + rand() * 0.8);
    wrap(g, w, h, rand() * w, rand() * h, l + 4, (q) => { q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(Math.cos(a) * l * 0.5 + 1, Math.sin(a) * l * 0.5, Math.cos(a) * l, Math.sin(a) * l); q.stroke(); });
  }
  g.globalAlpha = 1;
}

const ground = (ramp, { cells = 4, contrast = 1.5 } = {}) => (g, w, h, rand) => {
  const n = fbm(w, cells, rand, 5);
  fill(g, w, h, ramp, (x, y) => 0.5 + (n(x, y) - 0.5) * contrast);
};

const grass = (ramp, blades, flowers) => (g, w, h, rand) => {
  ground(ramp, { contrast: 1.7 })(g, w, h, rand);
  dabs(g, w, h, rand, blades, 1500, 8, 1.3, -1.57, 0.55);
  for (let i = 0; i < (flowers ? 60 : 0); i++) {
    const c = flowers[Math.floor(rand() * flowers.length)], r = 1.4 + rand() * 1.1;
    wrap(g, w, h, rand() * w, rand() * h, 6, (q) => {
      q.fillStyle = c;
      for (let k = 0; k < 5; k++) { q.beginPath(); q.arc(Math.cos(k * 1.257) * r, Math.sin(k * 1.257) * r * 0.8, r * 0.75, 0, 7); q.fill(); }
      q.fillStyle = '#f7d469'; q.beginPath(); q.arc(0, 0, r * 0.55, 0, 7); q.fill();
    });
  }
};

const strata = (ramp, moss) => (g, w, h, rand) => {
  const n = fbm(w, 3, rand, 5), warp = noise(w, 4, rand), crack = noise(w, 7, rand);
  fill(g, w, h, ramp, (x, y) => {
    const yy = y + (warp(x, y) - 0.5) * 46, layer = Math.abs(((yy / h) * 7) % 1 - 0.5) * 2;
    const c = Math.abs(crack(x * 0.8, y * 1.3) - 0.5);
    return [0.12 + n(x, y * 2) * 0.72 + layer * 0.16, c < 0.025 ? 0.7 : 1 - Math.max(0, 0.22 - layer) * 1.1];
  });
  dabs(g, w, h, rand, [ramp[ramp.length - 1]], 90, 12, 1.4, 0.05, 0.35);
  dabs(g, w, h, rand, [ramp[0]], 90, 14, 1.6, 0.1, 0.4);
  if (moss) for (let x = 0; x < w; x += 2) {
    const l = 4 + rand() * 11;
    g.globalAlpha = 0.85; g.strokeStyle = moss[Math.floor(rand() * moss.length)]; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (rand() - 0.5) * 4, l); g.stroke();
  }
  g.globalAlpha = 1;
};

const snow = (rocky) => (g, w, h, rand) => {
  const n = fbm(w, 3, rand, 5), m = fbm(w, 5, rand, 4);
  fill(g, w, h, ['#93a6cb', '#b9c8e2', '#dbe4f1', '#f1f5fb', '#ffffff'], (x, y) => 0.62 + (n(x, y) - 0.5) * 1.5);
  if (rocky) {
    const img = g.getImageData(0, 0, w, h), d = img.data, a = rgb('#5b5870'), b = rgb('#8b8aa3');
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const v = m(x, y * 0.7), k = smooth(Math.max(0, Math.min(1, (v - 0.53) * 14))), t = n(x * 2, y * 2);
      for (let c = 0; c < 3; c++) d[i + c] += ((a[c] + (b[c] - a[c]) * t) - d[i + c]) * k;
    }
    g.putImageData(img, 0, 0);
  }
  dabs(g, w, h, rand, ['#ffffff', '#c5d3ea'], 220, 16, 1.6, 0.9, 0.3);
};

const paving = (ramp, joint, bw, bh, offset = true) => (g, w, h, rand) => {
  g.fillStyle = joint; g.fillRect(0, 0, w, h);
  for (let row = 0; row * bh < h - 1; row++) for (let c = 0; c * bw < w; c++) {
    const x = c * bw + (offset && row % 2 ? bw / 2 : 0) + 1, y = row * bh + 1, col = ramp[Math.floor(rand() * (ramp.length - 1))];
    const hi = ramp[ramp.length - 1];
    for (const ox of [0, -w]) {
      g.fillStyle = col; g.beginPath(); g.roundRect(x + ox, y, bw - 2.4, bh - 2.4, 2.5); g.fill();
      g.globalAlpha = 0.55; g.strokeStyle = hi; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(x + ox + 1.5, y + bh - 5); g.lineTo(x + ox + 1.5, y + 1.5); g.lineTo(x + ox + bw - 5, y + 1.5); g.stroke();
      g.globalAlpha = 0.35; g.strokeStyle = joint; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x + ox + bw - 4, y + 3); g.lineTo(x + ox + bw - 4, y + bh - 4); g.lineTo(x + ox + 3, y + bh - 4); g.stroke();
      g.globalAlpha = 1;
    }
  }
  grain(g, w, h, rand, 0.16);
};

// Glazed or gilded roof tiles, with a painted eave on the lowest row.
const roof = (ramp, eave) => (g, w, h, rand) => {
  fill(g, w, h, ramp, (x, y) => {
    const u = (x % 8) / 8, v = (y % 16) / 16, dome = Math.sin(u * Math.PI);
    const lip = v > 0.8 ? 0.3 : 0;
    return [0.1 + dome * 0.62 + v * 0.18 + lip, v < 0.13 ? 0.68 : 1];
  });
  grain(g, w, h, rand, 0.16, 4);
  g.fillStyle = eave; g.fillRect(0, h - 3, w, 3);
};

// Beaten metal or lacquer: panels with an embossed lozenge and a bright rim.
const relief = (ramp, motif = true) => (g, w, h, rand) => {
  const n = fbm(w, 3, rand, 4);
  fill(g, w, h, ramp, (x, y) => 0.45 + (n(x, y) - 0.5) * 0.9 + (0.5 - (y % 32) / 32) * 0.25);
  const hi = ramp[ramp.length - 1], lo = ramp[0];
  for (let x = 0; x < w; x += 32) for (let y = 0; y < h; y += 32) {
    g.lineWidth = 1.2; g.globalAlpha = 0.6;
    g.strokeStyle = lo; g.strokeRect(x + 1.5, y + 1.5, 30, 30);
    g.strokeStyle = hi; g.strokeRect(x + 2.5, y + 2.5, 27, 27);
    if (motif) {
      for (const [c, o] of [[lo, 1], [hi, 0]]) {
        g.strokeStyle = c; g.beginPath(); g.moveTo(x + 16 + o, y + 7 + o); g.lineTo(x + 25 + o, y + 16 + o); g.lineTo(x + 16 + o, y + 25 + o); g.lineTo(x + 7 + o, y + 16 + o); g.closePath(); g.stroke();
        g.beginPath(); g.arc(x + 16 + o, y + 16 + o, 3.4, 0, 7); g.stroke();
      }
    }
    g.globalAlpha = 1;
  }
};

// One storey of a Himalayan palace: painted cornice, rafters, framed window, plinth.
const facade = ({ wall, shade, light, trim, trim2, pane, frame }) => (g, w, h, rand, glow) => {
  g.fillStyle = wall; g.fillRect(0, 0, w, h);
  dabs(g, w, h, rand, [shade, light], 260, 9, 2.4, 0, 0.16);
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, shade); grad.addColorStop(0.35, wall + '00'); grad.addColorStop(0.8, wall + '00'); grad.addColorStop(1, shade);
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.fillStyle = trim; g.fillRect(0, 0, w, 8);
  for (let i = 0; i < w; i += 8) { g.fillStyle = trim2; g.fillRect(i + 1, 2, 5, 4); g.fillStyle = frame; g.fillRect(i + 2, 8, 4, 4); }
  g.fillStyle = light; g.globalAlpha = 0.6; g.fillRect(0, 0, w, 1); g.globalAlpha = 1;
  // window
  g.fillStyle = shade; g.beginPath(); g.moveTo(12, 56); g.lineTo(16, 16); g.lineTo(48, 16); g.lineTo(52, 56); g.fill();
  g.fillStyle = frame; g.fillRect(16, 18, 32, 36);
  g.fillStyle = trim2; g.fillRect(13, 14, 38, 4); g.fillStyle = trim; g.fillRect(15, 12, 34, 2);
  const gl = g.createLinearGradient(0, 21, 0, 52); gl.addColorStop(0, light); gl.addColorStop(0.18, pane); gl.addColorStop(1, '#151233');
  g.fillStyle = gl; g.fillRect(19, 21, 26, 30);
  g.fillStyle = frame; g.fillRect(31, 21, 2.4, 30); g.fillRect(19, 32, 26, 2); g.fillRect(19, 42, 26, 2);
  g.fillStyle = trim2; g.fillRect(14, 54, 36, 3);
  g.fillStyle = shade; g.fillRect(0, 61, w, 3);
  grain(g, w, h, rand, 0.1, 4);
  if (glow) {
    glow.fillStyle = '#000'; glow.fillRect(0, 0, w, h);
    const k = glow.createRadialGradient(32, 38, 2, 32, 36, 22); k.addColorStop(0, '#ffdf98'); k.addColorStop(1, '#d98a34');
    glow.fillStyle = k; glow.fillRect(19, 21, 26, 30);
    glow.fillStyle = '#4a2408'; glow.fillRect(31, 21, 2.4, 30); glow.fillRect(19, 32, 26, 2); glow.fillRect(19, 42, 26, 2);
  }
};

const water = (ramp, glint) => (g, w, h, rand) => {
  const a = fbm(w, 4, rand, 4), b = noise(w, 9, rand), c = noise(w, 7, rand);
  fill(g, w, h, [...ramp, glint], (x, y) => {
    const line = Math.min(Math.abs(b(x, y * 1.6) - 0.5), Math.abs(c(x + 9, y * 1.7) - 0.5));
    return 0.36 + (a(x, y) - 0.5) * 0.9 + (line < 0.045 ? (0.045 - line) * 9 : 0);
  });
};

// Leaf cards and grass tufts: transparent outside the drawing.
const leaves = (cols, shape = 'leaf') => (g, w, h, rand) => {
  g.clearRect(0, 0, w, h);
  if (shape === 'tuft') {
    for (let i = 0; i < 34; i++) {
      const x = w * (0.2 + rand() * 0.6), lean = (x - w / 2) * 0.6 + (rand() - 0.5) * 16, l = h * (0.35 + rand() * 0.55);
      g.strokeStyle = cols[Math.floor(rand() * cols.length)]; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(w / 2 + (x - w / 2) * 0.5, h); g.quadraticCurveTo(x, h - l * 0.6, x + lean, h - l); g.stroke();
    }
    return;
  }
  const n = shape === 'needle' ? 260 : 190;
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.28, r = Math.sqrt(rand()) * w * 0.41, x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r * 0.9;
    const lit = 1 - y / h + (rand() - 0.5) * 0.5, c = cols[Math.max(0, Math.min(cols.length - 1, Math.floor(lit * cols.length)))];
    g.fillStyle = c;
    g.save(); g.translate(x, y); g.rotate(rand() * 6.28);
    g.beginPath(); g.ellipse(0, 0, shape === 'needle' ? 9 : 6.5, shape === 'needle' ? 1.7 : 3.6, 0, 0, 7); g.fill();
    g.globalAlpha = 0.3; g.strokeStyle = cols[0]; g.lineWidth = 0.8; g.stroke(); g.globalAlpha = 1;
    g.restore();
  }
};

const cloth = (cols) => (g, w, h, rand) => {
  cols.forEach((c, i) => { g.fillStyle = c; g.fillRect((i * w) / cols.length + 1, 0, w / cols.length - 2, h); });
  g.globalAlpha = 0.35; g.fillStyle = '#2a1c26';
  for (let i = 0; i < cols.length; i++) for (let k = 0; k < 5; k++) g.fillRect((i * w) / cols.length + 4, 8 + k * 9, w / cols.length - 8 - rand() * 6, 2);
  g.globalAlpha = 1;
};

const GREEN = ['#335c2f', '#447237', '#588a40', '#72a34c', '#90ba5e'];
const DEFS = {
  grass: [256, grass(GREEN, ['#3f6d33', '#7fae52', '#a3c46a', '#4f8239'])],
  meadow: [256, grass(GREEN, ['#3f6d33', '#7fae52', '#a3c46a'], ['#f3bcd3', '#ffffff', '#f3d76a', '#b9a4e8'])],
  lotus: [256, grass(['#a8527c', '#c06b92', '#d487a8', '#e6a6bf', '#f3c6d6'], ['#b95f86', '#f5d3e0', '#e39ab8'], ['#ffffff', '#ffe5ee'])],
  lotusCliff: [256, strata(['#6f3654', '#8f4d6e', '#ad6787', '#c987a3', '#e2aec1'], ['#f0bfd0', '#e39ab8', '#d487a8'])],
  forest: [256, grass(['#22422a', '#2d5231', '#3a6538', '#4a7840', '#5d8a49'], ['#2f5a30', '#5f8d45', '#7a6a3c'])],
  cliff: [256, strata(['#46352c', '#5d483a', '#755d49', '#8f755a', '#ab8f6e'], ['#588a40', '#72a34c', '#447237'])],
  under: [256, strata(['#352b3c', '#463a4e', '#594b62', '#6f5f77', '#87768d'])],
  rock: [256, strata(['#3f3948', '#544c5c', '#6b6170', '#867b86', '#a59a9f'])],
  hill: [256, strata(['#3b4438', '#4d5845', '#646c54', '#7e8264', '#9c9a78'], ['#447237', '#588a40'])],
  snow: [256, snow(false)],
  snowRock: [256, snow(true)],
  path: [256, (g, w, h, r) => { ground(['#8d714c', '#a3865d', '#b99c70', '#ceb488', '#e0caa0'], { cells: 5, contrast: 1.6 })(g, w, h, r); dabs(g, w, h, r, ['#7d6341', '#e8d6b0', '#a08158'], 420, 3, 3, null, 0.45); }],
  sand: [256, (g, w, h, r) => { ground(['#c2ab7c', '#d2bd8f', '#e0cfa4', '#eee0bc'], { cells: 4 })(g, w, h, r); dabs(g, w, h, r, ['#b79f70', '#f6ebcb'], 260, 16, 1.3, 0.1, 0.35); }],
  pearl: [128, paving(['#c8c3d4', '#d9d5e0', '#e8e5ec', '#f5f3f6', '#ffffff'], '#9a93ac', 32, 32, false)],
  road: [128, paving(['#b18d47', '#c4a254', '#d6b566', '#e6c97c', '#f6e2a0'], '#7a5c2a', 32, 32)],
  terrace: [128, paving(['#b5a896', '#c7baa8', '#d8ccba', '#e8dece', '#f6efe2'], '#82766a', 64, 32)],
  ruby: [128, paving(['#741b32', '#8b243d', '#a43049', '#bd4359', '#e27c88'], '#470f20', 32, 21.33)],
  coral: [128, paving(['#bb5140', '#cd6650', '#dd7e65', '#eb9b80', '#f8c4ae'], '#82301f', 32, 32)],
  gold: [64, relief(['#8a5719', '#b98228', '#dba93c', '#f2cd63', '#fff0ad'])],
  turquoise: [64, relief(['#12544f', '#1f7a72', '#319c91', '#57bfae', '#a8ecdc'])],
  lapis: [64, relief(['#17235a', '#25397f', '#3751a3', '#5876c8', '#a2b7ee'])],
  emerald: [64, relief(['#10472a', '#1d673d', '#2d8752', '#50ad72', '#a2e0b2'])],
  silver: [64, relief(['#656c84', '#8890a4', '#abb3c4', '#ced5e0', '#ffffff'])],
  white: [64, relief(['#c4bab0', '#d8cfc5', '#e9e2d9', '#f5f1ea', '#ffffff'], false)],
  red: [64, relief(['#5d161b', '#7e2126', '#9f3232', '#c04d47', '#ea8c78'])],
  yellow: [64, relief(['#9a6417', '#bf8722', '#dca833', '#f1c750', '#ffeb9c'])],
  black: [64, relief(['#100e17', '#1d1b28', '#2c2939', '#413d53', '#6d6885'])],
  wood: [64, (g, w, h, r) => { ground(['#472918', '#5e3a24', '#76492d', '#8f5f3c', '#ab7a50'], { cells: 2 })(g, w, h, r); dabs(g, w, h, r, ['#3b2113', '#b98a5e'], 90, 26, 1.3, 0, 0.4); for (let y = 0; y < h; y += 16) { g.fillStyle = '#331c10aa'; g.fillRect(0, y, w, 1.5); } }],
  roofGold: [64, roof(['#7a4a14', '#ab7423', '#d6a138', '#f2cb5c', '#fff0b0'], '#fff0b0')],
  roofTeal: [64, roof(['#0d3d3a', '#1a605a', '#2b867d', '#56b4a4', '#a5e4d4'], '#f2cb5c')],
  roofBlue: [64, roof(['#151f4e', '#26386f', '#3a5399', '#6483c8', '#aac0ee'], '#f2cb5c')],
  roofRed: [64, roof(['#4c1419', '#722425', '#9a3733', '#c55e4e', '#f0a08a'], '#f2cb5c')],
  leaf: [64, ground(['#24492a', '#315f31', '#427538', '#588c42', '#74a551'], { cells: 5 })],
  sandal: [64, ground(['#35501f', '#486829', '#5f8233', '#7a9c41', '#99b655'], { cells: 5 })],
  blossom: [64, ground(['#9c466c', '#b9608a', '#d282a5', '#e6a3be', '#f6c9d9'], { cells: 5 })],
  pine: [64, ground(['#16342b', '#1e4637', '#2a5a45', '#397055', '#4d8766'], { cells: 5 })],
  jewelLeaf: [64, ground(['#0f5f56', '#17786a', '#279880', '#4bbd9b', '#ffdd7a'], { cells: 5 })],
  leafCard: [128, leaves(['#274d2b', '#386a34', '#4e8440', '#6ba04c', '#94bf62']), 'cut'],
  sandalCard: [128, leaves(['#39541f', '#50702a', '#6b8e38', '#8bac49', '#b6cd6b']), 'cut'],
  blossomCard: [128, leaves(['#a34c74', '#c46d94', '#df90b0', '#f1b5cb', '#ffe6ee']), 'cut'],
  pineCard: [128, leaves(['#15352b', '#1f4b3a', '#2d614a', '#41795b', '#649a76'], 'needle'), 'cut'],
  jewelCard: [128, leaves(['#0f6a5e', '#1f8f78', '#3fb596', '#ffd766', '#fff2b8']), 'cut'],
  tuft: [64, leaves(['#3f6d33', '#588a40', '#7fae52', '#a3c46a'], 'tuft'), 'cut'],
  flags: [128, cloth(['#3e63b4', '#f4f0ea', '#b93f3c', '#3d8c55', '#eec04b']), 'cut'],
  water: [256, water(['#1f5788', '#2a6d9f', '#3a86b6', '#54a1c9'], '#d3eff7')],
  river: [256, water(['#2a6d9f', '#3a86b6', '#54a1c9', '#7cc0dc'], '#f0fbff')],
  lotusLake: [256, water(['#1f6670', '#2b7d86', '#3e979a', '#5bb0ac'], '#d8f6ec')],
  facadeWhite: [64, facade({ wall: '#efe8dc', shade: '#c4b8aa', light: '#ffffff', trim: '#8f2c30', trim2: '#efc24a', pane: '#33488e', frame: '#5e2a22' }), 'glow'],
  facadeRed: [64, facade({ wall: '#a63c39', shade: '#76252a', light: '#da7a68', trim: '#e9bb48', trim2: '#fff0b0', pane: '#2b3b7a', frame: '#e3b64c' }), 'glow'],
  facadeGold: [64, facade({ wall: '#e6b647', shade: '#b17c27', light: '#ffeda8', trim: '#a33a38', trim2: '#4fb9a9', pane: '#2f4186', frame: '#8b2b2e' }), 'glow'],
  facadeTurq: [64, facade({ wall: '#42a89b', shade: '#22706a', light: '#9ee6d6', trim: '#f0c95a', trim2: '#a33a38', pane: '#46295e', frame: '#f6dd8a' }), 'glow'],
  facadeCoral: [64, facade({ wall: '#e28d73', shade: '#b35b49', light: '#ffcfb8', trim: '#f0c95a', trim2: '#283c85', pane: '#2f4590', frame: '#fff0c0' }), 'glow'],
  facadePearl: [64, facade({ wall: '#e1deeb', shade: '#aaa5c0', light: '#ffffff', trim: '#f0c95a', trim2: '#319c91', pane: '#33799a', frame: '#c08a2c' }), 'glow'],
  facadeLapis: [64, facade({ wall: '#4d69b6', shade: '#2f4386', light: '#9bb2ea', trim: '#f0c95a', trim2: '#e88fb4', pane: '#1f2256', frame: '#f6dd8a' }), 'glow'],
};

const cache = {};
function toTexture(c) {
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 8;
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Returns { map, glow, cut, units }: units is how many tiles one repeat of the texture covers. */
export function texture(name) {
  if (cache[name]) return cache[name];
  const def = DEFS[name];
  if (!def) throw new Error(`Unknown texture: ${name}`);
  const [size, paint, kind] = def;
  const c = canvas(size, size), g = c.getContext('2d', { willReadFrequently: true });
  let seed = 7;
  for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  const e = kind === 'glow' ? canvas(size, size) : null;
  paint(g, size, size, rng(seed), e?.getContext('2d'));
  return (cache[name] = { map: toTexture(c), glow: e && toTexture(e), cut: kind === 'cut', units: size / TEXELS });
}

export function cloud(seed) {
  const w = 384, h = 160, c = canvas(w, h), g = c.getContext('2d'), r = rng(seed);
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 16; i++) {
    const t = (i + 0.5) / 16, x = 40 + t * (w - 80), y = h * 0.66 - Math.sin(t * Math.PI) * 42 * r() - pass * 9 + 8, s = (16 + r() * 28) * (0.5 + Math.sin(t * Math.PI) * 0.7);
    const col = ['190,184,216', '226,222,240', '255,255,255'][pass], k = g.createRadialGradient(x, y, 0, x, y, s);
    k.addColorStop(0, `rgba(${col},.85)`); k.addColorStop(0.55, `rgba(${col},.5)`); k.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = k; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return { tex: t, w: 8, h: 3.33 };
}
