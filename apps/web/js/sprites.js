// Small characters, boats and clouds, drawn pixel by pixel. Two frames each.
import { canvas, dither, rng, spriteTexture } from './textures.js';

const INK = '#2a1c26';

function outlined(w, h, draw) {
  const c = canvas(w, h), g = c.getContext('2d');
  draw((col, x, y, ww = 1, hh = 1) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); });
  const src = g.getImageData(0, 0, w, h).data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0;
  g.fillStyle = INK;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) g.fillRect(x, y, 1, 1);
  }
  return c;
}

function person({ hair, robe, robeDark, robeLight, sash, skin = '#e0a878', skinDark = '#b97f58', extra }, step) {
  return outlined(18, 26, (p) => {
    // feet
    p('#5a3626', 6 - (step ? 1 : 0), 23, 3, 2);
    p('#5a3626', 10 + (step ? 1 : 0), 23, 3, 2);
    // robe
    p(robe, 6, 13, 6, 5);
    p(robe, 5, 17, 8, 4);
    p(robe, 4, 20, 10, 3);
    p(robeDark, 4, 22, 10, 1);
    p(robeDark, 8, 18, 1, 5);
    p(robeLight, 6, 13, 1, 9);
    p(robeDark, 11, 14, 1, 8);
    p(sash, 6, 17, 6, 1);
    // arms
    p(robe, 4, 13 + (step ? 1 : 0), 2, 4);
    p(robeDark, 12, 13 + (step ? 0 : 1), 2, 4);
    p(skin, 4, 17 + (step ? 1 : 0), 2, 1);
    p(skin, 12, 17 + (step ? 0 : 1), 2, 1);
    // head, slightly large, as in 16 and 32-bit tactics games
    p(hair, 5, 3, 8, 5);
    p(hair, 6, 2, 6, 1);
    p(skin, 6, 6, 6, 6);
    p(skin, 5, 7, 8, 3);
    p(skinDark, 6, 11, 6, 1);
    p(hair, 5, 5, 8, 2);
    p(hair, 5, 5, 1, 5);
    p(hair, 12, 5, 1, 5);
    p(INK, 7, 8, 1, 2);
    p(INK, 10, 8, 1, 2);
    extra?.(p, step);
  });
}

const DRAW = {
  man: (f) => person({ hair: '#2b1d22', robe: '#f1ece2', robeDark: '#c4bbb0', robeLight: '#ffffff', sash: '#b13a3a' }, f),
  manRed: (f) => person({ hair: '#3a2620', robe: '#b93f3c', robeDark: '#8a2a30', robeLight: '#d96a58', sash: '#f0c95a' }, f),
  woman: (f) => person({
    hair: '#241a26', robe: '#3e63b4', robeDark: '#2a4588', robeLight: '#7095da', sash: '#f4e6d0',
    extra: (p) => { p('#241a26', 5, 7, 1, 7); p('#241a26', 12, 7, 1, 7); p('#f0c95a', 8, 2, 2, 1); },
  }, f),
  womanWhite: (f) => person({
    hair: '#3a2620', robe: '#f4f0ea', robeDark: '#bfc3d6', robeLight: '#ffffff', sash: '#3e63b4',
    extra: (p) => { p('#3a2620', 5, 7, 1, 6); p('#3a2620', 12, 7, 1, 6); p('#e88fb4', 11, 3, 2, 2); },
  }, f),
  dancer: (f) => person({
    hair: '#241a26', robe: '#2f9c8c', robeDark: '#1c6c64', robeLight: '#7fd6c2', sash: '#f0c95a',
    extra: (p) => {
      p('#f0c95a', 7, 0, 4, 2); p('#f0c95a', 6, 2, 6, 1);
      p('#e88fb4', f ? 1 : 2, 9, 2, 6); p('#e88fb4', f ? 15 : 14, 9, 2, 6);
      p('#e0a878', f ? 3 : 4, 10, 1, 4); p('#e0a878', f ? 14 : 13, 10, 1, 4);
    },
  }, f),
  guard: (f) => person({
    hair: '#d6a83a', robe: '#8c2f34', robeDark: '#611f28', robeLight: '#b9524a', sash: '#f0c95a',
    extra: (p) => {
      p('#f0c95a', 6, 1, 6, 1); p('#c0392f', 8, 0, 2, 1);
      p('#d9dfe8', 15, 1, 1, 4); p('#7a4e30', 15, 5, 1, 19);
    },
  }, f),
  king: (f) => person({
    hair: '#d08a2c', robe: '#f0c95a', robeDark: '#b9852c', robeLight: '#ffeaa0', sash: '#b13a3a',
    extra: (p) => {
      p('#e8a53c', 4, 3, 10, 3); p('#a8641c', 4, 6, 1, 6); p('#a8641c', 13, 6, 1, 6);
      p('#ffe894', 5, 1, 8, 2); p('#3e63b4', 5, 0, 1, 2); p('#f4f0ea', 7, 0, 1, 2); p('#c0392f', 9, 0, 1, 2); p('#3fa56a', 11, 0, 1, 2);
      p('#b13a3a', 4, 13, 2, 9); p('#b13a3a', 12, 13, 2, 9);
    },
  }, f),
  deer: (f) => outlined(22, 20, (p) => {
    p('#b9783f', 5, 9, 11, 5); p('#d79a5c', 6, 9, 9, 1); p('#f1dcc0', 6, 13, 9, 1);
    p('#b9783f', 15, 5, 3, 6); p('#b9783f', 16, 4, 5, 3); p('#2a1c26', 19, 4, 1, 1); p('#f1dcc0', 4, 9, 1, 2);
    p('#7a4a28', 16, 1, 1, 3); p('#7a4a28', 18, 1, 1, 3); p('#7a4a28', 14, 1, 2, 1);
    for (const x of [6, 13]) { p('#8d572c', x + (f ? 1 : 0), 14, 1, 5); p('#8d572c', x + 2 - (f ? 1 : 0), 14, 1, 5); }
    p('#f1dcc0', 8, 10, 1, 1); p('#f1dcc0', 11, 11, 1, 1);
  }),
  elephant: (f) => outlined(34, 28, (p) => {
    p('#e8e4ec', 5, 8, 19, 12); p('#ffffff', 7, 7, 15, 2); p('#bdb7c9', 5, 18, 19, 2);
    p('#e8e4ec', 21, 6, 8, 9); p('#cfc9d9', 19, 7, 4, 8); p('#2a1c26', 26, 9, 1, 1);
    p('#e8e4ec', 28, 11, 3, 10 - f); p('#e8e4ec', 30, 20 - f, 2, 2); p('#fff6da', 26, 15, 3, 1);
    for (const x of [6, 12, 17, 21]) p('#d3cddc', x + (f && x % 2 ? 1 : 0), 20, 3, 6);
    p('#b13a3a', 9, 6, 10, 9); p('#f0c95a', 9, 14, 10, 1); p('#f0c95a', 9, 6, 1, 9); p('#f0c95a', 18, 6, 1, 9);
    p('#f0c95a', 11, 2, 6, 4); p('#319c91', 10, 1, 8, 1); p('#f0c95a', 22, 5, 5, 1);
  }),
  boat: (f) => outlined(40, 30, (p) => {
    p('#c08a2c', 5, 20, 30, 3); p('#f0c95a', 4, 19, 32, 1); p('#a33a38', 7, 23, 26, 2); p('#8a5719', 10, 25, 20, 1);
    p('#f0c95a', 2, 13, 2, 7); p('#ffe894', 1, 11, 3, 2); p('#f0c95a', 36, 13, 2, 7); p('#ffe894', 36, 11, 3, 2);
    for (let x = 8; x < 33; x += 5) p(['#4fb9a9', '#e88fb4', '#4f6dbf'][(x / 5 | 0) % 3], x, 21, 2, 1);
    p('#a33a38', 13, 3 , 14, 3); p('#f0c95a', 12, 6, 16, 1); p('#f0c95a', 19, 1, 2, 2);
    p('#8a5a3a', 13, 7, 1, 12); p('#8a5a3a', 26, 7, 1, 12);
    p('#3e63b4', 15, 14, 4, 5); p('#e0a878', 15, 10, 4, 4); p('#241a26', 15, 9, 4, 2);
    p('#f1ece2', 21, 14, 4, 5); p('#e0a878', 21, 10, 4, 4); p('#3a2620', 21, 9, 4, 2);
    p('#d2f0f6', f ? 2 : 4, 27, 8, 1); p('#d2f0f6', f ? 28 : 26, 27, 9, 1);
  }),
};

const made = {};
export function sprite(name) {
  return (made[name] ||= [0, 1].map((f) => {
    const c = DRAW[name](f);
    return { tex: spriteTexture(c), w: c.width / 16, h: c.height / 16 };
  }));
}

export function cloud(seed) {
  const w = 72, h = 30, c = canvas(w, h), g = c.getContext('2d'), r = rng(seed);
  const blobs = Array.from({ length: 9 }, (_, i) => ({ x: 10 + i * 6.5, y: 20 - Math.sin(((i + 0.5) / 9) * Math.PI) * 7 + r() * 3, r: 5 + r() * 5 }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let d = -1;
    for (const b of blobs) d = Math.max(d, 1 - Math.hypot(x - b.x, (y - b.y) * 1.3) / b.r);
    if (d <= 0) continue;
    const v = (1 - y / h) * 1.1 + d * 0.35 + dither(x, y) * 0.35;
    g.fillStyle = v > 0.82 ? '#ffffff' : v > 0.6 ? '#eae6f2' : v > 0.38 ? '#cfc9e2' : '#aea8cc';
    g.fillRect(x, y, 1, 1);
  }
  return { tex: spriteTexture(c), w: w / 10, h: h / 10 };
}

// The pointer that floats over the chosen place.
export function pointer() {
  const c = outlined(14, 16, (p) => {
    for (let y = 0; y < 6; y++) { p('#ffe894', 6 - y, 1 + y, 1, 1); p('#f0c95a', 7 - y, 1 + y, 2 * y, 1); p('#c08a2c', 7 + y, 1 + y, 1, 1); }
    for (let y = 0; y < 7; y++) { p('#dcab3e', 1 + y, 7 + y, 12 - 2 * y, 1); p('#9a6420', 12 - y, 7 + y, 1, 1); }
    p('#fff6d0', 4, 5, 2, 2);
  });
  return { tex: spriteTexture(c), w: c.width / 16, h: c.height / 16 };
}
