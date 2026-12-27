import {
  CanvasTexture, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, OrthographicCamera, PCFShadowMap, PlaneGeometry, PointLight, Scene, Vector2, Vector3, WebGLRenderer,
} from '../vendor/three.min.js';
import { kingdom, kalapa, pass } from './maps.js';
import { cloud } from './textures.js';
import { animate, boat, deer, DEFAULT, elephant, person, randomLook } from './people.js';
import { nearestOpen, open as free, reach, route } from './walk.js';
import { load, pickLanguage, t } from './i18n.js';
import { portrait } from './studio.js';
import * as audio from './audio.js';
import { $, el, icon, store } from './dom.js';
import { hint, showCreator, showJournal, showMore, showPerspective, showPlaces, showPractice } from './windows.js';
import { practice } from './practice.js';
import { follow, writeGuide } from './guide.js';
import { BEINGS, startOf } from './beings.js';
import * as arrival from './arrival.js';
import * as walk from './walkview.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const lerp = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;

// --- renderer ---------------------------------------------------------------
const canvas = $('map');
let renderer;
try { renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch { /* reported in start() */ }

const scene = new Scene();
const above = new OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
let camera = above; // or the walker's own eyes
const sun = new DirectionalLight(0xffffff, 1);
const sky = new HemisphereLight(0xffffff, 0x888888, 1);
const lamp = new PointLight(0xffc877, 0, 34, 1.1);
scene.add(sun, sun.target, sky, lamp);
if (renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
}
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.normalBias = 0.04;
sun.shadow.bias = -0.0006;

const TILTS = [0.6, 0.98]; // two camera heights, as in the classics
const MAKERS = { pass, kingdom, kalapa };
const maps = {};
const DAY = {
  sun: new Color('#fff0cf'), sunK: 2.7, up: new Color('#c9d8ff'), down: new Color('#a07f78'), skyK: 1.75, tint: new Color('#ffffff'),
  back: ['#3a5b9c', '#6286bd', '#93b0d2', '#c9cfdd', '#efd9cd'],
};
const NIGHT = {
  sun: new Color('#8ea6ff'), sunK: 0.85, up: new Color('#4a5cae'), down: new Color('#33254f'), skyK: 1.35, tint: new Color('#6f78b4'),
  back: ['#0c0f2b', '#161a42', '#25265a', '#3d346c', '#614a78'],
};

const state = {
  map: null, id: null, night: store.get('night') === '1', nightK: 0, turn: 0, yaw: Math.PI / 4, tilt: 0, pitch: TILTS[0],
  level: 2, zoom: 40, x: 0, y: 0, z: 0, goal: { x: 0, y: 0, z: 0 }, follow: true, w: 0, h: 0, busy: false, spot: null, dream: null, walk: store.get('view') === 'eyes',
};
state.nightK = state.night ? 1 : 0;
const seen = new Set(JSON.parse(store.get('seen') || '[]'));

export const game = {
  state, seen, look: { ...DEFAULT, ...JSON.parse(store.get('look') || '{}') },
  get map() { return state.map; },
};

function resize() {
  state.w = innerWidth;
  state.h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(state.w, state.h, false);
  paintSky();
  if (state.map) state.zoom = zoomFor(state.level);
}

function paintSky() {
  const c = $('sky'), w = (c.width = innerWidth), h = (c.height = innerHeight), g = c.getContext('2d');
  const dark = state.night || state.dream, fill = g.createLinearGradient(0, 0, 0, h);
  const { back } = dark ? NIGHT : DAY;
  walk.paintDome(back, dark);
  back.forEach((k, i, a) => fill.addColorStop(i / (a.length - 1), k));
  g.fillStyle = fill;
  g.fillRect(0, 0, w, h);
  if (!dark) return;
  const frac = (v) => v - Math.floor(v);
  for (let i = 0; i < (w * h) / 3200; i++) {
    g.fillStyle = i % 5 ? '#aab4e8' : '#fff3c4';
    g.globalAlpha = 0.4 + frac(Math.sin(i * 12.9) * 999) * 0.6;
    g.beginPath();
    g.arc(frac(Math.sin(i * 91.7) * 9999) * w, frac(Math.sin(i * 37.3) * 9999) * h * 0.85, 0.5 + frac(Math.sin(i * 5.1) * 99) * 0.9, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
}

// Screen pixels per tile for each zoom level. Level 0 shows the whole map.
function zoomFor(level) {
  if (state.dream === 'bed') return Math.min(state.w, state.h) / 3.1;
  if (state.dream) return Math.min(state.w, state.h) / 13;
  const portrait = state.w < state.h, small = Math.min(state.w, state.h) < 600 ? 0.8 : 1, r = state.map.radius;
  const fit = Math.min(state.w / (r * 2 * (portrait ? 0.74 : 1)), (state.h * (portrait ? 0.8 : 1)) / (r * 1.34));
  return [fit, ...[0.36, 0.62, 1].map((k) => Math.max(fit * 1.15, (k * 92 * small) / Math.sqrt(state.map.scale)))][level];
}

// --- people, animals and clouds ----------------------------------------------
const shadowGeo = new PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2);
const shadowMat = new MeshBasicMaterial({ color: 0x1b1030, transparent: true, opacity: 0.3, depthWrite: false, map: softDisc() });
function softDisc() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  f.addColorStop(0, '#fff'); f.addColorStop(0.6, '#ffffffcc'); f.addColorStop(1, '#fff0');
  g.fillStyle = f; g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}
function stand(figure, size, group) {
  const g = new Group(), blob = new Mesh(shadowGeo, shadowMat);
  blob.position.y = 0.025;
  blob.scale.setScalar(size > 1.5 ? 2.4 : 1.15);
  figure.traverse((o) => { o.castShadow = false; });
  g.add(figure, blob);
  g.scale.setScalar(size > 1.5 ? size / 2 : size);
  group.add(g);
  return g;
}
game.stand = (figure, size) => stand(figure, size, scene);
const KING = { skin: 1, hair: 'long', hairColor: 0, beard: 'short', robe: 'chuba', color: 1, trim: 3, hat: 'crown', cape: '#d9992b', mala: false, build: 1 };
const GUARD = { skin: 2, hair: 'short', hairColor: 0, robe: 'chuba', color: 1, trim: 3, hat: 'helmet', armor: true, spear: true, mala: false };
const DANCERS = [5, 8, 0, 4].map((color, i) => ({ skin: 1 + (i % 3), hair: 'topknot', hairColor: 0, robe: 'dress', color, trim: 3, hat: 'crown', lady: true, mala: false }));
const cloudMats = [];

/** Someone who walks by. Every third one is not human. */
const SPIRITS = ['naga', 'gandharva', 'garuda', 'apsara', 'yaksha', 'snowlion', 'kinnari', 'asura'];
function passer(rand, i) {
  const look = { ...randomLook(rand, { being: false }), mala: false };
  return i % 3 ? look : { ...look, ...startOf(SPIRITS[(i / 3) % SPIRITS.length], look.form), hat: 'none' };
}

function buildActors(map) {
  const group = map.world.group, rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  map.live = [];
  let n = 0;
  for (const a of map.actors) {
    const cfg = a.guard ? GUARD : a.dancer ? DANCERS[n++ % 4] : a.look !== undefined ? passer(rand, a.look) : null;
    const figure = cfg ? person(cfg) : { deer, elephant, boat }[a.beast]();
    const size = map.scale * (a.scale || (a.beast === 'elephant' ? 1.7 : 0.9));
    const mesh = a.orbit ? figure : stand(figure, size, group);
    if (a.orbit) { mesh.scale.setScalar(1.15); mesh.traverse((o) => { o.castShadow = false; }); group.add(mesh); }
    const [x, z] = a.at || [0, 0];
    mesh.rotation.y = a.turn || 0;
    map.live.push({ ...a, cfg, figure, mesh, x, z, tx: x, tz: z, wait: rand() * 3, phase: rand() * TAU });
  }
  for (const s of map.spots) {
    const [x, z] = s.at, y = map.world.heightAt(x, z);
    s.y = y;
    if (s.who) {
      s.figure = person(s.who);
      s.mesh = stand(s.figure, map.scale * (s.scale || 1), group);
      s.mesh.position.set(x, y, z);
      map.live.push({ npc: s, figure: s.figure, mesh: s.mesh, x, z, phase: rand() * TAU });
    }
    s.top = s.mark || [x, y + (s.up || (s.who ? 1.42 * map.scale * (s.scale || 1) : s.thing ? 1.8 : 0.5)), z];
  }
  if (map.throne) {
    const king = person(KING), [x, y, z] = map.throne;
    animate(king, 'sit', 0);
    king.scale.setScalar(1.15);
    king.position.set(x, y, z);
    group.add(king);
    map.live.push({ still: 'sit', figure: king, mesh: king, x, z, phase: 0 });
  }
  for (let i = 0; i < 26; i++) {
    const img = cloud(i + 3), size = 1 + (i % 4) * 0.22;
    const m = new MeshBasicMaterial({ map: img.tex, transparent: true, depthWrite: false });
    const mesh = new Mesh(new PlaneGeometry(img.w * size, img.h * size), m);
    cloudMats.push(m);
    group.add(mesh);
    map.live.push({ cloud: true, mesh, ang: (i / 26) * TAU, far: map.radius + (i % 3) * 3.2 - 1.5, y: -3.4 - (i % 4) * 0.7 });
  }
}

const baseYaw = () => Math.PI / 4 + (state.turn * Math.PI) / 2;
const turnTo = (mesh, want, k) => { const d = ((want - mesh.rotation.y + Math.PI * 3) % TAU) - Math.PI; mesh.rotation.y += d * k; };

function moveActors(map, dt, time) {
  const front = walk.active() ? baseYaw() : state.yaw; // people do not turn with the walker's head
  for (const a of map.live) {
    if (a.cloud) {
      const g = a.ang + time * 0.006;
      a.mesh.rotation.y = state.yaw;
      a.mesh.position.set(Math.cos(g) * a.far, a.y, Math.sin(g) * a.far);
      continue;
    }
    if (a.still) { animate(a.figure, a.still, time); continue; }
    if (a.npc) {
      const s = a.npc, d = Math.hypot(hero.x - a.x, hero.z - a.z), talking = state.spot === s;
      if (!s.pose || talking) turnTo(a.mesh, d < 3.5 ? Math.atan2(hero.x - a.x, hero.z - a.z) : front, Math.min(1, dt * 5));
      animate(a.figure, s.pose || (talking ? 'talk' : 'idle'), time + a.phase);
      continue;
    }
    if (a.orbit) {
      const [cx, cz, rx, rz] = a.orbit, g = a.phase + time * a.speed;
      a.x = cx + Math.cos(g) * rx;
      a.z = cz + Math.sin(g) * rz;
      a.mesh.position.set(a.x, a.y + Math.sin(time * 1.3 + a.phase) * 0.03, a.z);
      a.mesh.rotation.y = Math.atan2(-Math.sin(g) * rx * a.speed, Math.cos(g) * rz * a.speed);
      continue;
    }
    let moving = false;
    if (state.spot?.live === a) {
      turnTo(a.mesh, Math.atan2(hero.x - a.x, hero.z - a.z), Math.min(1, dt * 7));
      animate(a.figure, 'talk', time + a.phase);
      continue;
    }
    if (a === near.walker && !hero.step) { turnTo(a.mesh, Math.atan2(hero.x - a.x, hero.z - a.z), Math.min(1, dt * 5)); animate(a.figure, 'idle', time + a.phase); continue; }
    if (a.walk) {
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      if (d > 0.02) {
        const s = Math.min(d, dt * (a.beast ? 0.6 : 0.95));
        a.x += (dx / d) * s;
        a.z += (dz / d) * s;
        turnTo(a.mesh, Math.atan2(dx, dz), Math.min(1, dt * 8));
        moving = true;
      } else if ((a.wait -= dt) < 0) {
        const turn = Math.floor(Math.random() * 4), nx = Math.round(a.x) + [1, 0, -1, 0][turn], nz = Math.round(a.z) + [0, 1, 0, -1][turn];
        const next = map.world.tile(nx, nz), from = map.world.tile(Math.round(a.x), Math.round(a.z));
        a.wait = Math.random() < 0.6 ? 0 : 1 + Math.random() * 3;
        if (free(next) && Math.abs(next.h - from.h) < 0.3 && Math.hypot(nx - hero.x, nz - hero.z) > 0.8) { a.tx = nx; a.tz = nz; }
      }
    }
    a.mesh.position.set(a.x, a.y ?? map.world.heightAt(a.x, a.z), a.z);
    animate(a.figure, a.dancer ? 'dance' : moving ? 'walk' : 'idle', time * (moving ? 0.8 : 1) + a.phase);
  }
}

// --- the walker ---------------------------------------------------------------
const hero = { x: 0, z: 0, y: 0, mesh: null, figure: null, path: [], step: null, t: 0, pose: 'idle', facing: 0, then: null, tile: null, pace: 1 };
game.hero = hero;
const keys = new Set();

game.dress = (look) => {
  Object.assign(game.look, look);
  store.set('look', JSON.stringify(game.look));
  body(game.look, true);
};
function body(look, awake) {
  if (hero.mesh) { hero.mesh.removeFromParent(); hero.figure.traverse((o) => o.geometry?.dispose()); }
  hero.figure = person(look, { hero: awake });
  hero.mesh = new Group();
  const blob = new Mesh(shadowGeo, shadowMat);
  blob.position.y = 0.03;
  blob.scale.setScalar(1.25);
  hero.figure.traverse((o) => { o.castShadow = false; });
  hero.mesh.add(hero.figure, blob);
  hero.blob = blob;
  scene.add(hero.mesh);
  if (state.map) hero.mesh.scale.setScalar(state.map.scale);
}

function putHero(tile, facing) {
  hero.tile = tile;
  hero.path = [];
  hero.step = hero.then = null;
  hero.pace = 1;
  hero.pose = 'idle';
  Object.assign(hero, { x: tile.x, z: tile.z, y: state.map.world.heightAt(tile.x, tile.z) });
  if (facing !== undefined) hero.facing = facing;
  if (state.walk) walk.settle(facing);
}

const WALK = 3.3; // tiles a second
function moveHero(dt, time) {
  if (state.dream === 'bed') return;
  if (walk.active() && walk.steering() && !state.spot && !state.busy) { hero.path = []; hero.then = hero.step = null; }
  if (walk.active() && !hero.step && !hero.path.length) {
    hero.moving = walk.move(dt);
    hero.mesh.position.set(hero.x, hero.y, hero.z);
    if (state.follow) Object.assign(state.goal, { x: hero.x, y: hero.y + 0.6 * state.map.scale, z: hero.z });
    return;
  }
  hero.moving = !!hero.step;
  let left = dt * WALK * hero.pace;
  while (left > 0) {
    if (!hero.step) {
      const next = hero.path.shift() || (state.spot || state.dream || $('panel').open ? null : keyStep());
      if (!next) break;
      hero.step = { from: { x: hero.x, z: hero.z }, to: next, a: state.map.world.heightAt(hero.x, hero.z), b: state.map.world.heightAt(next.x, next.z) };
      hero.t = 0;
      hero.pose = 'walk';
      state.follow = true;
    }
    const s = hero.step, need = 1 - hero.t, k = Math.min(need, left);
    hero.t += k;
    left -= k;
    hero.x = lerp(s.from.x, s.to.x, hero.t);
    hero.z = lerp(s.from.z, s.to.z, hero.t);
    const high = Math.abs(s.b - s.a) > 0.2;
    hero.y = high ? lerp(s.a, s.b, Math.min(1, Math.max(0, hero.t * 1.6 - (s.b > s.a ? 0.1 : 0.5)))) + Math.sin(hero.t * Math.PI) * 0.28 : lerp(s.a, s.b, hero.t);
    hero.facing = Math.atan2(s.to.x - s.from.x, s.to.z - s.from.z);
    if (hero.t >= 1) {
      hero.tile = s.to;
      hero.step = null;
      if (!hero.path.length) { const go = hero.then; hero.then = null; go?.(); }
    }
  }
  if (!hero.step && hero.pose === 'walk') hero.pose = 'idle';
  hero.mesh.position.set(hero.x, hero.y, hero.z);
  turnTo(hero.mesh, hero.facing, Math.min(1, dt * 14));
  animate(hero.figure, hero.pose, time);
  if (state.follow && !state.dream) Object.assign(state.goal, { x: hero.x, y: hero.y + 0.6 * state.map.scale, z: hero.z });
}

/** The keys and the thumb stick take over from any path. */
game.freeWalk = () => {
  hero.path = [];
  hero.then = hero.step = null;
  if (state.spot) closeSpot();
};
function keyStep() {
  const sx = keys.has('arrowright') - keys.has('arrowleft'), sy = keys.has('arrowdown') - keys.has('arrowup');
  if (!sx && !sy) return null;
  // Arrows follow the diagonals of the picture, matched to the current view.
  const q = Math.PI / 4 + (state.turn * Math.PI) / 2 - Math.PI / 4, c = Math.round(Math.cos(q)), s = Math.round(Math.sin(q));
  const [u, v] = sx ? [sx, 0] : [0, sy], x = hero.tile.x + u * c + v * s, z = hero.tile.z - u * s + v * c;
  const next = state.map.world.tile(x, z);
  hero.facing = Math.atan2(x - hero.tile.x, z - hero.tile.z);
  if (next?.spot) { keys.clear(); openSpot(next.spot); return null; }
  return free(next) && Math.abs(next.h - hero.tile.h) <= 1.05 ? next : null;
}

/** Spots with someone or something on them are visited from the tile beside. */
const taken = (s) => !free(state.map.world.tile(...s.at));
const spotOf = (id) => state.map.spots.find((s) => s.id === id);
const beside = (s) => { const [x, z] = s.at, t = hero.tile, d = Math.abs(t.x - x) + Math.abs(t.z - z); return d <= 1 && !hero.step; };

function goTo(tile, near, then) {
  const from = hero.step ? hero.step.to : hero.tile;
  let path = route(state.map.world, from, tile, near);
  if (!path && !near) {
    const best = nearestOpen(state.map.world, tile.x, tile.z, state.map.reach);
    if (best && Math.hypot(best.x - tile.x, best.z - tile.z) < 4) path = route(state.map.world, from, best);
  }
  if (!path) return false;
  state.follow = true;
  hero.path = path;
  hero.then = then || null;
  if (hero.pose !== 'walk') hero.pose = 'idle';
  if (!path.length && !hero.step) { hero.then = null; then?.(); }
  return true;
}

game.goTo = goTo;

/** Walk up to a spot and open it. */
function visit(id) {
  const s = spotOf(id);
  if (!s) return;
  closeSpot();
  if (beside(s)) return openSpot(id);
  const ok = goTo(state.map.world.tile(...s.at), taken(s), () => openSpot(id));
  if (!ok) jump(id);
}

function sideOf(s) {
  const [x, z] = s.at;
  return taken(s) ? nearestOpen(state.map.world, x + Math.sin(state.yaw) * 0.6, z + Math.cos(state.yaw) * 0.6, state.map.reach) : state.map.world.tile(x, z);
}

/** With the walker's own eyes, great things are looked at from the front and not from their side. */
const frontOf = (s) => (state.walk && s.mark ? nearestOpen(state.map.world, s.mark[0], s.mark[2] + 2.6, state.map.reach) : sideOf(s));

/** Go straight to a spot, on either map. */
async function jump(id, map = state.id) {
  if (map !== state.id) await open(map, { spot: id });
  else { const s = spotOf(id); putHero(frontOf(s)); }
  state.follow = true;
  if (state.level === 0) state.level = 2;
  openSpot(id);
}
game.jump = jump;
game.visit = visit;

// --- spots -------------------------------------------------------------------
export const words = (s) => (s.words ? s.words() : s.live ? [beingName(s.who), t.passers[s.line]] : t.spots[s.id] || t.places[s.id]);
const say = (text) => text.replaceAll('{name}', game.look.name || t.ui.traveller);
let chat = { asked: [], text: null, closed: false }; // how far the conversation has gone

function openSpot(id) {
  const s = spotOf(id);
  if (!s) return;
  state.spot = s;
  chat = { asked: [], text: null, closed: false };
  hero.path = [];
  hero.then = null;
  if (!s.enter) hero.facing = Math.atan2((s.mark?.[0] ?? s.at[0]) - hero.x, (s.mark?.[2] ?? s.at[1]) - hero.z);
  if (hero.x === s.at[0] && hero.z === s.at[1] && !s.mark) hero.facing = state.yaw;
  if (state.walk && !s.enter) walk.lookAt(s.mark?.[0] ?? s.at[0], s.mark?.[2] ?? s.at[1], s.mark ? (state.h > state.w ? 0.28 : 0.1) : s.scale < 0.9 ? -0.2 : -0.04);
  if (!seen.has(id)) { seen.add(id); store.set('seen', JSON.stringify([...seen])); }
  audio.sfx('open');
  showSpot();
}
function closeSpot() {
  if (!state.spot) return;
  state.spot = null;
  showSpot();
  walk.relock();
}

game.closeSpot = closeSpot;
/** A conversation that is not tied to a place. talk: { id, who, words(), options(), at } */
game.converse = (talk) => {
  hero.path = [];
  hero.then = null;
  chat = { asked: [], text: null, closed: false };
  state.spot = talk;
  hero.facing = Math.atan2(talk.at[0] - hero.x, talk.at[1] - hero.z);
  if (state.walk) walk.lookAt(...talk.at);
  audio.sfx('open');
  showSpot();
};

/** The name of a being in one of its versions. */
const beingName = (look) => { const [name] = t.beings[look.being || 'human']; return Array.isArray(name) ? name['fmn'.indexOf(look.form || 'n')] : name; };
function showSpot() {
  const s = state.spot;
  $('info').hidden = !s;
  document.body.classList.toggle('reading', !!s);
  if (!s) return;
  walk.stop();
  walk.unlock(true);
  const [name, text] = words(s);
  $('i-name').textContent = name;
  const greet = GREETERS.includes(s.id) ? t.hello[game.look.being === 'human' ? 'human' : BEINGS[game.look.being].group] : '';
  $('i-text').textContent = say(chat.text ?? `${greet} ${text}`.trim());
  replies(s);
  $('i-face').hidden = !s.who && s.id !== 'king';
  if (s.who || s.id === 'king') portrait($('i-face'), s.who || KING);
  const act = s.enter ? 'enter' : s.gift ? 'gift' : s.act, label = act && (s.enter === 'kingdom' ? t.ui.back : act === 'enter' ? t.ui.enter : t.acts[act]);
  $('i-act').hidden = !label;
  if (label) $('i-act').textContent = label;
  $('info').scrollTop = 0;
}

const GREETERS = ['guardian', 'minister', 'child']; // they notice who is in front of them
/** What the walker can say: two things to ask, and then an answer to what they are asked. */
function replies(s) {
  const lines = t.talk[s.id] || [], asks = t.asks[s.id], box = $('i-talk'), options = s.options?.() || [];
  const pick = (text) => { chat.text = text; audio.sfx('open'); showSpot(); (box.querySelector('button') || $('i-close')).focus({ preventScroll: true }); };
  for (let i = 0; i < lines.length; i += 2) if (!chat.asked.includes(i)) options.push([lines[i], () => { chat.asked.push(i); const done = chat.asked.length * 2 >= lines.length && asks; pick(done ? `${lines[i + 1]} ${asks[0]}` : lines[i + 1]); }]);
  if (!options.length && asks && !chat.closed) for (let i = 1; i < asks.length; i += 2) options.push([asks[i], () => { chat.closed = true; pick(asks[i + 1]); }]);
  box.replaceChildren(...options.map(([text, go]) => { const b = el('button', say(text)); b.type = 'button'; b.onclick = go; return b; }));
  box.hidden = !options.length;
}

// People who walk by can be spoken to as well.
const near = { walker: null };
const walkers = () => [...arrival.here(), ...state.map.live.filter((a) => a.walk && a.cfg)];
function meet(a) {
  if (a.meet) return a.meet();
  hero.path = [];
  hero.then = null;
  chat = { asked: [], text: null, closed: false };
  a.said = a.said === undefined ? (a.look * 5) % t.passers.length : (a.said + 1) % t.passers.length;
  state.spot = { id: 'passer', live: a, who: a.cfg, line: a.said, at: [a.x, a.z] };
  hero.facing = Math.atan2(a.x - hero.x, a.z - hero.z);
  if (state.walk) walk.lookAt(a.x, a.z);
  audio.sfx('open');
  showSpot();
}
game.walkers = walkers;
game.others = () => [...arrival.here(), ...state.map.live.filter((a) => a.walk || a.npc)];
/** Walk up to someone on the move. */
function approach(a) {
  if (Math.hypot(a.x - hero.x, a.z - hero.z) < 1.7) return meet(a);
  goTo(state.map.world.tile(Math.round(a.x), Math.round(a.z)), true, () => (Math.hypot(a.x - hero.x, a.z - hero.z) < 2.6 ? meet(a) : approach(a)));
}
$('near').onclick = () => (walk.active() ? touch() : near.walker && approach(near.walker));
/** Seen with the walker's own eyes: what is in front, and the button that reaches for it. */
let ahead = null;
function moveAim() {
  const b = $('near');
  ahead = $('panel').open ? null : walk.aim();
  near.walker = ahead?.walker || null;
  b.hidden = !ahead;
  if (!ahead) return;
  const name = ahead.spot ? words(ahead.spot)[0] : ahead.walker.meet ? t.arrival.name : beingName(ahead.walker.cfg);
  if (b.dataset.name !== name) { b.dataset.name = name; b.replaceChildren(el('kbd', 'E'), el('span', name)); }
  b.style.transform = '';
}
function touch() {
  if (!ahead || state.spot) return;
  hero.path = [];
  hero.step = null;
  if (ahead.spot) openSpot(ahead.spot.id); else meet(ahead.walker);
}
function moveNear() {
  if (walk.active()) return moveAim();
  const b = $('near'), able = !state.spot && !state.dream && !state.busy && state.level > 0;
  const [d, a] = able ? walkers().map((q) => [Math.hypot(q.x - hero.x, q.z - hero.z), q]).sort((p, q) => p[0] - q[0])[0] || [9] : [9];
  near.walker = d < 2.4 ? a : null;
  if (b.dataset.name) { delete b.dataset.name; b.textContent = t.ui.talk; }
  b.hidden = !near.walker;
  if (b.hidden) return;
  v.set(a.x, a.mesh.position.y + 1.5 * state.map.scale, a.z).project(camera);
  b.style.transform = `translate(${(((v.x + 1) / 2) * state.w).toFixed(1)}px,${(((1 - v.y) / 2) * state.h).toFixed(1)}px) translate(-50%,-100%)`;
}

const TOURS = {
  music: () => { audio.next(); },
  wheel: () => { audio.sfx('wheel'); },
  bell: () => { audio.sfx('bell'); },
  lamps: () => { game.setNight(!state.night); audio.sfx('tingsha'); },
  daynight: () => { game.setNight(!state.night); },
  breathe: () => { closeSpot(); practice(game, { mode: 'three' }); },
  night: () => { closeSpot(); showPractice(game, 'sleep'); },
  practice: () => { closeSpot(); showPractice(game); },
  journal: () => { closeSpot(); showJournal(game); },
  look: () => { closeSpot(); showCreator(game); },
  gift: () => { const g = state.spot.gift; closeSpot(); showCreator(game, { mala: 'beads', crystal: 'stone', mask: 'hat' }[g]); },
  dance: () => { closeSpot(); hero.pose = 'dance'; hero.facing = state.yaw; },
  sit: () => { closeSpot(); hero.pose = 'sit'; audio.sfx('bell'); },
  ferry: async () => { const to = state.spot.to; closeSpot(); await curtain(() => putHero(nearestOpen(state.map.world, ...to, state.map.reach))); },
  enter: () => { const to = state.spot.enter; closeSpot(); open(to); },
};
function act() {
  const s = state.spot;
  if (!s || $('i-act').hidden) return;
  audio.sfx('ok');
  TOURS[s.enter ? 'enter' : s.gift ? 'gift' : s.act]();
}

const pins = new Map();
const me = el('span', '', 'me'); // the walker's own name
function buildPins() {
  $('pins').replaceChildren(me, arrival.tag);
  pins.clear();
  for (const s of state.map.spots) {
    const b = document.createElement('button');
    b.className = 'pin';
    b.innerHTML = '<span></span><i></i>';
    b.onclick = () => visit(s.id);
    $('pins').append(b);
    pins.set(s.id, b);
  }
}

// Screen areas already in use by the title, the menu and the controls.
const reserved = () => ['banner', 'menu', 'camera', 'info', 'guide', 'near'].filter((id) => !$(id).hidden).map((id) => { const r = $(id).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
const v = new Vector3();
function movePins() {
  v.set(hero.x, hero.y + 1.42 * state.map.scale, hero.z).project(camera);
  const eyes = walk.active();
  me.hidden = eyes || !game.look.name || !!state.spot || state.level === 0;
  if (me.textContent !== game.look.name) me.textContent = game.look.name;
  arrival.label((x, y, z) => { v.set(x, y, z).project(camera); return eyes ? [-999, -999] : [((v.x + 1) / 2) * state.w, ((1 - v.y) / 2) * state.h]; });
  v.set(hero.x, hero.y + 1.42 * state.map.scale, hero.z).project(camera);
  me.style.transform = `translate(${(((v.x + 1) / 2) * state.w).toFixed(1)}px,${(((1 - v.y) / 2) * state.h).toFixed(1)}px) translate(-50%,-100%)`;
  const taken = reserved(), far = (s) => Math.hypot(s.at[0] - hero.x, s.at[1] - hero.z);
  const order = state.map.spots.map((s) => [far(s), s]).sort((a, b) => a[0] - b[0]);
  for (const [d, s] of order) {
    const b = pins.get(s.id);
    v.set(...s.top).project(camera);
    const x = ((v.x + 1) / 2) * state.w, y = ((1 - v.y) / 2) * state.h, off = (eyes && (v.z > 1 || d > 9)) || x < -20 || x > state.w + 20 || y < 10 || y > state.h + 20;
    b.style.visibility = off || state.dream || (eyes && state.spot) ? 'hidden' : 'visible';
    if (off) continue;
    const on = s === state.spot, wants = on || d < (eyes ? 4.5 : 3.2) || (state.level < 2 && (s.place || s.enter)) || (s.big && d < 12 && !eyes);
    const w = b._w || (b._w = b.firstChild.offsetWidth || 90), box = [x - w / 2 - 3, y - 52, x + w / 2 + 3, y - 20];
    const hit = box[0] < 0 || box[2] > state.w || box[1] < 0 || taken.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1]);
    b.classList.toggle('on', on);
    b.classList.toggle('mute', !wants || (hit && !on));
    b.classList.toggle('seen', seen.has(s.id));
    b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
    if (wants && !hit) taken.push(box);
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
  for (const m of cloudMats) m.color.copy(tint);
  state.map?.world.setNight(k);
}

// --- camera -----------------------------------------------------------------
const right = new Vector3(), up = new Vector3(), dir = new Vector3(), at = new Vector3();
let shiftNow = 0;
function placeCamera(dt) {
  const { yaw, pitch, zoom, w, h } = state;
  dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  at.set(state.x, state.y, state.z);
  // Keep the walker clear of the text window at the bottom.
  const info = $('info'), want = info.hidden ? 0 : -info.offsetHeight / 2.4, eyes = walk.active();
  // Seen with the walker's eyes, a face goes to the middle of what the text leaves free.
  const inset = info.hidden ? 0 : Math.max(0, h / 2 - ($('menu').getBoundingClientRect().bottom + info.getBoundingClientRect().top) / 2);
  hero.mesh.visible = !eyes;
  walk.dome.visible = eyes;
  if (eyes !== (camera !== above)) { camera = eyes ? walk.camera : above; document.body.classList.toggle('walking', eyes); for (const b of pins.values()) b._w = 0; }
  if (eyes) {
    walk.place(dt, inset);
    state.map.world.uCam.value.set(0, 0); // no mountain sinks
    return;
  }
  shiftNow = calm.matches ? want : lerp(shiftNow, want, 0.12);
  above.left = -w / 2 / zoom;
  above.right = w / 2 / zoom;
  above.top = (h / 2 + shiftNow) / zoom;
  above.bottom = (-h / 2 + shiftNow) / zoom;
  above.position.copy(at).addScaledVector(dir, 150);
  above.lookAt(at);
  above.updateProjectionMatrix();
  above.updateMatrixWorld();
  state.map.world.uCam.value.set(Math.sin(yaw), Math.cos(yaw));
}
function rotate(d) { state.turn += d; }
/** 'above' is the map seen from outside; 'eyes' is the walker's own view. */
game.setView = (to) => {
  const eyes = to === 'eyes';
  if (eyes === state.walk) return;
  store.set('view', to);
  closeSpot();
  hero.path = [];
  hero.then = null;
  if (eyes) {
    if (state.level === 0) state.level = 2;
    state.walk = true;
    walk.settle(hero.facing);
    hint(matchMedia('(pointer: coarse)').matches ? t.view.hintTouch : t.view.hintKeys);
  } else {
    walk.unlock();
    // The map turns to look the same way, and the walker stands on a tile again.
    state.turn = Math.round((walk.view.yaw + Math.PI * 0.75) / (Math.PI / 2));
    state.yaw = walk.view.yaw + Math.PI;
    state.walk = false;
    if (!hero.step) putHero(hero.tile, walk.view.yaw);
    state.follow = true;
    Object.assign(state, { x: hero.x, y: hero.y, z: hero.z });
  }
  write();
};
game.setLevel = setLevel;
function setLevel(l) {
  state.level = Math.max(0, Math.min(3, l));
  if (state.level === 0) { state.follow = false; Object.assign(state.goal, { x: 0, y: state.map.lift, z: 0 }); } else if (l === 1) state.follow = true;
}

// --- maps -------------------------------------------------------------------
async function curtain(work) {
  state.busy = true;
  $('fade').classList.remove('off');
  await new Promise((r) => setTimeout(r, calm.matches ? 0 : 420));
  await work();
  $('fade').classList.add('off');
  state.busy = false;
}

async function open(id, { quiet, spot } = {}) {
  if (state.busy && !quiet) return;
  const from = state.id;
  const work = () => {
    if (state.map) scene.remove(state.map.world.group);
    if (!maps[id]) {
      const m = (maps[id] = MAKERS[id]());
      buildActors(m);
      m.reach = reach(m.world, m.world.tile(...m.start));
    }
    const m = (state.map = maps[id]);
    state.id = id;
    state.spot = null;
    scene.add(m.world.group);
    const r = m.radius, s = sun.shadow.camera;
    sun.position.set(-r * 0.75, r * 1.25, r * 0.42);
    Object.assign(s, { left: -r * 1.05, right: r * 1.05, top: r * 1.05, bottom: -r * 1.05, near: 1, far: r * 4 });
    s.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    if (m.lamp) lamp.position.set(...m.lamp);
    hero.mesh.scale.setScalar(m.scale);
    const back = id === 'kingdom' && from === 'kalapa' && !spot && !quiet ? 'kalapa' : spot;
    putHero(back ? frontOf(spotOf(back)) : m.world.tile(...m.start), m.startFacing);
    state.follow = true;
    // In the kingdom, start with the mountains behind and the land in front.
    state.turn = id === 'kingdom' ? 1 : 0;
    state.yaw = Math.PI / 4 + (state.turn * Math.PI) / 2;
    if (state.level === 0) state.level = 2;
    Object.assign(state, { x: hero.x, y: hero.y, z: hero.z, zoom: zoomFor(state.level) });
    buildPins();
    applyLight();
    write();
    audio.play(id === 'pass' ? 'dream' : id);
    arrival.entered(id);
    if (location.hash.slice(1) !== id) history.replaceState(null, '', `#${id}`);
  };
  if (quiet) await work(); else await curtain(work);
}
game.open = open;

// --- the dream: used by the guided practice -----------------------------------
/** scene: 'bed' lies down in the grove, 'arrive' stands in Kalapa at night, null returns to normal. */
game.dream = async (scene_) => {
  closeSpot();
  await curtain(async () => {
    if (scene_ && state.id !== 'kalapa') await open('kalapa', { quiet: true });
    state.dream = scene_;
    state.map.world.uFlat.value = scene_ === 'bed' ? 1 : 0; // the bed is beside the mountains
    document.body.classList.toggle('dreaming', !!scene_);
    body(scene_ === 'bed' ? { ...game.look, hat: 'mask' } : game.look, scene_ !== 'bed');
    hero.blob.visible = scene_ !== 'bed';
    if (scene_ === 'bed') {
      const bed = spotOf('dream'), y = state.map.world.heightAt(...bed.at) + 0.28;
      putHero(sideOf(bed));
      hero.mesh.position.set(bed.at[0], y, bed.at[1] + 0.1);
      hero.mesh.rotation.y = 0;
      hero.facing = 0;
      state.tilt = 1;
      Object.assign(state.goal, { x: bed.at[0], y, z: bed.at[1] + 0.1 });
    } else if (scene_ === 'arrive') {
      putHero(state.map.world.tile(-2, 8), 1.9);
      state.tilt = 0;
      Object.assign(state.goal, { x: 0, y: 3, z: 6 });
    } else { putHero(sideOf(spotOf('dream'))); state.tilt = 0; state.turn = Math.round(state.turn); state.follow = true; }
    Object.assign(state, state.goal, { zoom: zoomFor(state.level), pitch: TILTS[state.tilt] });
    const dark = scene_ || state.night ? 1 : 0;
    state.nightK = dark;
    applyLight();
    paintSky();
  });
};
/** Where a part of the sleeper is on the screen. */
game.project = (part) => {
  hero.mesh.updateMatrixWorld(true);
  const q = hero.figure.userData.parts, y = { nose: 1.02, eyes: 1.06, head: 1.2, neck: 0.8, chest: 0.66, belly: 0.5, hips: 0.38, legs: 0.2, feet: 0.03 }[part];
  if (part === 'left' || part === 'right') { v.set(0, -0.28, 0.03); q[part === 'left' ? 'armL' : 'armR'].localToWorld(v); } else { v.set(0, y ?? 0.66, 0.2); hero.figure.userData.body.localToWorld(v); }
  v.project(camera);
  return [((v.x + 1) / 2) * state.w, ((1 - v.y) / 2) * state.h, state.zoom];
};

game.setNight = (on) => { state.night = on; store.set('night', on ? '1' : '0'); paintSky(); write(); };

// --- words ------------------------------------------------------------------
function write() {
  const u = t.ui;
  document.documentElement.lang = t.code;
  document.title = u.docTitle;
  $('title').textContent = t.maps[state.id][0];
  $('subtitle').textContent = t.maps[state.id][1];
  for (const k of ['dream', 'person', 'places', 'journal', 'more']) $(`b-${k}`).textContent = u[k];
  for (const [id, k] of [['c-left', 'left'], ['c-right', 'right'], ['c-in', 'in'], ['c-out', 'out'], ['c-tilt', 'tilt'], ['c-view', 'view'], ['c-night', state.night ? 'day' : 'night'], ['c-sound', audio.muted() ? 'soundOn' : 'soundOff']]) {
    $(id).innerHTML = icon(k);
    $(id).title = k === 'view' ? t.view.title : u[k];
    $(id).setAttribute('aria-label', $(id).title);
  }
  $('map').setAttribute('aria-label', u.mapLabel);
  $('i-close').textContent = u.close;
  $('jump').innerHTML = icon('jump');
  $('jump').setAttribute('aria-label', t.view.jump);
  $('stick').setAttribute('aria-label', t.view.stick);
  delete $('near').dataset.name;
  $('p-close').innerHTML = icon('close');
  $('p-close').setAttribute('aria-label', u.close);
  for (const s of state.map.spots) { const b = pins.get(s.id); b.firstChild.textContent = words(s)[0]; b.setAttribute('aria-label', words(s)[0]); b._w = 0; }
  if (!$('near').dataset.name) $('near').textContent = u.talk;
  arrival.write();
  writeGuide();
  if (state.spot) chat = { asked: [], text: null, closed: false };
  showSpot();
}
game.write = write;
game.setLang = async (code) => { await load(code); store.set('lang', code); write(); };
game.toggleSound = () => { audio.mute(!audio.muted()); write(); };

// --- input ------------------------------------------------------------------
const touches = new Map();
let drag = null, pinch = 0;
function pan(dx, dy) {
  const k = 1 / state.zoom, a = -dx * k, b = (-dy * k) / Math.sin(state.pitch), g = state.goal;
  state.follow = false;
  g.x = state.x + Math.cos(state.yaw) * a + Math.sin(state.yaw) * b;
  g.z = state.z - Math.sin(state.yaw) * a + Math.cos(state.yaw) * b;
  const r = Math.hypot(g.x, g.z), m = state.map.radius - 3;
  if (r > m) { g.x *= m / r; g.z *= m / r; }
  Object.assign(state, { x: g.x, z: g.z });
}
canvas.addEventListener('pointerdown', (e) => {
  if (walk.locked()) return touch();
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 1) drag = { x: e.clientX, y: e.clientY, far: 0 };
  if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); if (drag) drag.far = 99; }
});
canvas.addEventListener('pointermove', (e) => {
  if (!touches.has(e.pointerId) || state.dream) return;
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 2 && !walk.active()) {
    const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (d > pinch * 1.35) { setLevel(state.level + 1); pinch = d; } else if (d < pinch / 1.35) { setLevel(state.level - 1); pinch = d; }
    return;
  }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.far += Math.abs(dx) + Math.abs(dy);
  if (drag.far > 8) { canvas.classList.add('drag'); if (walk.active()) walk.look(-dx * 1.2, -dy * 1.2); else pan(dx, dy); }
  drag.x = e.clientX;
  drag.y = e.clientY;
});
function release(e) {
  const had = touches.delete(e.pointerId);
  canvas.classList.remove('drag');
  if (had && e.type === 'pointerup' && drag && drag.far <= 8 && touches.size === 0) { if (walk.active() && e.pointerType === 'mouse') { closeSpot(); walk.lock(); } else tap(e.clientX, e.clientY); }
  if (touches.size === 1) { const [p] = touches.values(); drag = { x: p[0], y: p[1], far: 99 }; }
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

const goalMark = new Mesh(new PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.5, depthWrite: false, map: softDisc() }));
goalMark.visible = false;
scene.add(goalMark);

const ndc = new Vector2();
function tap(x, y) {
  if (state.dream || state.busy) return;
  closeSpot();
  hero.pace = 1;
  // A person or object near the finger comes first.
  const eyes = walk.active();
  let best = null, nearest = eyes ? 60 : Math.max(26, state.zoom * 0.55);
  for (const s of state.map.spots) {
    if (!s.who && !s.thing) continue;
    v.set(s.at[0], s.y + (s.who ? 0.65 * state.map.scale : 0.6), s.at[1]).project(camera);
    const d = Math.hypot(((v.x + 1) / 2) * state.w - x, ((1 - v.y) / 2) * state.h - y);
    if (v.z < 1 && d < nearest) { nearest = d; best = s; }
  }
  let passing = null;
  for (const a of walkers()) {
    v.set(a.x, a.mesh.position.y + 0.65 * state.map.scale, a.z).project(camera);
    const d = Math.hypot(((v.x + 1) / 2) * state.w - x, ((1 - v.y) / 2) * state.h - y);
    if (v.z < 1 && d < nearest) { nearest = d; passing = a; }
  }
  if (passing) return approach(passing);
  if (best) return visit(best.id);
  const hit = state.map.world.pick(ndc.set((x / state.w) * 2 - 1, 1 - (y / state.h) * 2), camera);
  if (!hit) return;
  if (!free(hit.tile) && hit.place && spotOf(hit.place)) return visit(hit.place);
  goalMark.position.set(hit.tile.x, state.map.world.heightAt(hit.tile.x, hit.tile.z) + 0.04, hit.tile.z);
  goalMark.visible = goTo(hit.tile, false);
  if (goalMark.visible) { const end = hero.path.at(-1); if (end) goalMark.position.set(end.x, state.map.world.heightAt(end.x, end.z) + 0.04, end.z); }
}
/** The spot within reach, for the Enter key. */
const close = () => state.map.spots.map((s) => [Math.hypot(s.at[0] - hero.x, s.at[1] - hero.z), s]).filter(([d]) => d < 1.6).sort((a, b) => a[0] - b[0])[0]?.[1];

let wheelAt = 0;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (state.dream || walk.active() || e.timeStamp - wheelAt < 180 || Math.abs(e.deltaY) < 4) return;
  wheelAt = e.timeStamp;
  setLevel(state.level + (e.deltaY < 0 ? 1 : -1));
}, { passive: false });

const WASD = { w: 'arrowup', a: 'arrowleft', s: 'arrowdown', d: 'arrowright' };
// By the place of the key, so that they are together on every keyboard and in every alphabet.
const STEER = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'turnleft', ArrowRight: 'turnright' };
/** Keys of the walker's own view. True when the key was one of them. */
function walkKey(e) {
  const way = STEER[e.code], onButton = e.target.closest?.('button');
  if (way) {
    e.preventDefault();
    if (e.repeat) return true; // a key held since before a conversation does not end it
    game.freeWalk();
    walk.key(way, true);
    return true;
  }
  if (e.code === 'KeyE') {
    e.preventDefault();
    if (e.repeat) return true;
    // In a conversation, the first thing to say, and then what can be done there.
    if (state.spot) { const say = $('i-talk').hidden ? null : $('i-talk').querySelector('button'); if (say) say.click(); else if ($('i-act').hidden) closeSpot(); else act(); } else touch();
    return true;
  }
  if (e.code === 'Space' && !(onButton && state.spot)) {
    e.preventDefault();
    if (!e.repeat) walk.jump();
    return true;
  }
  // The keys of the map have no use here.
  return ['q', '+', '=', '-', 't'].includes(e.key.toLowerCase());
}
addEventListener('keydown', (e) => {
  if ($('panel').open || state.dream || e.ctrlKey || e.metaKey || e.altKey) return;
  if (walk.active() && walkKey(e)) return;
  const k = WASD[e.key.toLowerCase()] || e.key.toLowerCase();
  if (k.startsWith('arrow')) {
    e.preventDefault();
    if (state.spot) closeSpot();
    hero.pace = 1;
    if (!keys.has(k)) { keys.add(k); hero.path = []; hero.then = null; }
    return;
  }
  const onButton = e.target.closest?.('button');
  const go = {
    q: () => rotate(-1), e: () => rotate(1), '+': () => setLevel(state.level + 1), '=': () => setLevel(state.level + 1), '-': () => setLevel(state.level - 1),
    t: () => { state.tilt = 1 - state.tilt; }, v: () => game.setView(state.walk ? 'above' : 'eyes'), n: () => game.setNight(!state.night), m: game.toggleSound, escape: closeSpot,
    ...(onButton ? {} : { enter: () => { if (walk.active() && !state.spot) touch(); else if (state.spot) { if ($('i-act').hidden) closeSpot(); else act(); } else { const s = close(); if (s) openSpot(s.id); else if (near.walker) approach(near.walker); } } }),
  }[k];
  if (go) { e.preventDefault(); go(); }
});
/** The back button of a phone: closes what is on top. False when there is nothing to close. */
self.goBack = () => {
  if (state.dream) $('q-exit').click(); else if ($('panel').open) $('panel').close(); else if (state.spot) closeSpot(); else return false;
  return true;
};
addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); keys.delete(WASD[k] || k); if (STEER[e.code]) walk.key(STEER[e.code], false); });
addEventListener('blur', () => { keys.clear(); walk.stop(); });
$('panel').addEventListener('close', () => walk.relock());
for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => audio.wake(), { capture: true });

$('c-left').onclick = () => rotate(-1);
$('c-right').onclick = () => rotate(1);
$('c-in').onclick = () => setLevel(state.level + 1);
$('c-out').onclick = () => setLevel(state.level - 1);
$('c-tilt').onclick = () => { state.tilt = 1 - state.tilt; };
$('c-view').onclick = () => { closeSpot(); showPerspective(game); };
$('c-night').onclick = () => game.setNight(!state.night);
$('c-sound').onclick = game.toggleSound;
$('b-dream').onclick = () => { closeSpot(); showPractice(game); };
$('b-person').onclick = () => { closeSpot(); showCreator(game); };
$('b-places').onclick = () => { closeSpot(); showPlaces(game); };
$('b-journal').onclick = () => { closeSpot(); showJournal(game); };
$('b-more').onclick = () => { closeSpot(); showMore(game); };
$('i-act').onclick = act;
$('i-close').onclick = () => { closeSpot(); canvas.focus({ preventScroll: true }); };
addEventListener('hashchange', () => { const id = location.hash.slice(1); if (MAKERS[id] && id !== state.id && !state.dream) open(id); });
addEventListener('resize', () => { resize(); for (const b of pins.values()) b._w = 0; });
document.fonts.addEventListener?.('loadingdone', () => { for (const b of pins.values()) b._w = 0; });

// --- loop -------------------------------------------------------------------
let last = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  if (!state.map) return;
  const time = ms / 1000, dt = Math.min(0.05, time - last);
  last = time;
  const k = calm.matches ? 1 : 1 - Math.exp(-dt * 7), still = calm.matches ? 0 : time;
  if (state.dream && !calm.matches) state.turn += dt * 0.012;
  if (walk.active()) state.yaw = walk.view.yaw + Math.PI; else state.yaw = lerp(state.yaw, baseYaw(), k);
  state.pitch = lerp(state.pitch, TILTS[state.tilt], k);
  state.zoom = lerp(state.zoom, zoomFor(state.level), k);
  moveHero(dt, time);
  if (state.dream === 'bed') animate(hero.figure, 'lie', still);
  if (!hero.path.length) goalMark.visible = false;
  for (const c of ['x', 'y', 'z']) state[c] = lerp(state[c], state.goal[c], k);
  const night = state.night || state.dream ? 1 : 0;
  if (state.nightK !== night) {
    state.nightK = Math.abs(state.nightK - night) < 0.01 ? night : lerp(state.nightK, night, k);
    applyLight();
  }
  placeCamera(dt);
  moveActors(state.map, calm.matches ? 0 : dt, still);
  arrival.move(calm.matches ? 0 : dt, dt, still);
  state.map.world.flow(still);
  movePins();
  moveNear();
  follow(dt, { map: state.id, x: hero.x, z: hero.z, facing: hero.facing, turn: state.turn, walking: hero.moving, night: state.night, busy: arrival.busy() || !!state.spot || !!state.dream || state.busy || $('panel').open });
  renderer.render(scene, camera);
}

async function start() {
  await load(pickLanguage(store.get('lang')));
  if (!renderer) {
    $('fail').textContent = t.ui.noWebgl;
    $('fail').hidden = false;
    $('fade').classList.add('off');
    return;
  }
  walk.init(game);
  scene.add(walk.dome);
  resize();
  game.dress({});
  const id = location.hash.slice(1);
  arrival.init(game);
  await open(arrival.mapFor(MAKERS[id] ? id : 'kingdom'), { quiet: true });
  requestAnimationFrame(frame);
  $('fade').classList.add('off');
  showCreator(game, null, true, arrival.begin); // always the first thing, with the saved character if there is one
}
start();
