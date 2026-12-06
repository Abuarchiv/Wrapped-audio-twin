// The guides about finders: the comparison of finder sites, the FAQ, the safety guide, and /llms.txt.
// What they say about this site must be true in the code, and what they say about other sites must stay dated, neutral and the same in every language.
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { llmsTxt } from '../scripts/prebuild.ts';
import { FINDERS, OURS, SEEN, cells, dateIn, finderList, finderTable } from '../src/content/guides/finders.ts';
import { guidePage, searchGuide } from '../src/content/guides/index.ts';
import { LOCALES, REPO_URL, SEARCH_GUIDE_SLUGS, buildDate, homePath, pagePath } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';
import { LEGAL, OPERATOR, legalOperator } from '../src/content/legal.ts';
import { securityHeaders } from '../src/server/headers.ts';
import { SAVE_RETRY_MS } from '../src/server/store.ts';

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

test('comparison: one row per finder, the same facts in every language, dated in the caption', () => {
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
    assert.equal(html.match(/<td>/g)?.length, FINDERS.length * 7, `${at}: seven cells next to each name`);
    for (const host of hosts) assert.ok(html.includes(`>${host}</a>`), `${at}: ${host}`);
    // All rows were read on one day: the caption says it once, and the lede says it too.
    assert.equal(html.split(dateIn(locale)).length - 1, 1, `${at}: the caption names the day it was read`);
    assert.doesNotMatch(html.replaceAll('{home}', ''), /\{[a-z]+\}|undefined/, `${at}: no open placeholder`);
    // Every other site's name opens that site; ours opens the home page of this language.
    assert.equal(html.match(/href="https:\/\/(?!github)[^"]+" rel="noopener"/g)?.length, FINDERS.length - 1, `${at}: links to the sites themselves`);
    // A narrow window gets the same facts as a line per site that opens: the name and its languages, then the other six facts and the link.
    const list = finderList(locale);
    assert.equal(list.match(/<details/g)?.length, FINDERS.length, `${at}: a line per finder`);
    assert.equal(list.match(/<dt>/g)?.length, FINDERS.length * 7, `${at}: the link and six facts behind each line`);
    for (const site of FINDERS) for (const text of cells(site, locale)) assert.ok(list.includes(text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')), `${at}/${site.host}: ${text}`);
    assert.equal(list.match(/href="https:\/\/(?!github)[^"]+" rel="noopener"/g)?.length, FINDERS.length - 1, `${at}: the list links the sites too`);
    assert.ok(list.startsWith('<div class="finders-list"><p class="caption">') && list.split(dateIn(locale)).length - 1 === 1, `${at}: the list names the day once`);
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
    assert.equal(html.match(/<h2>/g)?.length, 7, `${locale}: four questions, who runs it, what no finder can promise, and how to check it yourself`);
    assert.ok(html.includes(`href="${pagePath(locale, 'audio-twin-finders-compared')}"`), `${locale}: leads to the comparison`);
    assert.match(html, /connect-src 'self'/, `${locale}: names the rule that keeps screenshots on the device`);
  }
  // The statements about this site that are numbers must match the constants that enforce them, not just any number in the file.
  const en = guidePage('en', 'is-audio-twin-finder-safe').html, api = source('src/server/api.ts'), stand = source('src/domain/stand.ts');
  assert.match(en, new RegExp(`${/const CHAT_PER_HOUR = (\d+);/.exec(api)![1]} messages an hour`));
  assert.match(en, new RegExp(`at most ${/\.slice\(0, (\d+)\)\s*\.map\(\(\{ lon, lat \}\)/.exec(api)![1]} centres of a ${/Math\.floor\(p\.lon \/ (\d+)\)/.exec(api)![1]}° grid`));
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
  // The key kept for a retry: for one day after saving, encrypted. The texts say how long and how, the code holds them to it.
  assert.match(source('src/server/store.ts'), /export const SAVE_RETRY_MS = DAY_MS;/);
  assert.equal(SAVE_RETRY_MS, 86_400_000, 'one day');
  assert.match(api, /createCipheriv\('aes-256-gcm'/, 'encrypted, with a key made from the request id');
  const kept: Record<string, [RegExp, RegExp]> = {
    en: [/For (one|a) day after saving/, /encrypted/], de: [/Einen Tag lang nach dem Speichern/, /verschlüsselt/], es: [/Durante un día después de guardar/, /cifrad/],
    pt: [/Durante um dia depois de salvar/, /cifrad/], fr: [/Pendant un jour après l’enregistrement/, /chiffré/], it: [/Per un giorno dopo il salvataggio/, /cifrat/],
    nl: [/Een dag lang na het opslaan/, /versleuteld/], pl: [/Przez (jeden )?dzień po zapisaniu/, /zaszyfrowan/], tr: [/Kaydettikten sonra bir gün boyunca/, /şifrelenmiş/],
  };
  for (const locale of LOCALES) {
    const [day, sealed] = kept[locale] ?? [/^$/, /^$/];
    const guide = guidePage(locale, 'is-audio-twin-finder-safe').html, privacy = LEGAL[locale].privacy[1](legalOperator(locale));
    for (const [where, text] of [['safety guide', guide], ['privacy page', privacy]] as const) {
      assert.match(text, day, `${locale} ${where}: the key is kept for one day after saving`);
      assert.match(text, sealed, `${locale} ${where}: and kept encrypted`);
    }
  }
  assert.match(source('docs/architecture.md'), /`wat_key` cookie/, 'the promises table names the cookie too');
  assert.doesNotMatch(source('docs/architecture.md'), /The only cookie remembers a language/);
});

// The self-check tells a reader what they will see in their own browser and which lines of code to read. Every name and
// number in it comes from the code: a file that moves, a number that changes or a rule that loosens turns this red.
test('safety guide: the self-check names files that exist, the header the site sends, and the numbers the code keeps', async () => {
  const exists = (file: string): boolean => existsSync(new URL(`../${file}`, import.meta.url));
  const section = (locale: (typeof LOCALES)[number]): string => guidePage(locale, 'is-audio-twin-finder-safe').html.split('<h2>').at(-1)!.split('<aside class="invite" data-share-end')[0]!; // the share block that ends every guide is not part of it
  const scan = source('src/client/scan.ts'), api = source('src/server/api.ts'), store = source('src/server/store.ts');
  const csp = securityHeaders(false).find((h) => h.key === 'content-security-policy')!.value.split('; ');
  // The tab of the network view as Chrome, Edge and Firefox name it in each language (devtools-frontend and firefox-l10n, read 2026-12-05).
  const tab: Record<(typeof LOCALES)[number], string[]> = {
    en: ['Network'], de: ['Netzwerk', 'Netzwerkanalyse'], es: ['Red'], pt: ['Rede'], fr: ['Réseau'], it: ['Rete'], nl: ['Netwerk'], pl: ['Sieć'], tr: ['Ağ'],
  };
  const retention = /const RETENTION_DAYS = (\d+);/.exec(api)?.[1];
  assert.ok(retention, 'src/server/api.ts sets how long a card without a visit is kept');
  // A visit and a change both move `updated`, and the deletion goes by `updated`: "without a visit" is what the code does.
  assert.match(store, /async touch\(id, now\) \{[\s\S]*?UPDATE entries SET updated = \?/, 'a visit moves the date the deletion reads');
  assert.match(store, /async purge\(cutoff[^)]*\) \{[\s\S]*?FROM entries WHERE updated < \?/, 'the deletion takes the cards not visited since the cutoff');
  assert.match(api, /store\.purge\(now - RETENTION_DAYS \* DAY_MS\)|cutoff = now - RETENTION_DAYS \* DAY_MS/, 'the cutoff is RETENTION_DAYS back');
  // The key: hashed with SHA-256 before it is written, so the database never holds it in readable form.
  assert.match(api, /const hash = \(text: string\): string => createHash\('sha256'\)/);
  assert.match(api, /store\.insert\(id, hash\(token\)/, 'the key is written as its hash');
  // The short request the network view shows while reading: it only reads, and it carries nothing.
  assert.match(api, /route === 'GET \/api\/where'/);
  assert.match(source('src/client/api.ts'), /request<[^>]+>\('GET', '\/api\/where'\)/);
  for (const locale of LOCALES) {
    const html = section(locale), at = `${locale} self-check`;
    // 1. What the network view shows: the files of the reading tool, by the names the browser lists, all of them this site's own.
    const named = [...html.matchAll(/<code>([^<]+)<\/code>/g)].map((m) => m[1]!);
    for (const file of ['tesseract.min.js', 'worker.min.js']) {
      assert.ok(named.includes(file), `${at}: names ${file}`);
      assert.ok(exists(`public/vendor/tesseract/${file}`), `${at}: public/vendor/tesseract/${file} exists`);
      assert.ok(scan.includes(`\${base}${file}`), `${at}: src/client/scan.ts loads ${file}`);
    }
    assert.ok(named.includes('tesseract-core'), `${at}: names the engine by the start of its name`);
    assert.match(scan, /`\$\{base\}tesseract-core\$\{hasSimd\(\) \? '-simd' : ''\}-lstm\.wasm\.js`/, 'the engine is one of two files whose names start with tesseract-core');
    for (const file of ['tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js']) assert.ok(exists(`public/vendor/tesseract/${file}`), file);
    const own = new RegExp(`\\b${locale}: '(\\w+)'`).exec(/const OCR_LANGUAGE[^\n]+/.exec(scan)![0])?.[1];
    const models = named.filter((name) => name.endsWith('.traineddata.gz'));
    assert.deepEqual(models, ['eng.traineddata.gz', ...(own ? [`${own}.traineddata.gz`] : [])], `${at}: the language models this page language loads`);
    for (const model of models) assert.ok(exists(`public/vendor/tesseract/lang/${model}`), `${at}: ${model} exists`);
    assert.ok(named.includes('cities.txt') && exists('public/cities.txt') && scan.includes(`'/cities.txt'`), `${at}: cities.txt is loaded and exists`);
    assert.ok(named.includes('where/') && named.includes('blob:'), `${at}: names the short request and the pictures the browser makes itself`);
    // The list is not complete without the site's own page files and the logo of the card: they are named as a group, and are this site's too.
    assert.ok(named.includes('_next/') && exists('public/brand/mark-badge.png'), `${at}: says that page files under _next/ and a small logo appear as well`);
    assert.ok(tab[locale].every((name) => html.includes(name)), `${at}: the tab is called ${tab[locale].join(' / ')}`);
    assert.match(html, /F12/, `${at}: how to open the developer tools`);
    assert.match(html, /Cmd \+ Option \+ I/, `${at}: and on a Mac`);
    // 2. The policy: every directive the section quotes is one the site sends, and it quotes the two that keep pictures here.
    const quoted = named.filter((name) => /^[a-z-]+-src /.test(name));
    assert.deepEqual(quoted, ["default-src 'self'", "connect-src 'self'"], `${at}: quotes default-src and connect-src`);
    for (const directive of quoted) assert.ok(csp.includes(directive), `${at}: the site sends ${directive}`);
    assert.ok(named.includes('content-security-policy'), `${at}: names the header`);
    // 3. The code: the files linked, in this order, and the numbers they keep.
    const linked = [...html.matchAll(new RegExp(`href="${REPO_URL}/blob/main/([^"]+)"`, 'g'))].map((m) => m[1]!);
    assert.deepEqual(linked, ['src/server/headers.ts', 'src/server/api.ts', 'src/server/api.ts', 'src/server/store.ts', 'src/domain/chat.ts'], `${at}: the files that keep the promises`);
    for (const file of linked) assert.ok(exists(file), `${at}: ${file} exists`);
    assert.match(html, /SHA-256/, `${at}: names the hash function`);
    assert.equal(html.match(/\b\d{2,3}\b/g)?.filter((n) => n !== '256').join(), retention, `${at}: says ${retention} days, the number in src/server/api.ts, and no other number`);
    assert.match(html, /@/, `${at}: says that @ handles are refused`);
    // 4. Who runs it: the legal notice, which names the operator and how to reach them.
    assert.ok(html.includes(`href="${pagePath(locale, 'imprint')}"`), `${at}: leads to the legal notice`);
    const imprint = LEGAL[locale].imprint[1](legalOperator(locale));
    assert.ok(OPERATOR.name && imprint.includes(OPERATOR.name) && imprint.includes(OPERATOR.email), `${at}: the legal notice names the operator and an email address`);
  }
  // The phone step: offline reading fails only the very first time, because public/sw.js keeps none of the reading tool, and works
  // on later visits, once the page is open, because the browser keeps /vendor/ for good. The section says both; a change to either header turns this red.
  const { default: config } = await import('../next.config.ts');
  const vendor = (await config.headers?.() ?? []).find((rule) => rule.source.endsWith('/vendor/:path*'))?.headers.find((h) => h.key === 'cache-control')?.value;
  assert.equal(vendor, 'public, max-age=31536000, immutable', 'the reading tool is kept by the browser after the first time');
  assert.doesNotMatch(source('public/sw.js'), /vendor/, 'the service worker does not fetch the reading tool ahead of time');
  const later: Record<(typeof LOCALES)[number], RegExp> = {
    en: /very first time in a browser.*keeps it: on later visits, once the page is open/, de: /allerersten Mal in einem Browser.*sobald die Seite offen ist/,
    es: /primera vez en un navegador.*una vez abierta la página/, pt: /primeiríssima vez em um navegador.*com a página já aberta/,
    fr: /toute première fois dans un navigateur.*une fois la page ouverte/, it: /primissima volta in un browser.*una volta aperta la pagina/,
    nl: /allereerste keer in een browser.*zodra de pagina open is/, pl: /pierwszym razem w danej przeglądarce.*gdy strona jest już otwarta/,
    tr: /bir tarayıcıdaki ilk seferde.*sayfa açıldıktan sonra/,
  };
  for (const locale of LOCALES) assert.match(section(locale), later[locale], `${locale} self-check: offline fails only the very first time in a browser; later, with the page open, it reads offline`);
  // The chat filter refuses what the section says it refuses, and lets a plain message through.
  assert.ok(exists('src/domain/chat.ts'), 'src/domain/chat.ts exists');
  const { checkMessage } = await import('../src/domain/chat.ts');
  for (const text of ['see https://example.org', 'my insta is @bea', 'bea@example.org', 'call +49 151 2345 6789']) assert.equal(checkMessage(text), null, text);
  assert.equal(checkMessage('Same song on repeat since June'), 'Same song on repeat since June');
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
