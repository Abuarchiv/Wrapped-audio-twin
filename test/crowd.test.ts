// The index behind the twin search (src/domain/crowd.ts) against the plain search (every card against every card).
// The index may skip a card only if it cannot change the answer, so the two have to agree on everything, always: the same
// links in the same order, the same possible twins. The test knows the public functions of the matcher (`statusFor`,
// `score`, `plausible`, `strong`), not their rules, so a new kind of possible twin that the index does not know of shows up
// here as a difference, and not as a person who silently never hears of their twin.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { StoredEntry } from '../src/domain/types.ts';
import { buildStats, plainScan, plausible, prepare, score, statusFor, strong } from '../src/domain/match.ts';
import type { Stats, Verdict } from '../src/domain/match.ts';
import { Crowd } from '../src/domain/crowd.ts';
import { CROWDED, crowd, random, REALISTIC } from './helpers/crowd.ts';
import type { Shape } from './helpers/crowd.ts';
import { oneWayPopulation, population, quickPopulation, reseed } from './helpers/populations.ts';

interface Tally { people: number; links: number; candidates: number; oneWay: number; hits: number }
const tally = (): Tally => ({ people: 0, links: 0, candidates: 0, oneWay: 0, hits: 0 });

/** Whether the index may skip `x` for `u`: nothing about `x` can matter to `u`, going by the matcher's own public tests. */
const matters = (r: ReturnType<typeof score>, n: number): boolean => strong(r, n) || plausible(r, n);

/** Runs both searches for each of `who` and demands the same answer; and the index must offer every card that could matter. */
function same(list: StoredEntry[], verdicts: ReadonlyMap<string, Verdict>, who: readonly StoredEntry[], t: Tally, index = new Crowd(), what = ''): void {
  const st: Stats = buildStats(list);
  index.update(list);
  for (const u of who) {
    const plain = statusFor(u, list, verdicts, st, plainScan(list)), fast = statusFor(u, list, verdicts, st, index);
    assert.deepEqual(fast, plain, `${what} ${u.id}: the index and the plain search disagree`);
    t.people++; t.links += plain.links.length; t.candidates += plain.candidates.length;
    t.oneWay += plain.links.filter((l) => l.kind !== 'mutual').length;
    // The two lists the index hands to the search must hold every card that could be a link or a possible twin.
    const q = prepare(u, st), describing = new Set(index.describing(u, st)), reaching = new Set(index.reaching(q, st));
    for (const x of list) {
      if (x.id === u.id) continue;
      if (matters(score(prepare(x, st), u), st.n)) { t.hits++; assert.ok(describing.has(x), `${what} ${x.id} describes ${u.id} but the index does not offer it`); }
      if (matters(score(q, x), st.n)) assert.ok(reaching.has(x), `${what} ${u.id} reaches ${x.id} but the index does not offer it`);
    }
  }
}

/** A different shape for every seed, so that the rules meet populations of all densities. */
function shapeOf(seed: number): Shape {
  const r = random(seed * 7919 + 13), between = (a: number, b: number): number => a + r() * (b - a);
  return {
    n: 8 + Math.floor(r() * 33), seed, cities: 2 + Math.floor(r() * 12), artists: 6 + Math.floor(r() * 40), songs: 4 + Math.floor(r() * 20), genres: 2 + Math.floor(r() * 6),
    bare: between(0.1, 0.7), slip: between(0, 0.25), twins: between(0.1, 0.5), verdicts: between(0, 0.15),
  };
}

test('index: the same links and possible twins as the plain search on 2,000 random small populations', () => {
  const t = tally();
  for (let seed = 1; seed <= 2000; seed++) {
    const { list, verdicts } = crowd(shapeOf(seed));
    same(list, verdicts, list, t, new Crowd(), `population ${seed}`);
  }
  // Not vacuous: the populations hold real links, one-way links and possible twins, so that the comparison has something to lose.
  assert.ok(t.links > 800 && t.candidates > 500 && t.oneWay > 100 && t.hits > 2000, JSON.stringify(t));
});

test('index: a crowded population of only a few cities and artists, where every rule meets near misses', () => {
  const t = tally();
  for (let seed = 1; seed <= 100; seed++) {
    const { list, verdicts } = crowd({ ...CROWDED, seed, n: 30 + (seed % 30), cities: 2 + (seed % 3), artists: 6 + (seed % 5) });
    same(list, verdicts, list, t, new Crowd(), `crowded ${seed}`);
  }
  assert.ok(t.links > 100 && t.candidates > 100, JSON.stringify(t));
});

test('index: the same on every scenario of the stress test (dense, slips, one screen, one way)', () => {
  const t = tally();
  // One person in `every`, and both of the first five real pairs.
  const sample = (list: StoredEntry[], every: number): StoredEntry[] => list.filter((e, i) => i % every === 0 || /^(a|b|qa|qb|oa|ob)[0-4]$/.test(e.id));
  reseed(42);
  const scenarios: [string, StoredEntry[], StoredEntry[]][] = [];
  for (const opts of [{ niche: false }, { niche: false, slips: true }, { niche: true, slips: true }, { niche: true }]) {
    const { list } = population(opts);
    scenarios.push([`dense ${JSON.stringify(opts)}`, list, sample(list, 60)]);
  }
  for (const own of [true, false]) { const { list } = quickPopulation(own); scenarios.push([`one screen own=${own}`, list, sample(list, 50)]); }
  for (const own of ['full', 'quick', 'none'] as const) { const { list } = oneWayPopulation(own); scenarios.push([`one way ${own}`, list, sample(list, 40)]); }
  for (const [name, list, who] of scenarios) {
    same(list, new Map(), who, t, new Crowd(), name);
  }
  assert.ok(t.links > 40 && t.oneWay >= 3 && t.candidates > 100, JSON.stringify(t));
});

test('index: kept up to date across changes of the cards, it answers like a new one', () => {
  const rnd = random(5), t = tally();
  const { list: first, verdicts } = crowd({ ...CROWDED, seed: 11, n: 80 });
  const index = new Crowd();
  same(first, verdicts, first.slice(0, 20), t, index, 'before');
  // Some cards go, some change, new ones come, and the order changes: the next generation of the data.
  const { list: more } = crowd({ ...CROWDED, seed: 12, n: 40 });
  const next = first.filter(() => rnd() > 0.2).map((e) => (rnd() < 0.2 ? { ...e, claim: { ...e.claim, age: 19 } } : e));
  next.push(...more.map((e) => ({ ...e, id: `n${e.id}` })));
  next.sort(() => rnd() - 0.5);
  same(next, verdicts, next.slice(0, 40), t, index, 'after');
  // The index that has been through the change answers like one that was built after it.
  const fresh = new Crowd();
  const st = buildStats(next);
  fresh.update(next);
  for (const u of next.slice(0, 20)) assert.deepEqual(statusFor(u, next, verdicts, st, index), statusFor(u, next, verdicts, st, fresh));
  assert.ok(t.people > 50);
});

test('index: with many cards, a search scores a small part of them and still finds what the plain search finds', () => {
  const { list, verdicts } = crowd({ ...REALISTIC, n: 3000 });
  const st = buildStats(list), index = new Crowd();
  index.update(list);
  const who = list.filter((_, i) => i % 100 === 0);
  // Every card that is compared is first asked about in the verdicts (has one of the two ruled the other out?): counting
  // those asks counts the comparisons, without a counter inside the matcher.
  class Counting extends Map<string, Verdict> { asked = 0; override get(key: string): Verdict | undefined { this.asked++; return super.get(key); } }
  const counted = new Counting(verdicts);
  const plain = who.map((u) => statusFor(u, list, counted, st, plainScan(list)));
  const slow = counted.asked;
  counted.asked = 0;
  const fast = who.map((u) => statusFor(u, list, counted, st, index));
  const quick = counted.asked;
  assert.deepEqual(fast, plain);
  assert.ok(quick * 20 < slow, `scored ${quick} against ${slow}: the index prunes too little to be worth having`);
});

// A genre or a song that is only an emoji has no letters left after names are folded, but `score` still holds it against a
// card that names another: and where nearly every card names the same genre (or song), that difference is worth bits. The
// index first took such a card for one that names nothing and left it out of the cards a new card is mailed about.
// Populations 9, 41 and 48 are where a search over 150 of them found it.
test('index: a genre or song of nothing but an emoji, among cards that nearly all share one genre and song, is still offered', () => {
  for (const seed of [9, 41, 48]) {
    const rnd = random(seed);
    const { list } = crowd({ ...CROWDED, seed, n: 260, cities: 3, artists: 10, bare: 0.2, slip: 0.2, twins: 0.5, verdicts: 0 });
    const cards: StoredEntry[] = list.map((e) => ({
      ...e,
      claim: { ...e.claim, link: { ...e.claim.link, genre: rnd() < 0.08 ? '🎵' : 'Pop', song: rnd() < 0.5 ? { title: rnd() < 0.08 ? '🎵' : 'Hit', artist: 'X' } : e.claim.link.song } },
    }));
    const st = buildStats(cards), index = new Crowd();
    index.update(cards);
    let hits = 0;
    for (const u of cards) {
      const q = prepare(u, st), reaching = new Set(index.reaching(q, st)), describing = new Set(index.describing(u, st));
      for (const x of cards) {
        if (x.id === u.id) continue;
        if (matters(score(q, x), st.n)) { hits++; assert.ok(reaching.has(x), `population ${seed}: ${u.id} reaches ${x.id} but the index does not offer it`); }
        if (matters(score(prepare(x, st), u), st.n)) assert.ok(describing.has(x), `population ${seed}: ${x.id} describes ${u.id} but the index does not offer it`);
      }
    }
    assert.ok(hits > 50, `population ${seed}: ${hits}`);
  }
});
