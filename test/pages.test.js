// Die Einstiegsseiten: Englisch als Standard, jede weitere Sprache unter ihrer Adresse (/de/, /es/ …), mit dem, was Suchmaschinen brauchen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import vm from 'node:vm';
import { buildPages, publicOrigin, PATHS, CITY_KEYS, cityShards, searchPaths } from '../tools/build-pages.js';
import { GUIDE, GUIDE_SLUG } from '../tools/guide.js';
import { MISSING, MISSING_SLUG, NEWSROOM } from '../tools/missing-guide.js';
import { MATCH_SLUG } from '../tools/match-guide.js';
import { runMatchDemo } from '../tools/match-demo.js';
import { mailText, MAIL_LANGS } from '../lib/mail.js';
import { normalizeEntry } from '../lib/entry.js';
import { createApp } from '../server.js';

const file = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

test('Die Seiten im Projekt sind der aktuelle Bau ohne öffentliche Adresse', () => {
  const built = buildPages('');
  const pages = searchPaths().map(path => `${path.slice(1)}index.html`);
  assert.deepEqual(Object.keys(built).sort(), [...pages, ...CITY_KEYS.map((k) => `cities/${k}.txt`), 'robots.txt'].sort());
  assert.equal(pages.length, 35, 'sieben Seiten in jeweils fünf Sprachen');
  for (const [f, text] of Object.entries(built)) assert.equal(file(f), text, `${f} ist veraltet: npm run build (ohne PUBLIC_URL)`);
});

test('Englisch ist Standard, jede weitere Sprache liegt unter ihrer Adresse, jede Seite in ihrer Sprache', () => {
  const built = buildPages(''), { 'index.html': en, 'de/index.html': de } = built;
  assert.match(en, /<html lang="en">/); assert.match(de, /<html lang="de">/);
  assert.match(en, /<title>Spotify Wrapped Audio Twin Finder/); assert.match(de, /<title>Spotify Audio Twin finden/);
  assert.match(built['es/index.html'], /<title>Encuentra a tu Audio Twin/); assert.match(built['pt/index.html'], /<title>Encontre seu Audio Twin/); assert.match(built['fr/index.html'], /<title>Trouve ton Audio Twin/);
  const titles = new Set();
  for (const [lang, p] of Object.entries(PATHS)) {
    const page = built[`${p.slice(1)}index.html`];
    assert.ok(page.includes(`<html lang="${lang}">`), `${lang}: Sprache am Dokument`);
    titles.add(/<title>([^<]+)/.exec(page)[1]);
    assert.equal(page.match(/<h1[ >]/g).length, 1, 'genau eine Hauptüberschrift');
    assert.ok(!/\{\{/.test(page), 'kein offener Platzhalter');
    assert.ok(!/(src|href)="(?!\/|#|https:)/.test(page), 'alle Pfade beginnen an der Wurzel, sonst bricht /de/');
    const desc = /name="description" content="([^"]+)"/.exec(page)[1];
    assert.ok(desc.length >= 120 && desc.length <= 165, `Beschreibung hat ${desc.length} Zeichen`);
    JSON.parse(/<script type="application\/ld\+json">(.+?)<\/script>/.exec(page)[1]);
  }
  assert.equal(titles.size, Object.keys(PATHS).length, 'jede Sprache hat ihren eigenen Titel');
  assert.ok(!/rel="canonical"|rel="alternate"/.test(en), 'ohne öffentliche Adresse keine absoluten Verweise');
});

test('Mit öffentlicher Adresse: Canonical, gegenseitige hreflang-Verweise, Sitemap', () => {
  const o = 'https://twin.example', built = buildPages(`${o}/`);
  const langs = Object.keys(PATHS), files = langs.map((l) => `${PATHS[l].slice(1)}index.html`);
  const set = [...langs.map((l) => `<link rel="alternate" hreflang="${l}" href="${o}${PATHS[l]}">`), `<link rel="alternate" hreflang="x-default" href="${o}/">`].join('\n  ');
  assert.ok(built['index.html'].includes(`<link rel="canonical" href="${o}/">`));
  assert.ok(built['de/index.html'].includes(`<link rel="canonical" href="${o}/de/">`));
  for (const [i, f] of files.entries()) {
    assert.ok(built[f].includes(set), `${f}: alle Sprachen und x-default`);
    assert.ok(built[f].includes(`<link rel="canonical" href="${o}${PATHS[langs[i]]}">`), `${f}: verweist auf sich selbst`);
    assert.ok(built[f].includes(`content="${o}/og.jpg"`));
  }
  assert.match(built['robots.txt'], /Sitemap: https:\/\/twin\.example\/sitemap\.xml/);
  for (const l of langs) {
    assert.ok(built['sitemap.xml'].includes(`<loc>${o}${PATHS[l]}</loc>`));
    assert.ok(built['sitemap.xml'].includes(`<loc>${o}${PATHS[l]}${GUIDE_SLUG}</loc>`));
    assert.equal(built['sitemap.xml'].match(new RegExp(`hreflang="${l}"`, 'g')).length, searchPaths().length, `${l}: steht bei jeder Adresse`);
  }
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
    for (const [l, home] of Object.entries(PATHS)) for (const p of [GUIDE_SLUG, MISSING_SLUG, MATCH_SLUG].flatMap((slug) => [home + slug, home + slug.slice(0, -1)])) { const [status, , body] = await get(p); assert.equal(status, 200, p); assert.ok(body.includes(`<html lang="${l}">`) && /class="legal-page guide(?: match-demo)?"/.test(body), p); }
    for (const l of Object.keys(PATHS).slice(1)) for (const p of [`/${l}/`, `/${l}`]) { const [status, type, body] = await get(p); assert.equal(status, 200); assert.match(type, /text\/html/); assert.ok(body.includes(`<html lang="${l}">`), p); }
    assert.match((await get('/robots.txt'))[2], /Disallow: \/api\//);
    const [status, type] = await get('/og.jpg'); assert.equal(status, 200); assert.equal(type, 'image/jpeg');
    assert.equal((await get('/gibt-es-nicht'))[0], 404);
    assert.equal((await get('/..%2Fpackage.json'))[0], 403);
  } finally { await new Promise((r) => server.close(r)); }
});

test('Netlify: dieselben Sicherheits-Header wie lokal, und die Funktion spricht die API', async () => {
  const { HEADERS } = await import('../lib/app.js');
  const toml = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  assert.ok(!/sha256-|unsafe-inline/.test(toml), 'keine Ausnahmen in der CSP, auch nicht für die Plakette des Hosters');
  for (const [k, v] of Object.entries(HEADERS)) assert.ok(toml.toLowerCase().includes(`${k} = "${v}"`.toLowerCase()), `netlify.toml: ${k}`);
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

test('Kein Sprach-Knopf in der Kopfzeile; die Sprachauswahl steht in der Fußzeile', () => {
  const built = buildPages();
  for (const [lang, p] of Object.entries(PATHS)) {
    const file = `${p.slice(1)}index.html`, html = built[file], head = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    assert.ok(!/id="lang"|<button|<select/.test(head), `${file}: Kopfzeile ohne Sprach-Knopf`);
    const foot = html.slice(html.indexOf('<footer'));
    assert.match(foot, /<select id="lang" aria-label="[^"]+">/, `${file}: Auswahl mit Beschriftung`);
    assert.ok(foot.includes(`<a href="${p}${GUIDE_SLUG}" id="guide"`), `${file}: Link zum Ratgeber in der eigenen Sprache`);
    assert.equal(foot.match(/<option /g).length, Object.keys(PATHS).length, `${file}: jede Sprache wählbar`);
    assert.deepEqual(foot.match(/<option value="(\w+)"[^>]* selected>/).slice(1), [lang], `${file}: eigene Sprache vorgewählt`);
  }
});

test('Städteliste nach Anfangsbuchstaben: jede Stadt steht unter jedem Buchstaben, mit dem einer ihrer Namen gefunden wird', () => {
  const ctx = vm.createContext({});
  vm.runInContext(`${readFileSync(new URL('../public/places.js', import.meta.url), 'utf8')};this.cityShard = cityShard`, ctx);
  const shards = cityShards(), sets = Object.fromEntries(Object.entries(shards).map(([f, txt]) => [f, new Set(txt.split('\n'))]));
  const all = readFileSync(new URL('../public/cities.txt', import.meta.url), 'utf8').split('\n').filter(Boolean);
  for (const line of all) for (const name of line.split('|')[0].split(';')) assert.ok(sets[`cities/${ctx.cityShard(name)}.txt`].has(line), `${name} fehlt unter ${ctx.cityShard(name)}`);
  const sizes = Object.values(shards).map((txt) => txt.length);
  assert.ok(Math.max(...sizes) < 130_000, `größter Buchstabe: ${Math.max(...sizes)} Zeichen`);
  assert.ok(sizes.reduce((a, b) => a + b, 0) < 1.05 * all.join('\n').length, 'kaum Dopplung über die Buchstaben');
});

test('Skripte und Stile tragen eine Versionsnummer, und genau diese Dateien dürfen dauerhaft im Browser liegen', () => {
  const page = buildPages()['index.html'], toml = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  const local = [...page.matchAll(/(?:src|href)="\/([\w-]+\.(?:js|css))(\?v=[0-9a-f]{8})?"/g)];
  assert.equal(local.length, 8, 'ein Stil, sieben Skripte');
  for (const [, file, v] of local) {
    assert.ok(v, `${file}: Versionsnummer fehlt`);
    assert.ok(toml.includes(`for = "/${file}"\n  [headers.values]\n    Cache-Control = "public, max-age=31536000, immutable"`), `${file}: netlify.toml erlaubt das dauerhafte Ablegen`);
  }
  assert.equal(toml.match(/immutable/g).length, local.length + 2, 'sonst nur vendor/ und fonts/');
});

test('Ratgeber: je Sprache eine eigene Adresse mit lesbarem Text, Verweisen und Fragen als strukturierte Daten', () => {
  const o = 'https://twin.example', built = buildPages(o), langs = Object.keys(PATHS), titles = new Set();
  assert.deepEqual(Object.keys(GUIDE).sort(), [...langs].sort(), 'Ratgeber und Adressen kennen dieselben Sprachen');
  for (const l of langs) {
    const page = built[`${(PATHS[l] + GUIDE_SLUG).slice(1)}index.html`], g = GUIDE[l];
    assert.ok(page.includes(`<html lang="${l}">`), `${l}: Sprache am Dokument`);
    assert.equal(page.match(/<h1[ >]/g).length, 1, `${l}: genau eine Hauptüberschrift`);
    assert.equal(g.sections.length, GUIDE.en.sections.length, `${l}: gleiche Abschnitte wie Englisch`);
    assert.equal(page.match(/<h2>/g).length, g.sections.length, `${l}: jede Frage ist eine Zwischenüberschrift`);
    assert.ok(!/\{\{|\{home\}|undefined/.test(page), `${l}: kein offener Platzhalter`);
    assert.ok(!/(src|href)="(?!\/|#|https:)/.test(page), `${l}: alle Pfade beginnen an der Wurzel`);
    assert.ok(page.includes(`<link rel="canonical" href="${o}${PATHS[l]}${GUIDE_SLUG}">`), `${l}: verweist auf sich selbst`);
    for (const x of langs) assert.ok(page.includes(`<link rel="alternate" hreflang="${x}" href="${o}${PATHS[x]}${GUIDE_SLUG}">`), `${l}: nennt den Ratgeber auf ${x}`);
    assert.ok(page.includes(`<link rel="alternate" hreflang="x-default" href="${o}/${GUIDE_SLUG}">`));
    assert.equal(page.match(new RegExp(`href="${PATHS[l]}#/eintragen"`, 'g')).length, 2, `${l}: zweimal der Weg zum Eintragen`);
    assert.ok(page.includes(`<a class="mark" href="${PATHS[l]}"`), `${l}: das Zeichen führt zur Startseite`);
    const desc = /name="description" content="([^"]+)"/.exec(page)[1], title = /<title>([^<]+)/.exec(page)[1];
    assert.ok(desc.length >= 120 && desc.length <= 165, `${l}: Beschreibung hat ${desc.length} Zeichen`);
    assert.ok(title.length <= 60, `${l}: Titel hat ${title.length} Zeichen`);
    titles.add(title);
    const ld = JSON.parse(/<script type="application\/ld\+json">(.+?)<\/script>/.exec(page)[1]);
    assert.equal(ld['@type'], 'FAQPage'); assert.equal(ld.mainEntity.length, g.sections.length);
    for (const q of ld.mainEntity) assert.ok(q.name.length > 10 && q.acceptedAnswer.text.length > 60 && !/[<>]/.test(q.acceptedAnswer.text), `${l}: ${q.name}`);
  }
  assert.equal(titles.size, langs.length, 'jede Sprache hat ihren eigenen Titel');
});

test('Jede Sprache ist vollständig: Texte, Rechtstexte, Mails, und der Server nimmt sie an', () => {
  const ctx = vm.createContext({});
  vm.runInContext(`${file('i18n.js')}\n${file('legal.js')};this.T = T; this.LEGAL = LEGAL; this.legalOperator = legalOperator`, ctx);
  const shape = (v) => (Array.isArray(v) ? `Liste ${v.length}` : v && typeof v === 'object' ? Object.keys(v).sort().join() : typeof v);
  const langs = Object.keys(PATHS);
  assert.deepEqual(Object.keys(ctx.T).sort(), [...langs].sort(), 'Texte und Adressen kennen dieselben Sprachen');
  assert.deepEqual([...MAIL_LANGS].sort(), [...langs].sort(), 'Mails kennen dieselben Sprachen');
  for (const l of langs) {
    for (const k of Object.keys(ctx.T.en)) assert.equal(shape(ctx.T[l][k]), shape(ctx.T.en[k]), `${l}.${k}`);
    assert.deepEqual(Object.keys(ctx.T[l]).filter((k) => !(k in ctx.T.en)), [], `${l}: kein Text ohne englisches Gegenstück`);
    for (const page of ['imprint', 'privacy']) {
      const [title, body] = ctx.LEGAL[l][page], html = body(ctx.legalOperator(l));
      assert.ok(title && html.includes('<h2>') && !html.includes('undefined'), `${l}.${page}`);
      assert.equal(html.match(/<h2>/g).length, ctx.LEGAL.en[page][1](ctx.legalOperator('en')).match(/<h2>/g).length, `${l}.${page}: gleiche Abschnitte wie Englisch`);
    }
    for (const kind of ['confirm', 'match', 'yes', 'open']) {
      const m = mailText(l, kind, 'https://twin.example', 'c0de', 'a@example.org');
      assert.ok(m.subject.length > 20 && m.text.includes(`https://twin.example${l === 'en' ? '' : `/${l}`}/#/`) && !m.text.includes('undefined'), `${l}.${kind}`);
    }
  }
  assert.notEqual(mailText('es', 'match', 'u', 'c', 'a').subject, mailText('de', 'match', 'u', 'c', 'a').subject, 'spanische Mail ist nicht die deutsche');
  const card = { contact: '@ana', consent: { adult: true, store: true }, self: { country: 'DE', age: 29 }, claim: { country: 'ES' } };
  for (const l of langs) assert.equal(normalizeEntry({ ...card, lang: l }).lang, l, `${l}: Bescheid kommt in der gewählten Sprache`);
  assert.equal(normalizeEntry({ ...card, lang: 'xx' }).lang, 'de', 'unbekannte Sprache fällt auf Deutsch zurück');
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

test('Audio Twin fehlt: erreichbarer, eigener Ratgeber in jeder Sprache', () => {
  const origin = 'https://twin.example', pages = buildPages(origin);
  const variants = Object.values(PATHS).map((home) => origin + home + MISSING_SLUG);
  const slugs = new Set();
  for (const [lang, home] of Object.entries(PATHS)) {
    const url = origin + home + MISSING_SLUG;
    const mainGuide = pages[home.slice(1) + GUIDE_SLUG + 'index.html'];
    const landing = pages[home.slice(1) + 'index.html'];
    const article = pages[home.slice(1) + MISSING_SLUG + 'index.html'];
    for (const referring of [mainGuide, landing]) assert.ok(referring.includes(`href="${home + MISSING_SLUG}"`));
    assert.ok(article.includes(`href="${home + GUIDE_SLUG}"`));
    assert.ok(article.includes(`href="${home}spotify-wrapped-2026/"`));
    assert.ok(article.includes(`href="${home}audio-twin-card-checklist/"`));
    assert.equal(article.match(/<h2>/g)?.length, 5);
    assert.ok(article.includes(`href="${NEWSROOM}"`) && article.includes('https://support.spotify.com/'));
    assert.ok(article.includes(`<link rel="canonical" href="${url}">`));
    assert.ok(article.includes(`<html lang="${lang}">`));
    assert.ok(article.includes(`<h1 class="title">${MISSING[lang].h1}</h1>`));
    assert.equal(article.match(/<h1[ >]/g).length, 1);
    assert.doesNotMatch(article, /noindex|\{\{|undefined/);
    for (const variant of variants) assert.ok(article.includes(`href="${variant}"`));
    const data = JSON.parse(/<script type="application\/ld\+json">(.+?)<\/script>/.exec(article)[1]);
    assert.equal(data['@type'], 'Article');
    assert.equal(data.inLanguage, lang);
    assert.equal(data.mainEntityOfPage, url);
    assert.ok(!slugs.has(data.headline)); slugs.add(data.headline);
    assert.ok(pages['sitemap.xml'].includes(`<loc>${url}</loc>`));
  }
  assert.equal(pages['sitemap.xml'].match(/<loc>/g).length, searchPaths().length);
});

test('Demo uses actual matching and contact rules with fictional cards only', () => {
  assert.deepEqual(runMatchDemo(), { matching: true, lookalike: false, ambiguous: false, oneYes: false, twoYeses: true });
  const origin = 'https://twin.example', pages = buildPages(origin);
  for (const [lang, home] of Object.entries(PATHS)) {
    const file = (slug) => pages[home.slice(1) + slug + 'index.html'];
    const page = file(MATCH_SLUG);
    for (const from of ['', GUIDE_SLUG, MISSING_SLUG]) assert.ok(file(from).includes(`href="${home + MATCH_SLUG}"`));
    assert.ok(page.includes(`<html lang="${lang}">`));
    assert.ok(page.includes(`<link rel="canonical" href="${origin + home + MATCH_SLUG}">`));
    assert.ok(page.includes(`href="${home}#/eintragen"`));
    assert.ok(page.includes(`href="${home}#/vergleichen"`));
    assert.equal(page.match(/<ol><li>.*?<\/ol>/g)?.length, 1);
    assert.ok(page.includes('href="https://github.com/Abuarchiv"'));
    assert.equal(page.match(/<details class="case">/g).length, 4);
    assert.doesNotMatch(page, /@example-|<form|<input/);
    assert.ok(pages['sitemap.xml'].includes(`<loc>${origin + home + MATCH_SLUG}</loc>`));
  }
});


test('Licence credits are available separately from the visible landing and legal texts', () => {
  const built = buildPages();
  assert.doesNotMatch(built['index.html'], /independent fan project|trademarks of Spotify/);
  assert.doesNotMatch(built['audio-twin/index.html'], /trademarks of Spotify/);
  const c = file('credits/index.html');
  for (const fragment of ['GeoNames', 'creativecommons.org/licenses/by/4.0/', 'Natural Earth', '/fonts/OFL.txt', 'LICENSE-tesseract.js.md']) assert.ok(c.includes(fragment));
  const legal = file('legal.js');
  assert.match(legal, /href="\/credits\/"/);
  assert.doesNotMatch(legal, /<h2>(?:Independence|Sources)<\/h2>/);
  assert.match(legal, /https:\/\/vercel.com\/legal\/dpa/);
  assert.match(legal, /https:\/\/supabase.com\/legal\/dpa/);
});

test('Spezialisierte Ratgeber haben passende Sprachalternativen und interne Links', () => {
  const origin = 'https://twin.example';
  const built = buildPages(origin);
  for (const slug of ['contact-audio-twin/', 'audio-twin-card-checklist/', 'spotify-wrapped-2026/']) {
    for (const lang of Object.keys(PATHS)) {
      const home = PATHS[lang], route = home + slug;
      const page = built[route.slice(1) + 'index.html'];
      assert.ok(searchPaths().includes(route));
      assert.ok(page.includes(`<html lang="${lang}">`));
      assert.ok(page.includes(`<link rel="canonical" href="${origin + route}">`));
      assert.doesNotMatch(page, /<meta name="robots" content="noindex|\{\{/);
      assert.ok(page.includes(`href="${home}#/eintragen"`));
      if (slug === 'contact-audio-twin/') {
        assert.ok(page.includes(`href="${home}#/vergleichen"`), route);
      }
      assert.ok(built[home.slice(1) + 'index.html'].includes(`href="${route}"`));
      assert.ok(built[(home + GUIDE_SLUG).slice(1) + 'index.html'].includes(`href="${route}"`));
      const entry = built['sitemap.xml'].split('  <url>').find(part => part.includes(`<loc>${origin + route}</loc>`));
      for (const [locale, prefix] of [...Object.entries(PATHS), ['x-default', '/']]) {
        const alternate = `hreflang="${locale}" href="${origin + prefix + slug}"`;
        assert.ok(page.includes(alternate));
        assert.ok(entry.includes(alternate));
      }
      const schema = JSON.parse(/<script type="application\/ld\+json">(.+?)<\/script>/.exec(page)[1]);
      assert.equal(schema.inLanguage, lang);
      assert.equal(schema.mainEntityOfPage, origin + route);
    }
  }
  assert.match(built['index.html'], /"@type":"WebSite","name":"Wrapped Audio Twin"/);
  assert.match(built['contact-audio-twin/index.html'], /Not inside Spotify Wrapped/);
  assert.match(built['de/contact-audio-twin/index.html'], /Kann ich meinen Spotify Audio Twin kontaktieren/);
  assert.match(built['de/audio-twin-card-checklist/index.html'], /ohne den Ort meines Twins suchen/);
  assert.match(built['de/audio-twin-card-checklist/index.html'], /meine eigene Wrapped-Zusammenfassung einlesen/);
  assert.match(built['de/spotify-wrapped-2026/index.html'], /Spotify Rap 2026/);
  assert.match(built['spotify-wrapped-2026/index.html'], /Your Top Songs 2026/);
});

test('Der englische Kartenratgeber zeigt drei öffentlich verfügbare, klar markierte Beispielbilder', () => {
  const origin = 'https://twin.example';
  const built = buildPages(origin);
  const html = built['audio-twin-card-checklist/index.html'];
  const images = [...html.matchAll(/<img class="clue-art" src="([^"]+)" width="640" height="244" loading="lazy" decoding="async" alt="([^"]+)">/g)];
  const data = JSON.parse(/<script type="application\/ld\+json">(.+?)<\/script>/.exec(html)[1]);
  assert.equal(images.length, 3);
  assert.match(html, /fictional examples, not Spotify screenshots/);
  assert.deepEqual(data.image, images.map(([, src]) => origin + src));
  const sitemapEntry = built['sitemap.xml'].split('  <url>').find(entry => entry.includes('<loc>' + origin + '/audio-twin-card-checklist/</loc>'));
  for (const [, src, alt] of images) {
    assert.ok(alt.length > 25);
    assert.match(file(src.slice(1)), /FICTIONAL EXAMPLE/);
    assert.ok(sitemapEntry.includes('<image:loc>' + origin + src + '</image:loc>'));
  }
  assert.equal((built['sitemap.xml'].match(/<image:image>/g) ?? []).length, 15);
});

test('Der englische Kontakt-Ratgeber verwechselt Spotify-Links, Einladungen und Privatlinks nicht', () => {
  const built = buildPages('https://twin.example');
  const contact = built['contact-audio-twin/index.html'];
  assert.match(contact, /A share link is not a way to open the other listener’s Spotify profile/);
  assert.match(contact, /takes screenshots or clues you type, not Spotify share links/);
  assert.match(contact, /public invitation:<\/strong> opens a new search/);
  assert.match(contact, /private search link:<\/strong> opens and manages your saved search/);
  assert.match(contact, /href="\/#\/eintragen"/);
  assert.match(built['audio-twin-card-checklist/index.html'], /href="\/contact-audio-twin\/">see what it can and can’t tell you/);
});
