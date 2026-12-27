// Tibetan-style music as a 32-bit console would have played it: short low-rate samples,
// stored in 4-bit blocks like the PlayStation's own sound format, a sequencer and one reverb.
// Every instrument is synthesized here and the three themes are original.
import { store } from './dom.js';

const RATE = 22050, TAU = Math.PI * 2;
const noise = () => Math.random() * 2 - 1;

// 28-sample blocks: one step size per block, 4 bits per sample, predicted from the sample before.
function adpcm(x) {
  let prev = 0;
  for (let i = 0; i < x.length; i += 28) {
    const end = Math.min(i + 28, x.length);
    let peak = 1e-4, p = prev;
    for (let j = i; j < end; j++) { peak = Math.max(peak, Math.abs(x[j] - p * 0.9375)); p = x[j]; }
    const step = 2 ** Math.ceil(Math.log2(peak / 7));
    for (let j = i; j < end; j++) {
      const q = Math.max(-8, Math.min(7, Math.round((x[j] - prev * 0.9375) / step)));
      prev = x[j] = Math.max(-1, Math.min(1, prev * 0.9375 + q * step));
    }
  }
  return x;
}
function sample(seconds, rate, make) {
  const n = Math.floor(seconds * rate), x = new Float32Array(n);
  make(x, n, rate);
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const tail = Math.min(n, rate * 0.05);
  for (let i = 0; i < n; i++) x[i] = (x[i] / peak) * 0.9 * Math.min(1, (n - i) / tail);
  return { x: adpcm(x), rate };
}
// Voice-like colours: a pulse train through a few resonances.
function formants(x, rate, list) {
  const src = x.slice();
  x.fill(0);
  for (const [f, bw, g] of list) {
    const r = Math.exp((-Math.PI * bw) / rate), a = 2 * r * Math.cos((TAU * f) / rate), b = -r * r;
    let y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const y = src[i] * (1 - r) + a * y1 + b * y2; y2 = y1; y1 = y; x[i] += y * g; }
  }
}
const swell = (t, a, len, r) => Math.min(1, t / a) * Math.min(1, Math.max(0, (len - t) / r));

const MAKE = {
  // long horn: a low blast that rises into its note and trembles
  dung: [73.42, () => sample(6, 11025, (x, n, R) => {
    let p = 0;
    for (let i = 0; i < n; i++) {
      const t = i / R, f = 73.42 * (1 - 0.06 * Math.exp(-t * 3)) * (1 + 0.004 * Math.sin(t * 27));
      p += f / R;
      let v = 0;
      for (let h = 1; h < 14; h++) v += (Math.sin(TAU * p * h) / h ** (1.15 - 0.25 * Math.min(1, t / 1.5))) * (h % 3 ? 1 : 1.4);
      x[i] = v * swell(t, 0.9, 6, 2) * (1 + 0.1 * Math.sin(t * 31));
    }
  })],
  // reed shawm, bright and nasal
  gyaling: [440, () => sample(2.6, RATE, (x, n, R) => {
    let p = 0;
    for (let i = 0; i < n; i++) {
      const t = i / R;
      p += (440 * (1 + 0.009 * Math.sin(t * 34) * Math.min(1, t * 2.5) - 0.05 * Math.exp(-t * 22))) / R;
      const s = p % 1;
      x[i] = (s < 0.18 ? 1 : -0.22) + 0.04 * noise();
    }
    formants(x, R, [[1050, 220, 1], [2300, 300, 0.6], [3600, 500, 0.3]]);
    for (let i = 0; i < n; i++) x[i] *= swell(i / R, 0.05, 2.6, 0.9);
  })],
  flute: [440, () => sample(2.8, RATE, (x, n, R) => {
    let p = 0, l = 0;
    for (let i = 0; i < n; i++) {
      const t = i / R;
      p += (440 * (1 + 0.006 * Math.sin(t * 30) * Math.min(1, t))) / R;
      l += (noise() - l) * 0.35;
      x[i] = (Math.sin(TAU * p) + 0.28 * Math.sin(TAU * 2 * p) + 0.1 * Math.sin(TAU * 3 * p) + l * (0.16 + 0.9 * Math.exp(-t * 26))) * swell(t, 0.07, 2.8, 1.2);
    }
  })],
  // plucked lute
  lute: [196, () => sample(1.9, RATE, (x, n, R) => {
    for (const [f, g, off] of [[196, 1, 0], [196.9, 0.7, 260]]) {
      const len = Math.round(R / f), s = new Float32Array(len);
      let l = 0;
      for (let i = 0; i < len; i++) { l += (noise() - l) * 0.55; s[i] = l; }
      for (let i = off, k = 0; i < n; i++, k = (k + 1) % len) { const v = s[k]; x[i] += v * g; s[k] = (v + s[(k + 1) % len]) * 0.4975; }
    }
  })],
  drum: [100, () => sample(1.1, 11025, (x, n, R) => {
    let p = 0, l = 0;
    for (let i = 0; i < n; i++) { const t = i / R; p += (62 + 70 * Math.exp(-t * 30)) / R; l += (noise() - l) * 0.3; x[i] = Math.sin(TAU * p) * Math.exp(-t * 4.5) + l * 1.1 * Math.exp(-t * 32); }
  })],
  cymbal: [100, () => sample(2.6, RATE, (x, n, R) => {
    const f = [1043, 1567, 2239, 2911, 3727, 4621, 5881, 7013];
    let h = 0;
    for (let i = 0; i < n; i++) {
      const t = i / R, w = noise();
      h += (w - h) * 0.45;
      let v = (w - h) * 0.9;
      for (const [j, q] of f.entries()) v += Math.sin(TAU * q * t + j + 2 * Math.sin(TAU * q * 0.37 * t)) * 0.22;
      x[i] = v * (Math.exp(-t * 2.1) + 0.8 * Math.exp(-t * 26)) * Math.min(1, t * 400);
    }
  })],
  bowl: [220, () => sample(7, RATE, (x, n, R) => {
    for (const [r, g, d] of [[1, 1, 0.42], [1.004, 0.8, 0.45], [2.72, 0.5, 0.8], [2.734, 0.35, 0.85], [5.13, 0.18, 1.7], [8.2, 0.07, 3]]) {
      for (let i = 0; i < n; i++) { const t = i / R; x[i] += Math.sin(TAU * 220 * r * t) * g * Math.exp(-t * d) * Math.min(1, t * 90); }
    }
  })],
  tingsha: [2100, () => sample(3.2, RATE, (x, n, R) => {
    for (const [f, g, d] of [[2100, 1, 1.1], [2117, 0.9, 1.2], [5630, 0.4, 2.4], [5672, 0.3, 2.6]]) for (let i = 0; i < n; i++) { const t = i / R; x[i] += Math.sin(TAU * f * t) * g * Math.exp(-t * d) * Math.min(1, t * 500); }
  })],
  // deep chant on one vowel that opens and closes
  chant: [73.42, () => sample(5.4, 11025, (x, n, R) => {
    const voices = [73.42, 73.1, 73.9, 110.3].map((f) => {
      const v = new Float32Array(n);
      let p = Math.random(), l = 0;
      for (let i = 0; i < n; i++) { const t = i / R; l += (noise() - l) * 0.002; p += (f * (1 + 0.004 * Math.sin(t * 25 + f) + l * 0.4)) / R; v[i] = (p % 1) < 0.12 ? 1 : -0.13; }
      return v;
    });
    const o = new Float32Array(n), a = new Float32Array(n);
    for (let i = 0; i < n; i++) o[i] = a[i] = voices.reduce((s, v) => s + v[i], 0) / 4;
    formants(o, R, [[310, 60, 1], [720, 90, 0.35], [2400, 200, 0.05]]);
    formants(a, R, [[620, 80, 1], [1080, 110, 0.6], [2500, 200, 0.12]]);
    for (let i = 0; i < n; i++) { const t = i / R, k = 0.5 - 0.5 * Math.cos((TAU * t) / 5.4); x[i] = (o[i] * (1 - k * 0.7) + a[i] * k * 0.7) * swell(t, 0.5, 5.4, 1.1); }
  })],
  pad: [146.83, () => sample(8, 11025, (x, n, R) => {
    for (const d of [0.996, 1, 1.0045]) for (let h = 1; h < 7; h++) for (let i = 0; i < n; i++) { const t = i / R; x[i] += (Math.sin(TAU * 146.83 * d * h * t + h * d * 9) / h ** 1.7) * swell(t, 2.6, 8, 3.4); }
  })],
};
const LEVEL = { dung: 0.3, gyaling: 0.13, flute: 0.2, lute: 0.26, drum: 0.42, cymbal: 0.13, bowl: 0.3, tingsha: 0.1, chant: 0.34, pad: 0.17 };
const WET = { drum: 0.25, lute: 0.3 };

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = (n) => 440 * 2 ** ((NOTE[n[0]] + (n[1] === '#' ? 1 : 0) + (Number(n.at(-1)) + 1) * 12 - 69) / 12);

// "G4:1.5 A4:.5 -:1" becomes [beat, instrument, frequency, loudness]
function line(inst, text, start = 0, loud = 1) {
  const out = [];
  let b = start;
  for (const w of text.trim().split(/\s+/)) { const [n, d] = w.split(':'); if (n !== '-') out.push([b, inst, hz(n), loud, +d]); b += +d; }
  return out;
}
const every = (from, to, by, inst, loud = 1, f = null) => { const out = []; for (let b = from; b < to; b += by) out.push([b, inst, f && hz(f), loud]); return out; };

const PLUCK_A = 'G3:.5 D4:.5 G4:.5 D4:.5 A4:.5 D4:.5 G4:.5 D4:.5 ', PLUCK_B = 'E3:.5 B3:.5 E4:.5 B3:.5 G4:.5 B3:.5 E4:.5 B3:.5 ', PLUCK_C = 'D3:.5 A3:.5 D4:.5 A3:.5 E4:.5 A3:.5 D4:.5 A3:.5 ';
const THEMES = {
  // The road through the petals: lute, flute and a light drum
  kingdom: {
    bpm: 76, beats: 96,
    notes: [
      ...line('lute', (PLUCK_A + PLUCK_A + PLUCK_B + PLUCK_C).repeat(6)),
      ...line('flute', 'D5:3 E5:.5 D5:.5 B4:2 A4:1 G4:1 B4:3 A4:.5 G4:.5 A4:4 D5:3 E5:.5 G5:.5 E5:2 D5:2 B4:1.5 D5:.5 A4:1 B4:1 G4:4', 16),
      ...line('flute', 'G5:3 E5:.5 D5:.5 E5:2 G5:2 A5:2 G5:1 E5:1 D5:4 E5:1.5 D5:.5 B4:2 A4:1 B4:1 D5:2 B4:1 A4:.5 B4:.5 G4:6', 52, 0.95),
      ...every(16, 92, 4, 'drum', 0.5), ...every(18.5, 92, 8, 'drum', 0.28),
      ...every(0, 96, 32, 'pad', 0.9, 'G3'), ...every(8, 96, 16, 'pad', 0.7, 'D3'), ...every(15, 96, 32, 'tingsha', 0.6),
    ],
  },
  // The capital: horns, shawms, drum and cymbals over a drone
  kalapa: {
    bpm: 66, beats: 80,
    notes: [
      ...every(0, 80, 40, 'dung', 1, 'D2'), ...every(4, 80, 40, 'dung', 0.8, 'A1'),
      ...every(0, 80, 6, 'pad', 0.75, 'D3'), ...every(3, 80, 12, 'pad', 0.5, 'A3'),
      ...line('gyaling', 'D4:2 E4:.5 G4:.5 A4:3 G4:.5 A4:.5 B4:1 A4:3 G4:1 E4:.5 G4:.5 E4:1 D4:4 A4:2 B4:.5 D5:.5 B4:1 A4:2 G4:1 E4:1 G4:.5 E4:.5 D4:5', 10),
      ...line('lute', 'D3:1 A3:.5 D4:.5 E4:1 A3:1 G3:1 D4:.5 G4:.5 E4:1 D4:1 A3:1 E4:.5 G4:.5 A4:1 E4:1 D4:1 B3:.5 A3:.5 D3:2 '.repeat(2), 46),
      ...line('flute', 'A4:3 B4:.5 A4:.5 G4:2 E4:2 D4:3 E4:.5 G4:.5 A4:4 B4:2 D5:2 A4:1 G4:1 E4:2 D4:6', 48, 0.8),
      ...every(8, 44, 2, 'drum', 0.7), ...every(9, 44, 4, 'drum', 0.35), ...every(48, 76, 4, 'drum', 0.5),
      ...every(8, 44, 4, 'cymbal', 0.7), ...[76, 77, 77.75, 78.35, 78.8, 79.15, 79.4, 79.6].flatMap((b, i) => [[b, 'cymbal', null, 0.3 + i * 0.05], [b, 'drum', null, 0.35 + i * 0.05]]),
    ],
  },
  // The way in: bowls, a held chord and a far chant, no pulse
  dream: {
    bpm: 60, beats: 96,
    notes: [
      ...every(0, 96, 5, 'pad', 0.8, 'D3'), ...every(2.5, 96, 10, 'pad', 0.6, 'A3'), ...every(24, 48, 8, 'pad', 0.5, 'G3'), ...every(72, 92, 8, 'pad', 0.5, 'E3'),
      ...every(0, 96, 24, 'bowl', 0.7, 'D4'), ...every(13, 96, 24, 'bowl', 0.5, 'A3'),
      ...every(6, 40, 6.5, 'chant', 0.6, 'D2'), ...every(56, 88, 6.5, 'chant', 0.6, 'D2'), ...every(47, 96, 48, 'dung', 0.3, 'D2'),
      ...line('flute', 'A4:4 G4:2 E4:2 D4:6', 36, 0.35), ...line('flute', 'D5:4 B4:2 A4:6', 86 - 4, 0.3),
    ],
  },
};

class Band {
  constructor(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -10;
    limit.ratio.value = 6;
    this.master.connect(limit).connect(ctx.destination);
    this.reverb = ctx.createConvolver();
    const n = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let l = 0;
      for (let i = 0; i < n; i++) { const t = i / n; l += (noise() - l) * (0.45 - 0.33 * t); d[i] = l * (1 - t) ** 2.6; }
    }
    this.reverb.buffer = ir;
    const back = ctx.createGain();
    back.gain.value = 0.55;
    this.reverb.connect(back).connect(this.master);
    this.bank = {};
  }

  buffer(name) {
    if (!this.bank[name]) {
      const [base, make] = MAKE[name], { x, rate } = make(), b = this.ctx.createBuffer(1, x.length, rate);
      b.copyToChannel(x, 0);
      this.bank[name] = { b, base };
    }
    return this.bank[name];
  }

  hit(name, f, when, loud, out, beats) {
    const { b, base } = this.buffer(name), s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b;
    s.playbackRate.value = f ? f / base : 1;
    g.gain.value = LEVEL[name] * loud;
    // wind instruments stop when their note ends
    if (beats && (name === 'flute' || name === 'gyaling')) { g.gain.setValueAtTime(LEVEL[name] * loud, when + beats * 0.92); g.gain.setTargetAtTime(0, when + beats * 0.92, 0.09); }
    const wet = this.ctx.createGain();
    wet.gain.value = WET[name] ?? 0.6;
    s.connect(g).connect(out.dry);
    g.connect(wet).connect(out.wet);
    s.start(when);
  }

  bus(level = 1) {
    const dry = this.ctx.createGain(), wet = this.ctx.createGain();
    dry.gain.value = wet.gain.value = level;
    dry.connect(this.master);
    wet.connect(this.reverb);
    return { dry, wet };
  }
}

let ctx = null, band = null, music = null, effects = null, want = 'kingdom', quiet = store.get('mute') === '1';
const VOLUME = 1.15;

// In the apps, the music rests while the person is somewhere else, unless a practice is going on.
addEventListener('away', ({ detail }) => { if (!ctx) return; if (!detail) ctx.resume(); else if (document.getElementById('practice').hidden) ctx.suspend(); });

let seenAt = 0, seenTime = 0;
/** Browsers only allow sound after a touch or a key. */
export function wake() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (self.NATIVE && navigator.audioSession) navigator.audioSession.type = 'playback'; // heard with the iPhone's silent switch on, like any music app
    ctx = new AC();
    band = new Band(ctx);
    band.master.gain.value = quiet ? 0 : VOLUME;
    effects = band.bus(1);
    setInterval(pump, 250);
    if (want) begin(want);
  }
  if (ctx.state !== 'running') ctx.resume();
  // After a call or an alarm, an iPhone can say that the sound is running while its clock stands still.
  else if (seenAt && performance.now() - seenAt > 1000 && ctx.currentTime === seenTime) ctx.suspend().then(() => ctx.resume()).catch(() => {});
  seenAt = performance.now();
  seenTime = ctx.currentTime;
}

function begin(name) {
  if (music) { const old = music.out; for (const g of [old.dry.gain, old.wet.gain]) g.setTargetAtTime(0, ctx.currentTime, 0.7); setTimeout(() => { old.dry.disconnect(); old.wet.disconnect(); }, 5000); }
  const theme = THEMES[name];
  music = { name, out: band.bus(0.0001), beat: 60 / theme.bpm, notes: [...theme.notes].sort((a, b) => a[0] - b[0]), i: 0, start: ctx.currentTime + 0.4, length: (theme.beats * 60) / theme.bpm };
  // prepare the instruments a little at a time
  [...new Set(theme.notes.map((n) => n[1]))].forEach((n, i) => setTimeout(() => band.buffer(n), 10 + i * 40));
  for (const g of [music.out.dry.gain, music.out.wet.gain]) g.setTargetAtTime(1, ctx.currentTime, 0.8);
}

function pump() {
  if (!music || ctx.state !== 'running') return;
  const ahead = ctx.currentTime + (document.hidden ? 2.5 : 0.9);
  for (;;) {
    const n = music.notes[music.i], when = music.start + n[0] * music.beat;
    if (when > ahead) break;
    if (when > ctx.currentTime - 0.1) band.hit(n[1], n[2], Math.max(when, ctx.currentTime), n[3], music.out, n[4] && n[4] * music.beat);
    if (++music.i >= music.notes.length) { music.i = 0; music.start += music.length; }
  }
}

export function play(name) {
  want = name;
  if (ctx && music?.name !== name) begin(name);
}
export function next() { const k = Object.keys(THEMES); play(k[(k.indexOf(want) + 1) % k.length]); }
export const muted = () => quiet;
export function mute(on) {
  quiet = on;
  store.set('mute', on ? '1' : '0');
  if (ctx) band.master.gain.setTargetAtTime(on ? 0 : VOLUME, ctx.currentTime, 0.1);
}
/** Volume of the music alone, 0 to 1, reached over some seconds. */
export function level(k, seconds = 1) {
  if (music) for (const g of [music.out.dry.gain, music.out.wet.gain]) { g.cancelScheduledValues(ctx.currentTime); g.setValueAtTime(g.value, ctx.currentTime); g.linearRampToValueAtTime(Math.max(0.0001, k), ctx.currentTime + seconds); }
}

const SFX = {
  bell: (t) => band.hit('bowl', 293.66, t, 1.1, effects), tingsha: (t) => band.hit('tingsha', null, t, 1.2, effects),
  ok: (t) => { band.hit('lute', 392, t, 0.8, effects); band.hit('lute', 587.33, t + 0.09, 0.8, effects); }, open: (t) => band.hit('lute', 293.66, t, 0.6, effects),
  wheel: (t) => { for (let i = 0; i < 6; i++) band.hit('lute', [196, 293.66, 392][i % 3], t + i * 0.13, 0.35, effects); band.hit('tingsha', null, t + 0.8, 1, effects); },
};
export function sfx(name) { if (ctx && !quiet) SFX[name](ctx.currentTime + 0.01); }

/** Renders a theme without playing it, to check its levels. */
export async function render(name, seconds) {
  const off = new OfflineAudioContext(2, seconds * 44100, 44100), b = new Band(off), out = b.bus(1), th = THEMES[name];
  b.master.gain.value = VOLUME;
  for (const n of th.notes) { const w = (n[0] * 60) / th.bpm; if (w < seconds) b.hit(n[1], n[2], w, n[3], out, n[4] && (n[4] * 60) / th.bpm); }
  return off.startRendering();
}
