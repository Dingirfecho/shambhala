// Envía a las tiendas una versión que ya está probada: el build de TestFlight a revisión de Apple y la versión de la prueba interna a producción en Google Play.
// Lo usa .github/workflows/enviar-revision.yml:  node scripts/enviar-revision.mjs <apple|google> <ver|enviar> <versión> <build>
// Con "ver" solo muestra el estado. Nunca escribe claves ni datos de contacto en el registro.
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [store, mode, version, build] = process.argv.slice(2);
if (!['apple', 'google'].includes(store) || !['ver', 'enviar'].includes(mode) || !version || !/^\d+$/.test(build || '')) throw new Error('Uso: enviar-revision.mjs <apple|google> <ver|enviar> <versión> <build>');
const send = mode === 'enviar';
const news = readFileSync(new URL(`../store/NOVEDADES-${version}.md`, import.meta.url), 'utf8');
const NEWS = Object.fromEntries([...news.matchAll(/^- \*\*(\w\w)\*\*: (.+)$/gm)].map((m) => [m[1], m[2]]));
const REVIEW = news.split(/^## .*Apple.*$/m)[1].trim();

const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const jwt = (head, body, key, options) => { const text = `${b64(head)}.${b64(body)}`; return `${text}.${sign('sha256', Buffer.from(text), { key, ...options }).toString('base64url')}`; };
const now = Math.floor(Date.now() / 1000);
function client(base, token) {
  return async (method, path, body) => {
    const r = await fetch(path.startsWith('http') ? path : base + path, { method, headers: { authorization: `Bearer ${token}`, ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
    const text = await r.text(), json = text ? JSON.parse(text) : {};
    if (!r.ok) throw new Error(`${method} ${path.split('?')[0]}: ${r.status} ${JSON.stringify(json.errors?.map((e) => [e.code, e.title, e.detail, e.meta?.associatedErrors]) ?? json.error?.message)}`);
    return json;
  };
}

async function apple() {
  const { P8, KEY_ID, ISSUER_ID } = process.env, app = '6851880045';
  const pem = P8.includes('BEGIN PRIVATE KEY') ? P8 : Buffer.from(P8, 'base64').toString();
  const api = client('https://api.appstoreconnect.apple.com', jwt({ alg: 'ES256', kid: KEY_ID, typ: 'JWT' }, { iss: ISSUER_ID, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' }, createPrivateKey(pem), { dsaEncoding: 'ieee-p1363' }));
  const versions = async () => (await api('GET', `/v1/apps/${app}/appStoreVersions?filter[platform]=IOS&limit=10`)).data;
  const list = await versions();
  for (const v of list) console.log('versión', v.attributes.versionString, v.attributes.appVersionState, v.attributes.releaseType);
  const [b] = (await api('GET', `/v1/builds?filter[app]=${app}&filter[version]=${build}&include=preReleaseVersion`)).data;
  if (!b) throw new Error(`No existe el build ${build}`);
  console.log('build', build, b.attributes.processingState, 'cifrado no exento:', b.attributes.usesNonExemptEncryption);
  for (const s of (await api('GET', `/v1/reviewSubmissions?filter[app]=${app}&filter[platform]=IOS&limit=5`)).data) console.log('envío', s.attributes.state, s.attributes.submittedDate);
  if (!send) return;

  let v = list.find((x) => x.attributes.versionString === version);
  if (v && !['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED'].includes(v.attributes.appVersionState)) throw new Error(`La ${version} ya está en ${v.attributes.appVersionState}`);
  const old = list.find((x) => x.attributes.versionString !== version);
  v ||= (await api('POST', '/v1/appStoreVersions', { data: { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: version, copyright: old.attributes.copyright, releaseType: 'AFTER_APPROVAL' }, relationships: { app: { data: { type: 'apps', id: app } } } } })).data;
  await api('PATCH', `/v1/appStoreVersions/${v.id}`, { data: { type: 'appStoreVersions', id: v.id, attributes: { releaseType: 'AFTER_APPROVAL' }, relationships: { build: { data: { type: 'builds', id: b.id } } } } });
  const texts = (await api('GET', `/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations?limit=50`)).data;
  for (const l of texts) {
    const whatsNew = NEWS[l.attributes.locale.slice(0, 2)];
    if (!whatsNew) throw new Error(`Sin novedades para ${l.attributes.locale}`);
    await api('PATCH', `/v1/appStoreVersionLocalizations/${l.id}`, { data: { type: 'appStoreVersionLocalizations', id: l.id, attributes: { whatsNew } } });
    const sets = (await api('GET', `/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets`)).data;
    console.log('ficha', l.attributes.locale, 'descripción', (l.attributes.description || '').length, 'grupos de capturas', sets.length);
    if (!l.attributes.description || !sets.length) throw new Error(`La ficha ${l.attributes.locale} no heredó la descripción o las capturas`);
  }
  // Contact and notes come from the version already approved; the new notes go first.
  const detail = async (id) => (await api('GET', `/v1/appStoreVersions/${id}/appStoreReviewDetail`)).data;
  const mine = await detail(v.id).catch(() => null), before = (await detail(old.id))?.attributes;
  const notes = (mine?.attributes.notes || '').includes(REVIEW) ? mine.attributes.notes : `${REVIEW}\n\n${mine?.attributes.notes || before.notes || ''}`.trim().slice(0, 4000);
  if (mine) await api('PATCH', `/v1/appStoreReviewDetails/${mine.id}`, { data: { type: 'appStoreReviewDetails', id: mine.id, attributes: { notes } } });
  else {
    const { contactFirstName, contactLastName, contactPhone, contactEmail, demoAccountRequired } = before;
    await api('POST', '/v1/appStoreReviewDetails', { data: { type: 'appStoreReviewDetails', attributes: { contactFirstName, contactLastName, contactPhone, contactEmail, demoAccountRequired, notes }, relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: v.id } } } } });
  }
  console.log('notas de revisión', notes.length, 'caracteres');
  const open = (await api('GET', `/v1/reviewSubmissions?filter[app]=${app}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW`)).data[0];
  const sub = open || (await api('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: { data: { type: 'apps', id: app } } } } })).data;
  const items = (await api('GET', `/v1/reviewSubmissions/${sub.id}/items`)).data;
  if (!items.length) await api('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: { data: { type: 'reviewSubmissions', id: sub.id } }, appStoreVersion: { data: { type: 'appStoreVersions', id: v.id } } } } });
  const done = await api('PATCH', `/v1/reviewSubmissions/${sub.id}`, { data: { type: 'reviewSubmissions', id: sub.id, attributes: { submitted: true } } });
  console.log('ENVIADA:', done.data.attributes.state);
  for (const x of await versions()) console.log('versión', x.attributes.versionString, x.attributes.appVersionState, x.attributes.releaseType);
}

async function google() {
  const raw = process.env.PLAY, key = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)), app = 'com.vajrakula.shambhala';
  const assertion = jwt({ alg: 'RS256', typ: 'JWT' }, { iss: key.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 900 }, createPrivateKey(key.private_key));
  const { access_token: token } = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) })).json();
  if (!token) throw new Error('Google no aceptó la clave');
  const api = client(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${app}`, token);
  const show = async (edit) => { const all = (await api('GET', `/edits/${edit}/tracks`)).tracks; for (const t of all) for (const r of t.releases || []) console.log(t.track, r.name, r.versionCodes?.join(), r.status); return all; };
  const { id } = await api('POST', '/edits', {});
  const tracks = await show(id);
  const { listings } = await api('GET', `/edits/${id}/listings`);
  console.log('fichas', listings.map((l) => l.language).join());
  if (!send) return api('DELETE', `/edits/${id}`);
  if (!tracks.find((t) => t.track === 'internal')?.releases?.some((r) => r.versionCodes?.includes(build))) throw new Error(`El ${build} no está en la prueba interna`);
  const releaseNotes = listings.map((l) => ({ language: l.language, text: NEWS[l.language.slice(0, 2)] })).filter((n) => n.text);
  await api('PUT', `/edits/${id}/tracks/production`, { track: 'production', releases: [{ name: version, versionCodes: [build], status: 'completed', releaseNotes }] });
  await api('POST', `/edits/${id}:commit`);
  console.log('ENVIADA a producción con novedades en', releaseNotes.map((n) => n.language).join());
  const check = await api('POST', '/edits', {});
  await show(check.id);
  await api('DELETE', `/edits/${check.id}`);
}

await (store === 'apple' ? apple() : google());
