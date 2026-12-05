// Stress test: a dense, similar population. Measures whether accidental lookalikes are reported as twins.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { StoredEntry } from '../src/domain/types.ts';
import { normalizeEntry } from '../src/server/entry.ts';
import { buildStats, pairKey, statusFor } from '../src/domain/match.ts';

let seed = 42;
const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)] as T;
const int = (a: number, b: number): number => a + Math.floor(rnd() * (b - a + 1));
const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
const LISTEN = ['morning', 'afternoon', 'evening', 'latenight'];
const CITIES = [['ES', 41.39, 2.17], ['DE', 52.52, 13.4], ['MX', 19.43, -99.13], ['US', 40.71, -74.01], ['BR', -23.55, -46.63], ['FR', 48.86, 2.35]] as const;
const POP = ['Taylor Swift', 'Bad Bunny', 'Karol G', 'Kendrick Lamar', 'Rosalía', 'SZA', 'Peso Pluma', 'Billie Eilish', 'Drake', 'The Weeknd', 'Feid', 'Dua Lipa'];
const NICHE = Array.from({ length: 4000 }, (_, i) => `Niche Artist ${i}`);

interface Person { country: string; place: { lat: number; lon: number }; age: number; sign: string; listen: string; joined: { y: number; m: number } }
const person = (): Person => {
  const [cc, lat, lon] = pick(CITIES);
  return { country: cc, place: { lat: lat + (rnd() - 0.5) * 0.4, lon: lon + (rnd() - 0.5) * 0.4 }, age: int(18, 40), sign: pick(SIGNS), listen: pick(LISTEN), joined: { y: int(2014, 2024), m: int(1, 12) } };
};
// What Wrapped shows about a person: the city (nearest big one), the basics, two shared artists.
const cardOf = (s: Person, shared: string[]): object => {
  const city = CITIES.find(([cc]) => cc === s.country) ?? CITIES[0];
  return { country: s.country, place: { label: 'x', lat: city[1], lon: city[2] }, age: s.age, sign: s.sign, listen: s.listen, joined: s.joined, link: { artists: shared, genre: 'pop' } };
};
const make = (id: string, self: object, claim: object): StoredEntry => ({ ...normalizeEntry({ contact: `@${id}`, consent: { adult: true, store: true }, self, claim }), id });

function population({ niche, slips = false }: { niche: boolean; slips?: boolean }): { list: StoredEntry[]; pairs: Set<string> } {
  const list: StoredEntry[] = [];
  const sharedArtists = (): string[] => (niche ? [pick(NICHE), pick(POP)] : [pick(POP), pick(POP)]);
  // With `slips` the connection card is the whole card: the count of shared artists and the song as well.
  const more = (): object => (slips ? { shared: int(3, 50), song: { title: `Song ${int(1, 400)}`, artist: pick(POP) } } : {});
  const withMore = (card: object, extra: object): object => ({ ...card, link: { ...(card as { link: object }).link, ...extra } });
  // 1400 people whose twin has not signed up: their Wrapped describes a person who is not here.
  for (let i = 0; i < 1400; i++) {
    const self = { ...person(), artists: [pick(POP), pick(POP), pick(POP)], genres: ['pop'] };
    const ghost = person();
    list.push(make(`solo${i}`, self, withMore(cardOf(ghost, sharedArtists()), more())));
  }
  // 50 real, mutual pairs.
  const pairs = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const shared = sharedArtists(), extra = more();
    const a = { ...person(), artists: [...shared, pick(POP)], genres: ['pop'] };
    const b = { ...person(), artists: [...shared, pick(POP)], genres: ['pop'] };
    // What people type from memory goes wrong: the listening time and the year they joined.
    const typed = (p: Person): Person => (slips ? { ...p, listen: LISTEN[(LISTEN.indexOf(p.listen) + 1) % LISTEN.length] as string, joined: { ...p.joined, y: p.joined.y + 1 } } : p);
    list.push(make(`a${i}`, typed(a), withMore(cardOf(b, shared), extra)), make(`b${i}`, typed(b), withMore(cardOf(a, shared), extra)));
    pairs.add(pairKey(`a${i}`, `b${i}`));
  }
  return { list, pairs };
}

function measure(opts: { niche: boolean; slips?: boolean }): { recall: number; wrong: number } {
  const { list, pairs } = population(opts);
  const st = buildStats(list);
  const found = new Set<string>(), wrong = new Set<string>();
  // The slow runs look at every real twin and at one lonely person in eight, which is where a false match would show.
  for (const [i, u] of list.entries()) {
    if (opts.slips && u.id.startsWith('solo') && i % 8) continue;
    for (const l of statusFor(u, list, new Map(), st).links) (pairs.has(l.pair) ? found : wrong).add(l.pair);
  }
  return { recall: found.size / pairs.size, wrong: wrong.size };
}

test('dense population, only popular artists: no false match', () => {
  const r = measure({ niche: false });
  console.log(`  popular: ${Math.round(r.recall * 100)} % of the real pairs found, ${r.wrong} false connections`);
  assert.equal(r.wrong, 0);
});

test('dense population, popular artists, whole connection card, two own details typed wrong on each card: no false match', () => {
  const r = measure({ niche: false, slips: true });
  console.log(`  popular, two wrong own details: ${Math.round(r.recall * 100)} % of the real pairs found, ${r.wrong} false connections`);
  assert.equal(r.wrong, 0);
});

test('dense population, one niche artist, whole connection card, two own details typed wrong: no false match, most are found', () => {
  const r = measure({ niche: true, slips: true });
  console.log(`  niche, two wrong own details: ${Math.round(r.recall * 100)} % of the real pairs found, ${r.wrong} false connections`);
  assert.equal(r.wrong, 0);
  assert.ok(r.recall >= 0.8);
});

test('dense population, one niche artist on the card: no false match, almost everyone found', () => {
  const r = measure({ niche: true });
  console.log(`  niche: ${Math.round(r.recall * 100)} % of the real pairs found, ${r.wrong} false connections`);
  assert.equal(r.wrong, 0);
  assert.ok(r.recall >= 0.9);
});

// The one-screen way in: only the twin's cards, plus one's own country and age. A connection card of two popular
// artists can not tell a pair apart on its own; the two own facts, checked against the twin's card, do.
function quickPopulation(own: boolean): { list: StoredEntry[]; pairs: Set<string> } {
  const list: StoredEntry[] = [];
  const selfOf = (p: Person): object => (own ? { country: p.country, age: p.age } : {});
  // Real connection cards also say how many top artists the two share.
  const card = (p: Person, artists: string[], shared: number): object => ({ ...(cardOf(p, artists) as { link: object }), link: { artists, genre: 'pop', shared } });
  for (let i = 0; i < 700; i++) list.push(make(`q${i}`, selfOf(person()), card(person(), [pick(POP), pick(POP)], int(3, 50))));
  const pairs = new Set<string>();
  for (let i = 0; i < 30; i++) {
    const shared = [pick(POP), pick(POP)], a = person(), b = person(), n = int(3, 50);
    list.push(make(`qa${i}`, selfOf(a), card(b, shared, n)), make(`qb${i}`, selfOf(b), card(a, [shared[1] as string, shared[0] as string], n)));
    pairs.add(pairKey(`qa${i}`, `qb${i}`));
  }
  return { list, pairs };
}

test('one-screen cards with popular artists: own country and age let real pairs be found, without false matches', () => {
  const { list, pairs } = quickPopulation(true);
  const st = buildStats(list);
  const found = new Set<string>(), wrong = new Set<string>();
  for (const u of list) for (const l of statusFor(u, list, new Map(), st).links) (pairs.has(l.pair) ? found : wrong).add(l.pair);
  console.log(`  one screen + own country and age: ${Math.round((found.size / pairs.size) * 100)} % found, ${wrong.size} false`);
  assert.equal(wrong.size, 0);
  assert.ok(found.size / pairs.size >= 0.85);
});

test('one-screen cards with popular artists and nothing about oneself: the pair stays hidden rather than guessed', () => {
  const { list, pairs } = quickPopulation(false);
  const st = buildStats(list);
  const wrong = new Set<string>();
  for (const u of list) for (const l of statusFor(u, list, new Map(), st).links) if (!pairs.has(l.pair)) wrong.add(l.pair);
  assert.equal(wrong.size, 0, 'no false twin, even with so little to go on');
});

// Spotify says twins are "not necessarily mutual": A's card can describe B while B's card describes somebody else, so the
// two connection cards differ. Only B can see that card as "about me", and only if B told the site about themselves.
type Own = 'full' | 'quick' | 'none';
const withLink = (card: object, extra: object): object => ({ ...card, link: { ...(card as { link: object }).link, ...extra } });
function oneWayPopulation(own: Own): { list: StoredEntry[]; pairs: Set<string> } {
  const list: StoredEntry[] = [];
  for (let i = 0; i < 800; i++) list.push(make(`w${i}`, { ...person(), artists: [pick(POP), pick(POP), pick(POP)], genres: ['pop'] }, cardOf(person(), [pick(POP), pick(POP)])));
  const pairs = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const b = person();
    // B's own top artists hold the artists on A's card: that is what the card says about them. One of them is niche.
    const about = [pick(NICHE), pick(POP)];
    const song = { title: `Song ${int(1, 400)}`, artist: about[0] as string };
    const self = own === 'full' ? { ...b, artists: [...about, pick(POP)], genres: ['pop'], songs: [`${song.title} - ${song.artist}`] } : own === 'quick' ? { country: b.country, age: b.age } : {};
    list.push(
      make(`oa${i}`, { ...person(), artists: [pick(POP), pick(POP)], genres: ['pop'] }, withLink(cardOf(b, about), { shared: int(3, 50), song })),
      make(`ob${i}`, self, cardOf(person(), [pick(POP), pick(POP)])),
    );
    pairs.add(pairKey(`oa${i}`, `ob${i}`));
  }
  return { list, pairs };
}

/** Share of the described people who see the card about them, and the false connections anybody sees. */
function measureOneWay(own: Own): { seen: number; wrong: number } {
  const { list, pairs } = oneWayPopulation(own);
  const st = buildStats(list);
  let seen = 0;
  const wrong = new Set<string>();
  for (const u of list.filter((e) => !e.id.startsWith('w') || rnd() < 0.2)) {
    for (const l of statusFor(u, list, new Map(), st).links) {
      if (!pairs.has(l.pair)) wrong.add(l.pair);
      else if (u.id.startsWith('ob')) seen++;
    }
  }
  return { seen: seen / pairs.size, wrong: wrong.size };
}

for (const own of ['full', 'quick', 'none'] as const) {
  test(`one-way twins, the described person told ${own === 'none' ? 'nothing' : own === 'quick' ? 'their country and age' : 'everything'} about themselves: no false match`, () => {
    const r = measureOneWay(own);
    console.log(`  one-way, ${own}: ${Math.round(r.seen * 100)} % of the described people see the card about them, ${r.wrong} false connections`);
    assert.equal(r.wrong, 0);
    // With only the country and age (or nothing) the card's artists cannot be compared with the person's own, and a card
    // that differs from the described person's own connection card counts against the pair. That price keeps the false
    // connections at zero; see docs/architecture.md before changing it.
    if (own === 'full') assert.ok(r.seen >= 0.8);
  });
}

// The same one-way case behind a check: B told the site every basic (not the music), and the card that describes B is
// offered to B, not shown as a connection. People without a twin are in the crowd and must not be offered strangers' cards.
function oneWayOffers(): { seen: number; asked: number; falseOffers: number; longest: number; wrong: number } {
  const list: StoredEntry[] = [];
  const gift = (): object => ({ title: `Song ${int(1, 400)}`, artist: pick(POP) });
  const claimOf = (about: Person, artists: string[]): object => ({ ...(cardOf(about, artists) as object), gift: gift() });
  // A connection card names two different artists; B's own card is typed in full.
  const two = (): string[] => { const first = pick(POP); let second = pick(POP); while (second === first) second = pick(POP); return [first, second]; };
  for (let i = 0; i < 800; i++) list.push(make(`w${i}`, { ...person(), artists: [pick(POP), pick(POP), pick(POP)], genres: ['pop'] }, claimOf(person(), [pick(POP), pick(POP)])));
  const pairs = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const b = person();
    // Twins almost never live in one country, and the matcher counts two people from one country against the pair.
    let a = person();
    while (a.country === b.country) a = person();
    list.push(
      make(`oa${i}`, { ...a, artists: [pick(POP)], genres: ['pop'] }, claimOf(b, [pick(NICHE), pick(POP)])),
      make(`ob${i}`, b, claimOf(person(), two())),
    );
    pairs.add(pairKey(`oa${i}`, `ob${i}`));
  }
  const st = buildStats(list);
  let seen = 0, asked = 0, falseOffers = 0, longest = 0, wrong = 0, people = 0;
  for (const u of list.filter((e) => !e.id.startsWith('w') || rnd() < 0.2)) {
    const s = statusFor(u, list, new Map(), st);
    wrong += s.links.filter((l) => !pairs.has(l.pair)).length;
    longest = Math.max(longest, s.candidates.length);
    for (const c of s.candidates) {
      if (pairs.has(c.pair) && u.id.startsWith('ob')) { seen++; if (c.ask === 'song') asked++; } else if (!pairs.has(c.pair)) falseOffers++;
    }
    if (!u.id.startsWith('o')) people++;
  }
  return { seen: seen / pairs.size, asked: asked / Math.max(seen, 1), falseOffers: falseOffers / people, longest, wrong };
}
test('one-way twins who told every basic: the card that describes them is offered behind the gifted song, strangers get no offers, no false connection', () => {
  const r = oneWayOffers();
  console.log(`  one-way offers: ${Math.round(r.seen * 100)} % of the described people are offered the card (${Math.round(r.asked * 100)} % of those with the song question), ${r.falseOffers.toFixed(3)} false offers per person, longest list ${r.longest}, ${r.wrong} false connections`);
  assert.equal(r.wrong, 0);
  assert.ok(r.seen >= 0.9);
  assert.equal(r.asked, 1, 'a card with another connection card asks for the song');
  assert.ok(r.falseOffers <= 0.05, `${r.falseOffers} false offers per person`);
  assert.ok(r.longest <= 3);
});
