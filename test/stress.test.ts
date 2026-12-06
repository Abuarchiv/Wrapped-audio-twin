// Stress test: a dense, similar population. Measures whether accidental lookalikes are reported as twins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStats, pairKey, statusFor } from '../src/domain/match.ts';
import type { Status, StoredEntry } from '../src/domain/types.ts';
import { crowd, REALISTIC } from './helpers/crowd.ts';
import { STRANGER_TRIES, strangerTries } from '../src/domain/stress-figures.ts';
import { oneWayOfferPopulation, oneWayPopulation, population, quickPopulation, rnd } from './helpers/populations.ts';
import type { Own } from './helpers/populations.ts';

function measure(opts: { niche: boolean; slips?: boolean }): { recall: number; wrong: number; tries: number } {
  const { list, pairs } = population(opts);
  const st = buildStats(list);
  const found = new Set<string>(), wrong = new Set<string>();
  // The slow runs look at every real twin and at one lonely person in eight, which is where a false match would show.
  for (const [i, u] of list.entries()) {
    if (opts.slips && u.id.startsWith('solo') && i % 8) continue;
    for (const l of statusFor(u, list, new Map(), st).links) (pairs.has(l.pair) ? found : wrong).add(l.pair);
  }
  return { recall: found.size / pairs.size, wrong: wrong.size, tries: strangerTries(list.length, pairs.size) };
}

test('dense population, only popular artists: no false match', () => {
  const r = measure({ niche: false });
  console.log(`  popular: ${Math.round(r.recall * 100)} % of the real pairs found, ${r.wrong} false connections in ${r.tries} pairs of strangers`);
  assert.equal(r.wrong, 0);
  // This is the run that looks at every person, so every pair of strangers in it was a try. The home page and the match guide
  // say "no false connection in N tries" with this N: it has to be the number this run really covered.
  assert.equal(r.tries, STRANGER_TRIES, 'the sentence on the site names the pairs of strangers this run looked at');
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

// B told the site every basic (not the music), and the card that describes B is offered to B, not shown as a connection.
// People without a twin are in the crowd and must not be offered strangers' cards. The population is in
// helpers/populations.ts: the test of the index (crowd.test.ts) holds the index to the plain search on it as well.
function oneWayOffers(): { seen: number; asked: number; falseOffers: number; longest: number; wrong: number } {
  const { list, pairs } = oneWayOfferPopulation();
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

// Half the cards of the realistic crowd are listed for people like their owner, and the API marks them `listedOnce`. Any rule
// that treats a listed card differently (to keep strangers from reading a listed person's pair) must not cost a real pair
// what it finds today: the twin cards real people type lack facts, carry slips and name one artist of two, so a bar that
// looked harmless on the dense populations above took a link or an offer from 17 of the 80 pairs found here. Each planted pair, seen from
// both sides, has to read the same with the cards marked as without.
test('listed cards cost real pairs nothing: in the realistic crowd every planted pair is seen from both sides as with no card listed', () => {
  let seen = 0;
  for (const seed of [7, 8, 9, 10, 11]) {
    const { list: plain } = crowd({ ...REALISTIC, seed });
    const listed = plain.map((e) => (e.visible ? { ...e, listedOnce: true } : e));
    const sides = (list: StoredEntry[]) => {
      const st = buildStats(list), byId = new Map(list.map((e) => [e.id, e])), kept = new Map<string, Status>();
      const of = (id: string): Status => kept.get(id) ?? (kept.set(id, statusFor(byId.get(id) as StoredEntry, list, new Map(), st)), kept.get(id) as Status);
      return (a: string, b: string): string => [a, b].map((id) => {
        const p = pairKey(a, b), s = of(id), l = s.links.find((x) => x.pair === p);
        return l ? `${l.kind}${l.sure ? ' sure' : ''}` : s.candidates.some((c) => c.pair === p) ? 'offer' : '-';
      }).join(' / ');
    };
    const before = sides(plain), after = sides(listed);
    // The planted pairs come first and in order: c00000 with c00001, c00002 with c00003, and so on.
    for (let i = 0; i < Math.floor((REALISTIC.n * REALISTIC.twins) / 2); i++) {
      const [a, b] = [2 * i, 2 * i + 1].map((k) => `c${String(k).padStart(5, '0')}`) as [string, string];
      const was = before(a, b);
      if (was !== '- / -') seen++;
      assert.equal(after(a, b), was, `seed ${seed}, ${a} and ${b}`);
    }
  }
  console.log(`  realistic crowd, listed cards marked: ${seen} of 100 planted pairs seen, each as with no card listed`);
});
