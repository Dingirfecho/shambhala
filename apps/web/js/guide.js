// The quiet voice that tells the walker how to imagine Shambhala, one short line at a time.
import { t } from './i18n.js';
import { $, icon, store } from './dom.js';
import { speak, voiceFor } from './practice.js';

export const PACES = ['off', 'some', 'often'];
const GAP = { some: 13, often: 5 }; // seconds of silence between lines
export const guide = { pace: 'some', voice: false, ...JSON.parse(store.get('guide') || '{}') };
export function setGuide(change) {
  Object.assign(guide, change);
  store.set('guide', JSON.stringify(guide));
  if (guide.pace === 'off') hush();
}

const box = $('guide');
const said = new Map(); // line -> when it was last said
let clock = 0, until = 0, quiet = 3, steps = 0, rest = 0, held = 0, facing = null, turn = null, zone = null, night = null, wish = null, line = null;

function hush() { if (line) speechSynthesis?.cancel(); line = null; box.hidden = true; }
/** The line of a set that was said longest ago. With one key, that line, unless it was said lately. */
function pick(set, key) {
  if (key !== undefined) { const id = `${set}.${key}`; if (!t.guide[set]) return null; return !said.has(id) || clock - said.get(id) > 150 ? [set, key] : null; }
  if (!t.guide[set]) return null;
  const all = t.guide[set].map((_, i) => i), old = (i) => said.get(`${set}.${i}`) ?? -1;
  return [set, all.sort((a, b) => old(a) - old(b) || a - b)[0]];
}
const text = () => { const [set, key] = line; return key === null ? t.guide[set] : t.guide[set][key]; };
function say(which) {
  line = which;
  said.set(which.join('.'), clock);
  $('g-text').textContent = text();
  box.hidden = false;
  until = clock + Math.max(5.5, text().length * 0.085);
  if (guide.voice && voiceFor(t.code)) speak(text());
}
/** After a change of language. */
export function writeGuide() {
  $('g-stop').innerHTML = icon('close');
  $('g-stop').setAttribute('aria-label', t.guide.hide);
  if (line) $('g-text').textContent = text();
}
$('g-stop').onclick = () => { hush(); quiet = GAP[guide.pace] || 0; };

function zoneOf(map, x, z) {
  if (map === 'pass') return 'pass';
  if (map === 'kingdom') { const r = Math.hypot(x, z); return r > 18.5 ? 'pass' : r > 9.4 ? 'petals' : 'centre'; }
  if (z > 13) return 'grove';
  if (z < -13) return 'north';
  if (Math.abs(x) > 13) return 'lake';
  return Math.max(Math.abs(x), Math.abs(z)) < 7.6 ? 'palace' : 'city';
}

/** Called on every frame. here: { map, x, z, facing, turn, walking, night, busy } */
export function follow(dt, here) {
  if (guide.pace === 'off') return;
  if (here.busy) { if (line) hush(); quiet = Math.max(quiet, 2.5); facing = here.facing; turn = here.turn; return; }
  clock += dt;
  // What just changed: a new place matters more than a new direction.
  const z = zoneOf(here.map, here.x, here.z), way = Math.round(here.facing / (Math.PI / 2)) & 3;
  if (z !== zone) { zone = z; wish = pick('zones', z) || wish; }
  if (night !== null && here.night !== night && here.night) wish = pick('zones', 'night') || wish;
  night = here.night;
  if (way !== facing) { held += dt; if (facing === null || held > 0.55) { if (facing !== null && wish?.[0] !== 'zones') wish = pick(here.map, way) || wish; facing = way; held = 0; } } else held = 0;
  if (here.turn !== turn) { if (turn !== null && wish?.[0] !== 'zones') wish = pick('turn'); turn = here.turn; }
  if (here.walking) { steps += dt; rest = 0; } else rest += dt;

  if (line) { if (clock > until) { hush(); quiet = GAP[guide.pace]; } return; }
  if ((quiet -= dt) > 0) return;
  if (!said.size) { if (steps > 0.6) say(['start', null]); return; }
  if (wish) { say(wish); wish = null; steps = 0; } else if (steps > 4) { say(pick('walk')); steps = 0; } else if (rest > 7 && rest < 60) { say(pick('still')); rest = guide.pace === 'often' ? 0 : -20; }
}
