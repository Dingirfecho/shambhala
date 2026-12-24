// The way in: a road between the snow mountains, and Green Tara, who receives the walker and leads the way to Kalapa.
import { t } from './i18n.js';
import { $, el, store } from './dom.js';
import { animate, person, TARA } from './people.js';
import { nearestOpen, route } from './walk.js';
import { hint, showPractice } from './windows.js';
import * as audio from './audio.js';

// Where Tara stops, and what she says there. Each page is a key of t.arrival with [text, reply].
const STATIONS = [
  { map: 'pass', at: (m) => m.meet, pages: ['meet', 'where', 'how'] },
  { map: 'pass', at: (m) => m.crest, pages: ['threshold'], then: 'kingdom' },
  { map: 'kingdom', at: () => [0, 18], pages: ['land'], wide: true },
  { map: 'kingdom', at: () => [0, 13], pages: ['road'] },
  { map: 'kingdom', at: () => [0, 7], pages: ['ring'], then: 'kalapa' },
  { map: 'kalapa', at: () => [0, 14], pages: ['gate'] },
  { map: 'kalapa', at: () => [-2, 7], pages: ['king'], last: true },
];
const PACE = 2.5; // tiles a second, for both
const turnTo = (mesh, want, k) => { const d = ((want - mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI; mesh.rotation.y += d * k; };

let game, begun = false, step = null, page = 0, waiting = false, wide = false, tale = null, clock = 0;
const tara = { map: null, tile: null, x: 0, z: 0, path: [], next: null, figure: null, mesh: null, hold: 0 };
export const tag = el('span', '', 'me tara');
tag.hidden = true;

const done = () => store.get('arrival') === 'done';
const world = () => game.map.world;
/** Her words, with the walker's name when there is one. */
const say = (text) => {
  const { name } = game.look;
  if (name) return text.replaceAll('{name}', name);
  const s = text.replace(/\{name\}, /g, '');
  return s[0].toLocaleUpperCase(t.code) + s.slice(1);
};

export function init(g) {
  game = g;
  const saved = +store.get('arrival');
  step = done() ? null : STATIONS[saved] ? saved : 0;
}
/** The arrival comes before anything else; later visits open wherever the address says. */
export const mapFor = (id) => (step === null ? id : STATIONS[step].map);

export function begin() {
  begun = true;
  if (step !== null) return lead(step, true);
  const last = +store.get('visit') || 0;
  store.set('visit', Date.now());
  if (!game.look.name) return;
  // After some hours away she comes to say hello; otherwise a line is enough.
  if (Date.now() - last > 3 * 3600e3) appear('back'); else hint(say(t.arrival.again));
}

// --- Tara ---------------------------------------------------------------------
function place(x, z) {
  if (!tara.mesh) { tara.figure = person(TARA); tara.mesh = game.stand(tara.figure, 1); }
  const tile = nearestOpen(world(), x, z, game.map.reach);
  Object.assign(tara, { map: game.state.id, tile, x: tile.x, z: tile.z, path: [], next: null, hold: 0 });
  tara.mesh.scale.setScalar(game.map.scale * 1.08);
  tara.mesh.position.set(tile.x, world().heightAt(tile.x, tile.z), tile.z);
}
function leave() { tara.map = null; waiting = false; }
const present = () => !!tara.map && tara.map === game.state.id && !game.state.dream;
/** She can be spoken to like anyone else who walks. */
export const here = () => (present() ? [tara] : []);
tara.meet = () => { waiting = false; if (step === null) talk('here'); else talk(STATIONS[step].pages[page]); };

/** Go on to a station. fresh: the walker has just come to this map. */
function lead(i, fresh) {
  const s = STATIONS[i], at = s.at(game.map);
  step = i;
  page = 0;
  waiting = true;
  store.set('arrival', i);
  const { hero } = game;
  if (fresh || !present()) place(...at);
  else {
    const goal = nearestOpen(world(), ...at, game.map.reach);
    tara.path = route(world(), tara.tile, goal) || [];
  }
  const end = tara.path.at(-1) || tara.tile;
  if (i === 0) tell();
  hero.pace = i === 0 ? 0.55 : PACE / 3.3;
  tara.hold = 0;
  setTimeout(() => { if (step === i && waiting && !game.state.spot && !hero.step && Math.hypot(end.x - hero.x, end.z - hero.z) > 1.5) game.goTo(end, true); }, fresh ? 700 : 500);
}

/** The lines while the walker climbs alone. */
function tell() { tale = { i: 0, until: clock + 5.5 }; writeTale(); }
function writeTale() {
  const p = $('tale');
  p.hidden = !tale;
  if (tale) p.textContent = say(t.arrival.walk[tale.i]);
}
function hushTale() { if (tale) { tale = null; writeTale(); } }

// --- what she says ---------------------------------------------------------------
function talk(key) {
  const { state } = game;
  hushTale();
  if (step !== null && STATIONS[step].wide && !wide) { wide = true; game.setLevel(0); }
  game.converse({ id: 'tara-guide', who: TARA, live: tara, at: [tara.x, tara.z], words: () => [t.arrival.name, say(t.arrival[key][0])], options: () => replies(key) });
  state.follow = !wide;
}
function replies(key) {
  const a = t.arrival, own = [a.own, alone];
  if (key === 'fear') return [[a.fear[1], () => (step === null ? talk('here') : next())]];
  if (key === 'back' || key === 'here') return [[game.state.id === 'kalapa' ? a.king[1] : a.toKalapa, escort], [a.dream, () => { bye(); showPractice(game); }], [a.scared, () => talk('fear')], [a.restart, restart], [a.thanks, bye]];
  const s = STATIONS[step], list = [[a[key][1], next]];
  if (key === 'how') list.push([a.scared, () => talk('fear')]);
  if (!s.last) list.push(own); else list.push([a.stay, () => { bye(); hint(t.ui.hint); }]);
  return list;
}
function next() {
  const s = STATIONS[step];
  if (page < s.pages.length - 1) { page += 1; return talk(s.pages[page]); }
  game.closeSpot();
  overview();
  if (s.last) { finish(); bye(); return game.visit('king'); }
  if (s.then) return game.open(s.then); // she is there when the map opens
  lead(step + 1);
}
function overview() { if (wide) { wide = false; game.setLevel(2); game.state.follow = true; } }
function finish() { step = null; store.set('arrival', 'done'); store.set('visit', Date.now()); }
function bye() { if (step !== null) finish(); game.closeSpot(); overview(); audio.sfx('tingsha'); leave(); }
/** From here on without her. */
function alone() {
  bye();
  if (game.state.id === 'pass') game.open('kingdom');
  hint(t.arrival.gone);
}

/** After a map opens: she is waiting at her next stop there, if she has one. */
export function entered(id) {
  hushTale();
  wide = false;
  if (step === null) { leave(); return; }
  const i = STATIONS.findIndex((s, k) => k >= step && s.map === id);
  leave();
  if (i >= 0 && begun) queueMicrotask(() => lead(i, true));
}

/** She comes when she is called. */
function appear(key) {
  const { hero } = game, side = nearestOpen(world(), hero.x + Math.sin(game.state.yaw) * 1.2, hero.z + Math.cos(game.state.yaw) * 1.2, new Set([...game.map.reach].filter((q) => q !== hero.tile && q !== hero.step?.to)));
  place(side.x, side.z);
  audio.sfx('tingsha');
  talk(key);
}
export function call() {
  if (step !== null) { if (present()) return appear(STATIONS[step].pages[page]); return restart(); }
  appear('here');
}
/** On to Kalapa from wherever the walker is. */
function escort() {
  game.closeSpot();
  const { id } = game.state;
  if (id === 'pass') return lead(1);
  if (id === 'kalapa') return lead(6);
  lead(Math.hypot(game.hero.x, game.hero.z) > 12 ? 3 : 4);
}
function restart() {
  game.closeSpot();
  leave();
  step = 0;
  store.set('arrival', 0);
  game.open('pass');
}

// --- every frame -------------------------------------------------------------------
export const busy = () => !!tale;
export function move(dt, real, time) {
  clock += real;
  const { hero, state } = game, on = present();
  if (tale && clock > tale.until) { if (tale.i < t.arrival.walk.length - 1) { tale = { i: tale.i + 1, until: clock + 6.5 }; writeTale(); } else hushTale(); }
  if (wide && !state.spot) overview();
  if (tara.mesh) tara.mesh.visible = on;
  if (!on) return;
  // She walks ahead, and stops when the walker falls behind.
  const far = Math.hypot(hero.x - tara.x, hero.z - tara.z), talking = state.spot?.live === tara;
  let left = far > 5 || talking ? 0 : (dt || real) * PACE, going = false;
  while (left > 0 && (tara.next || tara.path.length)) {
    tara.next ||= tara.path.shift();
    const dx = tara.next.x - tara.x, dz = tara.next.z - tara.z, d = Math.hypot(dx, dz), k = Math.min(d, left);
    going = true;
    if (d > 0.001) { tara.x += (dx / d) * k; tara.z += (dz / d) * k; turnTo(tara.mesh, Math.atan2(dx, dz), Math.min(1, real * 8)); }
    left -= k;
    if (d - k < 0.001) { tara.tile = tara.next; tara.next = null; }
  }
  const y = world().heightAt(tara.x, tara.z);
  tara.mesh.position.set(tara.x, tara.mesh.position.y + (y - tara.mesh.position.y) * Math.min(1, real * 10), tara.z);
  if (!going) turnTo(tara.mesh, Math.atan2(hero.x - tara.x, hero.z - tara.z), Math.min(1, real * 5));
  animate(tara.figure, going ? 'walk' : talking ? 'talk' : 'idle', time * (going ? 0.7 : 1));
  if (waiting && !going && !tara.path.length && !tara.next && !hero.step && far < 2.4 && !state.spot && !state.busy && !$('panel').open) tara.meet();
}
/** Her name above her. toScreen turns a point into pixels. */
export function label(toScreen) {
  tag.hidden = !present() || !!game.state.spot || game.state.level === 0;
  if (tag.hidden) return;
  const [x, y] = toScreen(tara.x, tara.mesh.position.y + 1.75 * game.map.scale, tara.z);
  tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
}
export function write() { tag.textContent = t.arrival.name; writeTale(); }
