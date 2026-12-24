// Takes the store screenshots from the real game, in the six languages and the three sizes the stores ask for.
// Needs Playwright:  npx -p playwright node store/make-screenshots.cjs [en es ...] [iphone ipad android] [character]
const { chromium } = require('playwright');
const { mkdirSync, readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { extname, join } = require('node:path');

const WEB = join(__dirname, '../apps/web');
const SIZES = { iphone: [440, 956, 3], ipad: [1032, 1376, 2], android: [432, 864, 2.5] };   // 1320 × 2868, 2064 × 2752, 1080 × 2160
const asked = process.argv.slice(2), pick = (all) => { const some = all.filter((v) => asked.includes(v)); return some.length ? some : all; };
const LANGS = pick(['en', 'es', 'pt', 'fr', 'el', 'hi']);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const LOOK = { being: 'human', form: 'f', name: 'Tashi', skin: 2, hair: 'braids', hairColor: 0, robe: 'chuba', color: 6, trim: 3, back: 'pack', shoes: 'boots' };

const server = createServer((q, r) => {
  const path = q.url.split('?')[0];
  try { const body = readFileSync(join(WEB, path === '/' ? 'index.html' : path)); r.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/html' }); r.end(body); } catch { r.writeHead(404); r.end(); }
});

async function shoot(browser, lang, size) {
  const [width, height, scale] = SIZES[size], dir = join(__dirname, 'screenshots', lang, size); mkdirSync(dir, { recursive: true });
  const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, locale: lang, reducedMotion: 'reduce' })).newPage();
  page.on('pageerror', (e) => console.error(lang, size, e.message));
  // Everything moves at low resolution, and only the picture is taken at the full one.
  const fine = (on) => page.evaluate((on) => { self.fine = on; dispatchEvent(new Event('resize')); }, on);
  const take = async (name) => {
    await page.waitForTimeout(400); await fine(true); await page.waitForTimeout(1200);
    await page.screenshot({ path: join(dir, name + '.jpg'), type: 'jpeg', quality: 88, timeout: 60000 });
    await fine(false);
  };
  await page.addInitScript(([lang, look, scale]) => {
    self.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 150);   // a few frames a second are enough here
    Object.defineProperty(self, 'devicePixelRatio', { get: () => (self.fine ? scale : 0.4) });
    for (const [k, v] of Object.entries({ lang, met: '1', mute: '1', look: JSON.stringify(look), practice: '{"voice":false}' })) localStorage['shambhala.' + k] = v;
  }, [lang, LOOK, scale]);
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.waitForFunction(() => document.getElementById('panel')?.open, null, { timeout: 60000 });
  // The preview and the little portraits are drawn once, when the window opens, so it opens again at full resolution.
  await fine(true);
  await page.evaluate(async (lang) => { self.game = (await import('/js/main.js')).game; self.t = (await import('/js/i18n.js')).t; await game.setLang(lang); document.querySelectorAll('.tabs button')[2].click(); document.activeElement.blur(); }, lang);
  await page.waitForTimeout(5000); await take('2-character');
  if (asked.includes('character')) return page.context().close();
  const talking = () => page.waitForFunction(() => game.state.spot && !game.state.busy, null, { timeout: 90000 });
  await page.evaluate(() => {
    document.getElementById('panel').close();
    const { hero, map } = game, [x, z] = map.meet, tile = map.world.tile(x, z + 1);   // beside Tara, without the walk
    Object.assign(hero, { tile, x: tile.x, z: tile.z, y: tile.h, path: [], step: null });
  });
  await talking(); await take('1-tara');
  await page.evaluate(() => game.open('kingdom')); await talking(); await take('3-lotus');
  await page.evaluate(async () => { document.querySelectorAll('#i-talk button')[1].click(); await game.jump('king', 'kalapa'); document.getElementById('hint')?.remove(); }); await take('4-kalapa');
  await page.evaluate(async () => { game.closeSpot(); const { practice, settings } = await import('/js/practice.js'); practice(game, { ...settings(), mode: 'full' }); });
  const until = (key) => page.evaluate(async (key) => {
    const $ = (id) => document.getElementById(id), nap = (ms) => new Promise((r) => setTimeout(r, ms));
    while ($('practice').hidden) await nap(100);
    while ($('q-text').textContent !== t.say[key]) {
      if ($('practice').hidden) throw Error(`the practice ended before ${key}`);
      const now = $('q-text').textContent;
      $('q-skip').click();
      for (let i = 0; i < 40 && $('q-text').textContent === now; i++) await nap(25);
    }
    $('q-pause').click();
    while (game.state.busy) await nap(100);
  }, key);
  await until('chestBreath'); await take('5-practice');
  await page.evaluate(() => document.getElementById('q-pause').click());
  await until('arrive'); await take('6-dream');
  await page.context().close();
  console.log(lang, size);
}

server.listen(0, async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const lang of LANGS) await Promise.all(pick(Object.keys(SIZES)).map((size) => shoot(browser, lang, size)));
  await browser.close(); server.close();
});
