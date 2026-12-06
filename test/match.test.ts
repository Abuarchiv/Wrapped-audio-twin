import test from 'node:test';
import assert from 'node:assert/strict';
import type { Status, StoredEntry } from '../src/domain/types.ts';
import { normalizeEntry } from '../src/server/entry.ts';
import { answers, answersCandidate, answersGift, bestFor, buildStats, ONE_WAY_OFFERS, oneWayFits, pairKey, plausible, prepare, same, score, statusFor } from '../src/domain/match.ts';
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
  const cClaim = { country: 'ES', place: { label: 'Barcelona', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, link: { artists: ['Karol G', 'Trueno'], genre: 'latin r&b' }, gift: { title: 'Bby Wow', artist: 'Karol G' } };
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
  assert.equal(c.links[0]?.connected, false, 'the chat only once C agrees as well');

  verdicts.set(`${pairKey('B', 'C')}|C`, { confirm: 1, share: 1 });
  assert.equal(st(C, list, verdicts).links[0]?.connected, true);
});

test('connected only when both confirm and both share; no contact detail is ever part of a link', () => {
  const list = [...crowd, A, B];
  const v = new Map<string, Verdict>();
  const p = pairKey('A', 'B');
  v.set(`${p}|A`, { confirm: 1, share: 1 });
  assert.equal(st(A, list, v).links[0]?.connected, false);
  v.set(`${p}|B`, { confirm: 1, share: 0 });
  assert.equal(st(A, list, v).links[0]?.connected, false);
  assert.equal(st(B, list, v).links[0]?.connected, false);
  v.set(`${p}|B`, { confirm: 1, share: 1 });
  assert.equal(st(A, list, v).links[0]?.connected, true);
  assert.equal(st(B, list, v).links[0]?.connected, true);
  assert.equal(JSON.stringify(st(A, list, v)).includes('@B'), false);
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

// --- The connection card as evidence ---------------------------------------------------------------------------------
// Two people in different countries. Each one's Wrapped shows the other, and both see the same connection card.
const PARIS = { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 31, sign: 'virgo', listen: 'latenight', joined: { y: 2018, m: 11 } };
const BERLIN = { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.41 }, age: 29, sign: 'pisces', listen: 'morning', joined: { y: 2016, m: 4 } };
const card = (artists: string[], more: object = {}): object => ({ artists, shared: 6, genre: 'Indie', ...more });
/** Sparse on purpose: the required country and age, nothing else. */
const sparsePair = (artistsP: string[], artistsQ: string[]): [StoredEntry, StoredEntry] => [
  make('P', { self: { country: 'DE', age: 29 }, claim: { ...PARIS, link: card(artistsP) } }),
  make('Q', { self: { country: 'FR', age: 31 }, claim: { ...BERLIN, link: card(artistsQ) } }),
];

test('connection cards that agree find a pair even when both gave almost nothing about themselves', () => {
  const [P, Q] = sparsePair(['Neon Heron', 'Paper Orbit'], ['Neon Heron', 'Paper Orbit']);
  const list = [...crowd, P, Q];
  const p = st(P, list), q = st(Q, list);
  assert.deepEqual(ids(p), [pairKey('P', 'Q')]);
  assert.equal(p.links[0]?.kind, 'mutual');
  assert.deepEqual(ids(q), [pairKey('P', 'Q')]);
  assert.equal(p.links[0]?.aboutMe?.checks.cardPair, 'agree', 'the per-field explanation names the connection card');
  // Without the connection card the same basics are far too thin: lots of people are 29 in Germany.
  const [P0, Q0] = sparsePair([], []);
  assert.deepEqual(st(P0, [...crowd, P0, Q0]).links, []);
  // One of the two artists is not enough for the pair rule.
  const [P1, Q1] = sparsePair(['Neon Heron', 'Paper Orbit'], ['Neon Heron', 'Other Name']);
  assert.deepEqual(st(P1, [...crowd, P1, Q1]).links.filter((l) => l.kind !== 'inbound'), []);
});

test('the artist pair has no order, typos are tolerated', () => {
  const [P, Q] = sparsePair(['Neon Heron', 'Paper Orbit'], ['paper orbit', 'Neon Heron']);
  assert.equal(st(P, [...crowd, P, Q]).links[0]?.kind, 'mutual');
  const [P2, Q2] = sparsePair(['Neon Heron', 'Paper Orbit'], ['Neon Heron', 'Paper Orbitt']);
  assert.equal(st(P2, [...crowd, P2, Q2]).links[0]?.kind, 'mutual');
  const stats = buildStats([P, Q]);
  assert.equal(score(prepare(P, stats), Q).cardAgree, true);
  assert.equal(score(prepare(Q, stats), P).cardAgree, true);
});

test('a twin in the same country is counter-evidence unless the connection card agrees fully', () => {
  const stats = buildStats([]);
  const claimAbout = (self: object, claim: object): StoredEntry => make('S', { self, claim });
  const link = card(['Neon Heron', 'Paper Orbit']);
  const origin = (country: string, linkCard: object): StoredEntry => claimAbout({ country, age: 29 }, { country: 'DE', age: 31, link: linkCard });
  const twin = claimAbout({ country: 'DE', age: 31 }, { country: 'FR', age: 29, link });
  const abroad = claimAbout({ country: 'DE', age: 31 }, { country: 'FR', age: 29, link });

  // The origin lives in DE as well: the twin cannot be in the same country.
  const same1 = score(prepare(origin('DE', card(['Neon Heron', 'Paper Orbit'], { shared: 9 })), stats), twin);
  const apart = score(prepare(origin('FR', card(['Neon Heron', 'Paper Orbit'], { shared: 9 })), stats), abroad);
  assert.equal(same1.fields.find((f) => f.f === 'sameCountry')?.o, 'disagree');
  assert.ok(same1.contradictions >= 2, 'counts as a strong contradiction');
  assert.ok(same1.bits < apart.bits - 4, 'and costs bits');
  // A card that disagrees on the shared count does not agree fully, so the rule stays.
  const mismatch = score(prepare(origin('DE', link), stats), twin);
  assert.equal(mismatch.fields.some((f) => f.f === 'sameCountry'), false, 'agreeing fully (pair and count) lifts the rule');
  assert.equal(mismatch.contradictions, 0);

  // End to end: the same pair found abroad is not found in one country, unless the cards agree fully.
  const inSpain = (id: string, age: number, sharedCount: number): StoredEntry => make(id, {
    self: { country: 'ES', age }, claim: { country: 'ES', age: age === 29 ? 31 : 29, link: card(['Neon Heron', 'Paper Orbit'], { shared: sharedCount }) },
  });
  const R = inSpain('R', 29, 6);
  assert.equal(st(R, [...crowd, R, inSpain('S', 31, 6)]).links.length, 1, 'same country, but the cards agree fully');
  assert.deepEqual(st(R, [...crowd, R, inSpain('S', 31, 3)]).links, [], 'same country and the cards differ');
});

// A pair whose connection cards are identical, with everything Wrapped shows about each other and each one's own details.
const RARE = { artists: ['Mdou Moctar', 'Khruangbin'], shared: 8, genre: 'psychedelic rock', song: { title: 'Afrique Victime', artist: 'Mdou Moctar' } };
const rarePair = (slipA: object = {}, slipB: object = {}, linkB: object = RARE): [StoredEntry, StoredEntry] => [
  make('RA', { self: { country: 'DE', place: { lat: 52.5, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, artists: ['Mdou Moctar'], ...slipA }, claim: { country: 'ES', place: { label: 'Barcelona', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, link: RARE } }),
  make('RB', { self: { country: 'ES', place: { lat: 41.4, lon: 2.2 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, artists: ['Khruangbin'], ...slipB }, claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, link: linkB } }),
];

test('the genre is named differently in two languages, and a count read one off: no evidence against a pair that agrees on the artists', () => {
  const stats = buildStats(crowd);
  const [P, Q] = sparsePair(['Neon Heron', 'Paper Orbit'], ['Neon Heron', 'Paper Orbit']);
  const withCard = (e: StoredEntry, more: object): StoredEntry => ({ ...e, claim: { ...e.claim, link: { ...e.claim.link, ...more } } });
  const bitsOf = (q: StoredEntry): number => score(prepare(P, stats), q).bits;
  const noGenre = bitsOf(withCard(Q, { genre: null, shared: null }));
  const translated = score(prepare(withCard(P, { genre: 'Indie' }), stats), withCard(Q, { genre: 'Indie alternativo' }));
  assert.notEqual(translated.fields.find((f) => f.f === 'cardGenre')?.o, 'disagree');
  assert.equal(translated.bits - bitsOf(withCard(Q, { genre: null, shared: 6 })), 0, 'a translated genre name weighs nothing');
  const slip = score(prepare(P, stats), withCard(Q, { genre: null, shared: 7 }));
  assert.equal(slip.cardAgree, true);
  assert.ok(Math.abs(slip.bits - noGenre) < 1e-9, 'one off is a reading slip, it weighs nothing');
  // A count far off still counts against the pair, and a pair that does not agree keeps counting genre and count against it.
  assert.ok(score(prepare(P, stats), withCard(Q, { genre: null, shared: 40 })).bits < noGenre - 2);
  const other = (artists: string[]): StoredEntry => withCard(Q, { artists, genre: 'Indie alternativo', shared: 7 });
  const stranger = score(prepare(withCard(P, { genre: 'Indie' }), stats), other(['Some Band', 'Other Act']));
  assert.equal(stranger.fields.find((f) => f.f === 'cardGenre')?.o, 'disagree');
  assert.equal(stranger.fields.find((f) => f.f === 'cardShared')?.o, 'disagree');
});

test('two wrong own details do not lose a pair whose connection cards agree completely', () => {
  const slipped = (a: object, b: object): [StoredEntry, StoredEntry] => rarePair(a, b);
  const wrong = { listen: 'morning', joined: { y: 2017, m: 9 } }; // listening time and join year typed wrong
  const wrongB = { listen: 'afternoon', joined: { y: 2021, m: 6 } };
  for (const [a, b] of [rarePair(), rarePair({}, wrongB), slipped(wrong, wrongB)]) {
    const list = [...crowd, a, b];
    assert.equal(st(a, list).links[0]?.pair, pairKey('RA', 'RB'), 'the pair is shown to the first person');
    assert.equal(st(b, list).links[0]?.pair, pairKey('RA', 'RB'), 'and to the second');
  }
  // Three wrong details, one more than the rule allows, or a count that disagrees: not shown.
  const [a3, b3] = rarePair({}, { ...wrongB, age: 40 });
  assert.deepEqual(st(b3, [...crowd, a3, b3]).links, []);
  const [a4, b4] = rarePair(wrong, wrongB, { ...RARE, shared: 3 });
  assert.deepEqual(st(a4, [...crowd, a4, b4]).links.filter((l) => l.kind !== 'inbound'), []);
});

test('candidates: loosely fitting cards with an artist pair are offered with a check question and no private data', () => {
  const U = make('U', { self: { country: 'DE', age: 29, sign: 'pisces' }, claim: { ...PARIS, age: 50, link: card(['Neon Heron', 'Paper Orbit']) } });
  const X = make('X', {
    alias: 'Xaver-secret', contact: '@xaver-secret',
    self: { ...PARIS, age: 44, listen: 'morning', artists: ['Own Secret Artist'], songs: ['Private Song - Own Secret Artist'] },
    claim: { ...BERLIN, listen: null, link: { artists: ['Paper Orbit', 'Neon Heron'], shared: 7, genre: 'Secret Genre', song: { title: 'Secret Song', artist: 'Neon Heron' } }, gift: { title: 'Secret Gift', artist: 'Neon Heron', plays: 99 } },
  });
  const noPair = make('N', { self: PARIS, claim: { ...BERLIN, link: { artists: ['Neon Heron'] } } });
  const list = [...crowd, U, X, noPair];
  const s = st(U, list);
  assert.deepEqual(s.links, [], 'too loose to be shown as a connection');
  assert.equal(s.candidates.length, 1, 'the card without a pair is never offered');
  const [c] = s.candidates;
  assert.equal(c?.pair, pairKey('U', 'X'));
  assert.equal(c?.artist, 'Neon Heron', 'the artist U\'s own card names is shown, in U\'s typed order');
  // The card also names a place and a join date; U typed neither, so the offer shows neither.
  assert.deepEqual(c?.card, { country: 'DE', place: null, age: 29, sign: 'pisces', listen: null, joined: null }, 'only U\'s own facts that the card says the same about');
  assert.deepEqual(c?.checks, { country: 'agree', age: 'agree', sign: 'agree' });
  const shown = JSON.stringify(s.candidates);
  for (const secret of ['Paper Orbit', 'Secret', 'Xaver', 'xaver', 'Own Secret', 'Private Song', 'Paris', '"shared"', '99']) assert.ok(!shown.includes(secret), `candidate must not contain ${secret}`);
  assert.equal(Object.keys(c?.checks ?? {}).some((k) => k.startsWith('card') || k.startsWith('link')), false, 'no check may reveal anything about the hidden artist');

  assert.equal(answersCandidate(X, 'Paper Orbit', 'neon heron'), true);
  assert.equal(answersCandidate(X, 'Paper Orbit', 'Paper Orbit'), false, 'the artist shown is not the answer');
  assert.equal(answersCandidate(X, 'Neon Heron', 'Paper Orbit'), true, 'the answer is the other artist than the one shown, whichever that is');
  assert.equal(answersCandidate(X, 'Paper Orbit', 'Neon Heron X'), false);
  assert.equal(answersCandidate(X, '', 'Neon Heron'), false, 'with no artist shown there is no artist question');
  assert.equal(answersCandidate(noPair, 'Paper Orbit', 'Neon Heron'), false);

  // After "not me" the card is gone for good, from both sides.
  const blocked = new Map<string, Verdict>([[`${pairKey('U', 'X')}|U`, { confirm: 0, share: 0 }]]);
  assert.deepEqual(st(U, list, blocked).candidates, []);
  // After the right answer it is a link, no longer a candidate.
  const claimed = new Map<string, Verdict>([[`${pairKey('U', 'X')}|U`, { confirm: 1, share: 0 }]]);
  const after = st(U, list, claimed);
  assert.deepEqual(after.candidates, []);
  assert.equal(after.links[0]?.kind, 'inbound');
  assert.equal(st(X, list, claimed).links[0]?.kind, 'outbound', 'X now sees a person who said "that is me"');
});

// Spotify says twins are not necessarily mutual: A's card describes B while B's own card describes somebody else. B can
// see A's card as "about me", but the second connection artist is not on any card of B, so what B can name is the song
// that A's Wrapped gifted from B's own top tracks.
// B's own top artists hold the second artist on A's connection card, as a card lists the artists its twins share. A city and its
// country count once, so B's details alone fall a little short of the bar of a card that is another one (19.4 bits of 20).
const WHERE_B = { country: 'DE', place: { lat: 52.4, lon: 13.1 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, artists: ['Paper Orbit'] };
const ABOUT_B = { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 } };
const THEIR_LINK = { artists: ['Neon Heron', 'Paper Orbit'], shared: 7, genre: 'Indie', song: { title: 'Shared Song', artist: 'Paper Orbit' } };
const GIFT = { title: 'Afterlight', artist: 'Neon Heron', plays: 40 };
const oneWayB = (self: object = WHERE_B): StoredEntry => make('OB', { self, claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 31, link: { artists: ['Trueno', 'Kacey Musgraves'], shared: 5, genre: 'Latin R&B', song: { title: 'Other Song', artist: 'Trueno' } } } });
const oneWayA = (id: string, claim: object = {}, age = 40): StoredEntry => make(id, { self: { country: 'ES', age }, claim: { ...ABOUT_B, link: THEIR_LINK, gift: GIFT, ...claim } });

test('one-way: a card that describes someone else\'s own details is offered behind the gifted song, never shown as a connection', () => {
  const OB = oneWayB(), OA = oneWayA('OA');
  const list = [...crowd, OB, OA];
  const s = st(OB, list);
  const r = score(prepare(OA, buildStats(list)), OB);
  assert.deepEqual([plausible(r, list.length), oneWayFits(r, list.length)], [false, true], 'the differing cards cost more than a possible twin may lose: the new rule offers what the old one hid');
  assert.deepEqual(s.links, [], 'a differing connection card keeps this from being a connection');
  assert.equal(s.candidates.length, 1);
  const [c] = s.candidates;
  assert.equal(c?.pair, pairKey('OA', 'OB'));
  assert.equal(c?.ask, 'song');
  assert.equal(c?.artist, '', 'the offer shows nothing of the card\'s music');
  // B gave the place as coordinates without a name: it fits, but there is no name of B's own to show.
  assert.deepEqual(c?.card, { country: 'DE', place: null, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 } }, 'only the viewer\'s own facts that the card says the same about');
  const shown = JSON.stringify(s.candidates);
  for (const secret of ['Afterlight', 'Neon Heron', 'Paper Orbit', 'Indie', 'Shared Song', 'shared', 'plays', 'gift']) assert.ok(!shown.includes(secret), `the offer must not contain ${secret}`);
  assert.equal(Object.keys(c?.checks ?? {}).some((k) => k.startsWith('card') || k.startsWith('link') || k.startsWith('gift')), false);

  // The card's owner is told nothing: no link, no offer, nothing of B.
  const a = st(OA, list);
  assert.deepEqual([a.links, a.candidates], [[], []]);
  // Only after B has claimed the card does A see B, as for every other pair: A still has to say yes.
  const claimed = new Map<string, Verdict>([[`${pairKey('OA', 'OB')}|OB`, { confirm: 1, share: 0 }]]);
  const after = st(OA, list, claimed).links[0];
  assert.deepEqual([after?.kind, after?.them.confirm, after?.me.confirm, after?.connected], ['outbound', 1, null, false]);
  assert.equal(st(OB, list, claimed).links[0]?.kind, 'inbound');
});

test('one-way: the check is the gifted song, by title or as "Title – Artist", and nothing else on the card answers it', () => {
  const OA = oneWayA('OA');
  for (const right of ['Afterlight', ' afterlight ', 'AFTERLIGHT – Neon Heron', 'Afterlight - neon heron', 'Afterligh']) assert.equal(answersGift(OA, right), true, right);
  for (const wrong of ['', 'Neon Heron', 'Paper Orbit', 'Shared Song', 'Afterlight – Paper Orbit', 'Afterlight - Neon Heron - Live', 'Light', 'After']) assert.equal(answersGift(OA, wrong), false, wrong);
  assert.equal(answersGift(oneWayA('NG', { gift: { title: null, artist: 'Neon Heron' } }), 'Neon Heron'), false, 'a card without a gifted song has no such question');
  assert.equal(answersGift(oneWayA('TA', { gift: { title: 'Afterlight', artist: null } }), 'Afterlight - Anyone'), true, 'without an artist on the card the title decides');
  const song = { ask: 'song', artist: '' } as const;
  assert.equal(answers(OA, song, 'Afterlight'), true);
  assert.equal(answers(OA, song, 'Paper Orbit'), false);
  assert.equal(answers(OA, { ask: 'artist', artist: 'Neon Heron' }, 'Paper Orbit'), true, 'the artist question stays the artist question');
  assert.equal(answers(OA, { ask: 'artist', artist: 'Neon Heron' }, 'Afterlight'), false);
});

test('one-way: no gifted song, no offer; a card that fits too loosely, or fits two people alike, is not offered', () => {
  const OB = oneWayB();
  assert.deepEqual(st(OB, [...crowd, OB, oneWayA('NoGift', { gift: undefined })]).candidates, [], 'there is nothing B could name');
  assert.deepEqual(st(OB, [...crowd, OB, oneWayA('Loose', { age: 33, listen: 'morning' })]).candidates, [], 'two details differ');
  const thin = oneWayB({ country: 'DE', age: 29 });
  assert.deepEqual(st(thin, [...crowd, thin, oneWayA('Thin')]).candidates, [], 'country and age alone are no evidence');
  // Somebody else who gave the same details: the card does not point at one person, so it is offered to neither.
  // (Another person: the same details, and another twin. The same details with the same twin would be one person's second card.)
  const twin = make('OB2', { self: WHERE_B, claim: { country: 'ES', place: { label: 'Madrid', lat: 40.42, lon: -3.7 }, age: 52, link: { artists: ['Silver Grid', 'Drift'], shared: 5, genre: 'Latin R&B', song: { title: 'Other Song', artist: 'Trueno' } } } });
  const list = [...crowd, OB, twin, oneWayA('OA')];
  assert.deepEqual([st(OB, list).candidates, st(twin, list).candidates], [[], []]);
  // A card whose owner shares B's own country does not describe a twin.
  assert.deepEqual(st(OB, [...crowd, OB, make('Home', { self: { country: 'DE', age: 29 }, claim: { ...ABOUT_B, link: THEIR_LINK, gift: GIFT } })]).candidates, []);
});

test('one-way: nobody sees a long list of strangers', () => {
  const OB = oneWayB();
  // Four people (their own ages are far apart: two cards of one age and one twin would be one person's two cards).
  const cards = [oneWayA('OA1'), oneWayA('OA2', {}, 45), oneWayA('OA3', {}, 50), oneWayA('OA4', { sign: 'pisces', link: { ...THEIR_LINK, artists: ['Silver Grid', 'Drift'] } }, 55)];
  const s = st(OB, [...crowd, OB, ...cards]);
  assert.equal(s.candidates.length, ONE_WAY_OFFERS);
  assert.ok(s.candidates.every((c) => c.ask === 'song'));
  // Best fits first, then the card with the smaller id: the same list on every visit.
  assert.deepEqual(s.candidates.map((c) => c.pair), [pairKey('OA1', 'OB'), pairKey('OA2', 'OB')]);
  // Cards the person said "not me" to make room for the next.
  const no = new Map<string, Verdict>([[`${pairKey('OA1', 'OB')}|OB`, { confirm: 0, share: 0 }]]);
  assert.deepEqual(st(OB, [...crowd, OB, ...cards], no).candidates.map((c) => c.pair), [pairKey('OA2', 'OB'), pairKey('OA3', 'OB')]);
});

test('one-way: a person who saved the card that describes B twice is offered to B once, and a person who saved themselves twice does not hide B\'s card from B', () => {
  const OB = oneWayB();
  const s = st(OB, [...crowd, OB, oneWayA('OA1'), oneWayA('OA2')]);
  assert.deepEqual(s.candidates.map((c) => c.pair), [pairKey('OA1', 'OB')], 'two cards of one person are one possible twin');
  // B saved twice: the card points at one person, not at two rivals that nothing separates by 8 bits.
  const copy: StoredEntry = { ...OB, id: 'OB2' };
  const list = [...crowd, OB, copy, oneWayA('OA')];
  assert.deepEqual([st(OB, list).candidates.length, st(copy, list).candidates.length], [1, 1], 'before, neither copy was offered the card');
});

test('one-way: a twin who typed only part of her own connection card keeps the artist question her own card answers', () => {
  const X = make('X', { self: { ...PARIS, age: 44, listen: 'morning', artists: ['Own Band'] }, claim: { ...BERLIN, listen: 'evening', link: { artists: ['Paper Orbit', 'Neon Heron'], shared: 7, genre: 'Indie' }, gift: { title: 'Secret Gift', artist: 'Neon Heron', plays: 99 } } });
  const viewer = (artists: string[], more: object = {}): StoredEntry => make('U', { self: { country: 'DE', age: 29, sign: 'pisces', ...more }, claim: { ...PARIS, age: 50, link: card(artists) } });
  const asked = (artists: string[], more: object = {}): unknown[] => { const u = viewer(artists, more); return st(u, [...crowd, u, X]).candidates.map((c) => [c.ask, c.artist]); };
  // Her card is X's card whether she typed both artists, both with a typo, or only one of them: the answer is on it.
  assert.deepEqual(asked(['Neon Heron', 'Paper Orbit']), [['artist', 'Neon Heron']]);
  assert.deepEqual(asked(['Neon Heron', 'Papr Orbt']), [['artist', 'Neon Heron']]);
  assert.deepEqual(asked(['Neon Heron']), [['artist', 'Neon Heron']], 'one artist that fits is the same card: no song to guess');
  // Her card is another card (the second artist differs, or the one she typed is not on it), and the song is what only she can name.
  const more = { listen: 'evening', joined: { y: 2016, m: 4 } };
  assert.deepEqual(asked(['Neon Heron', 'Zeta Moon'], more), [['song', '']]);
  assert.deepEqual(asked(['Zeta Moon'], more), [['song', '']]);
  // No card typed at all: she may have it in Wrapped without having typed it, so she is asked for both artists, and shown neither.
  assert.deepEqual(asked([], more), [['pair', '']]);
});

test('one-way: somebody who typed no connection card is offered a one-way card behind the song, never behind an artist nobody could name', () => {
  const noCard = make('OB', { self: { ...WHERE_B, artists: ['Neon Heron'] }, claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 31 } });
  // The card names one artist only, so it has no second artist for a question to ask for.
  const A1 = oneWayA('OA', { link: { artists: ['Neon Heron'], shared: 7, genre: 'Indie' } });
  const s = st(noCard, [...crowd, noCard, A1]);
  assert.deepEqual(s.candidates.map((c) => [c.ask, c.artist]), [['song', '']], 'the first artist of the card is not shown either');
  assert.equal(answers(A1, { ask: 'song', artist: '' }, 'afterlight'), true);
  assert.equal(answers(A1, { ask: 'artist', artist: 'Neon Heron' }, 'Neon Heron'), false, 'no artist answer is ever right for a card without a pair');
  assert.equal(answers(A1, { ask: 'pair', artist: '' }, 'Neon Heron\nNeon Heron'), false);
  // A person who typed a card is asked the same.
  const own = oneWayB({ ...WHERE_B, artists: ['Neon Heron'] });
  assert.deepEqual(st(own, [...crowd, own, A1]).candidates.map((c) => [c.ask, c.artist]), [['song', '']]);
});

test('a short artist name read with one wrong letter still agrees between the two connection cards, but not as a guess', () => {
  const [P, Q] = sparsePair(['Drake', 'SZA'], ['Drak3', 'SZA']);
  const list = [...crowd, P, Q];
  assert.equal(st(P, list).links[0]?.kind, 'mutual', 'Drake and Drak3 are one card');
  assert.equal(st(Q, list).links[0]?.kind, 'mutual');
  // One artist in common is still not a pair.
  const [P2, Q2] = sparsePair(['Drake', 'SZA'], ['Drake', 'Feid']);
  assert.deepEqual(st(P2, [...crowd, P2, Q2]).links.filter((l) => l.kind !== 'inbound'), [], 'one artist alone is not a pair');
  // The check question keeps its strict rule: what a person types is not a reading of the same text.
  assert.equal(answersCandidate(make('X', { self: PARIS, claim: { ...BERLIN, link: card(['Drake', 'SZA']) } }), 'Drake', 'SZ4'), false);
});
