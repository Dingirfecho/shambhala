// Checks that every language has exactly the same keys as English. Run: node scripts/check-i18n.mjs
const langs = ['es', 'pt', 'fr', 'el', 'hi'];
const read = async (l) => (await import(`../apps/web/js/i18n/${l}.js`)).default;
// A being has one name or three (feminine, masculine, non-binary), depending on the language.
const name = /^\.beings\.\w+\.0$/;
const paths = (o, p = '') => (o && typeof o === 'object' && !name.test(p) ? Object.entries(o).flatMap(([k, v]) => paths(v, `${p}.${k}`)) : [p]);
const ref = new Set(paths(await read('en')));
let bad = 0;
for (const l of langs) {
  const mine = new Set(paths(await read(l)));
  // Kings' names may be written in the language's own script.
  const missing = [...ref].filter((k) => !mine.has(k)), extra = [...mine].filter((k) => !ref.has(k) && !k.startsWith('.kings.names'));
  if (missing.length || extra.length) { bad++; console.log(l, { missing, extra }); }
}
console.log(bad ? 'Languages differ.' : `OK: ${ref.size} texts in ${langs.length + 1} languages.`);
process.exit(bad ? 1 : 0);
