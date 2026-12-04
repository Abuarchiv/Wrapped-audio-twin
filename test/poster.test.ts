// The story poster: what its text says (pure), and that text always fits its box.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fitText } from '../src/client/poster-fit.ts';
import type { Measure } from '../src/client/poster-fit.ts';
import { hasClues, posterClues } from '../src/client/poster-text.ts';
import { LOCALES } from '../src/domain/locales.ts';
import type { ClaimCard, Entry } from '../src/domain/types.ts';
import { MESSAGES } from '../src/i18n/index.ts';

const claim = (patch: Partial<ClaimCard> = {}): ClaimCard => ({
  country: 'ES', place: { label: 'Barcelona', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 },
  link: { artists: ['Trueno', 'Kacey Musgraves'], shared: 5, genre: 'Latin R&B', song: { title: 'Dry Spell', artist: 'Kacey Musgraves' } },
  gift: { title: 'Bby Wow', artist: 'Karol G', plays: 27 },
  ...patch,
});

const everything = (clues: ReturnType<typeof posterClues>): string => JSON.stringify(clues);

test('story poster: the twin card clues, in the viewer’s language, with the first artist named', () => {
  const clues = posterClues(claim(), MESSAGES.en, 'en');
  assert.deepEqual(clues.rows, [
    { label: 'Close to', value: 'Barcelona, Spain' },
    { label: 'Age', value: '33' },
    { label: 'Star sign', value: 'Virgo' },
    { label: 'Usually listens', value: 'Late night' },
    { label: 'Joined', value: 'June 2020' },
  ]);
  assert.equal(clues.hop, 'You two hop from Trueno to');
  const de = posterClues(claim({ place: { label: 'Barcelona, Spanien', lat: null, lon: null } }), MESSAGES.de, 'de');
  assert.equal(de.rows[0]?.value, 'Barcelona, Spanien', 'a label that already names the country is kept as it is');
  assert.equal(de.rows[2]?.value, 'Jungfrau');
  assert.match(de.hop ?? '', /Trueno/);
});

test('story poster: the second connection artist never appears, nor anything else that only the twin should know', () => {
  for (const locale of LOCALES) {
    const text = everything(posterClues(claim(), MESSAGES[locale], locale));
    assert.doesNotMatch(text, /Kacey|Musgraves/, `${locale}: second artist stays blank`);
    assert.doesNotMatch(text, /Latin R&B|Dry Spell|Bby Wow|Karol/, `${locale}: no genre, shared song or gift`);
  }
  // The saved card omits the empty first slot.
  const only = posterClues(claim({ link: { artists: ['Kacey Musgraves'], shared: null, genre: null, song: null } }), MESSAGES.en, 'en');
  assert.equal(only.hop, null);
  assert.doesNotMatch(everything(only), /Kacey/);
});

test('story poster: nothing about the poster’s owner can end up on it', () => {
  const own: Entry = {
    alias: 'Secret Alias', contact: '@owner_handle', email: 'owner@example.org', lang: 'en',
    self: { country: 'DE', place: { label: 'Hamburg', lat: 53.55, lon: 9.99 }, age: 51, sign: 'aries', listen: 'morning', joined: { y: 2011, m: 2 }, artists: ['Own Artist'], genres: ['Own Genre'], songs: [{ title: 'Own Song', artist: 'Own Artist' }] },
    claim: claim(),
  };
  // The function takes the claim only; the test pins that the owner's values cannot reach the output either way.
  const text = everything(posterClues(own.claim, MESSAGES.en, 'en'));
  for (const secret of ['Secret Alias', '@owner_handle', 'owner@example.org', 'Hamburg', 'Germany', 'Aries', 'Morning', '2011', '51', 'Own Artist', 'Own Genre', 'Own Song']) {
    assert.ok(!text.includes(secret), `${secret} must not appear`);
  }
});

test('story poster: missing fields are simply left out', () => {
  const sparse = posterClues(claim({ place: null, country: null, age: null, sign: null, listen: null, joined: { y: 2021, m: null }, link: { artists: [], shared: null, genre: null, song: null } }), MESSAGES.en, 'en');
  assert.deepEqual(sparse.rows, [{ label: 'Joined', value: '2021' }]);
  assert.equal(sparse.hop, null);
  assert.ok(hasClues(sparse));
  const country = posterClues(claim({ place: null }), MESSAGES.en, 'en');
  assert.deepEqual(country.rows[0], { label: 'Close to', value: 'Spain' }, 'only a country: the country is the place');
  const none = posterClues(claim({ place: null, country: null, age: null, sign: null, listen: null, joined: null, link: { artists: [], shared: null, genre: null, song: null } }), MESSAGES.en, 'en');
  assert.equal(hasClues(none), false, 'a card without any clue gets the clue-free poster');
});

test('story poster: every language has its texts', () => {
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    assert.ok(t.storyTitle.length > 0 && t.storyCall.length > 0 && t.posterClues.length > 0 && t.posterCluesHint.length > 0, locale);
    assert.match(t.storyHop('X'), /X/, `${locale}: the hop line names the artist`);
  }
});

// Roughly a wide display face: every character is 0.62 em wide.
const measure: Measure = (text, size) => Array.from(text).length * size * 0.62;
const BOX = { maxWidth: 800, maxSize: 52, minSize: 32, maxLines: 2 };

test('poster text fitting: short values keep the full size', () => {
  assert.deepEqual(fitText('Virgo', measure, BOX), { size: 52, lines: ['Virgo'] });
});

test('poster text fitting: long values shrink, then wrap, and always fit the box', () => {
  const cases = [
    'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch, United Kingdom',
    'Sankt Georgen im Schwarzwald am Hochrhein-Wiesental, Deutschland',
    'Pneumonoultramicroscopicsilicovolcanoconiosis',
    'São José dos Campos, Brasil',
    'Beyoncé, The Weeknd, Tyler, The Creator, Kendrick Lamar, Sabrina Carpenter and Chappell Roan and more',
  ];
  for (const text of cases) {
    const { size, lines } = fitText(text, measure, BOX);
    assert.ok(size >= BOX.minSize && size <= BOX.maxSize);
    assert.ok(lines.length >= 1 && lines.length <= BOX.maxLines, `${text}: ${lines.length} lines`);
    for (const line of lines) assert.ok(measure(line, size) <= BOX.maxWidth, `${text}: "${line}" is too wide at ${size}`);
  }
  const wrapped = fitText('Sankt Georgen im Schwarzwald, Deutschland', measure, BOX);
  assert.equal(wrapped.lines.length, 2, 'a medium text wraps instead of shrinking to the minimum');
  assert.ok(wrapped.size > BOX.minSize);
  const cut = fitText(cases[0] ?? '', measure, BOX);
  assert.match(cut.lines.join(' '), /…/, 'what cannot fit even at the smallest size is cut with an ellipsis');
});

test('story poster: the listening time is written the way Spotify’s card writes it, and the place once', () => {
  const listens = (time: ClaimCard['listen']) => posterClues(claim({ listen: time }), MESSAGES.en, 'en').rows.find((row) => row.label === 'Usually listens')?.value;
  assert.deepEqual(['morning', 'afternoon', 'evening', 'latenight'].map((t) => listens(t as ClaimCard['listen'])), ['Morning', 'Afternoon', 'Early evening', 'Late night']);
  assert.equal(posterClues(claim({ place: { label: 'Leipzig, Germany, Germany', lat: null, lon: null } }), MESSAGES.en, 'en').rows[0]?.value, 'Leipzig, Germany');
});
