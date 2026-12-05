// The twin search is kept across a write that changes nothing it reads (see `Snapshot.match` in src/server/store.ts).
// That is only right if no search can tell the two cards apart: this holds `searchKey` to the plain search, which reads
// every field of every card, on many random populations.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { StoredEntry } from '../src/domain/types.ts';
import { buildStats, plainScan, statusFor } from '../src/domain/match.ts';
import { searchKey } from '../src/domain/search-key.ts';
import { CROWDED, crowd, random } from './helpers/crowd.ts';

/** Every person's twin search over `list`, with the plain scan. */
const searches = (list: StoredEntry[], verdicts: Parameters<typeof statusFor>[2]): string[] => {
  const st = buildStats(list), scan = plainScan(list);
  return list.map((u) => JSON.stringify(statusFor(u, list, verdicts, st, scan)));
};

test('searchKey: cards that differ only in what no search reads give every person the same twin search', () => {
  let changed = 0, found = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { list, verdicts } = crowd({ ...CROWDED, seed, n: 50 });
    const r = random(seed);
    const edited = list.map((e): StoredEntry => ({ ...e, email: r() < 0.5 ? `p${seed}@example.org` : null, visible: r() < 0.5, bio: r() < 0.5 ? 'A few words' : null, advance: r() < 0.5 }));
    for (const [i, e] of edited.entries()) {
      assert.equal(searchKey(e), searchKey(list[i] as StoredEntry), 'the four fields are not part of the key');
      if (JSON.stringify(e) !== JSON.stringify(list[i])) changed++;
    }
    const before = searches(list, verdicts);
    assert.deepEqual(searches(edited, verdicts), before, `seed ${seed}: the twin searches differ`);
    found += before.filter((s) => /"pair"/.test(s)).length;
  }
  assert.ok(changed > 300, 'the cards were really changed');
  assert.ok(found > 20, 'and the searches had something to find');
});

test('searchKey: every other field is part of the key, whatever order the keys come in', () => {
  const { list } = crowd({ ...CROWDED, seed: 3, n: 20 });
  const a = list.find((e) => e.self.artists.length > 0 && e.claim.link.artists.length > 0) as StoredEntry;
  const key = searchKey(a);
  assert.notEqual(searchKey({ ...a, alias: `${a.alias ?? ''}!` }), key, 'the alias is shown to a connected twin');
  assert.notEqual(searchKey({ ...a, self: { ...a.self, age: (a.self.age ?? 20) + 1 } }), key);
  assert.notEqual(searchKey({ ...a, claim: { ...a.claim, link: { ...a.claim.link, artists: ['Someone Else'] } } }), key);
  assert.notEqual(searchKey({ ...a, lang: a.lang === 'en' ? 'de' : 'en' }), key, 'only what is known to be unread is left out');
  const { self, claim, ...rest } = a;
  assert.equal(searchKey({ ...rest, claim, self } as StoredEntry), key, 'the order of the keys does not matter');
});
