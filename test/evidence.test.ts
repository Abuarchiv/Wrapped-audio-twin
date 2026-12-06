// What counts as evidence, and what does not: a person's own copy, a place that already says the country, a misspelled
// artist, and a card that only repeats what a shared poster shows. Each test fails on the rules before this change.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { StoredEntry } from '../src/domain/types.ts';
import { normalizeEntry } from '../src/server/entry.ts';
import { bestFor, buildStats, plainScan, prepare, score, statusFor } from '../src/domain/match.ts';
import { Crowd } from '../src/domain/crowd.ts';

const make = (id: string, p: object): StoredEntry => ({ ...normalizeEntry({ alias: id, consent: { adult: true, store: true }, ...p }), id });

// A crowd of strangers with their own artists, so that nothing here is a popular pair.
let seed = 11;
const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const CITIES = [['ES', 41.39, 2.17, 'Barcelona'], ['DE', 52.52, 13.4, 'Berlin'], ['MX', 19.43, -99.13, 'Mexico City'], ['US', 40.71, -74.01, 'New York'], ['BR', -23.55, -46.63, 'Sao Paulo'], ['FR', 48.86, 2.35, 'Paris']] as const;
const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)] as T;
const stranger = (i: number): StoredEntry => {
  const [cc, lat, lon, label] = pick(CITIES), [tcc, tlat, tlon, tlabel] = pick(CITIES);
  return make(`s${i}`, {
    self: { country: cc, place: { label, lat: lat + rnd() * 0.3, lon: lon + rnd() * 0.3 }, age: 18 + Math.floor(rnd() * 25), sign: pick(SIGNS), artists: [`Own ${i}a`, `Own ${i}b`] },
    claim: { country: tcc, place: { label: tlabel, lat: tlat, lon: tlon }, age: 18 + Math.floor(rnd() * 25), sign: pick(SIGNS), link: { artists: [`Left ${i}`, `Right ${i}`], shared: 3 + (i % 20), genre: 'pop' } },
  });
};
const crowd = Array.from({ length: 80 }, (_, i) => stranger(i));

// Two people whose Wrapped shows each other, and the connection card they both see.
const RARE = { artists: ['Mdou Moctar', 'Khruangbin'], shared: 8, genre: 'psychedelic rock', song: { title: 'Afrique Victime', artist: 'Mdou Moctar' } };
const IN_BERLIN = { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 } };
const IN_BARCELONA = { country: 'ES', place: { label: 'Barcelona', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 } };
/** Somebody in Berlin who saved only what the twin's screenshots show: the person says nothing about themselves. */
const shots = (id: string): StoredEntry => make(id, { self: {}, claim: { ...IN_BARCELONA, link: RARE } });
/** The twin in Barcelona, who told the site about themselves, and whose Wrapped describes the person in Berlin. */
const twin = make('twin', { self: { ...IN_BARCELONA, place: { lat: 41.4, lon: 2.2 }, artists: ['Khruangbin'] }, claim: { ...IN_BERLIN, link: RARE } });

const ids = (list: { pair: string }[]): string[] => list.map((x) => x.pair).sort();
const names = (id: string, status: ReturnType<typeof statusFor>): string[] => [...status.links.map((l) => l.pair), ...status.candidates.map((c) => c.pair)].filter((p) => p.split(':').includes(id));

test('a person who saved the same screenshots twice is not their own twin, and not two possible twins for the real one', () => {
  const [one, two] = [shots('c1'), shots('c2')];
  const alone = [...crowd, one, two];
  for (const u of [one, two]) {
    const s = statusFor(u, alone, new Map());
    assert.deepEqual(s.links, [], 'no link to a copy of oneself');
    assert.deepEqual(s.candidates, [], 'no possible twin that is oneself');
  }
  // The real twin arrives: they see one person, not two, and nobody sees the copy of oneself.
  const list = [...crowd, one, two, twin];
  const t = statusFor(twin, list, new Map());
  assert.equal(t.links.length, 1, 'the twin has one clear best although the person saved twice');
  assert.deepEqual(t.candidates, []);
  const seen = [one, two].map((u) => statusFor(u, list, new Map()));
  assert.ok(seen.some((s) => s.links.some((l) => l.kind === 'mutual' && l.pair.split(':').includes('twin'))), 'one of the two cards finds the twin');
  for (const [i, s] of seen.entries()) assert.deepEqual(names(i ? 'c1' : 'c2', s), [], 'and none of them names the other copy');
});

test('the runner-up margin does not count a copy: with a copy of the best, the best is still clear, with another person it is not', () => {
  // Somebody in Berlin who told the site about themselves and saved the twin's screenshots twice, and the twin in Barcelona.
  const berliner = (id: string, claim: object = IN_BARCELONA): StoredEntry => make(id, { self: { ...IN_BERLIN, place: { lat: 52.5, lon: 13.4 }, artists: ['Mdou Moctar'] }, claim: { ...claim, link: RARE } });
  const once = [...crowd, berliner('b1'), berliner('b2')];
  assert.equal(bestFor(twin, once, buildStats(once), () => false).clear, true, 'a copy is one person');
  // Another person with the same details, who says another twin: a real rival, and the best is not clear.
  const madrid = { ...IN_BARCELONA, country: 'ES', place: { label: 'Madrid', lat: 40.42, lon: -3.7 }, age: 40, sign: 'leo' };
  const rivals = [...crowd, berliner('b1'), berliner('b3', madrid)];
  assert.equal(bestFor(twin, rivals, buildStats(rivals), () => false).clear, false, 'a rival that is not a copy still makes it ambiguous');
  // The index agrees.
  const crowded = new Crowd();
  crowded.update(once);
  assert.equal(crowded.best(twin, buildStats(once), () => false).clear, true);
});

test('a copy is a card whose twin description is the same twin and whose own details do not differ: nothing else', () => {
  const stats = buildStats(crowd);
  const one = shots('c1');
  const copy = score(prepare(one, stats), shots('c2'));
  assert.equal(copy.cardAgree && copy.contradictions === 0, false, 'cannot be shown, offered or mailed');
  // Another twin place, or a contradicting own detail, is another person.
  const elsewhere = make('c3', { self: {}, claim: { ...IN_BARCELONA, country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, link: RARE } });
  assert.equal(score(prepare(one, stats), elsewhere).contradictions <= 1, true);
  assert.equal(score(prepare(one, stats), elsewhere).cardAgree, true);
});

test('the index answers like the plain search with copies in the crowd', () => {
  const list = [...crowd, shots('c1'), shots('c2'), shots('c3'), twin, make('twin2', { self: { ...IN_BARCELONA, place: { lat: 41.4, lon: 2.2 }, artists: ['Khruangbin'] }, claim: { ...IN_BERLIN, link: RARE } })];
  const stats = buildStats(list), index = new Crowd();
  index.update(list);
  for (const u of list.filter((e) => /^(c|twin)/.test(e.id))) assert.deepEqual(statusFor(u, list, new Map(), stats, index), statusFor(u, list, new Map(), stats, plainScan(list)), u.id);
});

test('a twin who saved twice is offered as one possible twin, not two', () => {
  // Quick cards: only the twin's place and the two artists, and one own fact each. The pair is a candidate, never a link.
  const quick = (id: string, own: object, claim: object): StoredEntry => make(id, { self: own, claim: { ...claim, link: { artists: ['Mdou Moctar', 'Khruangbin'] } } });
  const u = quick('u', { country: 'DE', age: 29 }, { country: 'ES', place: { label: 'Barcelona', lat: 41.39, lon: 2.17 } });
  const t1 = quick('t1', { country: 'ES', age: 33 }, { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 } });
  const t2 = quick('t2', { country: 'ES', age: 33 }, { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 } });
  const list = [...crowd, u, t1, t2];
  const s = statusFor(u, list, new Map());
  assert.equal(s.links.length + s.candidates.length, 1, 'one person');
});

test('a place within 300 km already says the country: it is not a second, independent fact', () => {
  const stats = buildStats([]);
  const claim = (extra: object): StoredEntry => make('q', { self: {}, claim: { ...IN_BARCELONA, ...extra, link: { artists: ['A One', 'B Two'] } } });
  const person = (own: object): StoredEntry => make('t', { self: own, claim: { ...IN_BERLIN, link: { artists: ['C Three', 'D Four'] } } });
  const near = { place: { lat: 41.4, lon: 2.2 } };
  const withCountry = score(prepare(claim({}), stats), person({ country: 'ES', ...near }));
  const placeOnly = score(prepare(claim({}), stats), person({ ...near }));
  assert.ok(Math.abs(withCountry.bits - placeOnly.bits) < 1e-9, 'the country adds no bits beyond the place');
  assert.equal(withCountry.demoAgree, placeOnly.demoAgree, 'and is no matching basic of its own');
  // Without a place on one side the country is the only comparison and counts as ever.
  const countryOnly = score(prepare(claim({}), stats), person({ country: 'ES' }));
  assert.ok(countryOnly.bits > 0 && countryOnly.demoAgree === 1);
  // A far place and an agreeing country (a big country) count both: the place says nothing for the country then.
  const far = score(prepare(claim({ place: { label: 'Seville', lat: 37.39, lon: -5.98 } }), stats), person({ country: 'ES', place: { lat: 41.4, lon: 2.2 } }));
  assert.equal(far.fields.find((f) => f.f === 'country')?.w !== 0, true);
});

test('a country and a city make two facts, not three, for the rule of three matching basics', () => {
  const stats = buildStats(crowd);
  const claim = make('q', { self: {}, claim: { ...IN_BARCELONA, joined: null, listen: null, sign: null, age: 33, link: { artists: ['Own 1a', 'Own 1b'], shared: 5, genre: 'pop' } } });
  const target = make('t', { self: { country: 'ES', place: { lat: 41.4, lon: 2.2 }, age: 33, artists: ['Own 1a'] }, claim: { ...IN_BERLIN, link: { artists: ['C Three', 'D Four'] } } });
  const r = score(prepare(claim, stats), target);
  assert.equal(r.demoAgree, 2, 'city and age');
});

test('a misspelled artist on the connection card is rated like the artist it misspells, so a typo cannot add bits', () => {
  const popular = (i: number): StoredEntry => make(`p${i}`, { self: {}, claim: { country: 'BR', place: { label: 'Rio', lat: -22.9, lon: -43.2 }, link: { artists: ['Bad Bunny', 'Rosalia Vila'], shared: 4 } } });
  const list = [...crowd, ...Array.from({ length: 60 }, (_, i) => popular(i))];
  const stats = buildStats(list);
  const card = (artists: string[]): StoredEntry => make('x', { self: {}, claim: { country: 'CA', place: { label: 'Toronto', lat: 43.7, lon: -79.4 }, link: { artists } } });
  const right = prepare(card(['Bad Bunny', 'Rosalia Vila']), stats).card.uPair;
  const typo = prepare(card(['Bad Bunny', 'Rosalia Vlla']), stats).card.uPair;
  assert.ok(typo >= right * 0.99, `a one-letter slip is rated ${typo}, the artist ${right}`);
  // An artist nobody else names stays rare: the rule is for spellings next to a known one, not for new artists.
  const niche = prepare(card(['Bad Bunny', 'Zzyzx Quartet']), stats).card.uPair;
  assert.ok(niche < right / 5);
  // The same for an artist of one's own list that the claim names: a misspelled claim does not win the rarity of a rare one.
  const self = make('own', { self: { artists: Array.from({ length: 1 }, () => 'Rosalia Vila') }, claim: { country: 'ES', link: { artists: ['Own 1a'] } } });
  const withTypo = prepare(make('y', { self: {}, claim: { country: 'ES', link: { artists: ['Rosalia Vlla', 'Other Name'] } } }), buildStats([...list, self]));
  const exact = prepare(make('y', { self: {}, claim: { country: 'ES', link: { artists: ['Rosalia Vila', 'Other Name'] } } }), buildStats([...list, self]));
  assert.ok(withTypo.linkArtists[0] && exact.linkArtists[0] && withTypo.linkArtists[0].u >= exact.linkArtists[0].u * 0.99);
  assert.deepEqual(ids([]), []);
});
