// The guided practice: a script of short steps, a voice, soft bells and a picture to follow.
import { t } from './i18n.js';
import * as audio from './audio.js';
import { $, icon, store } from './dom.js';

/** Values taken from the teaching. The practitioner can change all of them. */
export const TEACHING = { mode: 'breath', breath: 6, release: 18, stay: 15, voice: true };
export const settings = () => ({ ...TEACHING, ...JSON.parse(store.get('practice') || '{}') });
export const keep = (s) => store.set('practice', JSON.stringify(s));

const BODY = [['head', 'head'], ['neck', 'neck'], ['arms', 'hands'], ['chest', 'chest'], ['belly', 'belly'], ['hips', 'hips'], ['legs', 'legs'], ['feet', 'feet']];

// A step: [text, seconds, what to draw, more]
export function script({ mode, breath: b, release: r, stay }) {
  const out = [], add = (...s) => out.push(s);
  const breaths = (where) => { add(where, b * 3 + 2, where, { breath: b }); let_go(); };
  const let_go = () => add('release', r, 'open', { bell: true });
  const thrice = (first, where, secs = b * 1.6) => { add(first, secs, where); add('again', secs, where); add('last', secs, where); };
  const squeeze = (what, where) => { add(`${what}Full`, b * 1.3, where, { force: 1 }); add('half', b * 1.3, where, { force: 0.5 }); add('intent', b * 1.8, where, { force: 0.15 }); };
  const scan = (rounds) => {
    add('scan', b * 1.2, 'head');
    for (let i = 0; i < rounds; i++) { if (i) add('scanAgain', 3, 'head'); for (const [text, where] of BODY) add(text, b, where); }
    let_go();
  };
  const opening = () => { for (let i = 0; i < 3; i++) add('refuge', 6, 'open'); add('motive', 8, 'open'); };
  const closing = () => { add('back', 14, 'whole'); add('squeezeBoth', b * 1.5, 'hands', { force: 1 }); add('move', 14, 'whole'); add('dedicate', 9, 'open'); add('eyes', 10, 'open', { bell: true }); };

  if (mode === 'three') { for (const p of ['nose', 'chestBreath', 'bellyBreath']) add(p, b * 3 + 2, p, { breath: b }); add('release', r, 'open', { bell: true }); return out; }
  if (mode === 'sleep') {
    add('prepSleep', 18, 'whole');
    opening();
    for (const p of ['nose', 'chestBreath', 'bellyBreath']) breaths(p);
    scan(1);
    add('sleepFull', b * 1.6, 'hands', { force: 1 }); add('sleepHalf', b * 1.6, 'hands', { force: 0.5 }); add('sleepIntent', b * 2, 'hands', { force: 0.15 });
    let_go();
    add('rope', 24, 'rope');
    add('dissolve', 20, 'rope');
    add('', 240, 'dark', { fade: 200 });
    return out;
  }
  add('prep', 22, 'whole');
  opening();
  for (const p of ['nose', 'chestBreath', 'bellyBreath']) breaths(p);
  if (mode === 'mala') { thrice('texture', 'left'); let_go(); }
  if (mode === 'full') { squeeze('mala', 'left'); let_go(); }
  scan(3);
  if (mode === 'full') {
    squeeze('crystal', 'right'); let_go();
    thrice('mask', 'eyes'); let_go();
    add('join', b * 2.4, 'join'); add('joinAgain', b * 2.2, 'join'); add('joinLast', b * 2.4, 'join'); let_go();
    add('pour', 16, 'crystal'); add('lineage', 10, 'join'); add('bridge', 12, 'join');
    add('tunnel', 26, 'tunnel'); add('threshold', 12, 'gate');
    add('arrive', 28, 'open', { scene: 'arrive', bell: true }); add('king', 30, 'open'); add('guides', 30, 'open'); add('stay', 14, 'open');
    add('', stay * 60, 'open');
    add('', 24, 'open', { fade: 22 });
    add('', 1, 'open', { scene: 'bed' });
  }
  closing();
  return out;
}
export const minutes = (s) => Math.round(script(s).reduce((sum, [, secs]) => sum + secs, 0) / 60);

// --- voice --------------------------------------------------------------------
const synth = window.speechSynthesis;
export function voiceFor(code) {
  if (self.NATIVE?.speak) return self.NATIVE.voices.has(code) ? { native: true } : null; // Android's web view has no voice of its own
  const all = synth?.getVoices() || [], mine = all.filter((v) => v.lang.toLowerCase().startsWith(code));
  return mine.find((v) => /natural|premium|enhanced|google/i.test(v.name)) || mine[0] || null;
}
export function hushVoice() { self.NATIVE?.hush?.(); synth?.cancel(); }
synth?.getVoices();
export function speak(text) {
  return new Promise((done) => {
    const voice = voiceFor(t.code);
    if (!voice) return done();
    if (voice.native) { self.NATIVE.speak(text, t.code).then(done, done); return; }
    const u = new SpeechSynthesisUtterance(text);
    Object.assign(u, { voice, lang: voice.lang, rate: 0.82, pitch: 0.9, volume: 0.9 });
    u.onend = u.onerror = done;
    setTimeout(done, 4000 + text.length * 130); // some browsers never report the end
    synth.speak(u);
  });
}

// --- picture -------------------------------------------------------------------
const lerp = (a, b, k) => a + (b - a) * k, TAU = Math.PI * 2;
const spot = { x: 0, y: 0, a: 0 };
function glow(g, x, y, r, color, a) {
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, color); f.addColorStop(1, 'rgba(255,220,140,0)');
  g.globalAlpha = Math.max(0, Math.min(1, a));
  g.fillStyle = f;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
}
const PLACE = { nose: 'nose', chestBreath: 'chest', bellyBreath: 'belly', left: 'left', right: 'right', crystal: 'right', eyes: 'eyes', head: 'head', neck: 'neck', chest: 'chest', belly: 'belly', hips: 'hips', legs: 'legs', feet: 'feet' };

function paint(g, w, h, game, step, age, secs, calm) {
  g.clearRect(0, 0, w, h);
  const [, , what, more = {}] = step, k = Math.min(1, age / 1.5), beat = calm ? 0.5 : 0.5 - 0.5 * Math.cos((age / (more.breath || 5)) * TAU);
  const u = Math.min(w, h), cx = w / 2, cy = h * 0.42;
  if (PLACE[what]) {
    const [x, y, z] = game.project(PLACE[what]);
    if (!spot.a) Object.assign(spot, { x, y });
    spot.x = lerp(spot.x, x, 0.05); spot.y = lerp(spot.y, y, 0.05); spot.a = 1;
    const size = z * (more.breath ? 0.35 + beat * 0.4 : more.force ? 0.6 - more.force * 0.22 : 0.42 + beat * 0.08);
    glow(g, spot.x, spot.y, size, '#ffe9a8', 0.9 * k);
    if (more.force) { g.strokeStyle = '#ffe9a8'; g.globalAlpha = 0.8 * k; g.lineWidth = 1 + more.force * 5; g.beginPath(); g.arc(spot.x, spot.y, z * (0.42 - 0.1 * more.force * beat), 0, TAU); g.stroke(); g.globalAlpha = 1; }
  } else if (what === 'hands' || what === 'join' || what === 'rope') {
    const [ax, ay, z] = game.project('right'), [bx, by] = game.project('left'), [mx, my] = game.project('chest');
    const q = what === 'join' ? Math.min(1, age / (secs * 0.55)) ** 2 : 0, p1 = [lerp(ax, mx - z * 0.05, q), lerp(ay, my, q)], p2 = [lerp(bx, mx + z * 0.05, q), lerp(by, my, q)];
    if (what === 'rope') {
      g.lineCap = 'round';
      for (const [lw, a] of [[14, 0.15], [6, 0.35], [2, 0.95]]) {
        g.strokeStyle = '#ffe9a8'; g.lineWidth = lw; g.globalAlpha = a * k;
        g.beginPath(); g.moveTo(...p1); g.quadraticCurveTo(mx, my - z * 0.3, ...p2); g.moveTo(mx, my - z * 0.12);
        for (let i = 0; i <= 30; i++) g.lineTo(mx + Math.sin(i * 0.5 + (calm ? 0 : age)) * z * 0.05 * (i / 8), lerp(my - z * 0.12, -20, (i / 30) * Math.min(1, age / 8)));
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    glow(g, ...p1, z * (0.34 + 0.06 * beat), '#d8f2ff', k); glow(g, ...p2, z * (0.34 + 0.06 * beat), '#ffcf8a', k);
    if (q > 0.95) glow(g, mx, my, z * (0.7 + beat * 0.2), '#fff6d8', 0.8);
  } else if (what === 'whole') {
    const [x, y, z] = game.project('belly');
    glow(g, x, y, z * (1 + beat * 0.15), '#ffe9a8', 0.35 * k);
  } else if (what === 'tunnel' || what === 'gate') {
    // through the inside of the mala: rings of beads coming closer
    g.fillStyle = '#0a0b20'; g.globalAlpha = what === 'gate' ? 1 : k; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
    const flow = calm ? 0 : (what === 'gate' ? 26 + age : age) * 0.42, light = what === 'gate' ? Math.min(1, age / secs) : Math.min(0.35, age / secs / 3);
    glow(g, cx, cy, u * (0.2 + light * 1.3), '#fff3cf', 0.25 + light);
    for (let i = 13; i >= 0; i--) {
      const d = i + 1 - (flow % 1), r = (u * 0.95) / d, id = i + Math.floor(flow), turn = id * 0.35 + flow * 0.15, fade = Math.min(1, (13.5 - d) / 5) * Math.min(1, d) * k * (1 - light * 0.6);
      for (let j = 0; j < 18; j++) {
        const a = (j / 18) * TAU + turn, x = cx + Math.cos(a) * r + Math.sin(flow * 0.6 + d * 0.3) * u * 0.05, y = cy + Math.sin(a) * r, s = r * 0.165;
        const f = g.createRadialGradient(x - s * 0.3, y - s * 0.35, s * 0.1, x, y, s);
        f.addColorStop(0, j ? '#f0b47c' : '#fff0b0'); f.addColorStop(0.5, j ? '#8a4a2c' : '#e0ab3e'); f.addColorStop(1, '#2a1220');
        g.globalAlpha = Math.max(0, fade); g.fillStyle = f; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill();
      }
    }
    if (what === 'gate') { g.globalAlpha = Math.max(0, light * 1.6 - 0.6); g.fillStyle = '#fff6dc'; g.fillRect(0, 0, w, h); }
    g.globalAlpha = 1;
  } else if (what === 'dark') { g.fillStyle = '#04050f'; g.globalAlpha = Math.min(0.97, age / 40); g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
  if (!PLACE[what]) spot.a = 0;
}

// --- running it -------------------------------------------------------------------
let running = false;
export async function practice(game, opts, after) {
  if (running) return;
  running = true;
  const set = { ...settings(), ...opts }, steps = script(set), short = set.mode === 'three', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let stop = false, paused = false, skip = false, lock = null, step = steps[0], age = 0, on = true;
  const box = $('practice'), view = $('q-view'), g = view.getContext('2d'), text = $('q-text');
  self.NATIVE?.awake(true);
  const awake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not allowed */ } };
  const shown = () => { if (!document.hidden) awake(); };
  document.addEventListener('visibilitychange', shown);
  awake();
  const label = () => {
    $('q-exit').innerHTML = `${icon('close')}<span></span>`; $('q-exit').lastChild.textContent = t.prac.exit;
    $('q-pause').innerHTML = `${icon(paused ? 'play' : 'pause')}<span></span>`; $('q-pause').lastChild.textContent = paused ? t.prac.resume : t.prac.pause;
    $('q-skip').innerHTML = `${icon('skip')}<span></span>`; $('q-skip').lastChild.textContent = t.prac.skip;
  };
  const pause = () => { paused = !paused; if (paused) { self.NATIVE?.hush?.(); synth?.pause(); } else synth?.resume(); label(); };
  const key = (e) => { if (e.key === 'Escape') stop = true; if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); pause(); } };
  $('q-exit').onclick = () => { stop = true; };
  $('q-pause').onclick = pause;
  $('q-skip').onclick = () => { skip = true; };
  addEventListener('keydown', key);
  label();
  text.classList.add('off');

  audio.play('dream');
  await game.dream('bed');
  box.hidden = false;
  box.focus({ preventScroll: true });
  let last = performance.now();
  const loop = (now) => {
    if (!on) return;
    const dt = Math.min(0.1, (now - last) / 1000), d = Math.min(devicePixelRatio || 1, 2);
    last = now;
    if (!paused) age += dt;
    if (view.width !== Math.round(innerWidth * d)) { view.width = Math.round(innerWidth * d); view.height = Math.round(innerHeight * d); }
    if (view.height !== Math.round(innerHeight * d)) view.height = Math.round(innerHeight * d);
    g.setTransform(d, 0, 0, d, 0, 0);
    paint(g, innerWidth, innerHeight, game, step, age, step[1], calm);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // Counts real time, so it keeps going when the screen is off.
  const wait = async (secs) => {
    let left = secs, before = Date.now();
    while (left > 0 && !stop && !skip) { await new Promise((r) => setTimeout(r, 120)); const now = Date.now(); if (!paused) left -= (now - before) / 1000; before = now; }
  };

  for (const s of steps) {
    if (stop) break;
    const [say, secs, , more = {}] = s;
    skip = false;
    if (more.scene) await game.dream(more.scene);
    step = s;
    age = 0;
    box.classList.toggle('quiet', !say);
    if (more.bell) audio.sfx('bell');
    if (more.fade) audio.level(0, more.fade);
    if (say === 'back') audio.level(0.5, 6);
    if (say) { text.textContent = t.say[say]; text.classList.remove('off'); } else text.classList.add('off');
    const spoken = say && set.voice ? speak(t.say[say]) : null, began = Date.now();
    await wait(secs);
    // never cut a sentence short
    if (spoken && !stop && !skip) await Promise.race([spoken, wait(20)]);
    if (skip || stop) hushVoice();
    if (secs > 9 && Date.now() - began > 9000) text.classList.add('off');
  }
  on = false;
  hushVoice();
  removeEventListener('keydown', key);
  document.removeEventListener('visibilitychange', shown);
  lock?.release?.().catch(() => {});
  self.NATIVE?.awake(false);
  await game.dream(null);
  box.hidden = true;
  audio.level(1, 2);
  audio.play(game.state.id);
  running = false;
  if (!short && !stop && set.mode !== 'sleep') after?.();
}
