// The other point of view: Shambhala through the walker's own eyes. Moving freely, jumping, looking around and touching.
import { BackSide, CanvasTexture, Mesh, MeshBasicMaterial, PerspectiveCamera, SphereGeometry } from '../vendor/three.min.js';
import { nearestOpen, open as free } from './walk.js';
import { $, store } from './dom.js';

export const SPEEDS = ['slow', 'normal', 'fast'];
const TURN = { slow: 0.55, normal: 1, fast: 1.7 };
const PI = Math.PI, TAU = PI * 2;
const SPEED = 3.1, GRAVITY = 13, LEAP = 5.2; // tiles a second, for a walker of scale 1
const STEP = 1.05; // what can be climbed without jumping, the same as when seen from above
const BODY = 0.3; // how close to a wall the eyes may come
const EYES = 1.02, SEATED = 0.62;

export const camera = new PerspectiveCamera(66, 1, 0.04, 400);
export const view = { yaw: 0, pitch: 0, speed: store.get('lookSpeed') || 'normal', target: null };
const keys = new Set(), stick = { id: null, x: 0, y: 0 }, turnTo = { on: false, yaw: 0, pitch: 0 };
let game, fresh = false, back = 0, vy = 0, air = false, height = 0, eye = EYES, stride = 0, bob = 0, shift = 0, wantsLock = false;

const angle = (a) => ((((a + PI) % TAU) + TAU) % TAU) - PI;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** Whether the walker's own eyes are in use now. The guided practice and the wide view of the land keep their camera. */
export const active = () => !!game?.state.walk && !game.state.dream && game.state.level > 0;
export const locked = () => document.pointerLockElement === $('map');

export function setSpeed(v) { view.speed = v; store.set('lookSpeed', v); }
/** Turn the head smoothly towards a point on the ground. */
export function lookAt(x, z, pitch = -0.04) {
  const { hero } = game;
  if (Math.hypot(x - hero.x, z - hero.z) < 0.2) return;
  Object.assign(turnTo, { on: true, yaw: Math.atan2(x - hero.x, z - hero.z), pitch });
}
/** Start from where the walker stands. */
export function settle(facing) {
  const { hero } = game;
  if (facing !== undefined) { view.yaw = facing; view.pitch = 0; turnTo.on = false; }
  vy = 0; air = false; height = hero.y;
  stop();
}
export function stop() { keys.clear(); stick.x = stick.y = 0; }
export function look(dx, dy) {
  const k = 0.0042 * TURN[view.speed];
  turnTo.on = false;
  view.yaw = angle(view.yaw - dx * k);
  view.pitch = Math.max(-1.2, Math.min(1.25, view.pitch - dy * k));
}
export function key(k, down) { if (down) keys.add(k); else keys.delete(k); }
export const steering = () => keys.size > 0 || stick.x !== 0 || stick.y !== 0;
export function jump() {
  const { hero, state } = game;
  if (!active() || air || state.spot || state.busy || hero.step || hero.path.length) return;
  if (hero.pose !== 'walk') hero.pose = 'idle';
  vy = LEAP * Math.sqrt(state.map.scale);
  air = true;
}

// --- walking --------------------------------------------------------------------
const stands = (t) => free(t) && game.map.reach.has(t);
/** Whether the walker fits at a point. In the air, low ground such as water can be crossed. */
function fits(x, z, y) {
  const w = game.map.world, r = BODY;
  for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]]) {
    const t = w.tile(Math.round(x + ox), Math.round(z + oz));
    if (!t || t.c) return false;
    const wet = !t.block && !t.spot && !free(t);
    if (!stands(t) && !(wet && air)) return false;
    if (t.h - y > (air ? 0.4 : STEP)) return false;
  }
  return true;
}
/** Walkers and animals are not walked through. */
function crowded(x, z) {
  const { hero } = game;
  return game.others().some((a) => { const d = Math.hypot(a.x - x, a.z - z); return d < 0.6 && d < Math.hypot(a.x - hero.x, a.z - hero.z); });
}

/** Free walking. True while the walker moves. */
export function move(dt) {
  const { hero, state } = game, w = game.map.world;
  const still = state.spot || state.busy || $('panel').open;
  let side = still ? 0 : keys.has('right') - keys.has('left') + stick.x, ahead = still ? 0 : keys.has('up') - keys.has('down') - stick.y;
  if (!still && (keys.has('turnleft') || keys.has('turnright'))) { turnTo.on = false; view.yaw = angle(view.yaw + (keys.has('turnleft') - keys.has('turnright')) * dt * 2.2 * TURN[view.speed]); }
  const size = Math.hypot(side, ahead);
  if (size > 1) { side /= size; ahead /= size; }
  const go = Math.min(1, size) > 0.08, pace = dt * SPEED * Math.sqrt(state.map.scale);
  if (go) {
    turnTo.on = false;
    const s = Math.sin(view.yaw), c = Math.cos(view.yaw), dx = (s * ahead - c * side) * pace, dz = (c * ahead + s * side) * pace;
    const can = (x, z) => fits(x, z, hero.y) && !crowded(x, z);
    // Slide along what is in the way.
    if (can(hero.x + dx, hero.z + dz)) { hero.x += dx; hero.z += dz; } else if (can(hero.x + dx, hero.z)) hero.x += dx; else if (can(hero.x, hero.z + dz)) hero.z += dz; else if (!fits(hero.x, hero.z, hero.y)) {
      // Too near a wall, as after walking by tiles: ease back to the middle of the tile.
      hero.x += (hero.tile.x - hero.x) * Math.min(1, dt * 8);
      hero.z += (hero.tile.z - hero.z) * Math.min(1, dt * 8);
    }
    state.follow = true;
  }
  const under = w.tile(Math.round(hero.x), Math.round(hero.z)), floor = w.heightAt(hero.x, hero.z);
  if (stands(under)) hero.tile = under;
  if (air) {
    vy -= GRAVITY * dt;
    hero.y += vy * dt;
    if (vy <= 0 && hero.y <= floor) {
      air = false;
      if (!stands(under)) { const back = stands(hero.tile) ? hero.tile : nearestOpen(w, hero.x, hero.z, game.map.reach); hero.tile = back; hero.x = back.x; hero.z = back.z; } // fell into the water: back to the bank
      hero.y = w.heightAt(hero.x, hero.z);
    }
  } else hero.y = floor;
  hero.pose = go ? 'walk' : hero.pose === 'walk' ? 'idle' : hero.pose;
  hero.facing = view.yaw;
  return go;
}

// --- what is in front ---------------------------------------------------------------
/** The spot or walker in front, within reach: { spot } or { walker }. */
export function aim() {
  const { hero, state } = game;
  if (state.spot || state.busy) return null;
  let best = null, least = Infinity;
  const consider = (x, z, reach, hit) => {
    const d = Math.hypot(x - hero.x, z - hero.z);
    if (d > reach) return;
    const off = d < 0.7 ? 0 : Math.abs(angle(Math.atan2(x - hero.x, z - hero.z) - view.yaw));
    if (off > 0.85) return;
    const score = d + off * 2;
    if (score < least) { least = score; best = hit; }
  };
  for (const s of state.map.spots) { consider(s.at[0], s.at[1], 2.3, { spot: s }); if (s.mark) consider(s.mark[0], s.mark[2], 3.2, { spot: s }); }
  for (const a of game.walkers()) consider(a.x, a.z, 2.6, { walker: a });
  return best;
}

// --- the eyes --------------------------------------------------------------------
export function place(dt, inset) {
  const { hero, state } = game, { w, h } = state, scale = state.map.scale, soft = (k) => (calm.matches ? 1 : 1 - Math.exp(-dt * k));
  if (hero.step) { const d = angle(hero.facing - view.yaw); if (!turnTo.on) view.yaw = angle(view.yaw + d * soft(5)); } // led along a path
  if (turnTo.on) {
    const d = angle(turnTo.yaw - view.yaw), k = soft(7);
    view.yaw = angle(view.yaw + d * k);
    view.pitch += (turnTo.pitch - view.pitch) * k;
    if (Math.abs(d) < 0.01) turnTo.on = false;
  }
  height = air || calm.matches ? hero.y : height + (hero.y - height) * soft(14); // stairs are climbed softly
  eye += ((hero.pose === 'sit' ? SEATED : EYES) - eye) * soft(5);
  const walking = hero.pose === 'walk' && !air && !calm.matches;
  bob += ((walking ? 1 : 0) - bob) * soft(8);
  stride += dt * 9;
  const y = height + (eye + Math.sin(stride) * 0.018 * bob) * scale;
  shift += (inset - shift) * soft(7);
  // In a conversation the eyes draw back a little, as far as there is room, to see the whole face.
  let room = 0;
  const behind = (d) => { const x = hero.x - Math.sin(view.yaw) * d, z = hero.z - Math.cos(view.yaw) * d; return fits(x, z, hero.y) && !game.others().some((a) => Math.hypot(a.x - x, a.z - z) < 0.75); };
  if (state.spot && !hero.step) while (room < 1 && behind(room + 0.2)) room += 0.2;
  back += (room - back) * soft(6);
  camera.fov = h > w ? 76 : 62;
  camera.aspect = w / h;
  if (shift > 1) camera.setViewOffset(w, h, 0, shift, w, h); else if (camera.view?.enabled) camera.clearViewOffset();
  camera.position.set(hero.x - Math.sin(view.yaw) * back, y, hero.z - Math.cos(view.yaw) * back);
  camera.rotation.set(view.pitch, view.yaw + PI, hero.pose === 'dance' && !calm.matches ? Math.sin(stride * 0.35) * 0.06 : 0, 'YXZ');
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  dome.position.copy(camera.position);
}

// --- a sky all around ---------------------------------------------------------------
const paper = document.createElement('canvas');
paper.width = 2048;
paper.height = 1024;
const skyMap = new CanvasTexture(paper);
export const dome = new Mesh(new SphereGeometry(300, 32, 20), new MeshBasicMaterial({ map: skyMap, side: BackSide, depthWrite: false, fog: false }));
dome.renderOrder = -1;
dome.visible = false;
/** back: colours from the top of the sky to the horizon. */
export function paintDome(back, stars) {
  const g = paper.getContext('2d'), w = paper.width, h = paper.height, fill = g.createLinearGradient(0, 0, 0, h * 0.54), r = (i) => { const v = Math.sin(i * 91.7) * 9999; return v - Math.floor(v); };
  back.forEach((k, i, a) => fill.addColorStop(i / (a.length - 1), k));
  g.fillStyle = fill;
  g.fillRect(0, 0, w, h);
  if (stars) for (let i = 0; i < 900; i++) {
    const up = Math.acos(r(i + 0.3)) / PI; // even over the dome, not crowded at the top
    g.fillStyle = i % 5 ? '#aab4e8' : '#fff3c4';
    g.globalAlpha = 0.4 + r(i + 0.7) * 0.6;
    g.beginPath();
    g.ellipse(r(i) * w, up * h, Math.min(8, 1.1 / Math.max(0.1, Math.sin(up * PI))), 1.1, 0, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
  skyMap.needsUpdate = true;
}

// --- mouse -------------------------------------------------------------------------
/** The mouse turns the head without pressing anything, where the browser allows it. Dragging always works. */
export function lock() {
  const c = $('map');
  if (!c.requestPointerLock || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  wantsLock = true;
  try { c.requestPointerLock()?.catch?.(() => { wantsLock = false; }); } catch { wantsLock = false; }
}
export function unlock(keep) { if (!keep) wantsLock = false; if (locked()) document.exitPointerLock(); }
/** After a conversation or a window, the mouse goes back to looking if that is what it was doing. */
export function relock() { if (wantsLock && active() && !locked()) lock(); }

// --- thumbs ------------------------------------------------------------------------
export function init(g) {
  game = g;
  const pad = $('stick'), knob = pad.firstElementChild;
  const steer = (e) => {
    const r = pad.getBoundingClientRect(), max = r.width * 0.36, x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, k = Math.min(1, max / (Math.hypot(x, y) || 1));
    stick.x = (x * k) / max;
    stick.y = (y * k) / max;
    knob.style.transform = `translate(${(x * k).toFixed(1)}px,${(y * k).toFixed(1)}px)`;
  };
  const leave = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  pad.addEventListener('pointerdown', (e) => {
    if (stick.id !== null) return;
    e.preventDefault();
    stick.id = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    game.freeWalk();
    steer(e);
  });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) steer(e); });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(k, leave);
  // At once, not when the finger is lifted.
  $('jump').addEventListener('pointerdown', (e) => { e.preventDefault(); jump(); });
  $('jump').addEventListener('click', (e) => { if (!e.detail) jump(); });
  document.addEventListener('mousemove', (e) => {
    if (!locked()) return;
    // Browsers may report one great leap just after taking the mouse.
    if (fresh || Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) fresh = false; else look(e.movementX, e.movementY);
  });
  document.addEventListener('pointerlockchange', () => { fresh = locked(); });
}
