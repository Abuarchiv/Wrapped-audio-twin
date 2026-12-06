// The same tests run against SQLite and, when TEST_DATABASE_URL is set, against Postgres (as in production).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Entry } from '../src/domain/types.ts';
import { normalizeEntry } from '../src/server/entry.ts';
import { openStore, pgDriver, pooledUrl, REPORTER_AGE_MS, sqliteDriver } from '../src/server/store.ts';
import type { Driver } from '../src/server/store.ts';
import { ownSchema, TEST_DATABASE_URL } from './helpers/database.ts';

const own = TEST_DATABASE_URL ? await ownSchema(TEST_DATABASE_URL) : null;
const pg = own?.url;
after(async () => { await own?.drop(); });
const backend = pg ? 'Postgres' : 'SQLite';
const file = path.join(mkdtempSync(path.join(tmpdir(), 'wat-')), 't.db');
// Postgres: both instances share one pool (the PGlite test server accepts a single connection only).
let shared: Driver | null = null;
const driver = async (): Promise<Driver> => (pg ? (shared ??= { ...(await pgDriver(pg)), close: async () => {} }) : sqliteDriver(file));
// The alias is set after validation: these tests name cards after timestamps, which the name rules (no phone numbers) refuse.
const card = (alias: string): Entry => ({ ...normalizeEntry({ contact: '@x', consent: { adult: true, store: true }, self: { country: 'DE', age: 30 }, claim: { country: 'ES' } }), alias });

test(`Store (${backend}): two instances see each other's changes`, async () => {
  const one = await openStore(await driver()), two = await openStore(await driver());
  try {
    const id = `t-${Date.now()}`, other = `${id}-b`, pair = `${id}:${other}`, now = Date.now();
    await one.sync(); await two.sync();
    await one.insert(id, `h-${id}`, card('Ä'), now);
    assert.equal((await two.sync()).entries.get(id)?.alias, 'Ä', 'the second instance reloads');
    assert.equal(await two.idByToken(`h-${id}`), id);
    assert.equal(await two.idByToken('h-unknown'), null);

    await two.insert(other, `h-${other}`, card('B'), now);
    await two.setVerdict(pair, id, 1, 1, now);
    await one.update(id, card('new'), now); // writes from a stale view
    const c = await one.sync();
    assert.equal(c.entries.get(other)?.alias, 'B', 'whoever writes from a stale view reloads afterwards');
    assert.deepEqual(c.verdicts.get(`${pair}|${id}`), { confirm: 1, share: 1 });

    await one.setMail({ id, email: 'a@b.de', code: `c-${id}`, ok: 0, asked: now, told: '' });
    const row = await two.mailByCode(`c-${id}`);
    assert.ok(row);
    await one.setMail({ ...row, ok: 1 });
    assert.equal((await two.mail(id))?.ok, 1);

    const k = `k-${id}`;
    assert.deepEqual([await one.allow(k, 2, 1000, now), await two.allow(k, 2, 1000, now), await one.allow(k, 2, 1000, now)], [true, true, false], 'the rate limit holds across instances');
    assert.equal(await one.allow(k, 2, 1000, now + 2000), true, 'free again after the window');

    await one.addMessage({ id: `m-${id}`, pair, sender: other, body: 'hi', at: now, seen: null });
    assert.deepEqual(await two.unread(id), { [pair]: 1 });
    await two.markSeen(pair, id, now);
    assert.deepEqual(await one.unread(id), {});
    assert.equal((await one.messages(pair))[0]?.seen, now);
    for (let i = 0; i < 205; i++) await one.addMessage({ id: `m-${id}-${String(i).padStart(3, '0')}`, pair, sender: id, body: `n${i}`, at: now + 1 + i, seen: null });
    const kept = await two.messages(pair);
    assert.equal(kept.length, 200, 'a chat keeps its newest 200 messages, in storage too');
    assert.equal(kept.at(-1)?.body, 'n204');
    assert.deepEqual(await one.unread(other), { [pair]: 200 }, 'the older ones are gone from storage, not just hidden');

    await two.remove(id);
    assert.equal((await one.messages(pair)).length, 0, 'messages disappear with either card');
    const after = await one.sync();
    assert.equal(after.entries.has(id), false);
    assert.equal([...after.verdicts.keys()].some((x) => x.includes(id)), false, 'verdicts disappear with the card');
    assert.equal(await one.mail(id), null);
    assert.equal(await one.purge(now + 1), 1, 'clears everything older than the retention period');
    assert.equal((await two.sync()).entries.has(other), false);
  } finally {
    await one.close(); await two.close();
  }
});

test(`Store (${backend}): parallel candidate answers share a rolling limit across instances`, async () => {
  const first = await openStore(await driver()), second = await openStore(await driver());
  try {
    const now = Date.now(), person = `guess-${now}`, hour = 3_600_000;
    const revision = (await first.sync()).rev;
    assert.equal(await first.allowCandidateAnswer(person, 5, hour, now), true);
    const next = await Promise.all(Array.from({ length: 10 }, (_, i) =>
      (i % 2 ? first : second).allowCandidateAnswer(person, 5, hour, now + 100)));
    assert.equal(next.filter(Boolean).length, 4);
    assert.equal(await second.allowCandidateAnswer(person, 5, hour, now + hour - 1), false);
    assert.equal(await second.allowCandidateAnswer(person, 5, hour, now + hour), true);
    assert.equal(await first.allowCandidateAnswer(person, 5, hour, now + hour), false, 'only the oldest slot expired');
    assert.equal((await second.sync()).rev, revision, 'answer counters do not invalidate the card cache');
  } finally {
    await first.close(); await second.close();
  }
});

test(`Store (${backend}): after someone else's change an instance reloads only what changed`, async () => {
  // Counts how many cards the database hands to this instance (the metered traffic of a hosted database).
  const counting = async (): Promise<{ db: Driver; seen: { rows: number } }> => {
    const d = await driver(), seen = { rows: 0 };
    const all: Driver['all'] = async (sql, params) => { const rows = await d.all(sql, params); if (sql.startsWith('SELECT id, data')) seen.rows += rows.length; return rows as never; };
    return { db: { ...d, all }, seen };
  };
  const first = await counting(), second = await counting(), seen = second.seen;
  const one = await openStore(first.db), two = await openStore(second.db);
  try {
    const tag = `inc-${Date.now()}`, now = Date.now(), ids = Array.from({ length: 40 }, (_, i) => `${tag}-${i}`);
    const at = (i: number): string => ids[i] ?? '';
    for (const id of ids) await one.insert(id, `h-${id}`, card(id), now);
    assert.equal((await two.sync()).entries.has(at(39)), true, 'the first sync loads everything');
    const base = seen.rows;

    await one.insert(`${tag}-new`, `h-${tag}-new`, card('new'), now + 5);
    await one.update(at(3), card('changed'), now + 6);
    let c = await two.sync();
    assert.equal(c.entries.get(`${tag}-new`)?.alias, 'new');
    assert.equal(c.entries.get(at(3))?.alias, 'changed');
    // The same millisecond as the first 40 cards is allowed (overlap); what matters: not all of them again.
    assert.ok(seen.rows - base <= 42 + 2, `reloaded: ${seen.rows - base} cards`);

    // Later, outside the overlap: a single change costs a handful of rows, not the whole table.
    const later = now + 10 * 60_000;
    await one.insert(`${tag}-late`, `h-${tag}-late`, card('late'), later);
    await two.sync();
    const mid = seen.rows;
    await one.update(at(5), card('changed late'), later + 1000);
    await one.setVerdict(`${at(5)}:${at(6)}`, at(5), 1, 0, later + 1000);
    c = await two.sync();
    assert.equal(c.entries.get(at(5))?.alias, 'changed late');
    assert.deepEqual(c.verdicts.get(`${at(5)}:${at(6)}|${at(5)}`), { confirm: 1, share: 0 });
    assert.ok(seen.rows - mid <= 3, `reloaded: ${seen.rows - mid} cards instead of all`);

    await one.remove(at(5));
    c = await two.sync();
    assert.equal(c.entries.has(at(5)), false, 'deleted cards disappear');
    assert.equal([...c.verdicts.keys()].some((k) => k.includes(at(5))), false, 'together with their verdicts');

    // A card with an ancient timestamp (an instance's clock is wrong): the count is off, so everything is reloaded.
    await one.insert(`${tag}-old`, `h-${tag}-old`, card('old'), 1000);
    assert.equal((await two.sync()).entries.get(`${tag}-old`)?.alias, 'old', 'nothing gets lost');
    for (const id of [...ids, `${tag}-new`, `${tag}-late`, `${tag}-old`]) await one.remove(id);
    assert.equal([...(await two.sync()).entries.keys()].some((k) => k.startsWith(tag)), false);
  } finally {
    await one.close(); await two.close();
  }
});

test('Postgres driver: a pinned CA must not be combined with ssl parameters in the URL', async () => {
  // pg-connection-string lets an inline ssl* parameter replace the SSL object, which would silently drop the CA.
  await assert.rejects(pgDriver('postgres://u:p@db.example/x?sslmode=require', { DB_SSL_CA_B64: 'Y2E=' }), /without ssl parameters/);
});

test('Postgres driver: on the Supabase pooler it takes the transaction port, so sleeping instances cannot use up the 15 session connections', () => {
  assert.equal(pooledUrl('postgresql://postgres.ref:pw@aws-0-eu-central-1.pooler.supabase.com:5432/postgres'), 'postgresql://postgres.ref:pw@aws-0-eu-central-1.pooler.supabase.com:6543/postgres');
  assert.equal(pooledUrl('postgresql://postgres.ref:p%40w@aws-0-eu-central-1.pooler.supabase.com/postgres'), 'postgresql://postgres.ref:p%40w@aws-0-eu-central-1.pooler.supabase.com:6543/postgres');
  for (const other of ['postgresql://u:pw@aws-0-eu-central-1.pooler.supabase.com:6543/postgres', 'postgresql://u:pw@db.ref.supabase.co:5432/postgres', 'postgres://u:pw@ep-x.eu-central-1.aws.neon.tech/db?sslmode=require', 'postgres://u:pw@127.0.0.1:5432/x']) {
    assert.equal(pooledUrl(other), other);
  }
});

test(`Store (${backend}): hellos are set, replaced, read per person, and gone with the card`, async () => {
  const store = await openStore(await driver());
  try {
    const a = `ha-${Date.now()}`, b = `${a}-b`, c = `${a}-c`, ab = `${a}:${b}`, ac = `${a}:${c}`, now = Date.now();
    for (const id of [a, b, c]) await store.insert(id, `h-${id}`, card(id.slice(-1)), now);
    await store.setHello(ab, a, 1, 1);
    await store.setHello(ab, b, 1, 2);
    await store.setHello(ac, a, 1, 3);
    await store.setHello(ac, a, 0, 4);
    assert.deepEqual([...(await store.hellos(a))].sort(), [[`${ab}|${a}`, 1], [`${ab}|${b}`, 1], [`${ac}|${a}`, 0]]);
    assert.deepEqual([...(await store.hellos(c))], [[`${ac}|${a}`, 0]]);
    await store.remove(a);
    assert.equal((await store.hellos(b)).size, 0, 'gone with the card');
    await store.remove(b); await store.remove(c);
  } finally {
    await store.close();
  }
});

test(`Store (${backend}): photos and flags go with the card`, async () => {
  const store = await openStore(await driver());
  try {
    const a = `pf-${Date.now()}`, b = `${a}-b`, ab = `${a}:${b}`, now = Date.now();
    for (const id of [a, b]) await store.insert(id, `h-${id}`, card(id.slice(-1)), now);
    await store.setPhoto(a, 'data:image/jpeg;base64,thumb', 'data:image/jpeg;base64,full', now);
    await store.setPhoto(b, 'data:image/jpeg;base64,tb', 'data:image/jpeg;base64,fb', now);
    await store.setPhoto(a, 'data:image/jpeg;base64,thumb2', 'data:image/jpeg;base64,full2', now);
    assert.deepEqual(await store.photo(a), { thumb: 'data:image/jpeg;base64,thumb2', full: 'data:image/jpeg;base64,full2', hidden: false });
    assert.deepEqual([...(await store.thumbs([a, b, 'nobody']))].sort(), [[a, 'data:image/jpeg;base64,thumb2'], [b, 'data:image/jpeg;base64,tb']]);
    assert.equal((await store.thumbs([])).size, 0);
    await store.flag(ab, b, 'photo', now);
    assert.deepEqual(await store.flags(a), [{ pair: ab, reporter: b, reason: 'photo' }]);
    await store.remove(a);
    assert.equal(await store.photo(a), null);
    assert.equal((await store.flags(b)).length, 0, 'flags go with either card');
    assert.equal((await store.photo(b))?.thumb, 'data:image/jpeg;base64,tb', 'the other photo stays');
    await store.delPhoto(b);
    assert.equal(await store.photo(b), null);
    await store.remove(b);
  } finally {
    await store.close();
  }
});

test(`Store (${backend}): a photo reported by three different people is hidden until a new upload`, async () => {
  const store = await openStore(await driver());
  try {
    const o = `ph-${Date.now()}`, t0 = Date.now();
    await store.insert(o, `h-${o}`, card('o'), t0);
    await store.setPhoto(o, 'data:image/jpeg;base64,t', 'data:image/jpeg;base64,f', t0);
    // Only a card that was a day old when it reported counts: the last one is new and never does.
    const r = (n: string): string => `${o}-${n}`;
    for (const n of ['r1', 'r2', 'r5', 'r6']) await store.insert(r(n), `h-${r(n)}`, card(n), n === 'r6' ? t0 : t0 - 2 * REPORTER_AGE_MS);
    for (const n of ['r1', 'r1', 'r2']) await store.flag(`${o}:${r(n)}`, r(n), 'photo', t0 + 1);
    await store.flag(`${o}:${r('r3')}`, r('r3'), 'profile', t0 + 1);
    await store.flag(`${o}:${r('r4')}`, o, 'photo', t0 + 1);
    await store.flag(`${o}:${r('r6')}`, r('r6'), 'photo', t0 + 1);
    assert.equal((await store.photo(o))?.hidden, false, 'two people, a profile report, the owner\'s own report and a brand-new card do not count');
    await store.flag(`${o}:${r('r5')}`, r('r5'), 'photo', t0 + 2);
    assert.equal((await store.photo(o))?.hidden, true);
    assert.equal((await store.thumbs([o])).size, 0);
    await store.setPhoto(o, 'data:image/jpeg;base64,t2', 'data:image/jpeg;base64,f2', t0 + 3);
    assert.equal((await store.photo(o))?.hidden, false, 'reports of the old photo do not count');
    assert.equal((await store.thumbs([o])).get(o), 'data:image/jpeg;base64,t2');
    await store.remove(o);
  } finally {
    await store.close();
  }
});

test(`Store (${backend}): every change of the cards or the verdicts moves the revision that the page's "unchanged" answers rest on`, async () => {
  const store = await openStore(await driver());
  try {
    const id = `r-${Date.now()}`, other = `${id}-b`, pair = `${id}:${other}`;
    let rev = (await store.sync()).rev;
    const moved = async (what: string, write: () => Promise<unknown>): Promise<void> => {
      await write();
      const now = (await store.sync()).rev;
      assert.notEqual(now, rev, `${what} did not move the revision`);
      rev = now;
    };
    await moved('a new card', () => store.insert(id, `h-${id}`, card('R'), Date.now()));
    await moved('a changed card', () => store.update(id, card('R2'), Date.now()));
    await moved('a verdict', () => store.setVerdict(pair, id, 1, 1, Date.now()));
    await moved('a yes in advance', () => store.setVerdict(pair, other, 1, 1, Date.now(), true));
    await moved('a deleted card', () => store.remove(id));
  } finally { await store.close(); }
});

test('Store: a change of the in-memory cards is always followed by moving the revision', async () => {
  // Reading the source is blunt, but a later write path that forgets `bump` would make a page keep a stale answer for good.
  const source = await readFile(new URL('../src/server/store.ts', import.meta.url), 'utf8');
  const lines = source.split('\n');
  const writes = lines.map((text, i) => ({ text, i })).filter(({ text }) => /^\s+change\(/.test(text));
  assert.ok(writes.length >= 4, 'the writes were found');
  for (const { text, i } of writes) assert.match(lines[i + 1] ?? '', /await bump\(/, `after "${text.trim()}" (line ${i + 1}) comes bump()`);
});

test(`Store (${backend}): a yes in advance carries its mark to other instances, a yes by hand replaces it`, async () => {
  const one = await openStore(await driver()), two = await openStore(await driver());
  try {
    const a = `adv-${Date.now()}`, b = `${a}-b`, pair = `${a}:${b}`, now = Date.now();
    await one.sync(); await two.sync();
    await one.insert(a, `h-${a}`, card('A'), now);
    await one.insert(b, `h-${b}`, card('B'), now);
    await one.setVerdict(pair, a, 1, 1, now, true);
    await one.setVerdict(pair, b, 1, 1, now);
    const seen = (await two.sync()).verdicts;
    assert.deepEqual([seen.get(`${pair}|${a}`), seen.get(`${pair}|${b}`)], [{ confirm: 1, share: 1, early: true }, { confirm: 1, share: 1 }]);
    await two.setVerdict(pair, a, 1, 1, now + 1);
    assert.deepEqual((await one.sync()).verdicts.get(`${pair}|${a}`), { confirm: 1, share: 1 }, 'a later yes by hand is not an advance yes');
    // Another instance that starts later reads the mark with the verdict, from the database.
    const c = `${a}-c`, other = `${a}:${c}`;
    await one.insert(c, `h-${c}`, card('C'), now);
    await two.setVerdict(other, a, 1, 1, now + 2, true);
    const fresh = await openStore(await driver());
    try {
      assert.deepEqual((await fresh.sync()).verdicts.get(`${other}|${a}`), { confirm: 1, share: 1, early: true });
    } finally {
      await fresh.close();
    }
    await one.remove(a);
    assert.equal([...(await two.sync()).verdicts.keys()].some((k) => k.includes(a)), false, 'the verdicts go with the card');
  } finally {
    await one.close(); await two.close();
  }
});

test(`Store (${backend}): a yes in advance never replaces an answer that is already there`, async () => {
  const one = await openStore(await driver()), two = await openStore(await driver());
  try {
    const a = `adn-${Date.now()}`, b = `${a}-b`, pair = `${a}:${b}`, now = Date.now();
    await one.sync(); await two.sync();
    await one.insert(a, `h-${a}`, card('A'), now);
    await one.insert(b, `h-${b}`, card('B'), now);
    // Two instances: the second has not read the no yet when it decides to say yes in advance.
    assert.equal(await one.setVerdict(pair, a, 0, 0, now), true);
    assert.equal(await two.setVerdict(pair, a, 1, 1, now + 1, true), false, 'the answer that was there stays');
    const seen = (await one.sync()).verdicts.get(`${pair}|${a}`);
    assert.deepEqual(seen, { confirm: 0, share: 0 });
    assert.deepEqual((await two.sync()).verdicts.get(`${pair}|${a}`), { confirm: 0, share: 0 }, 'and no mark was kept for a yes that was not given');
    // Without an answer it is written, and a yes by hand still replaces it.
    assert.equal(await two.setVerdict(pair, b, 1, 1, now + 2, true), true);
    assert.equal(await two.setVerdict(pair, b, 1, 0, now + 3), true);
    assert.deepEqual((await one.sync()).verdicts.get(`${pair}|${b}`), { confirm: 1, share: 0 });
  } finally {
    await one.close(); await two.close();
  }
});

test(`Store (${backend}): a visit keeps a card out of the purge, once a day, without changing what other instances see`, async () => {
  const one = await openStore(await driver()), two = await openStore(await driver());
  const day = 86_400_000, id = `visit-${Date.now()}`, then = Date.now() - 170 * day, now = Date.now();
  try {
    await one.sync(); await two.sync();
    await one.insert(id, `h-${id}`, card('Visit'), then);
    await two.sync();
    const rev = (await two.sync()).rev;
    await one.touch(id, now - 3_600_000);
    await one.touch(id, now); // within a day of the first: nothing is written
    assert.equal((await two.sync()).rev, rev, 'a visit is no change: no other instance has to read anything again');
    await two.purge(now - 100 * day);
    assert.equal((await two.sync()).entries.has(id), true, 'a card visited an hour ago is not 100 days old, whatever its last change');
    await one.purge(now - 7_200_000);
    assert.equal((await one.sync()).entries.has(id), true, 'visited an hour ago: kept by a cutoff of two hours ago');
    await one.purge(now + 1_000);
    assert.equal((await one.sync()).entries.has(id), false, 'and expires, like any card, once the visit is old enough');
  } finally {
    await one.close(); await two.close();
  }
});

test(`Store (${backend}): a write that no search reads moves the revision but not the search's generation`, async () => {
  const store = await openStore(await driver());
  try {
    const id = `match-${Date.now()}`, other = `${id}-b`, now = Date.now();
    const base = card('Match');
    await store.insert(id, `h-${id}`, base, now);
    const seen = async (): Promise<{ rev: number; gen: number; match: number }> => { const s = await store.sync(); return { rev: s.rev, gen: s.gen, match: s.match }; };
    const was = await seen();
    for (const [what, change] of [['visible', { visible: true }], ['bio', { bio: 'hello' }], ['advance', { advance: true }], ['email', { email: 'a@example.org' }]] as const) {
      const before = await seen();
      await store.update(id, { ...base, ...change }, now);
      const after = await seen();
      assert.notEqual(after.rev, before.rev, `${what}: the page has to learn of it`);
      assert.equal(after.match, before.match, `${what}: the twin searches stay valid`);
    }
    const before = await seen();
    await store.update(id, { ...base, alias: 'Other name' }, now);
    assert.equal((await seen()).match, before.match + 1, 'a field a search reads (the alias is shown to a connected twin)');
    await store.insert(other, `h-${other}`, card('B'), now);
    assert.equal((await seen()).match, before.match + 2, 'a new card');
    await store.setVerdict(`${id}:${other}`, id, 1, 1, now);
    assert.equal((await seen()).match, before.match + 3, 'a verdict');
    assert.ok((await seen()).match > was.match);
    // What another instance wrote is not known to be harmless.
    const two = await openStore(await driver());
    try {
      await two.sync();
      const mine = (await seen()).match;
      await two.update(id, { ...base, visible: true }, now + 1);
      assert.ok((await store.sync()).match > mine, 'a reload after another instance wrote starts the searches again');
    } finally { await two.close(); }
  } finally { await store.close(); }
});

test(`Store (${backend}): the list of mails told is edited in turns and never written back over a removed or changed address`, async () => {
  const store = await openStore(await driver());
  try {
    const id = `told-${Date.now()}`;
    await store.setMail({ id, email: 'a@example.org', code: 'code-1', ok: 0, asked: 0, told: '' });
    assert.equal(await store.editTold(id, 'code-1', (t) => `${t} x`.trim()), false, 'an address that was not confirmed is told nothing');
    await store.confirmMail('code-1');
    assert.equal((await store.mail(id))?.ok, 1);
    // Two events at once: both stay. Each one reads, edits and compares; the loser reads again.
    const results = await Promise.all(['p:one', 'p:two', 'p:three'].map((mark) => store.editTold(id, 'code-1', (t) => (t ? `${t} ${mark}` : mark))));
    assert.deepEqual(results, [true, true, true]);
    assert.deepEqual((await store.mail(id))?.told.split(' ').sort(), ['p:one', 'p:three', 'p:two']);
    assert.equal(await store.editTold(id, 'code-1', () => null), false, 'null leaves the list as it is');
    assert.equal((await store.mail(id))?.told.split(' ').length, 3);
    assert.equal(await store.editTold(id, 'another-code', () => 'x'), false, 'a changed address has another code');
    await store.markAsked(id, 'another-code', 5);
    assert.equal((await store.mail(id))?.asked, 0, 'nor is it noted as asked');
    await store.markAsked(id, 'code-1', 5);
    assert.equal((await store.mail(id))?.asked, 5);
    // "No more emails" while something is in flight: nothing brings the row back.
    await store.delMail(id);
    assert.equal(await store.editTold(id, 'code-1', (t) => `${t} late`), false);
    await store.markAsked(id, 'code-1', 6);
    await store.confirmMail('code-1');
    assert.equal(await store.mail(id), null);
  } finally { await store.close(); }
});

test(`Store (${backend}): instances that start together on a new schema all come up`, { skip: pg ? false : 'the creation of a table races on Postgres only' }, async () => {
  const fresh = await ownSchema(TEST_DATABASE_URL as string);
  try {
    // Six rounds: without the lock about four starts in five fail with "duplicate key value violates unique constraint pg_type_typname_nsp_index".
    for (let round = 0; round < 6; round++) {
      const schema = await ownSchema(TEST_DATABASE_URL as string);
      const drivers = await Promise.all(Array.from({ length: 6 }, () => pgDriver(schema.url)));
      try {
        const results = await Promise.allSettled(drivers.map((d) => openStore(d)));
        assert.deepEqual(results.filter((r) => r.status === 'rejected').map((r) => String((r as PromiseRejectedResult).reason)), [], `round ${round}`);
        await Promise.all(results.map((r) => r.status === 'fulfilled' ? r.value.close() : undefined));
      } finally { await schema.drop(); }
    }
  } finally { await fresh.drop(); }
});
