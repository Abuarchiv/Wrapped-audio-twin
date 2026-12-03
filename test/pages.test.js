// Die Einstiegsseiten: Englisch als Standard, Deutsch unter /de/, mit dem, was Suchmaschinen brauchen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { buildPages, publicOrigin } from '../tools/build-pages.js';
import { createApp } from '../server.js';

const file = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

test('Die Seiten im Projekt sind der aktuelle Bau ohne öffentliche Adresse', () => {
  const built = buildPages('');
  assert.deepEqual(Object.keys(built).sort(), ['de/index.html', 'index.html', 'robots.txt']);
  for (const [f, text] of Object.entries(built)) assert.equal(file(f), text, `${f} ist veraltet: npm run build (ohne PUBLIC_URL)`);
});

test('Englisch ist Standard, Deutsch liegt unter /de/, jede Seite in ihrer Sprache', () => {
  const { 'index.html': en, 'de/index.html': de } = buildPages('');
  assert.match(en, /<html lang="en">/); assert.match(de, /<html lang="de">/);
  assert.match(en, /<title>Find your Spotify Wrapped Audio Twin/); assert.match(de, /<title>Finde deinen Spotify Wrapped Audio Twin/);
  for (const page of [en, de]) {
    assert.equal(page.match(/<h1[ >]/g).length, 1, 'genau eine Hauptüberschrift');
    assert.ok(!/\{\{/.test(page), 'kein offener Platzhalter');
    assert.ok(!/(src|href)="(?!\/|#|https:)/.test(page), 'alle Pfade beginnen an der Wurzel, sonst bricht /de/');
    const desc = /name="description" content="([^"]+)"/.exec(page)[1];
    assert.ok(desc.length >= 120 && desc.length <= 165, `Beschreibung hat ${desc.length} Zeichen`);
    JSON.parse(/<script type="application\/ld\+json">(.+?)<\/script>/.exec(page)[1]);
  }
  assert.ok(!/rel="canonical"|rel="alternate"/.test(en), 'ohne öffentliche Adresse keine absoluten Verweise');
});

test('Mit öffentlicher Adresse: Canonical, gegenseitige hreflang-Verweise, Sitemap', () => {
  const o = 'https://twin.example', built = buildPages(`${o}/`);
  const set = `<link rel="alternate" hreflang="en" href="${o}/">\n  <link rel="alternate" hreflang="de" href="${o}/de/">\n  <link rel="alternate" hreflang="x-default" href="${o}/">`;
  assert.ok(built['index.html'].includes(`<link rel="canonical" href="${o}/">`));
  assert.ok(built['de/index.html'].includes(`<link rel="canonical" href="${o}/de/">`));
  for (const f of ['index.html', 'de/index.html']) { assert.ok(built[f].includes(set), `${f}: beide Sprachen und x-default`); assert.ok(built[f].includes(`content="${o}/og.jpg"`)); }
  assert.match(built['robots.txt'], /Sitemap: https:\/\/twin\.example\/sitemap\.xml/);
  for (const loc of [`${o}/`, `${o}/de/`]) assert.ok(built['sitemap.xml'].includes(`<loc>${loc}</loc>`));
  assert.equal(built['sitemap.xml'].match(/hreflang="de"/g).length, 2);
});

test('Die öffentliche Adresse kommt nur aus PUBLIC_URL oder einem Produktionsbau', () => {
  assert.equal(publicOrigin({}), '');
  assert.equal(publicOrigin({ PUBLIC_URL: 'https://a.example' }), 'https://a.example');
  assert.equal(publicOrigin({ VERCEL_ENV: 'preview', VERCEL_PROJECT_PRODUCTION_URL: 'a.example' }), '');
  assert.equal(publicOrigin({ VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: 'a.example' }), 'https://a.example');
  assert.equal(publicOrigin({ NETLIFY: 'true', CONTEXT: 'deploy-preview', URL: 'https://a.example' }), '');
  assert.equal(publicOrigin({ NETLIFY: 'true', CONTEXT: 'production', URL: 'https://a.example' }), 'https://a.example');
});

test('Der lokale Server liefert /, /de/ und /de, robots.txt und das Vorschaubild', async () => {
  const server = await createApp({ dbFile: ':memory:', send: async () => {} });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const get = (p) => new Promise((ok, fail) => http.get({ port: server.address().port, host: '127.0.0.1', path: p }, (res) => { let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => ok([res.statusCode, res.headers['content-type'], b])); }).on('error', fail));
  try {
    assert.match((await get('/'))[2], /<html lang="en">/);
    for (const p of ['/de/', '/de']) { const [status, type, body] = await get(p); assert.equal(status, 200); assert.match(type, /text\/html/); assert.match(body, /<html lang="de">/); }
    assert.match((await get('/robots.txt'))[2], /Disallow: \/api\//);
    const [status, type] = await get('/og.jpg'); assert.equal(status, 200); assert.equal(type, 'image/jpeg');
    assert.equal((await get('/gibt-es-nicht'))[0], 404);
    assert.equal((await get('/..%2Fpackage.json'))[0], 403);
  } finally { await new Promise((r) => server.close(r)); }
});

test('Netlify: dieselben Sicherheits-Header wie lokal, und die Funktion spricht die API', async () => {
  const { HEADERS } = await import('../lib/app.js');
  const toml = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  // Netlifys CSP ist die lokale plus genau zwei Hashes für die Plakette des Gratis-Tarifs, sonst nichts.
  const plain = toml.replace(/ 'sha256-[A-Za-z0-9+/=]+'/g, '');
  assert.equal(toml.match(/'sha256-/g).length, 2);
  assert.ok(!/unsafe-inline/.test(toml));
  for (const [k, v] of Object.entries(HEADERS)) assert.ok(plain.toLowerCase().includes(`${k} = "${v}"`.toLowerCase()), `netlify.toml: ${k}`);
  assert.ok(!/x-robots-tag/i.test(toml), 'die Live-Seite darf nicht auf noindex stehen');

  const { asNetlifyHandler } = await import('../netlify/functions/api.mjs');
  const { createApi } = await import('../lib/app.js');
  const { openStore, sqliteDriver } = await import('../lib/store.js');
  const store = await openStore(await sqliteDriver(':memory:'));
  try {
    const handler = asNetlifyHandler(async () => createApi({ store, send: async () => {}, publicUrl: 'https://twin.example' }));
    const res = await handler(new Request('https://twin.example/api/pulse'), { ip: '192.0.2.1' });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).entries, 0);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    const made = await handler(new Request('https://twin.example/api/entries', { method: 'POST', body: JSON.stringify({ contact: '@a', consent: { adult: true, store: true }, self: { country: 'DE', age: 30 }, claim: { country: 'ES', age: 31 } }) }), { ip: '192.0.2.1' });
    assert.equal(made.status, 201);
    assert.ok((await made.json()).token);
    assert.equal((await handler(new Request('https://twin.example/api/entries', { method: 'POST', body: 'x'.repeat(40_000) }), {})).status, 413);
    assert.equal((await asNetlifyHandler(async () => { throw new Error('keine Datenbank'); })(new Request('https://twin.example/api/pulse'), {})).status, 503);
  } finally { await store.close(); }
});

test('Kein Sprach-Knopf in der Kopfzeile; die andere Sprache ist ein Link in der Fußzeile', () => {
  const built = buildPages();
  for (const [file, href, name] of [['index.html', '/de/', 'Deutsch'], ['de/index.html', '/', 'English']]) {
    const html = built[file], head = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    assert.ok(!/id="lang"|<button/.test(head), `${file}: Kopfzeile ohne Sprach-Knopf`);
    assert.ok(html.slice(html.indexOf('<footer')).includes(`<a href="${href}" id="lang"`), `${file}: Link nach ${href}`);
    assert.ok(html.includes(`>${name}</a></footer>`));
  }
});

test('Ohne Versandweg meldet die API mail: false, damit die Oberfläche kein E-Mail-Feld anbietet', async () => {
  const { createApi } = await import('../lib/app.js');
  const { mailer } = await import('../lib/mail.js');
  const { openStore, sqliteDriver } = await import('../lib/store.js');
  const { asNetlifyHandler } = await import('../netlify/functions/api.mjs');
  const store = await openStore(await sqliteDriver(':memory:'));
  try {
    const pulse = async (send) => (await (await asNetlifyHandler(async () => createApi({ store, send, publicUrl: 'https://twin.example' }))(new Request('https://twin.example/api/pulse'), {})).json()).mail;
    assert.equal(await pulse(mailer({ key: '', from: '' })), false);
    assert.equal(await pulse(mailer({ key: 'k', from: 'a@b.example' })), true);
    assert.equal(await pulse(mailer({ key: '', from: '', outbox: '/tmp/x.log' })), true);
  } finally { await store.close(); }
  assert.match(readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), /pulseData\.mail === false \? '' : inputF\('email'/);
});
