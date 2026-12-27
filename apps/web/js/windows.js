// The windows: character, practice, places, journal and the rest.
import { LANGS, t } from './i18n.js';
import { $, button, el, store } from './dom.js';
import { KALAPA_SPOTS, KINGDOM_SPOTS, PASS_SPOTS } from './maps.js';
import { DHARMA_KINGS, KALKI_KINGS } from './kings.js';
import { BACKS, BEAD_ORDER, BEADS, BEARDS, CLOTHS, COUTURE, EYES, FACES, FORMS, HAIRS, HAIR_STYLES, HATS, LEGS, NECKS, PATTERNS, randomLook, ROBES, SHOES, SHORT, SKINS, STONES } from './people.js';
import { BEINGS, GROUPS, startOf } from './beings.js';
import { portrait, preview } from './studio.js';
import { guide, PACES, setGuide } from './guide.js';
import { keep, minutes, practice, settings, TEACHING, voiceFor } from './practice.js';
import { muted } from './audio.js';
import { call } from './arrival.js';
import { setSpeed, SPEEDS, unlock, view } from './walkview.js';

const panel = $('panel');
let onClose = null;
function show(title, ...body) {
  $('p-title').textContent = title;
  $('p-body').replaceChildren(...body);
  unlock(true);
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
panel.addEventListener('close', () => { const f = onClose; onClose = null; f?.(); });
$('p-close').onclick = () => panel.close();
let pressed = null;
panel.addEventListener('pointerdown', (e) => { pressed = e.target; });
panel.addEventListener('click', (e) => { if (e.target === panel && pressed === panel) panel.close(); });

function list(items) {
  const ul = el('ul', '', 'list');
  for (const { text, lang, current, go } of items) {
    const li = el('li'), b = button(text, () => { panel.close(); go(); });
    if (lang) b.lang = lang;
    if (current) b.setAttribute('aria-current', 'true');
    li.append(b);
    ul.append(li);
  }
  return ul;
}

// --- choices ----------------------------------------------------------------------
let ids = 0;
/** options: [value, label, colour?] */
function choose(legend, options, value, change) {
  const f = el('fieldset', '', 'field'), row = el('div', '', 'chips'), name = `f${++ids}`;
  f.append(el('legend', legend), row);
  for (const [v, label, colour] of options) {
    const l = el('label'), i = el('input'), s = el('span', colour ? '' : label, colour ? 'dot' : '');
    Object.assign(i, { type: 'radio', name, checked: v === value });
    if (colour) { s.style.setProperty('--c', colour); i.setAttribute('aria-label', label); }
    i.onchange = () => change(v);
    l.append(i, s);
    row.append(l);
  }
  return f;
}
const named = (keys, names) => keys.map((k, i) => [k, names[i]]);
const colours = (hex, label) => hex.map((c, i) => [i, `${label} ${i + 1}`, c]);

let drawing = 0; // only the pictures of the open tab are drawn, one in each frame
/** Like choose, with a picture of the character on every option. lookOf(value) is what to draw. */
function gallery(legend, options, value, change, lookOf, full) {
  const f = choose(legend, options, value, change), mine = drawing, todo = [];
  f.classList.add('gallery');
  [...f.querySelectorAll('label')].forEach((l, i) => {
    const c = el('canvas');
    c.width = 132; c.height = full ? 176 : 132;
    c.setAttribute('aria-hidden', 'true');
    l.querySelector('span').prepend(c);
    todo.push([c, options[i][0]]);
  });
  const next = () => { const job = mine === drawing && panel.open && todo.shift(); if (!job) return; portrait(job[0], lookOf(job[1]), full); requestAnimationFrame(next); };
  f.start = next;
  return f;
}

// The apps, offered only on the web. Add the App Store address here when Apple approves it.
const STORES = [['App Store', 'https://apps.apple.com/app/id6851880045'], ['Google Play', 'https://play.google.com/store/apps/details?id=com.vajrakula.shambhala']];
function stores() {
  if (self.NATIVE) return [];
  const p = el('p', t.ui.getApp, 'stores');
  for (const [name, url] of STORES) { const a = el('a', name); a.href = url; a.target = '_blank'; a.rel = 'noopener'; p.append(' ', a); }
  return [p];
}

const TABS = ['being', 'body', 'clothes', 'extras'];
export function showCreator(game, focus, first, then) {
  const c = t.look, look = { ...game.look }, box = el('div'), stand = el('div'), canvas = el('canvas'), side = el('div'), form = el('div'), tabs = el('div', '', 'tabs');
  let tab = focus ? 'extras' : 'being';
  box.id = 'look';
  stand.id = 'stand';
  form.id = 'look-form';
  const d = Math.min(devicePixelRatio || 1, 2);
  canvas.width = 230 * d;
  canvas.height = 300 * d;
  canvas.setAttribute('aria-hidden', 'true');
  const stage = preview(canvas, look, matchMedia('(prefers-reduced-motion: reduce)').matches);
  let drag = null;
  canvas.onpointerdown = (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = (e) => { if (drag !== null) { stage.turn((e.clientX - drag) * 0.012); drag = e.clientX; } };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };

  const about = el('p', '', 'note');
  const nameOf = (id) => { const [n] = t.beings[id]; return Array.isArray(n) ? n[FORMS.indexOf(look.form)] : n; };
  const keepLook = () => store.set('look', JSON.stringify(look)); // kept at every change, so that nothing is lost
  const set = (k) => (v) => { look[k] = v; stage.set(look); keepLook(); };
  const become = (being, version) => { Object.assign(look, startOf(being, version)); if (BEINGS[being].parts) look.hat = 'none'; stage.set(look); keepLook(); about.textContent = t.beings[being][1]; };
  const pick = (k, names, values, title = c[k]) => choose(title, named(values, names), look[k], set(k));
  const tint = (k, hex, title = c[k]) => choose(title, colours(hex, title), look[k], set(k));
  const show3 = (k, names, values, title, full) => gallery(title, named(values, names), look[k], set(k), (v) => ({ ...look, [k]: v }), full);

  const pages = {
    being: () => {
      const name = el('div', '', 'field'), l = el('label', c.name), i = el('input');
      Object.assign(i, { type: 'text', maxLength: 24, value: look.name, id: 'look-name', autocomplete: 'off' });
      l.htmlFor = i.id;
      i.oninput = () => { look.name = i.value.trim(); keepLook(); };
      name.append(l, i, el('p', store.works ? c.kept : c.notKept, 'note'));
      about.textContent = t.beings[look.being][1];
      const beings = GROUPS.map((g, k) => {
        const ids = Object.keys(BEINGS).filter((id) => BEINGS[id].group === g);
        const f = gallery(t.kinds[k], ids.map((id) => [id, nameOf(id)]), look.being, (id) => become(id, look.form), (id) => ({ ...look, ...startOf(id, look.form), hat: 'none' }));
        f.querySelectorAll('input').forEach((x) => { x.name = 'being'; }); // one choice across the four groups
        return f;
      });
      return [name, choose(c.form, named(FORMS, c.forms), look.form, (v) => { become(look.being, v); fill(); }), about, ...beings];
    },
    body: () => [
      choose(c.build, c.builds.map((n, k) => [k, n]), look.build, set('build')), choose(c.tall, c.talls.map((n, k) => [k, n]), look.tall, set('tall')),
      tint('skin', SKINS), tint('eyes', EYES), show3('hair', c.hairs, HAIR_STYLES, c.hair), tint('hairColor', HAIRS), pick('beard', c.beards, BEARDS),
    ],
    clothes: () => {
      const legs = [pick('legs', c.legsList, LEGS), tint('low', CLOTHS)];
      const both = [show3('robe', c.robes, ROBES, c.robe, true), show3('robe', c.coutures, COUTURE, c.couture, true)];
      for (const f of both) { f.querySelectorAll('input').forEach((x) => { x.name = 'robe'; }); f.addEventListener('change', () => { for (const q of legs) q.hidden = !SHORT.includes(look.robe); }); }
      for (const q of legs) q.hidden = !SHORT.includes(look.robe);
      return [both[0], both[1], tint('color', CLOTHS), tint('trim', CLOTHS), pick('pattern', c.patterns, PATTERNS), ...legs, pick('shoes', c.shoesList, SHOES), tint('shoe', CLOTHS)];
    },
    extras: () => {
      const all = {
        hat: show3('hat', c.hats, HATS, c.hat), face: show3('face', c.faces, FACES, c.face), neck: pick('neck', c.necks, NECKS), back: pick('back', c.backs, BACKS), stone: tint('stone', STONES), beads: choose(c.beads, BEAD_ORDER.map((i) => colours(BEADS, c.beads)[i]), look.beads, set('beads')),
      };
      return Object.keys(all).sort((a, b) => (b === focus) - (a === focus)).map((k) => all[k]);
    },
  };
  const fill = () => {
    drawing++;
    const fields = pages[tab]();
    form.replaceChildren(...fields);
    fields.reduce((wait, f) => { if (f.start) setTimeout(f.start, wait); return wait + (f.start ? 60 : 0); }, 0);
    tabs.replaceChildren(...TABS.map((k, i) => { const b = button(c.tabs[i], () => { tab = k; fill(); panel.scrollTop = 0; tabs.children[i].focus(); }); b.setAttribute('aria-pressed', String(k === tab)); return b; }));
  };
  side.className = 'side';
  side.append(button(c.random, () => { Object.assign(look, randomLook()); stage.set(look); keepLook(); fill(); }, 'act'), button(first ? c.start : c.save, () => panel.close(), 'act main'), ...(first ? stores() : []));
  stand.append(canvas, side);
  const right = el('div');
  right.append(tabs, form);
  box.append(stand, right);
  onClose = () => { drawing++; stage.stop(); game.dress(look); store.set('met', '1'); then?.(); };
  const fresh = first && !store.get('met');
  show(fresh ? c.first : c.title, ...(fresh ? [el('p', c.intro)] : []), box);
  fill();
}

/** A short line that goes away by itself. */
export function hint(text) {
  $('hint')?.remove();
  const p = el('p', text, 'win');
  p.id = 'hint';
  p.setAttribute('role', 'status');
  document.body.append(p);
  setTimeout(() => p.remove(), 9000);
}

// --- practice -----------------------------------------------------------------------
export function showPractice(game, mode) {
  const p = t.prac, s = { ...settings(), ...(mode && { mode }) };
  const what = el('p', '', 'note'), long = el('p');
  const refresh = () => { what.textContent = p.modes[s.mode][1]; long.textContent = p.length.replace('{n}', minutes(s)); stay.hidden = s.mode !== 'full'; };
  const slide = (label, key, min, max, step, unit) => {
    const w = el('div', '', 'slide'), l = el('label', label), i = el('input'), o = el('output', unit.replace('{n}', s[key]));
    Object.assign(i, { type: 'range', min, max, step, value: s[key], id: `p-${key}` });
    l.htmlFor = i.id;
    i.oninput = () => { s[key] = +i.value; o.textContent = unit.replace('{n}', s[key]); refresh(); };
    w.append(l, o, i);
    return w;
  };
  const stay = slide(p.stay, 'stay', 3, 60, 1, p.min);
  const voice = el('label', '', 'check'), box = el('input'), can = !!voiceFor(t.code);
  Object.assign(box, { type: 'checkbox', checked: s.voice && can, disabled: !can });
  box.onchange = () => { s.voice = box.checked; };
  voice.append(box, el('span', can ? p.voice : p.noVoice));
  const row = el('div', '', 'row');
  row.append(
    button(p.start, () => { keep(s); onClose = null; panel.close(); practice(game, s, () => showJournal(game, true)); }, 'act main'),
    button(p.reset, () => { keep({ ...TEACHING, mode: s.mode }); showPractice(game, s.mode); }, 'act'),
  );
  const more = el('details'), sum = el('summary', p.settings);
  more.append(sum, slide(p.breath, 'breath', 3, 12, 0.5, p.sec), slide(p.release, 'release', 5, 60, 1, p.sec));
  more.open = true;
  show(p.title, el('p', p.intro), choose(p.stage, Object.entries(p.modes).map(([k, [n]]) => [k, n]), s.mode, (v) => { s.mode = v; refresh(); }), what, stay, more, voice, long, row, el('p', p.care, 'note'));
  refresh();
}

// --- journal ------------------------------------------------------------------------
const dreams = () => JSON.parse(store.get('dreams') || '[]');
export function showJournal(game, after) {
  const j = t.journal, area = el('textarea'), label = el('label', after ? j.after : j.label, 'name'), box = el('div');
  area.id = 'dream-text';
  area.placeholder = j.hint;
  area.value = store.get('draft') || '';
  area.oninput = () => store.set('draft', area.value);
  label.htmlFor = area.id;
  const day = (ms) => new Date(ms).toLocaleDateString(t.code, { dateStyle: 'long' });
  const fill = () => {
    const all = dreams();
    box.replaceChildren(...(all.length ? [] : [el('p', j.empty, 'note')]), ...all.map((d) => {
      const e = el('article', '', 'entry'), del = button(j.del, () => {
        if (del.dataset.sure) { store.set('dreams', JSON.stringify(dreams().filter((o) => o.at !== d.at))); fill(); } else { del.dataset.sure = 1; del.textContent = j.sure; }
      });
      e.append(el('b', day(d.at)), el('p', d.text), del);
      return e;
    }));
    copy.hidden = !all.length;
  };
  const save = button(j.save, () => {
    const text = area.value.trim();
    if (!text) { area.focus(); return; }
    store.set('dreams', JSON.stringify([{ at: Date.now(), text }, ...dreams()]));
    store.set('draft', area.value = '');
    fill();
  }, 'act main');
  const copy = button(j.copy, async () => {
    const all = dreams().map((d) => `${day(d.at)}\n${d.text}`).join('\n\n');
    try { await navigator.clipboard.writeText(all); copy.textContent = j.copied; } catch { area.value = all; area.select(); }
  }, 'act');
  const row = el('div', '', 'row');
  row.append(save, copy);
  fill();
  show(j.title, el('p', j.intro, 'note'), label, area, row, box);
}

// --- places, kings, about ---------------------------------------------------------------
export function showPlaces(game) {
  const body = [];
  for (const [id, spots] of [['pass', PASS_SPOTS], ['kingdom', KINGDOM_SPOTS], ['kalapa', KALAPA_SPOTS]]) {
    body.push(el('h3', t.maps[id][0]), list(spots.map(([s]) => ({ text: (t.spots[s] || t.places[s])[0], go: () => game.jump(s, id) }))));
  }
  show(t.ui.places, ...body);
}

function guideChoices() {
  const g = t.guide, can = !!voiceFor(t.code), voice = el('label', '', 'check'), box = el('input');
  Object.assign(box, { type: 'checkbox', checked: guide.voice && can, disabled: !can });
  box.onchange = () => setGuide({ voice: box.checked });
  voice.append(box, el('span', can ? g.voice : t.prac.noVoice));
  return [el('h3', g.title), el('p', g.about, 'note'), choose(g.pace, named(PACES, g.paces), guide.pace, (pace) => setGuide({ pace })), voice];
}
export function showMore(game) {
  show(t.ui.more, list([
    { text: t.view.title, go: () => showPerspective(game) }, { text: t.arrival.call, go: call },
    { text: t.ui.kings, go: showKings }, { text: t.ui.about, go: showAbout }, { text: t.ui.language, go: () => showLanguages(game) },
    { text: muted() ? t.ui.soundOn : t.ui.soundOff, go: game.toggleSound },
  ]), ...stores(), ...guideChoices());
}
/** The map from outside, or the walker's own eyes. */
export function showPerspective(game) {
  const v = t.view, now = game.state.walk ? 'eyes' : 'above';
  // Only the way of moving that this device has.
  const keys = matchMedia('(any-hover: hover) and (any-pointer: fine)').matches, touch = matchMedia('(any-pointer: coarse)').matches;
  show(v.title, el('p', v.about, 'note'),
    list(['above', 'eyes'].map((k) => ({ text: v[k], current: k === now, go: () => { panel.close(); game.setView(k); } }))),
    el('h3', v.how), ...(keys || !touch ? [el('p', v.keys)] : []), ...(touch ? [el('p', v.touch)] : []), choose(v.speed, named(SPEEDS, v.speeds), view.speed, setSpeed));
}
export function showLanguages(game) { show(t.ui.language, list(LANGS.map((l) => ({ text: l.label, lang: l.code, current: l.code === t.code, go: () => game.setLang(l.code) })))); }

export function showKings() {
  const names = (kings, dated) => {
    const ol = el('ol', '', 'kings');
    kings.forEach(([sa, bo, from, to], i) => {
      const li = el('li'), d = el('div');
      li.append(el('b', String(i + 1)), d);
      d.append(el('span', t.kings.names?.[dated ? i + 7 : i] || sa), el('small', dated && from ? `${bo}, ${from}\u2013${to || ''}` : bo));
      const y = new Date().getFullYear();
      if (dated && from <= y && y < to) { li.className = 'now'; d.append(el('small', t.kings.now)); }
      ol.append(li);
    });
    return ol;
  };
  const p = el('p'), a = el('a', 'Tibetan Buddhist Encyclopedia');
  a.href = 'https://www.tibetanbuddhistencyclopedia.com/en/wiki/Kings_of_Shambhala';
  p.append(`${t.about.source}: `, a);
  show(t.kings.title, el('p', t.kings.intro), el('h3', t.kings.dharma), names(DHARMA_KINGS), el('h3', t.kings.kalki), el('p', t.kings.kalkiNote), names(KALKI_KINGS, true), p);
}

export function showAbout() {
  const src = el('ul');
  for (const [text, url] of [
    ['kalachakranet.org: Shambhala', 'https://kalachakranet.org/kalachakra_tantra_shambhala.html'],
    ['mandalas.life: Description of the Kingdom of Shambhala', 'https://mandalas.life/2018/description-of-the-kingdom-of-shambhala'],
    ['Himalayan Art Resources: Shambhala, item 2174', 'https://www.himalayanart.org/items/2174'],
    ['Study Buddhism: Shambhala, Myths and Reality', 'https://studybuddhism.com/en/advanced-studies/history-culture/shambhala/shambhala-myths-and-reality'],
    ['Wikipedia: Kalapa', 'https://en.wikipedia.org/wiki/Kalapa'],
  ]) { const li = el('li'), a = el('a', text); a.href = url; li.append(a); src.append(li); }
  const privacy = el('p'), link = el('a', t.about.privacy);
  link.href = self.NATIVE ? 'https://shambhala.vajrakula.com/apps/web/privacy.html' : 'privacy.html'; // the app opens it in the browser
  privacy.append(link);
  show(t.about.title, ...t.about.text.map((x) => el('p', x)), el('h3', t.about.controlsTitle), el('p', t.about.controls), el('h3', t.about.source), src, privacy);
}
