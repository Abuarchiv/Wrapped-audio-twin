// Stress test: a dense, similar population. Measures whether accidental lookalikes are reported as twins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStats, statusFor } from '../src/domain/match.ts';
import { oneWayPopulation, population, quickPopulation, rnd } from './helpers/populations.ts';
import type { Own } from './helpers/populations.ts';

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
