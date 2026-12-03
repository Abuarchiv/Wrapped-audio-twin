// Prüft die Oberfläche ohne Browser: Skripte laufen in einer vm mit einem minimalen DOM-Ersatz.
// Das ersetzt keinen Blick im Browser (WebGL, Layout), fängt aber Logik-, Daten- und Übersetzungsfehler.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { normalizeEntry } from '../lib/entry.js';
import * as match from '../public/match.js';

const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const FILES = ['i18n.js', 'places.js', 'field.js', 'scan.js', 'story.js', 'legal.js', 'app.js'];

function fakeEl() {
  const attrs = {};
  return {
    innerHTML: '', textContent: '', hidden: false, value: '', dataset: {}, lang: '',
    style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} },
    setAttribute: (k, v) => { attrs[k] = String(v); }, getAttribute: (k) => attrs[k] ?? null, removeAttribute: (k) => { delete attrs[k]; },
    addEventListener(type, handler) { this[type + 'Handler'] = handler; }, querySelector: () => fakeEl(), querySelectorAll: () => [], closest: () => null,
    focus() {}, append() {}, getContext: () => null, matches: () => false, getBoundingClientRect: () => ({ top: 0, bottom: 0, height: 0, width: 0 }),
  };
}
function boot(language = 'de-DE', pageLang = language.slice(0, 2), pathname = '/') {
  const els = new Map();
  const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const document = {
    querySelector: (s) => { if (!els.has(s)) els.set(s, fakeEl()); return els.get(s); },
    querySelectorAll: () => [], createElement: fakeEl, body: fakeEl(),
    documentElement: { classList: { add() {} }, lang: pageLang }, addEventListener() {}, hidden: false,
  };
  const ctx = vm.createContext({
    document, localStorage: store(), sessionStorage: store(), navigator: { language },
    location: { hash: '', pathname, origin: 'http://localhost:4173' }, history: { replaceState() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {},
    setTimeout: () => 0, clearTimeout() {}, URLSearchParams, btoa, atob, TextEncoder, TextDecoder,
    innerWidth: 1440, innerHeight: 900, scrollY: 0, scrollTo() {}, performance, requestAnimationFrame: () => 0,
    Intl, console, fetched: [], fetch: async (u) => { if (/^\/cities(\/[a-z0])?\.txt$/.test(u)) { ctx.fetched.push(u); return { ok: true, text: async () => src(u.slice(1)) }; } throw new Error('offline'); },
  });
  for (const f of FILES) vm.runInContext(src(f), ctx, { filename: f });
  return { run: (code) => vm.runInContext(code, ctx), main: els.get('#main') };
}

test('Ortsdaten: gültige Länder, Koordinaten, keine Dubletten', () => {
  const { run } = boot();
  const places = run('PLACES'), countries = new Set(run('COUNTRIES'));
  assert.ok(places.length > 400);
  const seen = new Set();
  for (const p of places) {
    assert.ok(countries.has(p.cc), `${p.names[0]}: ${p.cc}`);
    assert.ok(Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180, p.names[0]);
    const key = `${p.names[0]}|${p.cc}`;
    assert.ok(!seen.has(key), `doppelt: ${key}`);
    seen.add(key);
  }
});

test('Übersetzungen: gleiche Schlüssel in DE und EN, alles Benutzte existiert', () => {
  const { run } = boot();
  const T = run('T');
  assert.deepEqual(Object.keys(T.de).sort(), Object.keys(T.en).sort());
  assert.deepEqual(Object.keys(T.de.f).sort(), Object.keys(T.en.f).sort());
  assert.equal(T.de.signs.length, 12); assert.equal(T.en.listens.length, 4);
  const used = new Set([...(src('app.js') + src('story.js')).matchAll(/\bt\.([a-zA-Z0-9]+)/g)].map((m) => m[1]));
  for (const k of used) { assert.ok(k in T.de, `fehlt in de: ${k}`); assert.ok(k in T.en, `fehlt in en: ${k}`); }
});

test('Orte auflösen: eindeutig oder gar nicht', () => {
  const { run } = boot();
  assert.equal(run("resolvePlace('Barcelona, Spanien')").cc, 'ES');
  assert.equal(run("resolvePlace('Munich, Germany')").cc, 'DE');
  assert.equal(run("resolvePlace('münchen')").cc, 'DE');
  assert.equal(run("resolvePlace('Valencia')"), null, 'mehrdeutig ohne Land');
  assert.equal(run("resolvePlace('Valencia', 'VE')").cc, 'VE');
  assert.equal(run("resolvePlace('Atlantis')"), null);
  // Namen, die sich nur im Akzent unterscheiden, dürfen eine Stadt nicht mehrdeutig machen.
  for (const [text, cc] of [['Reykjavik, Iceland', 'IS'], ['Reykjavík, Island', 'IS'], ['Zürich, Schweiz', 'CH'], ['Zurich', 'CH'], ['Sao Paulo, Brazil', 'BR'], ['São Paulo', 'BR'], ['Düsseldorf', 'DE'], ['Bogota, Colombia', 'CO'], ['Montreal, Canada', 'CA'], ['Málaga, Spanien', 'ES']]) {
    assert.equal(run(`resolvePlace(${JSON.stringify(text)})`)?.cc, cc, `${text} hat Koordinaten`);
  }
  assert.equal(run('nearestPlace(41.5, 2.1)').names[0], 'Barcelona');
});

test('Städte nach Anfangsbuchstaben: Wer einen Ort tippt, lädt nur dessen Buchstaben und findet trotzdem jede Stadt', async () => {
  const { run } = boot();
  const builtIn = run('PLACES.length');
  assert.equal(run("resolvePlace('Lahr, Deutschland')"), null, 'vor dem Nachladen unbekannt');
  await run("ensurePlaces('Lahr, Deutschland', 'lah', '', null)");
  assert.deepEqual([...run('fetched')], ['/cities/l.txt'], 'ein Buchstabe, eine Datei, leere Felder laden nichts');
  assert.equal(run("resolvePlace('Lahr, Deutschland')").cc, 'DE');
  assert.ok(run('PLACES.length') - builtIn < 3000, 'nur ein Bruchteil der Liste');
  run("suggest('Lahr')");
  assert.match(run("document.querySelector('#cities').innerHTML"), /^<option value="Lahr, Deutschland">/);
  await run("ensurePlaces('Lahr')");
  assert.equal(run('fetched').length, 1, 'kein zweites Mal');
  // Namen mit Sonderzeichen: unter dem Zeichen selbst und unter der ASCII-Schreibweise auffindbar.
  await run("ensurePlaces('Tuebingen', 'Tübingen', 'Örebro', 'Łódź', 'Lodz')");
  assert.deepEqual([...run('fetched')].sort(), ['/cities/0.txt', '/cities/l.txt', '/cities/o.txt', '/cities/t.txt']);
  assert.equal(run("resolvePlace('Tuebingen')").names[0], 'Tübingen');
  // Danach die ganze Liste (Texterkennung, Standort): nichts doppelt, alles da.
  const before = run('PLACES.length');
  await run('loadCities()');
  assert.ok(run('PLACES.length') > 30000 && run('PLACES.length') > before);
  const seen = new Set();
  for (const p of run('PLACES')) { const key = `${p.names.join(';')}|${p.cc}`; assert.ok(!seen.has(key), `doppelt: ${key}`); seen.add(key); }
  assert.equal(run("resolvePlace('Lahr, Deutschland')").cc, 'DE', 'weiter eindeutig');
});

test('Alle Städte: Liste lädt nach, kleine Städte werden gefunden, Land im Text entscheidet', async () => {
  const { run } = boot();
  assert.equal(run("resolvePlace('Lahr, Deutschland')"), null, 'vor dem Nachladen unbekannt');
  await run('loadCities()');
  assert.ok(run('PLACES.length') > 30000);
  assert.equal(run("resolvePlace('Lahr, Deutschland')").cc, 'DE');
  assert.equal(run("resolvePlace('Tuebingen')").names[0], 'Tübingen');
  for (const [text, cc] of [['Reykjavik, Iceland', 'IS'], ['Zürich, Schweiz', 'CH'], ['Sao Paulo, Brazil', 'BR'], ['Bogota, Colombia', 'CO'], ['Montreal, Canada', 'CA'], ['Wellington, New Zealand', 'NZ']]) {
    assert.equal(run(`resolvePlace(${JSON.stringify(text)})`)?.cc, cc, `${text} hat auch nach dem Nachladen Koordinaten`);
  }
  assert.equal(run("resolvePlace('Valencia')"), null, 'weiter mehrdeutig ohne Land');
  assert.equal(run("resolvePlace('Valencia, Spain')").cc, 'ES', 'englischer Ländername im Text reicht');
  assert.equal(run("resolvePlace('Valencia, Spanien', 'DE')").cc, 'ES', 'das Land im Text schlägt das gewählte Land');
  const seen = new Set(), countries = new Set(run('COUNTRIES'));
  for (const p of run('PLACES')) {
    assert.ok(countries.has(p.cc) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180, p.names[0]);
    const key = `${p.names[0]}|${p.cc}`;
    assert.ok(!seen.has(key), `doppelt: ${key}`);
    seen.add(key);
  }
  assert.equal(run("resolvePlace('Löhne, Deutschland')").names[0], 'Löhne', 'genaue Schreibweise trennt Löhne von Lohne');
  assert.equal(run("resolvePlace('Lohne, Deutschland')").names[0], 'Lohne');
  run("suggest('reutl')");
  assert.match(run("document.querySelector('#cities').innerHTML"), /Reutlingen, Deutschland/);
  run("suggest('Lahr')");
  assert.match(run("document.querySelector('#cities').innerHTML"), /^<option value="Lahr, Deutschland">/, 'der genaue Name steht vor längeren Namen');
  run("suggest('mun')");
  assert.match(run("document.querySelector('#cities').innerHTML"), /^<option value="München, Deutschland">/, 'große Stadt zuerst, in der Sprache der Seite');
});

test('Formular -> Server-Validierung: Entwurf wird zu einem gültigen Eintrag', () => {
  const { run } = boot();
  run(`Object.assign(draft.claim, { place: 'Barcelona, Spanien', country: 'ES', age: '33', sign: 'virgo', listen: 'latenight', jm: '6', jy: '2020', a1: 'Trueno', a2: 'Kacey Musgraves', shared: '5', genre: 'Latin R&B', giftT: 'Bby Wow', giftA: 'Karol G', plays: '27' });
       Object.assign(draft.self, { place: 'Berlin, Deutschland', country: 'DE', age: '29', sign: 'pisces', artists: 'Trueno\\nKacey Musgraves', songs: 'Dry Spell – Kacey Musgraves' });
       Object.assign(draft, { contact: '@ana', adult: true, store: true });`);
  const payload = JSON.parse(run('JSON.stringify(toPayload(draft))'));
  const e = normalizeEntry(payload);
  assert.equal(e.claim.place.lat, 41.39);
  assert.equal(e.claim.joined.m, 6);
  assert.deepEqual(e.claim.link.artists, ['Trueno', 'Kacey Musgraves']);
  assert.deepEqual(e.self.songs[0], { title: 'Dry Spell', artist: 'Kacey Musgraves' });
  // und zurück für "Eintrag bearbeiten"
  const back = JSON.parse(run(`JSON.stringify(fromEntry(${JSON.stringify(e)}))`));
  assert.equal(back.claim.a2, 'Kacey Musgraves');
  assert.equal(back.self.songs, 'Dry Spell – Kacey Musgraves');
});

for (const language of ['de-DE', 'en-US']) {
  test(`Alle Ansichten rendern ohne Lücken (${language})`, () => {
    const { run, main } = boot(language);
    const clean = (what) => { assert.doesNotMatch(main.innerHTML, /undefined|NaN|\[object /, what); assert.ok(main.innerHTML.length > 200, what); };
    clean('Start');
    for (let i = 0; i < 6; i++) { run(`flowStep = ${i}; renderFlow()`); clean(`Schritt ${i + 1}`); }
    run("localStorage.setItem(KEY, 'A'.repeat(43)); renderSaved()"); clean('gespeichert');
    run('renderKey()'); clean('Schlüssel');
    run("renderMail()"); clean('Mail');
    for (const w of ['imprint', 'privacy']) { run(`renderLegal('${w}')`); clean(w); if (w === 'imprint') assert.match(main.innerHTML, /href="\/credits\/"/); else assert.ok(main.innerHTML.length > 600, w); assert.doesNotMatch(main.innerHTML, /class="missing"/, `${w}: Betreiber ist eingetragen`); assert.match(main.innerHTML, /mailto:hallo@wrappedaudiotwin\.com/, w); assert.doesNotMatch(main.innerHTML, /manawg|gmail/i, `${w}: kein ManaWG, kein privates Postfach`); }
    run("var OP = { ...OPERATOR }; OPERATOR.name = ''; OPERATOR.email = ''");
    for (const w of ['imprint', 'privacy']) { run(`renderLegal('${w}')`); assert.match(main.innerHTML, /class="missing"/, `${w}: fehlende Betreiberangaben stehen sichtbar da`); }
    run("OPERATOR.name = 'Test Person'; OPERATOR.email = 'post@example.test'; renderLegal('imprint')");
    assert.match(main.innerHTML, /Test Person[\s\S]*mailto:post@example\.test/, 'eingetragene Betreiberangaben erscheinen');
    assert.doesNotMatch(main.innerHTML, /class="missing"/);
    run('Object.assign(OPERATOR, OP)');

    const entry = normalizeEntry({ contact: '@ana', alias: 'Ana', consent: { adult: true, store: true }, self: { country: 'DE', age: 29 }, claim: { country: 'ES', place: { label: 'Barcelona, Spanien', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', joined: { y: 2020, m: 6 }, link: { artists: ['Trueno'] }, gift: { title: 'Bby Wow', artist: 'Karol G' } } });
    const card = { country: 'DE', place: 'Berlin', age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, link: { artists: ['Trueno'], shared: 5, genre: 'latin r&b', song: null }, gift: { title: 'Dry Spell', artist: 'Kacey Musgraves', plays: 4 } };
    const checks = { country: 'agree', place: 'agree', age: 'agree', sign: 'near', joined: 'disagree', linkArtist0: 'agree', giftSong: 'unknown' };
    const link = (kind, me, them, contact = null) => ({ pair: 'a:b', kind, aboutMe: kind === 'outbound' ? null : { card, checks }, myCard: kind === 'inbound' ? null : checks, contradictions: 1, me, them, contact });
    const scenarios = {
      offen: [],
      gespiegelt: [link('mutual', { confirm: null, share: false }, { confirm: null })],
      eingehend: [link('inbound', { confirm: null, share: false }, { confirm: null })],
      ausgehend: [link('outbound', { confirm: null, share: false }, { confirm: 1 })],
      wartend: [link('mutual', { confirm: 1, share: false }, { confirm: 1 })],
      gefunden: [link('mutual', { confirm: 1, share: true }, { confirm: 1 }, { alias: 'Bea', contact: '@bea<script>' })],
    };
    for (const [name, links] of Object.entries(scenarios)) {
      run(`localStorage.removeItem('wat.story'); meData = ${JSON.stringify({ entry, mail: name === 'offen' ? null : 'ok', status: { links, search: { hasRareDetail: name !== 'offen', entries: 12 } } })}; drawMe()`);
      // Neuer Treffer und offener Kontakt beginnen mit der Geschichte; jedes Bild muss vollständig sein.
      let slides = 0;
      while (run('!!story')) { slides++; assert.doesNotMatch(main.innerHTML + run("document.querySelector('.story-text').innerHTML"), /undefined|NaN|\[object /, `${name}, Bild ${slides}`); run('stepStory(1)'); }
      assert.equal(slides, { gespiegelt: 5, eingehend: 4, ausgehend: 5, gefunden: 2 }[name] || 0, `Bilder der Geschichte: ${name}`);
      clean(name);
      run('drawMe()');
      assert.equal(run('!!story'), false, `${name}: die Geschichte läuft nur einmal`);
    }
    assert.match(main.innerHTML, /@bea&lt;script&gt;/, 'Kontakt wird escaped');
    assert.doesNotMatch(main.innerHTML, /<script>/);
  });
}

test('Jeder Ortsvorschlag lässt sich auflösen: was die Liste anbietet, hat auch Koordinaten', async () => {
  for (const language of ['en-US', 'de-DE']) {
    const { run } = boot(language);
    await run('loadCities()');
    const bad = run(`(() => { const out = []; for (const p of PLACES) { const r = resolvePlace(placeLabel(p), ''); if (!r || Math.hypot(r.lat - p.lat, r.lon - p.lon) > 1) out.push(placeLabel(p)); } return out; })()`);
    console.log(`${language}: ${bad.length} nicht auflösbar, z. B. ${bad.slice(0, 12).join(' | ')}`);
    assert.equal(bad.length, 0, `${language}: ${bad.length} Vorschläge ohne Koordinaten`);
  }
});

test('Indexierbare URLs behalten ihre Sprache, ihren Titel und ihre Beschreibung nach dem Laden', () => {
  for (const [pageLang, pathname, slug] of [['en', '/', undefined], ['fr', '/fr/audio-twin-not-showing/', 'audio-twin-not-showing'], ['en', '/contact-audio-twin/', 'contact-audio-twin'], ['en', '/audio-twin-card-checklist/', 'audio-twin-card-checklist'], ['de', '/de/spotify-wrapped-2026/', 'spotify-wrapped-2026'], ['en', '/spotify-wrapped-2026/', 'spotify-wrapped-2026'], ['de', '/de/contact-audio-twin/', 'contact-audio-twin'], ['de', '/de/audio-twin-card-checklist/', 'audio-twin-card-checklist']]) {
    const { run } = boot('de-DE', pageLang, pathname);
    run("document.title = 'Local title'; document.querySelector('meta[name=description]').setAttribute('content', 'Local description'); updateChrome()");
    assert.equal(run('document.documentElement.lang'), pageLang);
    assert.equal(run('document.title'), 'Local title');
    assert.equal(run("document.querySelector('meta[name=description]').getAttribute('content')"), 'Local description');
    assert.equal(run('GUIDE_SLUG'), slug);
  }
});

test('Beim Sprachwechsel bleibt der Spezialratgeber in der gewählten Sprache erreichbar', () => {
  for (const [pathname, lang, to, dest] of [
    ['/contact-audio-twin/', 'en', 'de', '/de/contact-audio-twin/'],
    ['/de/contact-audio-twin/', 'de', 'en', '/contact-audio-twin/'],
    ['/de/contact-audio-twin/', 'de', 'fr', '/fr/contact-audio-twin/'],
    ['/spotify-wrapped-2026/', 'en', 'de', '/de/spotify-wrapped-2026/'],
    ['/de/spotify-wrapped-2026/', 'de', 'es', '/es/spotify-wrapped-2026/'],
    ['/fr/audio-twin-card-checklist/', 'fr', 'pt', '/pt/audio-twin-card-checklist/'],
  ]) {
    const { run } = boot('en-US', lang, pathname);
    run(`document.querySelector('#lang').changeHandler({ target: { value: '${to}' } })`);
    assert.equal(run('location.href'), dest);
  }
  const { main } = boot('de-DE', 'de', '/de/');
  assert.match(main.innerHTML, /href="\/de\/audio-twin-card-checklist\/">Welche Karten brauche ich/);
  const { main: frenchHome } = boot('fr-FR', 'fr', '/fr/');
  assert.match(frenchHome.innerHTML, /href="\/fr\/audio-twin-card-checklist\/">Quelles cartes/);
  assert.match(frenchHome.innerHTML, /href="\/fr\/spotify-wrapped-2026\/">Spotify Wrapped 2026/);
  assert.match(frenchHome.innerHTML, /href="\/fr\/audio-twin-not-showing\/">Ton Audio Twin ne s’affiche pas/);
});

test('Öffentliche Einladungen enthalten nie den privaten Suchschlüssel', async () => {
  for (const [lang, prefix] of [['de', '/de/'], ['en', '/'], ['es', '/es/'], ['pt', '/pt/'], ['fr', '/fr/']]) {
    const { run, main } = boot('en-US', lang, prefix);
    const key = 'privateTestKey'.repeat(3) + 'x';
    run(`localStorage.setItem(KEY, '${key}'); renderSaved()`);
    const publicLink = `https://wrappedaudiotwin.com${prefix}#/eintragen`;
    assert.equal(run('publicInviteUrl()'), publicLink);
    assert.ok(main.innerHTML.includes('#/ich?k=' + key), 'only the separate private key box contains the secret');
    const share = main.innerHTML.split('<section class="panel share"')[1];
    assert.ok(share.includes(publicLink));
    assert.ok(!share.includes(key));
    await run("var shared; navigator.share = async (x) => { shared=x; }; shareSearch({closest:()=>({querySelector:()=>null})})");
    assert.equal(run('shared.url'), publicLink);
    assert.match(run('shared.text'), /Spotify Wrapped/);
    assert.ok(!run('shared.text').includes(key));
    const copied = await run("var copied; navigator.share = undefined; navigator.clipboard = {writeText: async (x)=>{copied=x}}; shareSearch({closest:()=>({querySelector:()=>null})}).then(()=>copied)");
    assert.ok(copied.endsWith(publicLink));
    assert.ok(!copied.includes(key));
  }
});

test('Beim Bestätigen ist eine Kontaktfreigabe nicht vorausgewählt', () => {
  const app = src('app.js');
  assert.match(app, /<input type="checkbox" data-share>/);
  assert.doesNotMatch(app, /<input[^>]*data-share[^>]*checked/);
});

test('Der englische Einstieg führt direkt zur Suche und zur passenden Kartenhilfe', () => {
  const { run, main } = boot('en-US', 'en');
  assert.match(main.innerHTML, /screenshots or type the clues\. No Spotify login needed/);
  assert.match(main.innerHTML, /href="#\/eintragen" data-go>Start my search/);
  assert.match(main.innerHTML, /href="\/audio-twin-card-checklist\/">Which cards do I need\?/);
  assert.match(main.innerHTML, /href="#\/schluessel"/);
  run("location.hash = '#/eintragen'; route()");
  assert.match(main.innerHTML, /Choose screenshots or type what you know/);
  assert.match(main.innerHTML, />Choose screenshots</);
});

test('Ein fehlender Ort blockiert nicht den ersten Schritt, aber die Suche braucht Hinweise', () => {
  const { run } = boot('en-US', 'en');
  run("location.hash = '#/eintragen'; route()");
  assert.match(run('nextLabel()'), /^Skip$/);
  assert.equal(run('STEPS[0].check()'), null);
  assert.match(run('STEPS[2].check()'), /Without a city or country/);
  run("draft.claim.a1 = 'Neon Heron'; draft.claim.a2 = 'neon heron'");
  assert.match(run('STEPS[2].check()'), /two different artists/);
  run("draft.claim.a2 = 'Paper Orbit'");
  assert.equal(run('STEPS[2].check()'), null);
  run("draft.claim.a1 = ''; draft.claim.a2 = ''; draft.claim.giftT = 'Afterlight'; draft.claim.giftA = 'Neon Heron'");
  assert.equal(run('STEPS[2].check()'), null);
});

test('Private Rückkehrlinks behalten die Sprache, fehlende E-Mails werden transparent erklärt', () => {
  const { run, main } = boot('de-DE', 'de', '/de/');
  run("localStorage.setItem(KEY, 'A'.repeat(43)); renderSaved()");
  assert.match(main.innerHTML, /http:\/\/localhost:4173\/de\/#\/ich\?k=A{43}/);
  const own = normalizeEntry({contact:'@a', consent:{adult:true,store:true}, self:{country:'DE',age:29}, claim:{country:'ES'}});
  run(`meData = {entry:${JSON.stringify(own)},status:{links:[],search:{hasRareDetail:false,entries:1}}};drawMe()`);
  assert.match(main.innerHTML, /data-refresh>Nach Treffern schauen/);
  assert.match(main.innerHTML, /E-Mail-Benachrichtigungen sind derzeit aus/);
});

test('Eine verspätete Status-Antwort darf nach Navigation keine privaten Daten einblenden', async () => {
  const { run, main } = boot('en-US', 'en');
  const own = normalizeEntry({contact:'@a', consent:{adult:true,store:true}, self:{country:'DE',age:29}, claim:{country:'ES'}});
  run(`var resolveMe; api = () => new Promise(resolve => resolveMe = resolve);
    localStorage.setItem(KEY, 'A'.repeat(43)); location.hash = '#/ich'; var waitForMe = route();`);
  assert.match(main.innerHTML, /Checking your search/);
  run(`location.hash = '#/'; route(); resolveMe({entry:${JSON.stringify(own)},status:{links:[],search:{hasRareDetail:false,entries:1}}});`);
  await run('waitForMe');
  assert.match(main.innerHTML, /Find your Spotify Audio Twin/);
  assert.doesNotMatch(main.innerHTML, /data-refresh/);
});

test('Statusfehler bieten einen Retry, beim Erfolg erscheint die gespeicherte Suche', async () => {
  const { run, main } = boot('en-US', 'en');
  const own = normalizeEntry({contact:'@a', consent:{adult:true,store:true}, self:{country:'DE',age:29}, claim:{country:'ES'}});
  await run("api = () => Promise.reject(new Error('offline')); localStorage.setItem(KEY, 'A'.repeat(43)); location.hash = '#/ich'; route()");
  assert.match(main.innerHTML, /role="alert">offline/);
  assert.match(main.innerHTML, /data-refresh>Check for matches/);
  await run(`api = () => Promise.resolve({entry:${JSON.stringify(own)},status:{links:[],search:{hasRareDetail:false,entries:1}}}); renderMe()`);
  assert.match(main.innerHTML, /Email notifications are currently off/);
  assert.doesNotMatch(main.innerHTML, /role="alert">offline/);
});

test('Private comparison: the link carries only the card, survives the round trip, and both directions score with the search rules', () => {
  const { run } = boot('en-US', 'en');
  const card = (claim, self) => JSON.parse(run(`(() => { draft = blank(); Object.assign(draft.claim, ${JSON.stringify(claim)}); Object.assign(draft.self, ${JSON.stringify(self)}); Object.assign(draft, { alias: 'Secret', contact: '@secret', email: 'secret@example.org' }); return JSON.stringify(cleanCard(toPayload(draft))); })()`));
  const ana = card({ place: 'Barcelona, Spain', country: 'ES', age: '33', sign: 'virgo', listen: 'latenight', jm: '6', jy: '2020', a1: 'Trueno', a2: 'Kacey Musgraves', giftT: 'Bby Wow', giftA: 'Karol G' },
    { place: 'Berlin, Germany', country: 'DE', age: '29', sign: 'pisces', listen: 'evening', jm: '9', jy: '2016', artists: 'Trueno\nKacey Musgraves', genres: 'latin r&b' });
  const bea = card({ place: 'Berlin, Germany', country: 'DE', age: '29', sign: 'pisces', listen: 'evening', jm: '9', jy: '2016', a1: 'Trueno', a2: 'Kacey Musgraves' },
    { place: 'Barcelona, Spain', country: 'ES', age: '33', sign: 'virgo', listen: 'latenight', jm: '6', jy: '2020', artists: 'Trueno\nKacey Musgraves\nKarol G', songs: 'Bby Wow – Karol G' });

  const link = run(`compareLink(${JSON.stringify(ana)})`);
  assert.match(link, /^http:\/\/localhost:4173\/#\/vergleichen\?c=[A-Za-z0-9_-]+$/, 'the card travels in the fragment, never in a query string the server sees');
  assert.doesNotMatch(Buffer.from(link.split('c=')[1], 'base64url').toString(), /Secret|@secret|secret@example/, 'no alias, contact or email in the link');
  assert.deepEqual(JSON.parse(run(`JSON.stringify(readCompareCode(${JSON.stringify(link)}))`)), ana, 'a pasted link reads back the same card');

  const st = match.buildStats([]);
  const out = match.score(match.prepare(ana.claim, st), bea.self), back = match.score(match.prepare(bea.claim, st), ana.self);
  assert.ok(match.strong(out, 2) && match.strong(back, 2), 'both directions strong');
  assert.ok(out.rareAgree >= 2, 'music and join month count as rare clues');
  const stranger = card({ country: 'ES', age: '33' }, { country: 'FR', age: '40' });
  assert.equal(match.strong(match.score(match.prepare(stranger.claim, st), bea.self), 2), false, 'country and age alone never count as a match');

  for (const junk of ['', 'abc', 'not a link at all', 'c=' + Buffer.from('{"v":2}').toString('base64url'), Buffer.from('{"v":1,"self":{"artists":"x","age":"<img>","songs":[{"title":7}]},"claim":{"link":{"artists":[1,2,3]},"gift":null}}').toString('base64url')]) {
    const got = JSON.parse(run(`JSON.stringify(readCompareCode(${JSON.stringify(junk)}))`));
    if (got) {
      assert.deepEqual(got.self.artists, []); assert.equal(got.self.age, null); assert.deepEqual(got.self.songs, []); assert.deepEqual(got.claim.link.artists, []);
      match.score(match.prepare(got.claim, st), bea.self); // broken input must not crash scoring
    }
  }
});

test('Gerenderte Startseiten behalten die Kontakt- und Abgleich-Ratgeber ihrer Sprache', () => {
  for (const [lang, prefix] of [['en', '/'], ['de', '/de/'], ['es', '/es/'], ['pt', '/pt/'], ['fr', '/fr/']]) {
    const { main } = boot(lang, lang, prefix);
    assert.ok(main.innerHTML.includes(`href="${prefix}contact-audio-twin/"`), lang);
    assert.ok(main.innerHTML.includes(`href="${prefix}audio-twin-match/"`), lang);
  }
});
