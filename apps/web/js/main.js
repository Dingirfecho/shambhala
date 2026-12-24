import {
  BasicShadowMap, Color, DirectionalLight, DoubleSide, HemisphereLight, Mesh, MeshBasicMaterial,
  OrthographicCamera, PlaneGeometry, PointLight, Scene, Vector2, Vector3, WebGLRenderer,
} from '../vendor/three.min.js';
import { kingdom, kalapa } from './maps.js';
import { cloud, pointer, sprite } from './sprites.js';
import { dither } from './textures.js';
import { LANGS, load, pickLanguage, t } from './i18n.js';
import { DHARMA_KINGS, KALKI_KINGS } from './kings.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(`shambhala.${k}`); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`shambhala.${k}`, v); } catch { /* private mode */ } },
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const lerp = (a, b, k) => a + (b - a) * k;

// --- renderer: a small picture, enlarged without smoothing ------------------
const canvas = $('map');
let renderer;
try { renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false }); } catch { /* reported below */ }

const scene = new Scene();
const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
const sun = new DirectionalLight(0xffffff, 1);
const sky = new HemisphereLight(0xffffff, 0x888888, 1);
const lamp = new PointLight(0xffc877, 0, 34, 1.1);
scene.add(sun, sun.target, sky, lamp);
if (renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = BasicShadowMap;
  renderer.shadowMap.autoUpdate = false;
}
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.05;
sun.shadow.bias = -0.0008;

const TILTS = [0.6, 0.98]; // two camera heights, as in the classics
const MAKERS = { kingdom, kalapa };
const maps = {};
const DAY = {
  sun: new Color('#fff0cf'), sunK: 2.7, up: new Color('#c9d8ff'), down: new Color('#a07f78'), skyK: 1.75, tint: new Color('#ffffff'),
  back: ['#3a5b9c', '#6286bd', '#93b0d2', '#c9cfdd', '#efd9cd'],
};
const NIGHT = {
  sun: new Color('#8ea6ff'), sunK: 0.85, up: new Color('#4a5cae'), down: new Color('#33254f'), skyK: 1.35, tint: new Color('#7f87c0'),
  back: ['#0c0f2b', '#161a42', '#25265a', '#3d346c', '#614a78'],
};

const state = {
  map: null, id: null, place: null, night: store.get('night') === '1', nightK: 0, turn: 0, yaw: Math.PI / 4, tilt: 0, pitch: TILTS[0],
  level: 0, zoom: 10, x: 0, y: 0, z: 0, goal: { x: 0, y: 0, z: 0 }, w: 0, h: 0, ps: 2, tile: null, busy: false,
};
state.nightK = state.night ? 1 : 0;

function resize() {
  const w = innerWidth, h = innerHeight, small = Math.min(w, h);
  state.ps = small > 1200 ? 3 : small < 600 ? 1 : 2;
  state.w = Math.ceil(w / state.ps);
  state.h = Math.ceil(h / state.ps);
  renderer.setPixelRatio(1);
  renderer.setSize(state.w, state.h, false);
  paintSky();
  if (state.map) state.zoom = zoomFor(state.level);
}

function paintSky() {
  const c = $('sky'), w = (c.width = Math.ceil(state.w / 2)), h = (c.height = Math.ceil(state.h / 2));
  const g = c.getContext('2d');
  const ramp = (state.night ? NIGHT : DAY).back;
  for (let y = 0; y < h; y++) {
    const v = (y / h) * (ramp.length - 1), i = Math.floor(v), f = v - i;
    g.fillStyle = ramp[i];
    g.fillRect(0, y, w, 1);
    g.fillStyle = ramp[Math.min(i + 1, ramp.length - 1)];
    for (let x = 0; x < 4; x++) if (f > dither(x, y) + 0.5) for (let k = x; k < w; k += 4) g.fillRect(k, y, 1, 1);
  }
  if (state.night) {
    for (let i = 0; i < (w * h) / 900; i++) {
      const a = Math.sin(i * 91.7) * 9999, b = Math.sin(i * 37.3) * 9999;
      g.fillStyle = i % 5 ? '#aab4e8' : '#fff3c4';
      g.fillRect(Math.floor((a - Math.floor(a)) * w), Math.floor((b - Math.floor(b)) * h * 0.8), 1, 1);
    }
  }
}

// Pixels of the small picture per tile, for each zoom level. Level 0 shows the whole map.
function zoomFor(level) {
  const portrait = state.w < state.h;
  const fit = Math.min(state.w / (state.map.radius * 2 * (portrait ? 0.74 : 1)), (state.h * (portrait ? 0.8 : 1)) / (state.map.radius * 1.34));
  const max = 34;
  return [fit, Math.max(fit * 1.5, 13), Math.max(fit * 2, 20), max][level];
}

// --- billboards -------------------------------------------------------------
const flat = [];
function billboard(img, scale = 1, opts = {}) {
  const m = new MeshBasicMaterial({ map: img.tex, alphaTest: 0.5, side: DoubleSide, ...opts });
  const b = new Mesh(new PlaneGeometry(img.w * scale, img.h * scale).translate(0, (img.h * scale) / 2, 0), m);
  flat.push(b);
  return b;
}
const shadowGeo = new PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2);
const shadowMat = new MeshBasicMaterial({ color: 0x1b1030, transparent: true, opacity: 0.32, depthWrite: false });

const mark = billboard(pointer(), 1.1, { depthTest: false, transparent: true });
mark.renderOrder = 10;
mark.visible = false;
let markY = 0;
function pointAt(x, y, z) { mark.position.set(x, y, z); markY = y; }
const cursor = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.45, depthWrite: false }));
cursor.visible = false;
cursor.renderOrder = 5;
scene.add(mark, cursor);

function buildActors(map) {
  map.live = [];
  for (const a of map.actors) {
    const frames = sprite(a.kind), scale = a.scale || 0.92;
    const mesh = billboard(frames[0], scale);
    const blob = a.orbit ? null : new Mesh(shadowGeo, shadowMat);
    if (blob) { blob.scale.setScalar(scale * (a.kind === 'elephant' ? 2 : 1)); map.world.group.add(blob); }
    map.world.group.add(mesh);
    const [x, z] = a.at || [0, 0];
    map.live.push({ ...a, frames, mesh, blob, x, z, tx: x, tz: z, wait: Math.random() * 3, phase: Math.random() * TAU, frame: 0 });
  }
  for (let i = 0; i < 26; i++) {
    const ang = (i / 26) * TAU, far = map.radius + (i % 3) * 3.2 - 1.5;
    const mesh = billboard(cloud(i + 3), 1 + (i % 4) * 0.22);
    map.world.group.add(mesh);
    map.live.push({ cloud: true, mesh, ang, far, y: -3.4 - (i % 4) * 0.7 });
  }
}
const TAU = Math.PI * 2;

function moveActors(map, dt, time) {
  const tick = Math.floor(time * 2.5);
  for (const a of map.live) {
    a.mesh.rotation.y = state.yaw;
    if (a.cloud) {
      const g = a.ang + time * 0.006;
      a.mesh.position.set(Math.cos(g) * a.far, a.y, Math.sin(g) * a.far);
      continue;
    }
    if (a.orbit) {
      const [cx, cz, rx, rz] = a.orbit, g = a.phase + time * a.speed;
      a.x = cx + Math.cos(g) * rx;
      a.z = cz + Math.sin(g) * rz;
    } else if (a.walk) {
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      if (d > 0.02) {
        const s = Math.min(d, dt * 0.75);
        a.x += (dx / d) * s;
        a.z += (dz / d) * s;
      } else if ((a.wait -= dt) < 0) {
        const turn = Math.floor(Math.random() * 4), nx = Math.round(a.x) + [1, 0, -1, 0][turn], nz = Math.round(a.z) + [0, 1, 0, -1][turn];
        a.wait = Math.random() < 0.7 ? 0 : 1 + Math.random() * 2.5;
        if (map.walkable(map.world.tile(nx, nz), a.walk)) { a.tx = nx; a.tz = nz; }
      }
      // face the way they walk, as seen on screen
      const across = (a.tx - a.x) * Math.cos(state.yaw) - (a.tz - a.z) * Math.sin(state.yaw);
      if (Math.abs(across) > 0.05) a.mesh.scale.x = Math.sign(across);
    }
    const y = a.y ?? map.world.heightAt(a.x, a.z);
    a.mesh.position.set(a.x, y, a.z);
    a.blob?.position.set(a.x, y + 0.02, a.z);
    const moving = a.orbit || a.dance || (a.walk && Math.hypot(a.tx - a.x, a.tz - a.z) > 0.02);
    const f = moving ? (tick + (a.x > 0 ? 1 : 0)) % 2 : 0;
    if (f !== a.frame) { a.frame = f; a.mesh.material.map = a.frames[f].tex; }
  }
}

// --- light ------------------------------------------------------------------
function applyLight() {
  const k = state.nightK, mix = (a, b) => a.clone().lerp(b, k);
  sun.color.copy(mix(DAY.sun, NIGHT.sun));
  sun.intensity = lerp(DAY.sunK, NIGHT.sunK, k);
  sky.color.copy(mix(DAY.up, NIGHT.up));
  sky.groundColor.copy(mix(DAY.down, NIGHT.down));
  sky.intensity = lerp(DAY.skyK, NIGHT.skyK, k);
  lamp.intensity = state.map?.lamp ? 60 * k : 0;
  const tint = mix(DAY.tint, NIGHT.tint);
  for (const b of flat) if (b !== mark) b.material.color.copy(tint);
  state.map?.world.setNight(k);
}

// --- camera -----------------------------------------------------------------
const right = new Vector3(), up = new Vector3(), dir = new Vector3(), at = new Vector3();
function placeCamera() {
  const { yaw, pitch, zoom, w, h } = state;
  dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  right.set(Math.cos(yaw), 0, -Math.sin(yaw));
  up.crossVectors(dir, right);
  at.set(state.x, state.y, state.z);
  // Snap to whole pixels so the art does not shimmer while panning.
  const a = at.dot(right), b = at.dot(up);
  at.addScaledVector(right, Math.round(a * zoom) / zoom - a).addScaledVector(up, Math.round(b * zoom) / zoom - b);
  const shift = viewShift();
  camera.left = -w / 2 / zoom;
  camera.right = w / 2 / zoom;
  camera.top = (h / 2 + shift) / zoom;
  camera.bottom = (-h / 2 + shift) / zoom;
  camera.position.copy(at).addScaledVector(dir, 150);
  camera.up.set(0, 1, 0);
  camera.lookAt(at);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  state.map.world.uCam.value.set(Math.sin(yaw), Math.cos(yaw));
}

// Keep the chosen place clear of the text window at the bottom.
let shiftNow = 0;
function viewShift() {
  const info = $('info');
  const want = info.hidden ? 0 : -Math.round(info.offsetHeight / state.ps / (state.w < state.h ? 2 : 3));
  shiftNow = calm.matches ? want : lerp(shiftNow, want, 0.12);
  return Math.round(shiftNow);
}

function rotate(d) { state.turn += d; }
function setLevel(l) { state.level = Math.max(0, Math.min(3, l)); if (state.level === 0 && !state.place) home(); }
function home() { Object.assign(state.goal, { x: 0, y: state.map.lift, z: 0 }); }

function clampGoal() {
  const r = Math.hypot(state.goal.x, state.goal.z), m = state.map.radius - 3;
  if (r > m) { state.goal.x *= m / r; state.goal.z *= m / r; }
}

// --- places -----------------------------------------------------------------
const pins = new Map();
function buildPins() {
  $('pins').replaceChildren();
  pins.clear();
  for (const p of state.map.places) {
    const b = document.createElement('button');
    b.className = 'pin';
    b.innerHTML = '<span></span><i></i>';
    b.onclick = () => select(p.id);
    $('pins').append(b);
    pins.set(p.id, b);
  }
}

// Screen areas already in use by the title, the menu and the controls.
const reserved = () => ['banner', 'menu', 'camera'].map((id) => { const r = $(id).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });

const v = new Vector3();
function movePins() {
  const taken = reserved();
  const order = [...state.map.places].sort((a, b) => (b.id === state.place) - (a.id === state.place) || (b.enter ? 1 : 0) - (a.enter ? 1 : 0));
  const infoTop = $('info').hidden ? innerHeight - 60 : $('info').offsetTop;
  for (const p of order) {
    const b = pins.get(p.id);
    v.set(...p.at);
    // Mountains sink when they are in front of the viewer: their label goes down with them.
    if (p.id === 'snowRing' || p.id === 'innerRing') {
      const f = (p.at[0] * Math.sin(state.yaw) + p.at[2] * Math.cos(state.yaw)) / Math.hypot(p.at[0], p.at[2]);
      if (f > 0.2) v.y = 2.4;
    }
    v.project(camera);
    const x = ((v.x + 1) / 2) * innerWidth, y = ((1 - v.y) / 2) * innerHeight;
    const on = p.id === state.place;
    const w = b._w || (b._w = b.offsetWidth || 90);
    const top = y - (on ? 14 : 0);
    const box = [x - w / 2 - 3, top - 64, x + w / 2 + 3, top - 28];
    const hit = box[0] < 0 || box[2] > innerWidth || box[1] < 0 || taken.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1]);
    b.classList.toggle('on', on);
    b.classList.toggle('mute', hit && !on);
    b.style.transform = `translate(${Math.round(x)}px,${Math.round(top)}px) translate(-50%,-100%)`;
    b.style.visibility = x < 0 || x > innerWidth || y < 20 || y > infoTop + 20 ? 'hidden' : 'visible';
    if (!hit) taken.push(box);
  }
}

function showInfo() {
  const p = state.map.places.find((q) => q.id === state.place);
  $('info').hidden = !p;
  document.body.classList.toggle('reading', !!p);
  mark.visible = !!p;
  if (!p) return;
  const [name, text] = t.places[p.id];
  $('i-name').textContent = name;
  $('i-text').textContent = text;
  $('i-count').textContent = `${state.map.places.indexOf(p) + 1} / ${state.map.places.length}`;
  $('i-enter').hidden = !p.enter;
  pointAt(...p.at);
}

function select(id, move = true) {
  const p = state.map.places.find((q) => q.id === id);
  state.place = p ? id : null;
  if (p) {
    if (move) {
      const [x, y, z] = p.look || p.at;
      Object.assign(state.goal, { x, y: Math.min(y, 5), z });
      state.level = p.zoom;
    }
    setTile(state.map.world.tile(Math.round(p.at[0]), Math.round(p.at[2])), false);
  }
  showInfo();
}

function step(d) {
  const list = state.map.places, i = list.findIndex((p) => p.id === state.place);
  select(list[(i + d + list.length) % list.length].id);
}

function setTile(tile, visible = true) {
  state.tile = tile || null;
  cursor.visible = !!tile && visible;
  if (!tile) { $('ground').hidden = true; return; }
  const h = state.map.world.heightAt(tile.x, tile.z);
  cursor.position.set(tile.x, h + 0.04, tile.z);
  $('ground').hidden = false;
  $('g-name').textContent = t.terrain[tile.terrain] || '';
  $('g-height').textContent = `${t.ui.height} ${(Math.round(h * 2) / 2).toLocaleString(document.documentElement.lang)}`;
}

async function open(id, { quiet } = {}) {
  if (state.busy) return;
  state.busy = true;
  $('fade').classList.remove('off');
  await new Promise((r) => setTimeout(r, quiet || calm.matches ? 0 : 380));
  if (state.map) scene.remove(state.map.world.group);
  if (!maps[id]) { maps[id] = MAKERS[id](); buildActors(maps[id]); }
  state.map = maps[id];
  state.id = id;
  state.place = null;
  scene.add(state.map.world.group);
  const r = state.map.radius;
  sun.position.set(-r * 0.75, r * 1.25, r * 0.42);
  const s = sun.shadow.camera;
  Object.assign(s, { left: -r * 1.05, right: r * 1.05, top: r * 1.05, bottom: -r * 1.05, near: 1, far: r * 4 });
  s.updateProjectionMatrix();
  renderer.shadowMap.needsUpdate = true;
  if (state.map.lamp) lamp.position.set(...state.map.lamp);
  state.level = 0;
  home();
  Object.assign(state, state.goal, { zoom: zoomFor(0) });
  buildPins();
  setTile(null);
  applyLight();
  write();
  if (location.hash.slice(1) !== id) history.replaceState(null, '', `#${id}`);
  $('fade').classList.add('off');
  state.busy = false;
}

// --- words ------------------------------------------------------------------
const icon = (d) => `<svg viewBox="0 0 13 13" shape-rendering="crispEdges" fill="none" stroke="currentColor" stroke-width="2">${d}</svg>`;
const ICONS = {
  left: icon('<path d="M4 3h5v1h2v5H9v2H4" /><path d="M5 0v6L1 3Z" fill="currentColor" stroke="none"/>'),
  right: icon('<path d="M9 3H4v1H2v5h2v2h5" /><path d="M8 0v6l4-3Z" fill="currentColor" stroke="none"/>'),
  in: icon('<path d="M6.5 1v11M1 6.5h11"/>'), out: icon('<path d="M1 6.5h11"/>'), tilt: icon('<path d="M1 4 6 1l6 3M1 8h11M1 11h11"/>'),
  night: icon('<path d="M5 1H3v2H1v7h2v2h7v-2h2V8H8V6H6V3H5Z" fill="currentColor" stroke="none"/>'),
  day: icon('<path d="M4 4h5v5H4zM6 0h1v2H6zM6 11h1v2H6zM0 6h2v1H0zM11 6h2v1h-2zM2 2h1v1H2zM10 2h1v1h-1zM2 10h1v1H2zM10 10h1v1h-1z" fill="currentColor" stroke="none"/>'),
};

function write() {
  const u = t.ui;
  document.documentElement.lang = t.code;
  document.title = u.docTitle;
  $('title').textContent = t.maps[state.id][0];
  $('subtitle').textContent = t.maps[state.id][1];
  for (const k of ['places', 'kings', 'about', 'back']) $(`b-${k}`).textContent = u[k];
  $('b-back').hidden = state.id === 'kingdom';
  $('b-lang').textContent = t.label;
  $('b-lang').lang = t.code;
  $('b-lang').setAttribute('aria-label', `${u.language}: ${t.label}`);
  for (const [id, k] of [['c-left', 'left'], ['c-right', 'right'], ['c-in', 'in'], ['c-out', 'out'], ['c-tilt', 'tilt']]) {
    $(id).innerHTML = ICONS[k];
    $(id).title = u[k];
    $(id).setAttribute('aria-label', u[k]);
  }
  const n = state.night ? 'day' : 'night';
  $('c-night').innerHTML = `${ICONS[n]}<span class="t"></span>`;
  $('c-night').lastChild.textContent = u[n];
  $('c-night').setAttribute('aria-label', u[n]);
  $('north').textContent = u.north;
  $('map').setAttribute('aria-label', u.mapLabel);
  $('i-prev').textContent = u.prev;
  $('i-next').textContent = u.next;
  $('i-enter').textContent = u.enter;
  $('i-close').textContent = $('p-close').textContent = u.close;
  for (const [id, b] of pins) { b.firstChild.textContent = t.places[id][0]; b._w = 0; }
  if (state.tile) setTile(state.tile, cursor.visible);
  showInfo();
}

const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
function panel(title, ...body) {
  $('p-title').textContent = title;
  $('p-body').replaceChildren(...body);
  $('panel').showModal();
  $('panel').scrollTop = 0;
}

function choices(items) {
  const ul = el('ul', '', 'list');
  for (const { text, lang, current, go } of items) {
    const b = el('button', text), li = el('li');
    if (lang) b.lang = lang;
    if (current) b.setAttribute('aria-current', 'true');
    b.onclick = () => { $('panel').close(); go(); };
    li.append(b);
    ul.append(li);
  }
  return ul;
}

function showPlaces() {
  const body = [];
  for (const id of ['kingdom', 'kalapa']) {
    body.push(el('h3', t.maps[id][0]));
    body.push(choices(PLACE_IDS[id].map((p) => ({
      text: t.places[p][0], current: id === state.id && p === state.place,
      go: async () => { if (id !== state.id) await open(id); select(p); },
    }))));
  }
  panel(t.ui.places, ...body);
}
const PLACE_IDS = {
  kingdom: ['kalapa', 'snowRing', 'petals', 'principalities', 'villages', 'rivers', 'innerRing'],
  kalapa: ['palace', 'king', 'walls', 'pavilions', 'treasures', 'nearLake', 'lotusLake', 'grove', 'mandala', 'peaks', 'innerRing'],
};

function showKings() {
  const list = (names, dated) => {
    const ol = el('ol', '', 'kings');
    names.forEach(([sa, bo, from, to], i) => {
      const li = el('li'), d = el('div');
      li.append(el('b', String(i + 1)), d);
      d.append(el('span', t.kings.names?.[dated ? i + 7 : i] || sa), el('small', dated && from ? `${bo}, ${from}\u2013${to || ''}` : bo));
      const y = new Date().getFullYear();
      if (dated && from <= y && y < to) { li.className = 'now'; d.append(el('small', t.kings.now)); }
      ol.append(li);
    });
    return ol;
  };
  const link = el('p');
  const a = el('a', 'Tibetan Buddhist Encyclopedia');
  a.href = 'https://www.tibetanbuddhistencyclopedia.com/en/wiki/Kings_of_Shambhala';
  link.append(`${t.about.source}: `, a);
  panel(t.kings.title, el('p', t.kings.intro), el('h3', t.kings.dharma), list(DHARMA_KINGS), el('h3', t.kings.kalki), el('p', t.kings.kalkiNote), list(KALKI_KINGS, true), link);
}

function showAbout() {
  const src = el('ul');
  for (const [text, url] of [
    ['kalachakranet.org: Shambhala', 'https://kalachakranet.org/kalachakra_tantra_shambhala.html'],
    ['mandalas.life: Description of the Kingdom of Shambhala', 'https://mandalas.life/2018/description-of-the-kingdom-of-shambhala'],
    ['Himalayan Art Resources: Shambhala, item 2174', 'https://www.himalayanart.org/items/2174'],
    ['Study Buddhism: Shambhala, Myths and Reality', 'https://studybuddhism.com/en/advanced-studies/history-culture/shambhala/shambhala-myths-and-reality'],
    ['Wikipedia: Kalapa', 'https://en.wikipedia.org/wiki/Kalapa'],
  ]) { const li = el('li'), a = el('a', text); a.href = url; li.append(a); src.append(li); }
  const keys = el('p', t.about.controls);
  panel(t.about.title, ...t.about.text.map((x) => el('p', x)), el('h3', t.about.controlsTitle), keys, el('h3', t.about.source), src);
}

// --- input ------------------------------------------------------------------
const touches = new Map();
let drag = null, pinch = 0;
function pan(dx, dy) {
  const k = 1 / (state.ps * state.zoom);
  const rx = Math.cos(state.yaw), rz = -Math.sin(state.yaw), fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
  const a = -dx * k, b = (-dy * k) / Math.sin(state.pitch);
  state.goal.x += rx * a + fx * b;
  state.goal.z += rz * a + fz * b;
  clampGoal();
  Object.assign(state, { x: state.goal.x, z: state.goal.z });
}
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 1) drag = { x: e.clientX, y: e.clientY, far: 0 };
  if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); if (drag) drag.far = 99; }
});
canvas.addEventListener('pointermove', (e) => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 2) {
    const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (d > pinch * 1.35) { setLevel(state.level + 1); pinch = d; } else if (d < pinch / 1.35) { setLevel(state.level - 1); pinch = d; }
    return;
  }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.far += Math.abs(dx) + Math.abs(dy);
  if (drag.far > 8) { canvas.classList.add('drag'); pan(dx, dy); }
  drag.x = e.clientX;
  drag.y = e.clientY;
});
function release(e) {
  const had = touches.delete(e.pointerId);
  canvas.classList.remove('drag');
  if (had && e.type === 'pointerup' && drag && drag.far <= 8 && touches.size === 0) tap(e.clientX, e.clientY);
  if (touches.size === 1) { const [p] = touches.values(); drag = { x: p[0], y: p[1], far: 99 }; }
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

const ndc = new Vector2();
function tap(x, y) {
  const hit = state.map.world.pick(ndc.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
  if (!hit) { select(null); setTile(null); return; }
  select(hit.place, false);
  if (hit.place && state.place) {
    // Point at what was touched, not at the usual spot for this place.
    const h = state.map.world.heightAt(hit.tile.x, hit.tile.z);
    if (!['palace', 'kalapa', 'king', 'treasures'].includes(hit.place)) pointAt(hit.tile.x, h + 1.6, hit.tile.z);
  }
  setTile(hit.tile);
}

let wheelAt = 0;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (e.timeStamp - wheelAt < 180 || Math.abs(e.deltaY) < 4) return;
  wheelAt = e.timeStamp;
  setLevel(state.level + (e.deltaY < 0 ? 1 : -1));
}, { passive: false });

function moveCursor(sx, sy) {
  // Arrow keys move along the tiles, matched to the current view.
  const c = Math.round(Math.cos(state.yaw - Math.PI / 4)), s = Math.round(Math.sin(state.yaw - Math.PI / 4));
  const [a, b] = [sx * c + sy * s, -sx * s + sy * c];
  const from = state.tile || { x: Math.round(state.goal.x), z: Math.round(state.goal.z) };
  const next = state.map.world.tile(from.x + a, from.z + b);
  if (!next) return;
  setTile(next);
  Object.assign(state.goal, { x: next.x, y: Math.min(5, state.map.world.heightAt(next.x, next.z)), z: next.z });
  if (state.level === 0) state.level = 1;
}

addEventListener('keydown', (e) => {
  if ($('panel').open || e.ctrlKey || e.metaKey || e.altKey) return;
  const onButton = e.target.closest?.('button');
  const k = e.key.toLowerCase();
  const act = {
    arrowright: () => moveCursor(1, 0), arrowleft: () => moveCursor(-1, 0), arrowdown: () => moveCursor(0, 1), arrowup: () => moveCursor(0, -1),
    q: () => rotate(-1), e: () => rotate(1), '+': () => setLevel(state.level + 1), '=': () => setLevel(state.level + 1), '-': () => setLevel(state.level - 1),
    t: toggleTilt, n: toggleNight, ',': () => step(-1), '.': () => step(1), escape: () => (state.place ? select(null) : state.id !== 'kingdom' && open('kingdom')),
    ...(onButton ? {} : { enter: () => { if (state.place === 'kalapa' && $('i-enter').hidden === false) open('kalapa'); else if (state.tile?.place) { select(state.tile.place, false); cursor.visible = true; } } }),
  }[k];
  if (act) { e.preventDefault(); act(); }
});

function toggleTilt() { state.tilt = 1 - state.tilt; }
function toggleNight() { state.night = !state.night; store.set('night', state.night ? '1' : '0'); paintSky(); write(); }

$('c-left').onclick = () => rotate(-1);
$('c-right').onclick = () => rotate(1);
$('c-in').onclick = () => setLevel(state.level + 1);
$('c-out').onclick = () => setLevel(state.level - 1);
$('c-tilt').onclick = toggleTilt;
$('c-night').onclick = toggleNight;
$('b-back').onclick = () => open('kingdom');
$('b-places').onclick = showPlaces;
$('b-kings').onclick = showKings;
$('b-about').onclick = showAbout;
$('b-lang').onclick = () => panel(t.ui.language, choices(LANGS.map((l) => ({
  text: l.label, lang: l.code, current: l.code === t.code,
  go: async () => { await load(l.code); store.set('lang', l.code); write(); },
}))));
$('i-prev').onclick = () => step(-1);
$('i-next').onclick = () => step(1);
$('i-enter').onclick = () => open('kalapa');
$('i-close').onclick = () => { select(null); canvas.focus({ preventScroll: true }); };
$('p-close').onclick = () => $('panel').close();
$('panel').onclick = (e) => { if (e.target === $('panel')) $('panel').close(); };
addEventListener('hashchange', () => { const id = location.hash.slice(1); if (MAKERS[id] && id !== state.id) open(id); });
addEventListener('resize', () => { resize(); for (const b of pins.values()) b._w = 0; });
document.fonts.addEventListener?.('loadingdone', () => { for (const b of pins.values()) b._w = 0; });

// --- loop -------------------------------------------------------------------
let last = 0, flow = -1;
function frame(ms) {
  const time = ms / 1000, dt = Math.min(0.05, time - last);
  last = time;
  const k = calm.matches ? 1 : 1 - Math.exp(-dt * 7);
  state.yaw = lerp(state.yaw, Math.PI / 4 + (state.turn * Math.PI) / 2, k);
  state.pitch = lerp(state.pitch, TILTS[state.tilt], k);
  state.zoom = lerp(state.zoom, zoomFor(state.level), k);
  for (const c of ['x', 'y', 'z']) state[c] = lerp(state[c], state.goal[c], k);
  const night = state.night ? 1 : 0;
  if (state.nightK !== night) {
    state.nightK = Math.abs(state.nightK - night) < 0.01 ? night : lerp(state.nightK, night, k);
    applyLight();
  }
  placeCamera();
  moveActors(state.map, calm.matches ? 0 : dt, calm.matches ? 0 : time);
  const f = calm.matches ? 0 : Math.floor(time * 5);
  if (f !== flow) { flow = f; state.map.world.flow(f); }
  mark.rotation.y = state.yaw;
  mark.position.y = markY + (calm.matches ? 0 : Math.floor(Math.abs(Math.sin(time * 3)) * 4) / 10);
  cursor.material.opacity = 0.35 + 0.15 * Math.sin(time * 5);
  $('needle').style.transform = `rotate(${state.yaw}rad)`;
  movePins();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

async function start() {
  await load(pickLanguage(store.get('lang')));
  if (!renderer) {
    $('fail').textContent = t.ui.noWebgl;
    $('fail').hidden = false;
    $('fade').classList.add('off');
    return;
  }
  resize();
  const id = location.hash.slice(1);
  await open(MAKERS[id] ? id : 'kingdom', { quiet: true });
  requestAnimationFrame(frame);
}
start();
