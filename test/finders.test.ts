// The guides about finders: the comparison of finder sites, the FAQ, the safety guide, and /llms.txt.
// What they say about this site must be true in the code, and what they say about other sites must stay dated, neutral and the same in every language.
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { llmsTxt } from '../scripts/prebuild.ts';
import { FINDERS, OURS, SEEN, cells, dateIn, finderTable } from '../src/content/guides/finders.ts';
import { guidePage, searchGuide } from '../src/content/guides/index.ts';
import { LOCALES, REPO_URL, SEARCH_GUIDE_SLUGS, buildDate, homePath, pagePath } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';
import { securityHeaders } from '../src/server/headers.ts';

const source = (file: string): string => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const NEW = ['audio-twin-faq', 'is-audio-twin-finder-safe', 'audio-twin-finders-compared'] as const;

test('the three guides exist in every language, in the sitemap pages and linked from the footer and the home page', () => {
  for (const slug of NEW) assert.ok((SEARCH_GUIDE_SLUGS as readonly string[]).includes(slug), slug);
  for (const locale of LOCALES) {
    for (const slug of NEW) {
      const page = guidePage(locale, slug), at = `${locale}/${slug}`;
      assert.ok(page.html.length > 1500, `${at}: a real page`);
      assert.doesNotMatch(page.html + page.title + page.description, /\{[a-z]+\}|undefined|NaN/, `${at}: no open placeholder`);
    }
    for (const slug of NEW) assert.ok(MESSAGES[locale].guideNav[slug].length > 3, `${locale}: the footer names ${slug}`);
  }
});

test('comparison: one row per finder, the same facts in every language, each row dated', () => {
  const hosts = FINDERS.map((f) => f.host);
  assert.equal(hosts[0], 'wrappedaudiotwin.com', 'this site is listed, first, with the same columns');
  assert.deepEqual(hosts.slice(1), [...hosts.slice(1)].sort(), 'the others in alphabetical order: the order ranks nobody');
  assert.equal(new Set(hosts).size, hosts.length);
  // One day of slack: the build date is in UTC, the day the pages were read is the day of the person who read them.
  assert.ok(Date.parse(SEEN) <= Date.parse(buildDate()) + 86_400_000, 'a page cannot have been read in the future');
  // Other sites change within weeks. A table nobody has re-read must stop the build instead of standing on production: re-read the pages, then move SEEN.
  assert.ok(Date.parse(buildDate()) - Date.parse(SEEN) <= 45 * 86_400_000, `the table was read on ${SEEN}; read the sites again and update every row and SEEN`);
  for (const locale of LOCALES) {
    const html = finderTable(locale), at = locale;
    assert.equal(html.match(/<tr/g)?.length, FINDERS.length + 1, `${at}: a header row and a row per finder`);
    assert.equal(html.match(/<th scope="col">/g)?.length, 8, `${at}: eight columns`);
    assert.equal(html.match(/<td data-label=/g)?.length, FINDERS.length * 7, `${at}: seven cells next to each name`);
    for (const host of hosts) assert.ok(html.includes(`>${host}</a>`), `${at}: ${host}`);
    assert.equal(html.split(dateIn(locale)).length - 1, FINDERS.length + 1, `${at}: every row and the caption name the day it was read`);
    assert.doesNotMatch(html.replaceAll('{home}', ''), /\{[a-z]+\}|undefined/, `${at}: no open placeholder`);
    // Every other site's name opens that site; ours opens the home page of this language.
    assert.equal(html.match(/href="https:\/\/(?!github)[^"]+" rel="noopener"/g)?.length, FINDERS.length - 1, `${at}: links to the sites themselves`);
  }
  // A fact is never missing silently: a cell with nothing to say says so, in every language.
  for (const locale of LOCALES) for (const site of FINDERS) for (const cell of cells(site, locale)) assert.ok(cell.trim().length > 0, `${locale}/${site.host}`);
  assert.deepEqual(cells(FINDERS.find((f) => f.host === 'audiotwins.com')!, 'en').slice(4, 6), ['No ads seen; no paid extras seen', 'Not stated'], 'what a site does not say is "not stated"');
  assert.match(cells(FINDERS.find((f) => f.host === 'wrappedtwinfinder.com')!, 'en').join('|'), /Ads \(Google AdSense\); paid extras\|18\|8,384\+ cards/);
});

test('comparison: no judgement words about other sites, in any column or language of the English page', () => {
  const english = FINDERS.flatMap((f) => cells(f, 'en')).join(' ');
  assert.doesNotMatch(english, /\b(best|worst|better|worse|fake|scam|dishonest|trust|safe|unsafe|spam|synthetic|inflated)\b/i);
  const page = guidePage('en', 'audio-twin-finders-compared').html;
  assert.match(page, /ranks nobody/, 'says that it ranks nobody');
  assert.match(page, /your twin can only find you|can only find you on a site they use too/i, 'says why to add a card on more than one site');
  assert.match(page, /on more than one/i);
});

// What a reader can check on the site itself is what the pages of that site print: the notes say which page, so a cell can be traced.
test('comparison: cells carry what the sites print, including both halves of a statement', () => {
  const row = (host: string, locale: (typeof LOCALES)[number] = 'en'): string[] => cells(FINDERS.find((f) => f.host === host)!, locale);
  const col = { languages: 0, people: 1, shots: 2, consent: 3, ads: 4, age: 5, count: 6 };
  // audiotwinned.com and findmyaudiotwin.app: privacy and terms pages say 16 and over, with contact exchange limited to 18 and over.
  for (const host of ['audiotwinned.com', 'findmyaudiotwin.app']) assert.equal(row(host)[col.age], '16; contact exchange from 18', host);
  // audiotwinapp.com: its terms ("you're 18 or older") and privacy page ("aged 18 and over") raised it from 16 on 5 December; no page of it says 16.
  assert.equal(row('audiotwinapp.com')[col.age], '18');
  // audio-twins.app: its terms say 13 and over, and limit only the optional list of close listeners to 18 and over.
  assert.equal(row('audio-twins.app')[col.age], '13; its Closest listeners list from 18');
  // spotifytwin.fly.dev: its Terms of Use say "at least 13 years old".
  assert.equal(row('spotifytwin.fly.dev')[col.age], '13');
  // findyouraudiotwin.com: the box to tick on its form reads "I'm 18 or older", and the email on it is marked optional.
  assert.equal(row('findyouraudiotwin.com')[col.age], '18');
  assert.match(row('findyouraudiotwin.com')[col.people]!, /email optional/i);
  // meetmyaudiotwin.com: its privacy page says the email is asked for when a card is sent.
  assert.match(row('meetmyaudiotwin.com')[col.people]!, /email asked/i);
  // wrappedtwinfinder.com: the handle opens for city and age, and the same page says guesses are limited. Both halves or neither.
  for (const locale of LOCALES) {
    const open = row('wrappedtwinfinder.com', locale)[col.consent]!;
    assert.ok(open.includes(';'), `${locale}: the opening and the limit the site states are both there`);
  }
  assert.match(row('wrappedtwinfinder.com')[col.consent]!, /guesses are limited per card each day/);
  // audiotwin.co: no account, and its privacy page offers an optional sign-in.
  assert.equal(row('audiotwin.co')[col.people], 'No account; sign-in optional, email asked');
  // audiotwins.com: its privacy page and FAQ describe signing up with email, Google or Spotify.
  assert.match(row('audiotwins.com')[col.people]!, /Sign-up with email, Google or Spotify/);
  assert.doesNotMatch(FINDERS.flatMap((f) => cells(f, 'en')).join('|'), /required/i, 'no site is said to require what its pages do not say');
});

test('comparison: a site is "not stated" on age only after a page that could say it was read', () => {
  // The age of every row with a stated age came from a page; where it is "not stated", the privacy page, the FAQ and the about page were read.
  const unstated = FINDERS.filter((f) => f.age === 'notStated').map((f) => f.host);
  assert.deepEqual(unstated, ['audiotwin.net', 'audiotwins.com'], 're-read its pages (and add the new row here) before another site is "not stated" on age');
});

test('comparison: the finders other sites and the press name are in the table, each with what its own pages say', () => {
  const hosts = FINDERS.map((f) => f.host);
  for (const host of ['wheresmytwin.com', 'findaudiotwin.co', 'audio-twins.app', 'audio-twin.app', 'twin-finder.com', 'findmyaudiotwin.app', 'youraudiotwin.com', 'audiotwins.app', 'audiotwin.net']) assert.ok(hosts.includes(host), host);
  const row = (host: string, locale: (typeof LOCALES)[number] = 'en'): string[] => cells(FINDERS.find((f) => f.host === host)!, locale);
  const col = { languages: 0, people: 1, shots: 2, consent: 3, ads: 4, age: 5, count: 6 };
  // The number of twins found, where a site states one, sits beside its count and says what the site counts.
  assert.equal(row('wheresmytwin.com')[col.count], '51,057 people searching; 3 twins found');
  assert.equal(row('audiotwinapp.com')[col.count], '460,895 people searching; 34 twins on each other’s cards');
  assert.equal(row('spotifytwin.fly.dev')[col.count], '17,447 people searching; 3 matches made, 10 more likely pairs yet to confirm');
  assert.equal(row('audiotwin.co')[col.count], '521,306 people searching; 7,810 pairs matched');
  assert.equal(row('audiotwins.app')[col.count], '3,596,695+ people searching; 85,168+ pairs matched');
  assert.equal(row('twin-finder.com')[col.count], '1,582 people searching; 1,633 twins found');
  assert.deepEqual(FINDERS.filter((f) => f.found).map((f) => f.host), ['audiotwin.co', 'audiotwinapp.com', 'audiotwins.app', 'spotifytwin.fly.dev', 'twin-finder.com', 'wheresmytwin.com'], 'no found number for a site whose pages state none');
  // A number the site itself calls an illustration is printed with that word.
  assert.match(row('audiotwin.net')[col.count]!, /projected community activity.*illustration, not a tally/);
  // A page that does not say where screenshots are read says nothing about it; it is not turned into "typed form".
  assert.equal(row('audiotwins.app')[col.shots], 'Not stated');
  assert.equal(row('twin-finder.com')[col.shots], 'Uploaded and read on a server');
  assert.match(row('twin-finder.com')[col.consent]!, /Instagram name opens for whoever unlocks you/);
  // audiotwinapp.com's privacy page says a labelled partner box MAY be shown; its home page says "no ads". The cell says what the privacy page says, in every language.
  const may: Record<(typeof LOCALES)[number], RegExp> = { en: /may be shown/, de: /kann gezeigt werden/, es: /puede mostrarse/, pt: /pode ser exibida/, fr: /peut s’afficher/, it: /può essere mostrato/, nl: /kan getoond worden/, pl: /może się pokazać/, tr: /gösterilebilir/ };
  for (const locale of LOCALES) assert.match(row('audiotwinapp.com', locale)[col.ads]!, may[locale], `${locale}: a box that may be shown is not a box that is shown`);
});

test('comparison: no judgement words in any language, and the same claims everywhere', () => {
  const words: Record<(typeof LOCALES)[number], RegExp> = {
    en: /\b(best|worst|better|worse|fake|scam|dishonest|honest|safe|unsafe|spam|inflated)\b/i,
    de: /\b(beste[rsn]?|schlecht\w*|schlimm\w*|betrug\w*|gefälscht\w*|unehrlich\w*|sicher\w*|unsicher\w*|aufgebläht)\b/i,
    es: /\b(mejor(es)?|peor(es)?|falso\w*|estafa\w*|deshonest\w*|seguro\w*|inflad\w*)\b/i,
    pt: /\b(melhor(es)?|pior(es)?|falso\w*|golpe\w*|desonest\w*|seguro\w*|inflad\w*)\b/i,
    fr: /\b(meilleur\w*|pire\w*|faux|fausse\w*|arnaque\w*|malhonnête\w*|sûr\w*|gonflé\w*)\b/i,
    it: /\b(migliore|migliori|peggiore|peggiori|fals[oiae]\w*|truff\w*|disonest\w*|sicur\w*|gonfiat\w*)\b/i,
    nl: /\b(beste|slechtste|slecht|nep|oplicht\w*|oneerlijk\w*|veilig\w*|opgeblazen)\b/i,
    pl: /\b(najlepsz\w*|gorsz\w*|fałszyw\w*|oszust\w*|nieuczciw\w*|bezpieczn\w*|zawyżon\w*)\b/i,
    tr: /\b(en iyi|daha iyi|kötü|sahte|dolandırıcı\w*|dürüst\w*|güvenli\w*|şişirilmiş)\b/i,
  };
  for (const locale of LOCALES) {
    const text = FINDERS.flatMap((f) => cells(f, locale)).join(' | ');
    assert.doesNotMatch(text, words[locale], `${locale}: a cell about another site judges it`);
  }
  // The shared facts are one list of codes: each language has a word for every code, and no cell is empty or a placeholder.
  for (const locale of LOCALES) for (const f of FINDERS) for (const cell of cells(f, locale)) assert.doesNotMatch(cell, /\{[a-z]\}|undefined/, `${locale}/${f.host}`);
});

test('comparison: the row about this site is true in the code', () => {
  const us = FINDERS[0]!;
  assert.equal(us.languages, LOCALES.length, 'nine languages');
  assert.equal(us.age, 18, 'the form asks for 18 or older');
  assert.match(MESSAGES.en.errRange(MESSAGES.en.myAge, 18, 110), /18/);
  const csp = securityHeaders(false).find((h) => h.key === 'content-security-policy')!.value;
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /connect-src 'self'/, 'screenshots are read in the browser and the page may connect to its own address only');
  assert.match(csp, /script-src 'self' 'wasm-unsafe-eval'/);
  assert.doesNotMatch(csp.replace(/'self'/g, ''), /https?:/, 'no third-party host is allowed');
  assert.match(source('src/server/api.ts'), /const RETENTION_DAYS = 180;/, 'a card is deleted after 180 days without a change');
  assert.match(source('src/server/api.ts'), /createHash\('sha256'\)/, 'the key is stored as a SHA-256 hash');
  assert.ok(OURS.cards > 1000 && OURS.countries > 50, 'the numbers are the ones read from /api/pulse on the day');
});

test('FAQ: eight real questions in each language, with the markup search engines read, and Spotify only where Spotify said it', () => {
  for (const locale of LOCALES) {
    const faq = searchGuide(locale, 'audio-twin-faq'), page = guidePage(locale, 'audio-twin-faq'), at = `${locale}/faq`;
    assert.equal(faq.sections.length, 8, at);
    assert.equal(page.jsonLd['@type'], 'FAQPage');
    const entities = page.jsonLd.mainEntity as { name: string; acceptedAnswer: { text: string } }[];
    assert.equal(entities.length, 8, `${at}: every question is in the markup`);
    for (const e of entities) assert.ok(e.acceptedAnswer.text.length > 200 && !e.acceptedAnswer.text.includes('<'), `${at}: ${e.name}`);
    assert.ok(page.html.includes('https://techcrunch.com/2026/12/03/sorry-folks-you-might-not-be-your-spotify-wrapped-audio-twins-twin/'), `${at}: the "not mutual" answer names its source`);
    assert.ok(page.html.includes('https://newsroom.spotify.com/'), `${at}: the 18 and "another country" answers name Spotify's announcement`);
    assert.ok(page.html.includes(`href="${pagePath(locale, 'is-audio-twin-finder-safe')}"`) && page.html.includes(`href="${pagePath(locale, 'audio-twin-not-showing')}"`), `${at}: leads to the safety guide and to "not showing"`);
    assert.match(page.html, /\b180\b/, `${at}: says when an unchanged card deletes itself`);
    assert.match(page.html, /\b110\b/, `${at}: says which ages the form takes`);
  }
});

test('FAQ: the German answer on safety is German', () => {
  assert.match(guidePage('de', 'audio-twin-faq').html, /Es kann sicher sein, wenn du/);
  assert.doesNotMatch(guidePage('de', 'audio-twin-faq').html, /Es kann es sein/);
});

test('safety guide: every place in the code it names exists, and the same places are named in every language', () => {
  const named = (locale: (typeof LOCALES)[number]): string[] => [...guidePage(locale, 'is-audio-twin-finder-safe').html.matchAll(new RegExp(`href="${REPO_URL}/blob/main/([^"]+)"`, 'g'))].map((m) => m[1]!);
  const english = named('en');
  assert.ok(english.length >= 8);
  for (const file of english) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `${file} exists in this repository`);
  for (const locale of LOCALES) assert.deepEqual(named(locale), english, `${locale}: the same claims, the same files`);
  for (const locale of LOCALES) {
    const html = guidePage(locale, 'is-audio-twin-finder-safe').html;
    assert.equal(html.match(/<h2>/g)?.length, 6, `${locale}: four questions, who runs it, and what no finder can promise`);
    assert.ok(html.includes(`href="${pagePath(locale, 'audio-twin-finders-compared')}"`), `${locale}: leads to the comparison`);
    assert.match(html, /connect-src 'self'/, `${locale}: names the rule that keeps screenshots on the device`);
  }
  // The statements about this site that are numbers must match the constants that enforce them, not just any number in the file.
  const en = guidePage('en', 'is-audio-twin-finder-safe').html, api = source('src/server/api.ts'), stand = source('src/domain/stand.ts');
  assert.match(en, new RegExp(`${/const CHAT_PER_HOUR = (\d+);/.exec(api)![1]} messages an hour`));
  assert.match(en, new RegExp(`at most ${/\.slice\(0, (\d+)\)\s*\.map\(\(\{ lon, lat, n \}\)/.exec(api)![1]} centres of a ${/Math\.floor\(p\.lon \/ (\d+)\)/.exec(api)![1]}° grid`));
  assert.match(en, new RegExp(`a country only from ${/MIN_PLACE = (\d+)/.exec(stand)![1]} cards, an artist or genre only from ${/MIN_NAME = (\d+)/.exec(stand)![1]}`));
  assert.match(en, /18 or older/);
  // The key: made on the server, stored there only as a hash, kept after the # of the link, but sent to the site to open the card, in a header and in a first-party cookie. The page may not say the server never gets it.
  const cookieDays = /KEY_COOKIE_DAYS = (\d+)/.exec(api)![1]!;
  assert.match(api, /Bearer /, 'the key authenticates in a header');
  assert.doesNotMatch(source('src/client/session.ts'), /HttpOnly/);
  for (const locale of LOCALES) {
    const html = guidePage(locale, 'is-audio-twin-finder-safe').html, first = html.slice(html.indexOf('<h2>'), html.indexOf('<h2>', html.indexOf('<h2>') + 4));
    assert.match(first, new RegExp(`\\b${cookieDays}\\b`), `${locale}: says how long the cookie with the key lives`);
    assert.match(first, /SHA-256/, `${locale}: says the server stores only a hash`);
    assert.match(first, /cookie|ciasteczk|çerez/i, `${locale}: says the key is sent to the site in a cookie`);
    assert.doesNotMatch(first, /never send|nie wysyła|nunca envían|nunca enviam|n’envoient jamais|non inviano mai|nooit naar een server sturen|nie an einen Server|hiçbir zaman sunucuya göndermez/i, `${locale}: no claim that no server gets the key`);
  }
  assert.match(source('docs/architecture.md'), /`wat_key` cookie/, 'the promises table names the cookie too');
  assert.doesNotMatch(source('docs/architecture.md'), /The only cookie remembers a language/);
});

test('llms.txt: plain text with only statements the code backs, and a link to every guide', () => {
  const text = llmsTxt('https://twin.example');
  assert.match(text, /^# Wrapped Audio Twin\n\n> /);
  for (const slug of [...NEW, 'audio-twin', 'audio-twin-not-showing', 'audio-twin-match', 'what-is-audio-twin'] as const) assert.ok(text.includes(`(https://twin.example${pagePath('en', slug)})`), slug);
  assert.ok(text.includes(`https://twin.example${pagePath('de', 'audio-twin-faq')}`), 'names where the other languages live');
  const files = [...text.matchAll(new RegExp(`${REPO_URL}/blob/main/([^)\\s.]+(?:\\.[a-z]+)?)`, 'g'))].map((m) => m[1]!);
  assert.ok(files.length >= 6);
  for (const file of files) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `${file} exists`);
  assert.doesNotMatch(text, /\(\/|twin\.example\/\//, 'one address, no doubled slash');
  assert.match(llmsTxt(''), /\]\(\/audio-twin-faq\/\)/, 'a build without a public address links by path, and claims no address');
  assert.doesNotMatch(llmsTxt(''), /https:\/\/twin\.example/);
  // Nothing the text says about this site contradicts the pages: nine languages, 18 or older, 180 days.
  assert.match(text, /nine languages/);
  assert.match(text, /180 days/);
  assert.match(homePath('de'), /de/);
});
