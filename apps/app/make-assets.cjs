// Draws the icons and launch screens of both apps, and the Google Play banner, with the game's own art.
// Needs Playwright:  npx -p playwright node make-assets.cjs   (only when the drawing changes)
const { chromium } = require('playwright');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { dirname, extname, join } = require('node:path');

const root = join(__dirname, '..'), res = join(root, 'android/app/src/main/res'), xc = join(root, 'ios/App/App/Assets.xcassets');
const store = join(root, '../store'), only = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((q, r) => { try { r.writeHead(200, { 'content-type': TYPES[extname(q.url)] || 'text/html' }); r.end(q.url === '/' ? '<body>' : readFileSync(join(root, 'web', q.url.split('?')[0]))); } catch { r.end(); } });

// Runs in the page: Kalapa on its lotus, by day, and Green Tara with a traveller for the banner.
async function setup() {
  const T = await import('/vendor/three.min.js'), { World } = await import('/js/world.js'), { kingdom, pass } = await import('/js/maps.js');
  const { person, animate, TARA, DEFAULT } = await import('/js/people.js');
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  const light = (scene, r) => {
    const sun = new T.DirectionalLight('#fff0cf', 2.7), sky = new T.HemisphereLight('#c9d8ff', '#a07f78', 1.75), c = sun.shadow.camera;
    sun.position.set(-r * 0.75, r * 1.25, r * 0.42); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = 0.04; sun.shadow.bias = -0.0006;
    Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 4 }); c.updateProjectionMatrix();
    scene.add(sun, sun.target, sky);
  };
  const shoot = (scene, w, h, at, span, pitch, world, yaw = Math.PI / 4) => {
    const k = Math.min(2, 4096 / Math.max(w, h)), cam = new T.OrthographicCamera(-span * w / h / 2, span * w / h / 2, span / 2, -span / 2, 0.1, 400), to = new T.Vector3(...at);
    cam.position.copy(to).add(new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(150)); cam.lookAt(to);
    world?.uCam.value.set(Math.sin(yaw), Math.cos(yaw));
    renderer.setPixelRatio(1); renderer.setSize(Math.round(w * k), Math.round(h * k), false); renderer.render(scene, cam);
    return renderer.domElement;
  };

  // The palace on an open lotus.
  const lotus = new T.Scene(), w = new World();
  light(lotus, 9);
  const tone = ['#f7c3d6', '#ec9dbd', '#dd7fa8'];
  [[8, 2.7, 0.35, 1.9, 0], [8, 3.1, 0.75, 2.1, 0.5], [8, 3.0, 1.05, 2.1, 0]].forEach(([n, r, lean, len, off], ring) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + off) / n) * Math.PI * 2, g = new T.SphereGeometry(1, 28, 20), p = g.attributes.position;
      for (let j = 0; j < p.count; j++) { const y = p.getY(j), s = 1 - 0.35 * Math.max(0, y); p.setX(j, p.getX(j) * s); p.setZ(j, p.getZ(j) + 0.55 * y * y); }
      g.computeVertexNormals();
      const m = new T.Mesh(g, new T.MeshLambertMaterial({ color: tone[ring] }));
      m.scale.set(1.2, len, 0.22); m.castShadow = m.receiveShadow = true;
      const petal = new T.Group(); petal.add(m); m.position.y = len * 0.7; petal.rotation.set(lean, 0, 0);
      const turn = new T.Group(); turn.add(petal); petal.position.z = r * 0.62; turn.rotation.y = a; turn.position.y = -ring * 0.12 - 0.55; lotus.add(turn);
    }
  });
  const seat = new T.Mesh(new T.CylinderGeometry(2.5, 1.7, 0.9, 40), new T.MeshLambertMaterial({ color: '#f2cd63' })); seat.position.y = 0; seat.receiveShadow = true; lotus.add(seat);
  let h = 0.45;
  [[3.1, 0.32, 'terrace'], [2.5, 0.95, 'facadeWhite'], [1.95, 0.9, 'facadeRed'], [1.4, 0.85, 'facadeGold']].forEach(([s, t, tex], i) => {
    w.box(0, h, 0, s, t, s, tex, 'pearl');
    if (i) w.frustum(0, h + t - 0.06, 0, s + 0.42, s + 0.42, s * 0.8, s * 0.8, 0.24, 'roofGold');
    h += t;
  });
  w.roof(0, h, 0, 1.35, 1.35, 'roofGold', 1.05, 0.25);
  w.lathe(0, h + 1.05, 0, [[0.16, 0], [0.2, 0.12], [0.08, 0.24], [0.12, 0.34], [0.03, 0.5], [0, 0.95]], 'gold', 8);
  w.finish(); lotus.add(w.group);

  const sky = (x, W, H) => {
    const f = x.createLinearGradient(0, 0, 0, H); ['#1a2358', '#2f4b8f', '#6a8cc4', '#b9c8e2', '#f0d9c8'].forEach((c, i) => f.addColorStop(i / 4, c)); x.fillStyle = f; x.fillRect(0, 0, W, H);
    // the snow mountains, on a 108 grid
    const u = W / 108, peak = (pts, col) => { x.fillStyle = col; x.beginPath(); pts.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a * u, b * u)); x.fill(); };
    const g = x.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, W * 0.42); g.addColorStop(0, '#fff3c9cc'); g.addColorStop(1, '#fff3c900'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    peak([[-4, 90], [17, 26], [32, 50], [42, 40], [62, 90]], '#dfe6f4'); peak([[17, 26], [32, 50], [42, 40], [62, 90], [30, 90]], '#a9b7d8');
    peak([[50, 90], [66, 42], [77, 52], [91, 22], [114, 90]], '#dfe6f4'); peak([[91, 22], [114, 90], [84, 90]], '#a9b7d8'); peak([[66, 42], [77, 52], [72, 90], [62, 90]], '#b7c3df');
    x.fillStyle = '#8fa5cf'; x.fillRect(0, 88 * u, W, H);
  };
  self.make = (kind, W, H) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    const flower = (size, cx = W / 2, cy = H / 2) => { const px = Math.min(2048, Math.max(256, Math.round(size))); x.drawImage(shoot(lotus, px, px, [0, 2.15, 0], 10.7, 0.48), cx - size / 2, cy - size / 2, size, size); };
    if (kind === 'bg') sky(x, W, H);
    if (kind === 'fg') flower(W * 0.74, W / 2, H * 0.5);
    if (kind === 'icon' || kind === 'round') { if (kind === 'round') { x.beginPath(); x.arc(W / 2, H / 2, W / 2, 0, 7); x.clip(); } sky(x, W, H); flower(W * 1.06, W / 2, H * 0.5); }
    if (kind === 'splash') { x.fillStyle = '#161a42'; x.fillRect(0, 0, W, H); flower(Math.min(W, H) * 0.42); }
    if (kind === 'banner') {
      const m = self.valley ||= (() => {
        const s = new T.Scene(), p = pass(); light(s, 26); s.add(p.world.group);
        const put = (cfg, a, b, turn, k, pose) => { const f = person({ ...DEFAULT, ...cfg }); animate(f, pose, 1); f.scale.multiplyScalar(k); f.position.set(a, p.world.heightAt(a, b), b); f.rotation.y = turn; s.add(f); };
        put(TARA, p.crest[0], p.crest[1] - 0.5, 0.35, 1.35, 'idle'); put({ color: 6, hair: 'braids', back: 'pack', trim: 3 }, p.crest[0] - 0.2, p.crest[1] + 1.5, Math.PI * 1.0, 1.2, 'walk');
        return { s, p };
      })();
      x.fillStyle = '#3a5b9c'; x.fillRect(0, 0, W, H);
      x.drawImage(shoot(m.s, W, H, [m.p.crest[0] + 0.3, 3.3, m.p.crest[1] + 0.2], 6.6, 0.6, m.p.world), 0, 0, W, H);
    }
    return c.toDataURL('image/png').split(',')[1];
  };
}

server.listen(0, async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e));
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.evaluate(`(${setup})()`);
  // The stores refuse transparency in the icon and the banner. A screenshot has no alpha channel, a canvas always does.
  const flat = async (data, width, height) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(async (src) => { const i = new Image(); i.src = src; i.style = 'position:fixed;inset:0'; await i.decode(); document.body.replaceChildren(i); }, 'data:image/png;base64,' + data);
    return page.screenshot();
  };
  const save = async (file, kind, w, h = w) => {
    if (only && !file.includes(only)) return;
    const data = await page.evaluate(([k, a, b]) => make(k, a, b), [kind, w, h]);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, kind === 'icon' || kind === 'banner' ? await flat(data, w, h) : Buffer.from(data, 'base64'));
  };

  await save(join(store, 'play-icon-512.png'), 'icon', 512);
  await save(join(store, 'play-banner-1024x500.png'), 'banner', 1024, 500);
  await save(join(xc, 'AppIcon.appiconset/AppIcon-512@2x.png'), 'icon', 1024);
  for (const s of [1, 2, 3]) for (const d of ['', '-dark']) await save(join(xc, `Splash.imageset/Default@${s}x~universal~anyany${d}.png`), 'splash', 2732);
  for (const [d, k] of Object.entries({ ldpi: .75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    const dir = join(res, 'mipmap-' + d);
    await save(join(dir, 'ic_launcher.png'), 'icon', 48 * k); await save(join(dir, 'ic_launcher_round.png'), 'round', 48 * k);
    await save(join(dir, 'ic_launcher_background.png'), 'bg', 108 * k); await save(join(dir, 'ic_launcher_foreground.png'), 'fg', 108 * k);
  }
  const sizes = { ldpi: [240, 320], mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
  await save(join(res, 'drawable/splash.png'), 'splash', 320, 480);
  for (const [d, [a, b]] of Object.entries(sizes)) { await save(join(res, `drawable-port-${d}/splash.png`), 'splash', a, b); await save(join(res, `drawable-land-${d}/splash.png`), 'splash', b, a); }
  await browser.close(); server.close();
});
