import assert from 'node:assert/strict';
import test from 'node:test';
import { standOf } from '../src/domain/stand.ts';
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

test('News since a visit: cards added since then, and how many name the twin\'s country, from three on', async () => {
  const { newsSince } = await import('../src/domain/stand.ts');
  const me = { ...card('me', { country: 'DE' }), claim: { ...card('me').claim, country: 'IS' } };
  const day = 24 * HOUR;
  const cards = [
    me, card('old', { country: 'IS' }),
    ...many(3, (i) => card(`is${i}`, { country: 'IS' })), ...many(2, (i) => card(`no${i}`, { country: 'NO' })),
  ];
  const created = new Map<string, number>([['me', NOW - 9 * day], ['old', NOW - 8 * day], ['is0', NOW - 3 * day], ['is1', NOW - 2 * day], ['is2', NOW - day / 2], ['no0', NOW - 2 * day], ['no1', NOW - HOUR]]);
  assert.deepEqual(newsSince(cards, created, me, NOW - 5 * day), { added: 5, inCountry: 3, country: 'IS' }, 'the own card and older cards are not news');
  assert.deepEqual(newsSince(cards, created, me, NOW - 2.5 * day), { added: 4, inCountry: null, country: 'IS' }, 'two cards from Iceland are too few to name: no number at all');
  assert.deepEqual(newsSince(cards, created, me, NOW), { added: 0, inCountry: null, country: 'IS' });
  const noCountry = { ...me, claim: { ...me.claim, country: null } };
  assert.deepEqual(newsSince(cards, created, noCountry, NOW - 5 * day), { added: 5, inCountry: null, country: null }, 'a twin card without a country has no country to count');
  assert.equal(JSON.stringify(newsSince(cards, created, me, NOW - 5 * day)).includes('name-'), false);
});
