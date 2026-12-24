// People and animals: small 3D figures put together from a handful of choices.
import {
  BackSide, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Euler, Float32BufferAttribute, GreaterDepth, Group, LatheGeometry, Matrix4, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry, Quaternion, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3,
} from '../vendor/three.min.js';
import { canvas, rng } from './textures.js';

export const SKINS = ['#f6d3b3', '#e9b88f', '#d29a6c', '#b0764b', '#835233', '#593622'];
export const HAIRS = ['#1d1720', '#3b2419', '#6d4224', '#a8692f', '#d9ab57', '#a6412c', '#8d8a96', '#eeeaf0'];
export const CLOTHS = ['#f1ece2', '#a83a3a', '#7a2440', '#d9992b', '#3f8a5c', '#2f8f8c', '#3b5db0', '#5d4790', '#d47a9c', '#2c2a3d'];
export const STONES = ['#dff4ff', '#f7b9d4', '#b89cf0', '#8fe0c8', '#ffd982'];
export const BEADS = ['#6b3a22', '#a83a3a', '#e9e2d4', '#2f8f8c', '#22202c'];
export const HAIR_STYLES = ['shaved', 'short', 'bob', 'long', 'topknot', 'bun', 'braids', 'curly'];
export const BEARDS = ['none', 'short', 'long'];
export const ROBES = ['chuba', 'tunic', 'dress', 'monk', 'yogi'];
export const HATS = ['none', 'flowers', 'felt', 'hood', 'mask'];

export const DEFAULT = { name: '', skin: 1, hair: 'short', hairColor: 0, beard: 'none', robe: 'chuba', color: 6, trim: 3, hat: 'none', stone: 0, beads: 0, build: 1 };

export function randomLook(rand = Math.random) {
  const n = (k) => Math.floor(rand() * k), pick = (a) => a[n(a.length)];
  const color = n(CLOTHS.length);
  return {
    skin: n(SKINS.length), hair: pick(HAIR_STYLES), hairColor: n(HAIRS.length), beard: rand() < 0.22 ? pick(BEARDS) : 'none', robe: pick(ROBES), color,
    trim: (color + 1 + n(CLOTHS.length - 1)) % CLOTHS.length, hat: rand() < 0.35 ? pick(HATS.slice(0, 4)) : 'none', stone: n(STONES.length), beads: n(BEADS.length), build: n(3),
  };
}

// Collects primitives into one mesh with a colour per vertex.
class Clay {
  constructor() { this.p = []; this.n = []; this.c = []; }

  add(geo, { at = [0, 0, 0], turn = [0, 0, 0], size = 1, color = '#ffffff', shade = null }) {
    const g = geo.index ? geo.toNonIndexed() : geo, m = new Matrix4(), s = Array.isArray(size) ? size : [size, size, size];
    m.compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...s));
    g.computeBoundingBox();
    const low = g.boundingBox.min.y, tall = g.boundingBox.max.y - low || 1, src = g.attributes.position.array.slice(), base = new Color(color), k = new Color();
    g.applyMatrix4(m);
    const pos = g.attributes.position.array, nor = g.attributes.normal.array;
    for (let i = 0; i < pos.length; i += 3) {
      const v = (src[i + 1] - low) / tall, a = Math.atan2(src[i], src[i + 2]);
      k.copy(base).multiplyScalar(shade ? shade(v, a) : 0.84 + v * 0.2);
      this.p.push(pos[i], pos[i + 1], pos[i + 2]);
      this.n.push(nor[i], nor[i + 1], nor[i + 2]);
      this.c.push(k.r, k.g, k.b);
    }
    g.dispose();
    return this;
  }

  ball(at, size, color, more) { return this.add(new SphereGeometry(1, 16, 12), { at, size, color, ...more }); }
  turned(profile, color, more = {}) { return this.add(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 28, more.open || 0, Math.PI * 2 - (more.open || 0) * 2), { color, ...more }); }
  limb(a, b, r0, r1, color, more) {
    const A = new Vector3(...a), B = new Vector3(...b), d = B.clone().sub(A), l = d.length();
    const e = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()));
    return this.add(new CylinderGeometry(r1, r0, l, 12), { at: A.add(B).multiplyScalar(0.5).toArray(), turn: [e.x, e.y, e.z], color, ...more });
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.c, 3));
    return g;
  }
}

const skinMat = new MeshLambertMaterial({ vertexColors: true });
const faceMats = {};
const inflate = (px) => (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${px.toFixed(4)};`);
};
const lineMat = new MeshBasicMaterial({ color: '#2b1a24', side: BackSide });
lineMat.onBeforeCompile = inflate(0.011);
const heroLine = new MeshBasicMaterial({ color: '#2b1a24', side: BackSide, transparent: true });
heroLine.onBeforeCompile = inflate(0.011);
// Shown only where something stands in front, so the walker is never lost behind a wall.
const ghostMat = new MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.55, depthFunc: GreaterDepth, depthWrite: false });
const heroMat = new MeshLambertMaterial({ vertexColors: true, transparent: true });

// Large dark eyes, brows and a small mouth; no nose, as in the tactics games of the time.
function face(cfg) {
  const skin = SKINS[cfg.skin], brow = HAIRS[cfg.hairColor], id = `${skin}${brow}${cfg.lady}${cfg.closed}${cfg.stubble}`;
  if (faceMats[id]) return faceMats[id];
  const c = canvas(512, 256), g = c.getContext('2d');
  g.fillStyle = skin; g.fillRect(0, 0, 512, 256);
  const shade = g.createLinearGradient(0, 60, 0, 256);
  shade.addColorStop(0, '#00000000'); shade.addColorStop(1, '#5a201833');
  g.fillStyle = shade; g.fillRect(0, 0, 512, 256);
  if (cfg.stubble) { g.fillStyle = `${brow}77`; g.beginPath(); g.ellipse(256, 0, 512, 92, 0, 0, 7); g.fill(); }
  const X = 384, Y = 140; // front of the sphere
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    const x = X + s * 32;
    const blush = g.createRadialGradient(x + s * 10, Y + 27, 0, x + s * 10, Y + 27, 18);
    blush.addColorStop(0, '#e0605066'); blush.addColorStop(1, '#e0605000');
    g.fillStyle = blush; g.fillRect(x - 30, Y + 6, 70, 46);
    g.strokeStyle = '#2b1a24';
    if (cfg.closed) {
      g.lineWidth = 5; g.beginPath(); g.arc(x, Y - 4, 13, 0.35, Math.PI - 0.35); g.stroke();
    } else {
      g.save();
      g.beginPath(); g.ellipse(x, Y, 14, 18, 0, 0, 7); g.clip();
      g.fillStyle = '#fffaf2'; g.fillRect(x - 20, Y - 24, 40, 48);
      const iris = g.createLinearGradient(0, Y - 16, 0, Y + 18);
      iris.addColorStop(0, '#1d1118'); iris.addColorStop(0.55, '#4a2c26'); iris.addColorStop(1, '#a8703f');
      g.fillStyle = iris; g.beginPath(); g.ellipse(x - s * 2, Y + 1, 11, 16.5, 0, 0, 7); g.fill();
      g.fillStyle = '#160c12'; g.beginPath(); g.ellipse(x - s * 2, Y, 5, 8, 0, 0, 7); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x - s * 2 + 4, Y - 7, 4, 0, 7); g.fill();
      g.globalAlpha = 0.7; g.beginPath(); g.arc(x - s * 2 - 4, Y + 8, 2.2, 0, 7); g.fill();
      g.restore();
      g.lineWidth = 5.5; g.beginPath(); g.moveTo(x - 14, Y - 10); g.quadraticCurveTo(x, Y - 25, x + 14, Y - 10); g.stroke();
      if (cfg.lady) { g.lineWidth = 4; g.beginPath(); g.moveTo(x + s * 14, Y - 11); g.lineTo(x + s * 20, Y - 17); g.stroke(); }
    }
    g.strokeStyle = brow; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 12, Y - 33 + (s < 0 ? 1 : -2)); g.lineTo(x + 12, Y - 33 + (s < 0 ? -2 : 1)); g.stroke();
  }
  g.strokeStyle = '#7a4a3a55'; g.lineWidth = 3; g.beginPath(); g.moveTo(X - 2, Y + 19); g.lineTo(X + 3, Y + 21); g.stroke();
  g.strokeStyle = '#8b3f3a'; g.lineWidth = 3.8; g.beginPath(); g.moveTo(X - 9, Y + 36); g.quadraticCurveTo(X, Y + 42, X + 9, Y + 36); g.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return (faceMats[id] = [new MeshLambertMaterial({ map: t }), new MeshLambertMaterial({ map: t, transparent: true })]);
}

const HEAD = 0.235; // radius
function hairAndHat(k, cfg, gems) {
  const col = HAIRS[cfg.hairColor], R = HEAD, hat = cfg.hat, h = cfg.hair;
  const strand = (v, a) => 0.72 + v * 0.36 + Math.sin(a * 13) * 0.07;
  const o = { shade: strand };
  if (h !== 'shaved') {
    // cap: open at the face
    k.add(new SphereGeometry(R * 1.1, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.36), { size: [1, 1, 1.02], color: col, turn: [-0.24, 0, 0], ...o });
    k.add(new SphereGeometry(R * 1.1, 26, 14, 0.18, Math.PI - 0.36, 0, Math.PI * (h === 'short' || h === 'topknot' ? 0.68 : 0.76)), { color: col, turn: [0, Math.PI, 0], ...o });
    // fringe
    if (!['felt', 'helmet'].includes(hat)) for (const [x, len, tip] of [[-0.14, 0.13, -0.05], [-0.07, 0.115, -0.03], [0.01, 0.1, 0.02], [0.085, 0.12, 0.04], [0.15, 0.14, 0.05]]) {
      const y = 0.17 - Math.abs(x) * 0.25;
      k.add(new CylinderGeometry(0.052, 0.006, len, 8), { at: [x + tip * 0.3, y - len * 0.28, Math.sqrt(Math.max(0, R * R * 1.12 - x * x - y * y * 0.8)) + 0.005], turn: [0.42, 0, tip * 3], size: [1.15, 1, 0.55], color: col, ...o });
    }
    const low = h === 'short' || h === 'topknot' ? -0.03 : -0.13;
    for (const s of [-1, 1]) for (const [z, w] of [[0.1, 0.03], [0.055, 0.036]]) k.limb([s * R * 0.99, low, z], [s * R * 0.86, 0.15, z - 0.005], 0.006, w, col);
  }
  const covered = ['felt', 'hood', 'helmet', 'crown'].includes(hat);
  if (h === 'short' && !covered) for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    k.add(new CylinderGeometry(0.004, 0.06, 0.13, 7), { at: [Math.sin(a) * 0.13, 0.2, Math.cos(a) * 0.13 - 0.03], turn: [Math.cos(a) * 0.9 - 0.2, 0, -Math.sin(a) * 0.9], color: col, ...o });
  }
  if (h === 'bob') k.turned([[0.235, -0.2], [0.265, -0.12], [0.262, 0.02], [0.2, 0.12]], col, { at: [0, 0, -0.045], size: [1, 1, 0.86], ...o });
  if (h === 'long') {
    k.turned([[0.05, -0.62], [0.17, -0.5], [0.21, -0.25], [0.25, -0.05], [0.2, 0.1]], col, { at: [0, 0, -0.1], size: [1, 1, 0.55], ...o });
    for (const s of [-1, 1]) k.limb([s * 0.2, -0.3, 0.09], [s * 0.225, 0.03, 0.08], 0.018, 0.05, col);
  }
  if (h === 'topknot' && !['felt', 'hood', 'helmet'].includes(hat)) { k.ball([0, 0.32, -0.04], [0.085, 0.1, 0.085], col, o); k.add(new TorusGeometry(0.062, 0.018, 8, 16), { at: [0, 0.25, -0.03], turn: [Math.PI / 2, 0, 0], color: '#e0ab3e' }); }
  if (h === 'bun') { k.ball([0, 0.03, -0.27], [0.11, 0.1, 0.09], col, o); k.limb([-0.14, 0.09, -0.29], [0.14, 0.03, -0.3], 0.01, 0.014, '#e0ab3e'); }
  if (h === 'braids') for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) k.ball([s * (0.22 + i * 0.004), -0.07 - i * 0.065, 0.07 + i * 0.012], [0.046 - i * 0.003, 0.045, 0.043], col);
    k.ball([s * 0.247, -0.5, 0.15], [0.036, 0.024, 0.036], '#d0453f');
  }
  if (h === 'curly') {
    const r = rng(5);
    for (let i = 0; i < 46; i++) {
      const a = r() * 6.28, t = r() * 1.75, y = Math.cos(t), z = Math.cos(a) * Math.sin(t);
      if (z > 0.45 && y < 0.62) continue;
      k.ball([Math.sin(a) * Math.sin(t) * 0.255, y * 0.25 + 0.02, z * 0.25 - 0.02], 0.064 + r() * 0.02, col);
    }
  }
  if (cfg.beard === 'short') k.add(new SphereGeometry(R * 1.05, 18, 8, 0, Math.PI, Math.PI * 0.64, Math.PI * 0.26), { color: col, ...o });
  if (cfg.beard === 'long') k.add(new CylinderGeometry(0.13, 0.012, 0.32, 12), { at: [0, -0.26, 0.15], turn: [-0.12, 0, 0], size: [1, 1, 0.5], color: col, ...o });

  const trim = CLOTHS[cfg.trim];
  if (hat === 'flowers') for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283, c = ['#ffffff', '#f2a3c0', '#f7d469'][i % 3];
    k.ball([Math.sin(a) * 0.262, 0.115 + Math.cos(a) * 0.02, Math.cos(a) * 0.262], 0.042, c);
    gems.ball([Math.sin(a) * 0.3, 0.12 + Math.cos(a) * 0.02, Math.cos(a) * 0.3], 0.016, '#e0ab3e');
  }
  if (hat === 'felt') { k.turned([[0.4, 0.1], [0.41, 0.115], [0.26, 0.15], [0.22, 0.3], [0.12, 0.37], [0, 0.38]], '#8f6a44'); k.turned([[0.262, 0.15], [0.262, 0.19], [0.245, 0.2]], trim); }
  if (hat === 'hood') {
    k.add(new SphereGeometry(R * 1.24, 26, 14, 0.1, Math.PI - 0.2, 0, Math.PI * 0.85), { color: trim, turn: [0, Math.PI, 0] });
    k.add(new SphereGeometry(R * 1.24, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.3), { color: trim, turn: [-0.2, 0, 0] });
  }
  if (hat === 'mask' || cfg.masked) maskOn(k, trim);
  if (hat === 'crown') {
    k.turned([[0.255, 0.1], [0.27, 0.11], [0.27, 0.17], [0.25, 0.18]], '#e8b742');
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.52;
      k.add(new CylinderGeometry(0.004, 0.065, 0.19, 5), { at: [Math.sin(a) * 0.262, 0.25, Math.cos(a) * 0.262], turn: [0.1, a, 0], size: [1, 1, 0.4], color: '#f2cd63' });
      gems.ball([Math.sin(a) * 0.287, 0.2, Math.cos(a) * 0.287], 0.027, ['#3b5db0', '#f4f0ea', '#d0453f', '#3f8a5c', '#d9992b'][i]);
    }
  }
  if (hat === 'helmet') { k.turned([[0.29, 0.06], [0.285, 0.12], [0.24, 0.24], [0.1, 0.33], [0.03, 0.38], [0, 0.46]], '#d6a83a'); k.ball([0, 0.48, 0], [0.04, 0.07, 0.04], '#c0392f'); }
}
function maskOn(k, color) {
  k.add(new SphereGeometry(HEAD * 1.09, 26, 8, 0, Math.PI, Math.PI * 0.4, Math.PI * 0.2), { color });
  k.add(new SphereGeometry(HEAD * 1.13, 26, 4, 0, Math.PI * 2, Math.PI * 0.47, Math.PI * 0.05), { color: '#2c2a3d' });
}

/** Builds a figure. cfg is a look; extra keys (armor, spear, crown, closed...) are for the people of the map. */
export function person(cfg, { hero = false } = {}) {
  const c = { ...DEFAULT, ...cfg }, main = CLOTHS[c.color], trim = CLOTHS[c.trim], skin = SKINS[c.skin], wide = [0.9, 1, 1.12][c.build];
  c.stubble = c.hair === 'shaved';
  const parts = {}, root = new Group(), body = new Group();
  root.add(body);
  const mat = hero ? heroMat : skinMat;
  const put = (name, clay, pivot, parent = body, outlined = true) => {
    const j = new Group();
    j.position.set(...pivot);
    const geo = clay.geometry(), m = new Mesh(geo, mat);
    m.castShadow = true;
    j.add(m);
    if (outlined) { const l = new Mesh(geo, hero ? heroLine : lineMat); l.renderOrder = hero ? 3 : 0; j.add(l); }
    if (hero) {
      m.renderOrder = 3;
      const g = new Mesh(geo, ghostMat);
      g.renderOrder = 2;
      j.add(g);
    }
    parent.add(j);
    parts[name] = j;
    return j;
  };

  const folds = (n, d) => (v, a) => 0.8 + v * 0.2 + Math.cos(a * n) * d * (1.1 - v);
  const long = c.robe !== 'tunic', skirt = c.robe === 'monk' ? CLOTHS[2] : c.robe === 'yogi' ? CLOTHS[0] : main;
  const t = new Clay(), fine = new Clay(); // fine: details too small for an outline
  // skirt or tunic
  const hem = long ? 0.07 : 0.24;
  const flare = c.robe === 'dress' ? 0.29 : long ? 0.235 : 0.235;
  t.turned([[flare * 0.96, hem - 0.004], [flare, hem], [flare * 0.985, hem + 0.045]], c.robe === 'yogi' ? CLOTHS[1] : trim, { size: [wide, 1, wide * 0.86] });
  t.turned([[flare * 0.985, hem + 0.04], [flare * 0.86, hem + (0.5 - hem) * 0.5], [0.15, 0.5]], skirt, { size: [wide, 1, wide * 0.86], shade: folds(c.robe === 'dress' ? 16 : 7, c.robe === 'dress' ? 0.13 : 0.09) });
  // chest
  const chest = c.robe === 'monk' ? '#c98a2a' : c.robe === 'yogi' ? skin : main;
  t.turned([[0.15, 0.48], [0.172, 0.6], [0.165, 0.7], [0.1, 0.775], [0.055, 0.8]], chest, { size: [wide, 1, wide * 0.82], shade: folds(4, 0.04) });
  t.turned([[0.055, 0.78], [0.06, 0.86]], skin, {});
  // sash with a hanging end
  t.turned([[0.158, 0.46], [0.17, 0.475], [0.168, 0.53], [0.155, 0.54]], c.robe === 'monk' ? '#d9992b' : trim, { size: [wide, 1, wide * 0.86] });
  if (c.robe !== 'monk') t.limb([0.07 * wide, 0.25, 0.185 * wide], [0.05 * wide, 0.49, 0.135 * wide], 0.026, 0.02, trim);
  // crossed collar, following the chest
  if (c.robe === 'chuba' || c.robe === 'tunic' || c.robe === 'dress') {
    const PROFILE = [[0.15, 0.48], [0.172, 0.6], [0.165, 0.7], [0.1, 0.775], [0.055, 0.8]];
    const on = (x, y) => {
      const i = Math.max(1, PROFILE.findIndex((q) => q[1] >= y)), [r0, y0] = PROFILE[i - 1], [r1, y1] = PROFILE[i], R = r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
      return [x * wide, y, Math.sqrt(Math.max(0, R * R - x * x)) * wide * 0.82 + 0.004];
    };
    const band = (pts, r, col) => { for (let i = 1; i < pts.length; i++) fine.limb(on(...pts[i - 1]), on(...pts[i]), r, r, col, { shade: () => 1 }); };
    band([[0.05, 0.6], [0.01, 0.66], [-0.045, 0.73], [-0.062, 0.79]], 0.017, c.robe === 'dress' ? '#f4f0ea' : trim);
    band([[-0.085, 0.53], [-0.05, 0.59], [-0.01, 0.65], [0.035, 0.72], [0.058, 0.79]], 0.02, trim);
  }
  if (c.robe === 'monk' || c.robe === 'yogi') {
    const s = c.robe === 'monk' ? CLOTHS[2] : CLOTHS[0];
    t.add(new TorusGeometry(0.17, 0.052, 10, 26), { at: [0, 0.63, 0], turn: [1.15, 0.72, 0], size: [wide, 1.12, 1], color: s, shade: (v, a) => 0.85 + Math.cos(a * 9) * 0.1 });
    if (c.robe === 'yogi') t.add(new TorusGeometry(0.172, 0.022, 8, 26), { at: [0, 0.645, 0.01], turn: [1.15, 0.72, 0], size: [wide * 1.09, 1.22, 1], color: CLOTHS[1] });
    t.limb([0.13 * wide, 0.32, 0.13], [0.135 * wide, 0.66, 0.1], 0.05, 0.05, s);
  }
  if (c.armor) {
    t.turned([[0.176, 0.55], [0.185, 0.62], [0.176, 0.7], [0.12, 0.77]], '#d6a83a', { size: [wide, 1, wide * 0.86], shade: (v, a) => 0.7 + 0.3 * Math.abs(Math.sin(v * 9)) + Math.cos(a * 14) * 0.08 });
    for (const s of [-1, 1]) t.ball([s * 0.19 * wide, 0.73, 0], [0.085, 0.06, 0.085], '#d6a83a');
  }
  if (c.cape) t.turned([[0.32, 0.05], [0.27, 0.35], [0.2, 0.65], [0.13, 0.79]], c.cape, { open: 1.05, at: [0, 0, -0.03], size: [1, 1, 0.75], shade: (v, a) => 0.85 + Math.cos(a * 9) * 0.1 });
  put('torso', t, [0, 0, 0]);
  if (fine.p.length) put('fine', fine, [0, 0, 0], parts.torso, false);

  for (const s of [-1, 1]) {
    const l = new Clay(), pants = long ? '#4a3040' : '#d8cdbb';
    l.limb([0, -0.19, 0], [0, 0.02, 0], 0.05, 0.062, pants);
    l.ball([0, -0.2, 0.025], [0.058, 0.042, 0.092], c.robe === 'monk' || c.robe === 'yogi' ? skin : '#6d3b2a');
    put(s < 0 ? 'legR' : 'legL', l, [s * 0.075 * wide, 0.245, 0]);
    // left hand holds the mala, right hand the crystal
    const a = new Clay(), bare = c.robe === 'yogi' || (c.robe === 'monk' && s < 0), sleeve = bare ? skin : c.robe === 'monk' ? CLOTHS[2] : main;
    if (bare) a.limb([s * 0.035, -0.22, 0.015], [0, 0, 0], 0.036, 0.045, skin);
    else {
      a.limb([s * 0.035, -0.2, 0.015], [0, 0, 0], c.robe === 'tunic' ? 0.05 : 0.066, 0.052, sleeve);
      a.limb([s * 0.036, -0.215, 0.016], [s * 0.032, -0.185, 0.014], c.robe === 'tunic' ? 0.053 : 0.07, c.robe === 'tunic' ? 0.053 : 0.069, trim);
    }
    a.ball([0, 0, 0], 0.056, sleeve);
    a.ball([s * 0.04, -0.25, 0.02], [0.042, 0.047, 0.042], skin);
    if (s > 0 && c.mala !== false) {
      const col = BEADS[c.beads];
      for (let i = 0; i < 16; i++) { const q = (i / 16) * 6.283; a.ball([0.045 + Math.sin(q) * 0.02, -0.33 + Math.cos(q) * 0.085, 0.03 + Math.sin(q) * 0.045], 0.0165, col); }
      a.ball([0.045, -0.43, 0.03], [0.014, 0.03, 0.014], '#e0ab3e');
    }
    if (s < 0 && c.mala !== false && !c.spear) a.add(new OctahedronGeometry(1), { at: [-0.043, -0.29, 0.045], size: [0.034, 0.066, 0.034], color: STONES[c.stone], shade: (v) => 0.85 + v * 0.35 });
    if (s < 0 && c.spear) { a.limb([-0.05, -0.62, 0.05], [-0.05, 0.62, 0.05], 0.014, 0.014, '#7a4e30'); a.add(new CylinderGeometry(0.002, 0.04, 0.17, 6), { at: [-0.05, 0.7, 0.05], size: [1, 1, 0.4], color: '#dfe5ee' }); a.ball([-0.05, 0.6, 0.05], [0.03, 0.025, 0.03], '#c0392f'); }
    if (c.holds && s < 0) held(a, c.holds);
    put(s < 0 ? 'armR' : 'armL', a, [s * 0.165 * wide, 0.715, 0]);
  }

  const head = new Group();
  head.position.set(0, 1.035, 0.012);
  body.add(head);
  parts.head = head;
  const skull = new SphereGeometry(HEAD, 32, 24);
  skull.rotateY(Math.PI); // the painted face looks along +z
  const f = new Mesh(skull, face(c)[hero ? 1 : 0]);
  f.scale.set(1, 1.02, 0.97);
  f.castShadow = true;
  if (hero) { f.renderOrder = 3; const g = new Mesh(skull, ghostMat); g.renderOrder = 2; head.add(g); }
  const fl = new Mesh(skull, hero ? heroLine : lineMat);
  fl.renderOrder = hero ? 3 : 0;
  head.add(f, fl);
  const k = new Clay();
  for (const s of [-1, 1]) { k.ball([s * HEAD * 0.99, -0.02, 0.005], [0.028, 0.045, 0.034], skin); if (c.lady) k.ball([s * HEAD * 1.04, -0.075, 0.01], 0.016, '#2f8f8c'); }
  const gems = new Clay();
  hairAndHat(k, c, gems);
  put('hair', k, [0, 0, 0], head);
  if (gems.p.length) put('gems', gems, [0, 0, 0], head, false);

  // folded legs, only shown when seated
  const sit = new Clay();
  for (const s of [-1, 1]) sit.limb([s * 0.29, 0.07, 0.02], [-s * 0.05, 0.075, 0.21], 0.075, 0.07, skirt);
  sit.ball([0, 0.08, 0], [0.27, 0.085, 0.2], skirt);
  put('sit', sit, [0, 0, 0]).visible = false;

  root.userData = { parts, body, cfg: c };
  return root;
}

function held(a, what) {
  const at = [-0.05, -0.3, 0.1];
  if (what === 'staff') { a.limb([-0.05, -0.6, 0.06], [-0.05, 0.42, 0.06], 0.016, 0.014, '#7a4e30'); a.ball([-0.05, 0.44, 0.06], 0.035, '#e0ab3e'); }
  if (what === 'lute') { a.ball([0.05, -0.2, 0.19], [0.1, 0.12, 0.05], '#a5633a'); a.limb([0.08, -0.12, 0.2], [0.27, 0.22, 0.2], 0.022, 0.016, '#6d3b2a'); }
  if (what === 'book') a.add(new CylinderGeometry(0.1, 0.1, 0.05, 4), { at: [0.03, -0.24, 0.16], turn: [0.5, 0.78, 0], size: [1.4, 1, 0.8], color: '#d9992b' });
  if (what === 'basket') { a.turned([[0.05, 0], [0.1, 0.09], [0.105, 0.1]], '#b98a4e', { at }); for (let i = 0; i < 5; i++) a.ball([at[0] + Math.cos(i) * 0.05, at[1] + 0.11, at[2] + Math.sin(i) * 0.05], 0.034, ['#d0453f', '#f2a3c0', '#f7d469'][i % 3]); }
}

/** Poses. time in seconds, speed 0..1 of walking. */
export function animate(p, pose, time) {
  const { parts: q, body } = p.userData;
  if (!q.head) { animal(p, pose, time); return; }
  const s = Math.sin, sitting = pose === 'sit' || pose === 'throne' || pose === 'lie';
  body.rotation.set(0, 0, 0);
  body.position.set(0, 0, 0);
  q.sit.visible = pose === 'sit';
  q.legL.visible = q.legR.visible = pose !== 'sit';
  q.torso.scale.set(1, 1, 1);
  q.torso.position.y = 0;
  q.head.rotation.set(0, 0, 0);
  q.head.position.y = 1.035;
  q.legL.rotation.x = q.legR.rotation.x = 0;
  const breath = s(time * 1.7);
  if (pose === 'walk') {
    const w = time * 9.5;
    q.legL.rotation.x = s(w) * 0.75; q.legR.rotation.x = -s(w) * 0.75;
    q.armL.rotation.set(-s(w) * 0.6, 0, 0.12); q.armR.rotation.set(s(w) * 0.6, 0, -0.12);
    body.position.y = Math.abs(s(w)) * 0.045;
    body.rotation.x = 0.06; body.rotation.z = s(w) * 0.03;
  } else if (pose === 'dance') {
    const w = time * 3.2;
    q.armL.rotation.set(-1.2 - s(w) * 0.5, 0, 1.5 + s(w) * 0.6); q.armR.rotation.set(-1.2 + s(w) * 0.5, 0, -1.5 + s(w) * 0.6);
    q.legL.rotation.x = Math.max(0, s(w)) * -0.8; q.legR.rotation.x = Math.max(0, -s(w)) * -0.8;
    body.rotation.y = s(w * 0.5) * 0.7; body.rotation.z = s(w) * 0.1;
    body.position.y = Math.abs(s(w)) * 0.05;
    q.head.rotation.z = -s(w) * 0.16;
  } else if (sitting) {
    q.armL.rotation.set(-0.72, 0, -0.16); q.armR.rotation.set(-0.72, 0, 0.16);
    q.head.rotation.x = 0.08 + breath * 0.015;
    if (pose === 'sit') { body.position.y = -0.34; q.sit.position.y = 0.34; q.torso.scale.set(0.96, 1 + breath * 0.008, 0.96); } else q.sit.position.y = 0;
    if (pose === 'lie') { q.armL.rotation.set(-0.1, 0, 0.28); q.armR.rotation.set(-0.1, 0, -0.28); body.rotation.x = -Math.PI / 2; body.position.set(0, 0.2, 0.55); }
  } else {
    q.armL.rotation.set(0, 0, 0.1 + breath * 0.02); q.armR.rotation.set(0, 0, -0.1 - breath * 0.02);
    q.torso.scale.y = 1 + breath * 0.006;
    q.head.position.y = 1.035 + breath * 0.005;
    if (pose === 'talk') { q.head.rotation.x = s(time * 5) * 0.05; q.armR.rotation.x = -0.5 + s(time * 3) * 0.25; }
  }
}

function beast(legs, build) {
  const root = new Group(), body = new Group(), parts = {};
  root.add(body);
  const put = (name, clay, at) => {
    const j = new Group(), g = clay.geometry(), m = new Mesh(g, skinMat);
    m.castShadow = true;
    j.position.set(...at);
    j.add(m, new Mesh(g, lineMat));
    body.add(j);
    parts[name] = j;
  };
  const b = new Clay();
  build(b);
  put('trunk', b, [0, 0, 0]);
  legs.at.forEach((at, i) => { const l = new Clay(); l.limb([0, -legs.len, 0], [0, 0.03, 0], legs.r * 0.8, legs.r * 1.15, legs.color); l.ball([0, -legs.len, 0.01], [legs.r * 0.95, legs.r * 0.5, legs.r], legs.hoof); put(`l${i}`, l, at); });
  root.userData = { parts, body, legs: legs.at.length };
  return root;
}
export const deer = () => beast({ at: [[-0.08, 0.4, 0.2], [0.08, 0.4, 0.2], [-0.08, 0.4, -0.2], [0.08, 0.4, -0.2]], len: 0.36, r: 0.032, color: '#a96a35', hoof: '#3a2418' }, (b) => {
  b.ball([0, 0.48, 0], [0.135, 0.14, 0.29], '#bd7b42', { shade: (v) => (v < 0.3 ? 1.5 : 0.95) });
  b.limb([0, 0.5, 0.22], [0, 0.8, 0.34], 0.08, 0.05, '#bd7b42');
  b.ball([0, 0.85, 0.4], [0.066, 0.066, 0.11], '#c98a50'); b.ball([0, 0.835, 0.5], 0.024, '#2b1a24');
  for (const s of [-1, 1]) {
    b.ball([s * 0.058, 0.87, 0.42], 0.015, '#1d1118'); b.ball([s * 0.1, 0.9, 0.34], [0.05, 0.026, 0.02], '#e3b98c');
    b.limb([s * 0.03, 0.9, 0.36], [s * 0.1, 1.08, 0.3], 0.013, 0.009, '#6d4a2c'); b.limb([s * 0.075, 1.0, 0.325], [s * 0.05, 1.12, 0.38], 0.01, 0.006, '#6d4a2c');
    for (let i = 0; i < 5; i++) b.ball([s * 0.122, 0.52 + (i % 2) * 0.05, -0.18 + i * 0.09], [0.012, 0.018, 0.018], '#f6e3c8');
  }
  b.ball([0, 0.55, -0.29], [0.035, 0.05, 0.035], '#fff4e2');
});
export const elephant = () => beast({ at: [[-0.2, 0.5, 0.3], [0.2, 0.5, 0.3], [-0.2, 0.5, -0.32], [0.2, 0.5, -0.32]], len: 0.46, r: 0.12, color: '#d4cedd', hoof: '#a8a0b4' }, (b) => {
  const w = '#e6e1ec';
  b.ball([0, 0.82, 0], [0.4, 0.4, 0.6], w); b.ball([0, 1.1, 0.62], [0.27, 0.29, 0.26], w);
  b.limb([0, 0.62, 0.92], [0, 1.02, 0.82], 0.06, 0.11, w); b.limb([0, 0.36, 0.98], [0, 0.64, 0.92], 0.045, 0.062, w); b.ball([0, 0.36, 1.0], 0.046, w);
  for (const s of [-1, 1]) {
    b.ball([s * 0.33, 1.1, 0.52], [0.06, 0.27, 0.2], '#d4cedd'); b.ball([s * 0.17, 1.17, 0.82], 0.026, '#1d1118');
    b.limb([s * 0.13, 0.92, 0.82], [s * 0.17, 0.84, 1.06], 0.032, 0.012, '#fff8e0');
  }
  b.add(new CylinderGeometry(0.42, 0.42, 0.62, 24, 1, true, -1.7, 3.4), { at: [0, 0.83, 0], turn: [Math.PI / 2, 0, Math.PI], size: [1, 1, 1], color: '#a83a3a' });
  b.add(new CylinderGeometry(0.428, 0.428, 0.06, 24, 1, true, -1.7, 3.4), { at: [0, 0.83, 0.3], turn: [Math.PI / 2, 0, Math.PI], color: '#f0c95a' });
  b.turned([[0.2, 1.2], [0.22, 1.24], [0.2, 1.3]], '#e8b742'); b.turned([[0.26, 1.72], [0.16, 1.82], [0.03, 1.95], [0, 2.02]], '#a83a3a');
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.limb([x * 0.15, 1.25, z * 0.15], [x * 0.17, 1.74, z * 0.17], 0.018, 0.018, '#e8b742');
  b.turned([[0.12, 1.36], [0.15, 1.38], [0.02, 1.42]], '#f0c95a', { at: [0, 0, 0.66], size: [1, 1, 1] });
});
function animal(p, pose, time) {
  const { parts, body, legs } = p.userData, w = time * 6;
  for (let i = 0; i < legs; i++) parts[`l${i}`].rotation.x = pose === 'walk' ? Math.sin(w + (i === 1 || i === 2 ? Math.PI : 0)) * 0.45 : 0;
  body.position.y = pose === 'walk' ? Math.abs(Math.sin(w)) * 0.02 : 0;
}

export function boat() {
  const root = new Group(), k = new Clay();
  const hull = (v, a) => 0.7 + v * 0.35 + Math.cos(a * 14) * 0.05;
  k.turned([[0.02, 0], [0.34, 0.05], [0.47, 0.22], [0.5, 0.3], [0.44, 0.3], [0.4, 0.22], [0, 0.2]], '#8f3036', { size: [0.62, 1, 1.85], shade: hull });
  k.turned([[0.5, 0.29], [0.525, 0.31], [0.5, 0.345], [0.46, 0.33]], '#e8b742', { size: [0.62, 1, 1.85] });
  for (const s of [-1, 1]) { k.limb([0, 0.28, s * 0.88], [0, 0.74, s * 1.12], 0.07, 0.04, '#e8b742'); k.ball([0, 0.78, s * 1.14], [0.06, 0.075, 0.08], ['#4fb9a9', '#e88fb4'][s > 0 ? 1 : 0]); }
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.limb([x * 0.2, 0.28, z * 0.32], [x * 0.2, 1.42, z * 0.32], 0.02, 0.018, '#a5633a');
  k.add(new CylinderGeometry(0.1, 0.44, 0.24, 4), { at: [0, 1.52, 0], turn: [0, Math.PI / 4, 0], size: [0.95, 1, 1.35], color: '#a83a3a' });
  k.add(new CylinderGeometry(0.455, 0.455, 0.04, 4), { at: [0, 1.4, 0], turn: [0, Math.PI / 4, 0], size: [0.95, 1, 1.35], color: '#e8b742' });
  k.ball([0, 1.7, 0], [0.04, 0.08, 0.04], '#e8b742');
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.ball([s * 0.62 * 0.49 * Math.cos((i - 4) * 0.27), 0.2, (i - 4) * 0.2], 0.022, ['#4fb9a9', '#f7d469', '#e88fb4'][i % 3]);
  const g = k.geometry(), m = new Mesh(g, skinMat);
  m.castShadow = true;
  root.add(m, new Mesh(g, lineMat));
  return root;
}
