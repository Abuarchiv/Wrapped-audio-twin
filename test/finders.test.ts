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
  assert.deepEqual(cells(FINDERS.find((f) => f.host === 'findyouraudiotwin.com')!, 'en').slice(4, 6), ['No ads seen; no paid extras seen', 'Not stated'], 'what a site does not say is "not stated"');
  assert.match(cells(FINDERS.find((f) => f.host === 'wrappedtwinfinder.com')!, 'en').join('|'), /Ads \(Google AdSense\); paid extras\|18\|8,367\+ cards/);
});

test('comparison: no judgement words about other sites, in any column or language of the English page', () => {
  const english = FINDERS.flatMap((f) => cells(f, 'en')).join(' ');
  assert.doesNotMatch(english, /\b(best|worst|better|worse|fake|scam|dishonest|trust|safe|unsafe|spam|synthetic|inflated)\b/i);
  const page = guidePage('en', 'audio-twin-finders-compared').html;
  assert.match(page, /ranks nobody/, 'says that it ranks nobody');
  assert.match(page, /your twin can only find you|can only find you on a site they use too/i, 'says why to add a card on more than one site');
  assert.match(page, /on more than one/i);
});

test('comparison: the row about this site is true in the code', () => {
  const us = FINDERS[0]!;
  assert.equal(us.languages, LOCALES.length, 'nine languages');
  assert.equal(us.age, 18, 'the form asks for 18 or older');
  assert.match(MESSAGES.en.errAge, /18/);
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
  // The statements about this site that are numbers must match the numbers in the code.
  const en = guidePage('en', 'is-audio-twin-finder-safe').html;
  assert.match(en, /30 messages an hour/);
  assert.match(source('src/domain/chat.ts') + source('src/server/api.ts'), /\b30\b/);
  assert.match(en, /at most 40 centres/);
  assert.match(source('src/domain/stand.ts'), /40/);
  assert.match(en, /18 or older/);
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
