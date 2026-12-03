import test from 'node:test';
import assert from 'node:assert/strict';
import type { Status, StoredEntry } from '../src/domain/types.ts';
import { normalizeEntry } from '../src/server/entry.ts';
import { bestFor, buildStats, pairKey, same, statusFor } from '../src/domain/match.ts';
import type { Verdict } from '../src/domain/match.ts';

// A deterministic random population.
let seed = 7;
const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)] as T;
const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
const CITIES = [['ES', 41.39, 2.17, 'Barcelona'], ['DE', 52.52, 13.4, 'Berlin'], ['MX', 19.43, -99.13, 'Mexico City'], ['US', 40.71, -74.01, 'New York'], ['BR', -23.55, -46.63, 'São Paulo'], ['FR', 48.86, 2.35, 'Paris']] as const;
const ARTISTS = ['Taylor Swift', 'Bad Bunny', 'Karol G', 'Kendrick Lamar', 'Rosalía', 'SZA', 'Peso Pluma', 'Billie Eilish', 'Drake', 'The Weeknd', 'Feid', 'Dua Lipa'];

const make = (id: string, p: object): StoredEntry => ({ ...normalizeEntry({ contact: `@${id}`, alias: id, consent: { adult: true, store: true }, ...p }), id });
const randomPerson = (id: string): StoredEntry => {
  const [cc, lat, lon, label] = pick(CITIES);
  const [tcc, tlat, tlon, tlabel] = pick(CITIES);
  return make(id, {
    self: { country: cc, place: { label, lat: lat + rnd() * 0.3, lon: lon + rnd() * 0.3 }, age: 18 + Math.floor(rnd() * 30), sign: pick(SIGNS), listen: pick(['morning', 'afternoon', 'evening', 'latenight']), joined: { y: 2012 + Math.floor(rnd() * 12), m: 1 + Math.floor(rnd() * 12) }, artists: [pick(ARTISTS), pick(ARTISTS), pick(ARTISTS)], genres: ['pop'] },
    claim: { country: tcc, place: { label: tlabel, lat: tlat, lon: tlon }, age: 18 + Math.floor(rnd() * 30), sign: pick(SIGNS), listen: pick(['morning', 'evening']), joined: { y: 2015, m: 3 }, link: { artists: [pick(ARTISTS), pick(ARTISTS)], shared: 4, genre: 'pop' } },
  });
};
const crowd = Array.from({ length: 80 }, (_, i) => randomPerson(`crowd${i}`));

// A lives near Berlin, B near Barcelona. Each one's Wrapped shows the other.
const A = make('A', {
  self: { country: 'DE', place: { lat: 52.4, lon: 13.1 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, artists: ['Trueno', 'Kacey Musgraves', 'Lianne La Havas'], genres: ['latin r&b', 'indie soul'], songs: ['Dry Spell - Kacey Musgraves'] },
  claim: { country: 'ES', place: { label: 'Barcelona', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, link: { artists: ['Trueno', 'Kacey Musgraves'], shared: 5, genre: 'Latin R&B' }, gift: { title: 'Bby Wow', artist: 'Karol G', plays: 27 } },
});
const B = make('B', {
  self: { country: 'ES', place: { lat: 41.5, lon: 2.1 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, artists: ['Trueno', 'Kacey Musgraves', 'Karol G'], genres: ['latin r&b'], songs: ['BBY WOW - KAROL G'] },
  claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, link: { artists: ['Kacey Musgraves', 'Trueno'], shared: 5, genre: 'latin r&b' }, gift: { title: 'Dry Spell', artist: 'Kacey Musgraves' } },
});
// Very similar to B: same city, age, star sign and listening time. But not B.
const lookalike = make('lookalike', {
  self: { country: 'ES', place: { lat: 41.4, lon: 2.2 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2019, m: 2 }, artists: ['Rosalía', 'Bad Bunny'], genres: ['reggaeton'] },
  claim: { country: 'MX', place: { label: 'Mexico City', lat: 19.43, lon: -99.13 }, age: 25, sign: 'leo', link: { artists: ['Bad Bunny'] } },
});

const ids = (s: Status): string[] => s.links.map((l) => l.pair).sort();
const st = (u: StoredEntry, list: StoredEntry[], verdicts = new Map<string, Verdict>()): Status => statusFor(u, list, verdicts);

test('mutual twins find each other, the lookalike does not', () => {
  const list = [...crowd, A, B, lookalike];
  const a = st(A, list), b = st(B, list), l = st(lookalike, list);
  assert.deepEqual(ids(a), [pairKey('A', 'B')]);
  assert.equal(a.links[0]?.kind, 'mutual');
  assert.deepEqual(ids(b), [pairKey('A', 'B')]);
  assert.deepEqual(l.links, []);
});

test('when the real twin is missing, no similar person is shown as a substitute', () => {
  const list = [...crowd, A, lookalike];
  assert.deepEqual(st(A, list).links, []);
  assert.deepEqual(st(lookalike, list).links, []);
});

test('two equally fitting people: ambiguous, nobody is shown', () => {
  const clone: StoredEntry = { ...B, id: 'Bclone', claim: { ...B.claim, country: 'FR', place: null, age: 50 } };
  const list = [...crowd, A, B, clone];
  assert.deepEqual(st(A, list).links.filter((l) => l.kind !== 'inbound'), []);
});

test('one-way: the described person sees the request first, the searching person only after confirmation', () => {
  // C looks for B, B's twin is A. C stays visible to B; B becomes visible to C only after "that's me".
  const cClaim = { country: 'ES', place: { label: 'Barcelona', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, link: { artists: ['Karol G', 'Trueno'] }, gift: { title: 'Bby Wow', artist: 'Karol G' } };
  // A thin one-way card is not enough: accidental lookalikes would be indistinguishable from it.
  const thin = make('C', { self: { country: 'MX', age: 22, sign: 'leo' }, claim: { ...cClaim, link: { artists: ['Karol G'] }, gift: null } });
  assert.equal(st(B, [...crowd, A, B, thin]).links.filter((l) => l.kind === 'inbound').length, 0);

  const C = make('C', { self: { country: 'MX', age: 22, sign: 'leo' }, claim: cClaim });
  const list = [...crowd, A, B, C];
  const verdicts = new Map<string, Verdict>();
  const inbound = st(B, list, verdicts).links.find((l) => l.pair === pairKey('B', 'C'));
  assert.equal(inbound?.kind, 'inbound');
  assert.equal(inbound?.aboutMe?.card.age, 33);
  assert.equal(st(C, list, verdicts).links.length, 0, 'C sees nothing before the confirmation');

  verdicts.set(`${pairKey('B', 'C')}|B`, { confirm: 1, share: 1 });
  const c = st(C, list, verdicts);
  assert.equal(c.links.length, 1);
  assert.equal(c.links[0]?.kind, 'outbound');
  assert.equal(c.links[0]?.contact, null, 'contact only once C agrees as well');

  verdicts.set(`${pairKey('B', 'C')}|C`, { confirm: 1, share: 1 });
  assert.deepEqual(st(C, list, verdicts).links[0]?.contact, { alias: 'B', contact: '@B' });
});

test('contact only when both confirm and both share', () => {
  const list = [...crowd, A, B];
  const v = new Map<string, Verdict>();
  const p = pairKey('A', 'B');
  v.set(`${p}|A`, { confirm: 1, share: 1 });
  assert.equal(st(A, list, v).links[0]?.contact, null);
  v.set(`${p}|B`, { confirm: 1, share: 0 });
  assert.equal(st(A, list, v).links[0]?.contact, null);
  assert.equal(st(B, list, v).links[0]?.contact, null);
  v.set(`${p}|B`, { confirm: 1, share: 1 });
  assert.equal(st(A, list, v).links[0]?.contact?.contact, '@B');
  assert.equal(st(B, list, v).links[0]?.contact?.contact, '@A');
});

test('"That is not me" blocks the pair for good, in both directions', () => {
  const list = [...crowd, A, B];
  const v = new Map<string, Verdict>([[`${pairKey('A', 'B')}|B`, { confirm: 0, share: 0 }]]);
  assert.deepEqual(st(A, list, v).links, []);
  assert.deepEqual(st(B, list, v).links, []);
});

test('missing music data is no contradiction, typos are tolerated', () => {
  const sparse: StoredEntry = { ...B, self: { ...B.self, artists: [], genres: [], songs: [] } };
  assert.equal(st(A, [...crowd, A, sparse]).links.length, 1);
  assert.ok(same('Kacey Musgrave', 'Kacey Musgraves'));
  assert.ok(same('BBY WOW', 'Bby Wow'));
  assert.ok(same('Beyoncé (feat. JAY-Z)', 'beyonce'));
  assert.ok(!same('Drake', 'Drakeo'), 'short names need exact equality');
});

test('basics alone, without a rare detail, are not enough', () => {
  const vague: StoredEntry = { ...A, id: 'vague', claim: { ...A.claim, joined: null, link: { artists: [], shared: null, genre: null, song: null }, gift: { title: null, artist: null, plays: null } } };
  const list = [...crowd, vague, B];
  const r = bestFor(vague, list, buildStats(list), () => false);
  assert.equal(r.best?.x.id, 'B');
  assert.equal(r.valid, false);
});

test('validation: required fields and limits', () => {
  const consent = { adult: true, store: true };
  assert.throws(() => normalizeEntry({ consent, self: { country: 'DE', age: 17 }, claim: { country: 'ES' }, contact: 'x' }), /Your age/);
  assert.throws(() => normalizeEntry({ consent: { adult: false, store: true } }), /18/);
  assert.equal(normalizeEntry({ consent, self: { country: 'DE', age: 30 }, claim: { country: 'ES' } }).contact, '', 'a contact is only needed before contact opens');
  assert.throws(() => normalizeEntry({ consent, contact: 'x', self: { country: 'DE', age: 30 }, claim: {} }), /Without a location/);
  assert.throws(() => normalizeEntry({ consent, contact: 'x', self: { country: 'Germany', age: 30 }, claim: { country: 'ES' } }), /country code/);
  assert.throws(() => normalizeEntry({ consent, contact: 'x', self: { country: 'DE', age: 30, place: { lat: 91, lon: 0 } }, claim: { country: 'ES' } }), /latitude/);
  assert.throws(() => normalizeEntry({ consent, contact: 'x', self: { country: 'DE', age: 30, artists: 'Trueno' }, claim: { country: 'ES' } }), /list expected/);
  assert.throws(() => normalizeEntry(null), /missing/);
  const e = normalizeEntry({ consent, contact: ' @me ', lang: 'xx', self: { country: 'DE', age: 30, place: { lat: 52.5234, lon: 13.4114 }, songs: ['Dry Spell – Kacey Musgraves', 'Solo'] }, claim: { country: 'ES', place: { label: 'Bar\u0000celona' } } });
  assert.deepEqual(e.self.place, { label: null, lat: 52.5, lon: 13.4 }, 'a person\'s own place is rounded');
  assert.deepEqual(e.self.songs, [{ title: 'Dry Spell', artist: 'Kacey Musgraves' }, { title: 'Solo', artist: null }]);
  assert.equal(e.claim.place?.label, 'Bar celona', 'control characters never reach the database');
  assert.equal(e.contact, '@me');
  assert.equal(e.lang, 'en', 'an unknown language falls back to the default');
});
