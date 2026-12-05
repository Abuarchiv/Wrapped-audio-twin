import assert from 'node:assert/strict';
import test from 'node:test';
import { artistNames, standOf } from '../src/domain/stand.ts';
import type { Verdict } from '../src/domain/match.ts';
import type { Sign, StoredEntry } from '../src/domain/types.ts';

const HOUR = 3_600_000, NOW = 1_800_000_000_000;

function card(id: string, o: { country?: string; artists?: string[]; link?: string[]; genres?: string[]; sign?: Sign; age?: number } = {}): StoredEntry {
  const profile = { country: null, place: null, age: null, sign: null, listen: null, joined: null };
  return {
    id, alias: `name-${id}`, contact: `@${id}`, email: null, lang: 'en',
    self: { ...profile, country: o.country ?? null, age: o.age ?? null, sign: o.sign ?? null, artists: o.artists ?? [], genres: o.genres ?? [], songs: [] },
    claim: { ...profile, link: { artists: o.link ?? [], shared: null, genre: null, song: null }, gift: { title: null, artist: null, plays: null } },
  };
}
const many = (n: number, make: (i: number) => StoredEntry): StoredEntry[] => Array.from({ length: n }, (_, i) => make(i));

test('Stand: one card reveals nothing but that it exists', () => {
  const one = card('a', { country: 'DE', artists: ['Trueno'], genres: ['latin r&b'], sign: 'pisces', age: 29 });
  const stand = standOf([one], new Map([['a', NOW - HOUR]]), new Map(), NOW);
  assert.deepEqual(stand, { day: 1, week: 1, latest: NOW - HOUR, twins: 0, countries: 1, places: [], artists: [], genres: [], sign: null, listen: null, age: null });
  assert.doesNotMatch(JSON.stringify(stand), /DE|Trueno|latin|pisces|29|name-a|@a/);
});

test('Stand: a country shows from three cards, an artist or genre from five, counted once per card', () => {
  const cards = [
    ...many(3, (i) => card(`de${i}`, { country: 'DE', artists: ['trueno', 'trueno '], link: ['TRUENO'] })), // one card, one vote
    ...many(2, (i) => card(`br${i}`, { country: 'BR', artists: ['Trueno'], genres: ['Latin R&B'] })),
    ...many(5, (i) => card(`us${i}`, { country: 'US', artists: [i < 2 ? 'rosalía' : 'Rosalía'], genres: ['latin r&b'] })),
  ];
  const stand = standOf(cards, new Map(), new Map(), NOW);
  assert.deepEqual(stand.places, [['US', 5], ['DE', 3]], 'Brazil has two cards: too few to name');
  assert.equal(stand.countries, 3);
  assert.deepEqual(stand.artists, [['Rosalía', 5], ['Trueno', 5]], 'repeats within a card do not add up; a spelling with capitals wins over one typed small');
  assert.deepEqual(stand.genres, [['latin r&b', 7]], 'genres are written small');
});

test('Stand: lists stop at five, and a name too long to be an artist never shows', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f', 'x'.repeat(41)];
  const stand = standOf(many(6, (i) => card(`c${i}`, { artists: names.slice(i === 0 ? 1 : 0) })), new Map(), new Map(), NOW);
  assert.deepEqual(stand.artists.map(([name]) => name), ['b', 'c', 'd', 'e', 'f'], '"a" is on five cards, the others on six');
});

test('Stand: new cards by day and week, the newest one, and pairs where both said yes', () => {
  const cards = many(4, (i) => card(`c${i}`));
  const created = new Map([['c0', NOW - HOUR], ['c1', NOW - 30 * HOUR], ['c2', NOW - 8 * 24 * HOUR]]); // c3: unknown age
  const yes: Verdict = { confirm: 1, share: 1 }, no: Verdict = { confirm: 0, share: 0 };
  const verdicts = new Map([['c0:c1|c0', yes], ['c0:c1|c1', yes], ['c2:c3|c2', yes], ['c2:c3|c3', no], ['c0:c2|c0', yes]]);
  const stand = standOf(cards, created, verdicts, NOW);
  assert.deepEqual([stand.day, stand.week, stand.latest, stand.twins], [1, 2, NOW - HOUR, 1]);
});

test('Stand: star sign, listening time and age only speak for a crowd', () => {
  const few = standOf(many(9, (i) => card(`c${i}`, { sign: 'leo', age: 20 + i })), new Map(), new Map(), NOW);
  assert.deepEqual([few.sign, few.age], [null, null]);
  const crowd = standOf(many(11, (i) => card(`c${i}`, { sign: i < 3 ? 'leo' : i < 5 ? 'virgo' : SIGN_REST[i - 5] ?? 'aries', age: 20 + i })), new Map(), new Map(), NOW);
  assert.deepEqual([crowd.sign, crowd.age, crowd.listen], ['leo', 25, null]);
});
const SIGN_REST: Sign[] = ['aries', 'taurus', 'gemini', 'cancer', 'libra', 'scorpio'];

test('Artist names for suggestions: the floor of the public totals, one spelling, the most named first', () => {
  const cards = [
    ...many(5, (i) => card(`a${i}`, { artists: [i < 2 ? 'rosalía' : 'Rosalía'], link: ['Trueno'] })),
    ...many(4, (i) => card(`b${i}`, { artists: ['Only Four'] })),
    ...many(6, (i) => card(`c${i}`, { link: ['Trueno', 'x'.repeat(41)] })),
  ];
  assert.deepEqual(artistNames(cards), ['Trueno', 'Rosalía'], 'four cards are too few to name, a name too long for an artist never shows, and the spelling is the one the totals use');
  assert.deepEqual(artistNames(cards, 1), ['Trueno'], 'the list is cut at its limit');
  assert.deepEqual(artistNames(many(4, (i) => card(`d${i}`, { artists: ['Trueno'] }))), [], 'nothing below the floor, whatever the limit');
});

test('Artist names and totals: a name that points elsewhere gets no votes, however many cards write it', () => {
  const ads = ['Free tix: tix-scam.example/x', 'follow @someone', 'call +49 170 1234567', 'mail me bea at gmail dot com', 'https://tix.example'];
  const cards = many(5, (i) => card(`a${i}`, { artists: [...ads, 'Blink-182'], link: ['21 Savage', 'The 1975'] }));
  assert.deepEqual(artistNames(cards).sort(), ['21 Savage', 'Blink-182', 'The 1975'], 'names with digits are artists; links, handles and numbers to call are not');
  assert.deepEqual(standOf(cards, new Map(), new Map(), NOW).artists.map(([name]) => name).sort(), ['21 Savage', 'Blink-182', 'The 1975'], 'the pulse shows the same');
});

test('Artist names: the list is short, so that it says little about the cards behind it', () => {
  // Ten artists a card, fifteen cards of five apiece: 150 names that each reach the floor.
  const cards = Array.from({ length: 15 }, (_, g) => many(5, (i) => card(`g${g}-${i}`, { artists: Array.from({ length: 10 }, (_, k) => `Band ${g * 10 + k}`) }))).flat();
  assert.equal(artistNames(cards).length, 100, 'at most one hundred');
  assert.equal(artistNames(cards, 150).length, 150, 'the cut is the limit, not the floor');
});
