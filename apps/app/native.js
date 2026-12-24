// What only the phone can do. The game looks for self.NATIVE and works without it on the web.
if (capacitorExports.Capacitor.isNativePlatform()) {
  const plugin = capacitorExports.registerPlugin;
  const App = plugin('App'), Prefs = plugin('Preferences'), Awake = plugin('KeepAwake');

  // The system can clear a web view's storage, so the character and the dreams have a second copy in the app's own settings.
  let ready = false;
  const early = [], started = (async () => {
    const { keys } = await Prefs.keys(), mine = keys.filter((k) => k.startsWith('shambhala.'));
    if (mine.length && !localStorage.getItem('shambhala.met') && mine.includes('shambhala.met')) {
      const saved = await Promise.all(mine.map(async (key) => [key, (await Prefs.get({ key })).value]));
      for (const [key, value] of saved) localStorage.setItem(key, value);
      Storage.prototype.setItem = () => {}; // the page that is about to go must not write over them
      location.reload();
      return new Promise(() => {}); // nothing is written while the page reloads
    }
    for (const [key, value] of early) await Prefs.set({ key, value });
  })().catch(() => {}).then(() => { ready = true; });

  self.NATIVE = {
    keep(key, value) { if (ready) Prefs.set({ key, value: String(value) }).catch(() => {}); else early.push([key, String(value)]); },
    awake(on) { (on ? Awake.keepAwake() : Awake.allowSleep()).catch(() => {}); },
  };

  // Android's web view cannot speak, so the phone's own voice reads the practice.
  if (capacitorExports.Capacitor.getPlatform() === 'android') {
    const Voice = plugin('TextToSpeech');
    NATIVE.voices = new Set();
    Voice.getSupportedLanguages().then(({ languages }) => { for (const l of languages) NATIVE.voices.add(l.toLowerCase().split(/[-_]/)[0]); }).catch(() => {});
    NATIVE.speak = (text, lang) => Voice.speak({ text, lang: { en: 'en-US', es: 'es-ES', pt: 'pt-BR', fr: 'fr-FR', el: 'el-GR', hi: 'hi-IN' }[lang], rate: 0.82, pitch: 0.9, volume: 0.9 });
    NATIVE.hush = () => { Voice.stop().catch(() => {}); };
  }

  App.addListener('backButton', () => { if (!self.goBack?.()) App.minimizeApp(); });
  // The music rests while the person is in another app.
  App.addListener('appStateChange', ({ isActive }) => dispatchEvent(new CustomEvent('away', { detail: !isActive })));
}
