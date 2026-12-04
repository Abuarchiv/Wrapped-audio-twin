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

function population({ niche }: { niche: boolean }): { list: StoredEntry[]; pairs: Set<string> } {
  const list: StoredEntry[] = [];
  const sharedArtists = (): string[] => (niche ? [pick(NICHE), pick(POP)] : [pick(POP), pick(POP)]);
  // 1400 people whose twin has not signed up: their Wrapped describes a person who is not here.
  for (let i = 0; i < 1400; i++) {
    const self = { ...person(), artists: [pick(POP), pick(POP), pick(POP)], genres: ['pop'] };
    const ghost = person();
    list.push(make(`solo${i}`, self, cardOf(ghost, sharedArtists())));
  }
  // 50 real, mutual pairs.
  const pairs = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const shared = sharedArtists();
    const a = { ...person(), artists: [...shared, pick(POP)], genres: ['pop'] };
    const b = { ...person(), artists: [...shared, pick(POP)], genres: ['pop'] };
    list.push(make(`a${i}`, a, cardOf(b, shared)), make(`b${i}`, b, cardOf(a, shared)));
    pairs.add(pairKey(`a${i}`, `b${i}`));
  }
  return { list, pairs };
}

function measure(opts: { niche: boolean }): { recall: number; wrong: number } {
  const { list, pairs } = population(opts);
  const st = buildStats(list);
  const found = new Set<string>(), wrong = new Set<string>();
  for (const u of list) {
    for (const l of statusFor(u, list, new Map(), st).links) (pairs.has(l.pair) ? found : wrong).add(l.pair);
  }
  return { recall: found.size / pairs.size, wrong: wrong.size };
}

test('dense population, only popular artists: no false match', () => {
  const r = measure({ niche: false });
  console.log(`  popular: ${Math.round(r.recall * 100)} % of the real pairs found, ${r.wrong} false connections`);
  assert.equal(r.wrong, 0);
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
