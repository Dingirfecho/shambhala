// The windows: character, practice, places, journal and the rest.
import { LANGS, t } from './i18n.js';
import { $, button, el, store } from './dom.js';
import { KALAPA_SPOTS, KINGDOM_SPOTS } from './maps.js';
import { DHARMA_KINGS, KALKI_KINGS } from './kings.js';
import { BEADS, BEARDS, CLOTHS, HAIRS, HAIR_STYLES, HATS, randomLook, ROBES, SKINS, STONES } from './people.js';
import { preview } from './studio.js';
import { keep, minutes, practice, settings, TEACHING, voiceFor } from './practice.js';
import { muted } from './audio.js';

const panel = $('panel');
let onClose = null;
function show(title, ...body) {
  $('p-title').textContent = title;
  $('p-body').replaceChildren(...body);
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

export function showCreator(game, focus, first) {
  const c = t.look, look = { ...game.look }, box = el('div'), stand = el('div'), canvas = el('canvas'), form = el('div');
  box.id = 'look';
  stand.id = 'stand';
  const d = Math.min(devicePixelRatio || 1, 2);
  canvas.width = 230 * d;
  canvas.height = 300 * d;
  canvas.setAttribute('aria-hidden', 'true');
  const stage = preview(canvas, look, matchMedia('(prefers-reduced-motion: reduce)').matches);
  let drag = null;
  canvas.onpointerdown = (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = (e) => { if (drag !== null) { stage.turn((e.clientX - drag) * 0.012); drag = e.clientX; } };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  const set = (k) => (v) => { look[k] = v; stage.set(look); };
  const fill = () => {
    const name = el('div', '', 'field'), l = el('label', c.name), i = el('input');
    i.type = 'text'; i.maxLength = 24; i.value = look.name; i.id = 'look-name'; i.autocomplete = 'off';
    l.htmlFor = i.id;
    i.oninput = () => { look.name = i.value.trim(); };
    name.append(l, i);
    const fields = {
      build: choose(c.build, c.builds.map((n, k) => [k, n]), look.build, set('build')),
      skin: choose(c.skin, colours(SKINS, c.skin), look.skin, set('skin')),
      hair: choose(c.hair, named(HAIR_STYLES, c.hairs), look.hair, set('hair')),
      hairColor: choose(c.hairColor, colours(HAIRS, c.hairColor), look.hairColor, set('hairColor')),
      beard: choose(c.beard, named(BEARDS, c.beards), look.beard, set('beard')),
      robe: choose(c.robe, named(ROBES, c.robes), look.robe, set('robe')),
      color: choose(c.color, colours(CLOTHS, c.color), look.color, set('color')),
      trim: choose(c.trim, colours(CLOTHS, c.trim), look.trim, set('trim')),
      hat: choose(c.hat, named(HATS, c.hats), look.hat, set('hat')),
      stone: choose(c.stone, colours(STONES, c.stone), look.stone, set('stone')),
      beads: choose(c.beads, colours(BEADS, c.beads), look.beads, set('beads')),
    };
    const order = Object.keys(fields).sort((a, b) => (b === focus) - (a === focus));
    form.replaceChildren(...(focus ? [] : [name]), ...order.map((k) => fields[k]), ...(focus ? [name] : []));
  };
  const side = el('div'), done = button(first ? c.start : c.save, () => panel.close(), 'act main');
  side.style.cssText = 'display:grid;gap:8px;align-content:start';
  side.append(button(c.random, () => { Object.assign(look, randomLook()); stage.set(look); fill(); }, 'act'), done);
  stand.append(canvas, side);
  fill();
  box.append(stand, form);
  onClose = () => { stage.stop(); game.dress(look); store.set('met', '1'); if (first) hint(t.ui.hint); };
  show(first ? c.first : c.title, ...(first ? [el('p', c.intro)] : []), box);
}

/** A short line that goes away by itself. */
export function hint(text) {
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
  for (const [id, spots] of [['kingdom', KINGDOM_SPOTS], ['kalapa', KALAPA_SPOTS]]) {
    body.push(el('h3', t.maps[id][0]), list(spots.map(([s]) => ({ text: (t.spots[s] || t.places[s])[0], go: () => game.jump(s, id) }))));
  }
  show(t.ui.places, ...body);
}

export function showMore(game) {
  show(t.ui.more, list([
    { text: t.ui.kings, go: showKings }, { text: t.ui.about, go: showAbout }, { text: t.ui.language, go: () => showLanguages(game) },
    { text: muted() ? t.ui.soundOn : t.ui.soundOff, go: game.toggleSound },
  ]));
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
  show(t.about.title, ...t.about.text.map((x) => el('p', x)), el('h3', t.about.controlsTitle), el('p', t.about.controls), el('h3', t.about.source), src);
}
