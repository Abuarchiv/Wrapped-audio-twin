// The same tests run against SQLite and, when TEST_DATABASE_URL is set, against Postgres (as in production).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Entry } from '../src/domain/types.ts';
import { normalizeEntry } from '../src/server/entry.ts';
import { openStore, pgDriver, pooledUrl, REPORTER_AGE_MS, SAVE_RETRY_MS, sqliteDriver } from '../src/server/store.ts';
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
    const id = randomUUID(), other = randomUUID(), pair = `${id}:${other}`, now = Date.now();
    await one.sync(); await two.sync();
    await one.insert(id, `h-${id}`, card('Ä'), now);
    assert.equal((await two.sync()).entries.get(id)?.alias, 'Ä', 'the second instance reloads');
    assert.equal(await two.idByToken(`h-${id}`), id);
    assert.equal(await two.idByToken('h-unknown'), null);

    await two.insert(other, `h-${other}`, card('B'), now);
    await two.setVerdict(pair, id, 1, 1, now);
    await one.patch(id, card('new'), now); // writes from a stale view
    const c = await one.sync();
    assert.equal(c.entries.get(other)?.alias, 'B', 'whoever writes from a stale view reloads afterwards');
    assert.deepEqual(c.verdicts.get(`${pair}|${id}`), { confirm: 1, share: 1 });

    await one.askMail(id, 'a@b.de', `c-${id}`);
    const row = await two.mailByCode(`c-${id}`);
    assert.ok(row);
    assert.equal(await one.confirmMail(row.code), id);
    assert.equal((await two.mail(id))?.ok, 1);

    const k = `k-${id}`;
    assert.deepEqual([await one.allow(k, 2, 1000, now), await two.allow(k, 2, 1000, now), await one.allow(k, 2, 1000, now)], [true, true, false], 'the rate limit holds across instances');
    assert.equal(await one.allow(k, 2, 1000, now + 2000), true, 'free again after the window');

    await one.addMessage({ id: `m-${id}`, pair, sender: other, body: 'hi', at: now, seen: null });
    assert.deepEqual((await two.inbox(id)).unread, { [pair]: 1 });
    assert.equal((await one.inbox(other)).last.get(pair)?.body, 'hi', 'the newest message of the chat, for either person');
    await two.markSeen(pair, id, now);
    assert.deepEqual((await one.inbox(id)).unread, {});
    assert.equal((await one.messages(pair))[0]?.seen, now);
    for (let i = 0; i < 205; i++) await one.addMessage({ id: `m-${id}-${String(i).padStart(3, '0')}`, pair, sender: id, body: `n${i}`, at: now + 1 + i, seen: null });
    const kept = await two.messages(pair);
    assert.equal(kept.length, 200, 'a chat keeps its newest 200 messages, in storage too');
    assert.equal(kept.at(-1)?.body, 'n204');
    assert.deepEqual((await one.inbox(other)).unread, { [pair]: 200 }, 'the older ones are gone from storage, not just hidden');
    assert.equal((await one.inbox(other)).last.get(pair)?.body, 'n204');
    assert.deepEqual((await two.inbox(id)).unread, {}, 'a person\'s own messages never count as unread for them');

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
    const now = Date.now(), ids = Array.from({ length: 40 }, () => randomUUID()), late = { new: randomUUID(), late: randomUUID(), old: randomUUID() };
    const at = (i: number): string => ids[i] ?? '';
    for (const id of ids) await one.insert(id, `h-${id}`, card(id), now);
    assert.equal((await two.sync()).entries.has(at(39)), true, 'the first sync loads everything');
    const base = seen.rows;

    await one.insert(late.new, `h-${late.new}`, card('new'), now + 5);
    await one.patch(at(3), card('changed'), now + 6);
    let c = await two.sync();
    assert.equal(c.entries.get(late.new)?.alias, 'new');
    assert.equal(c.entries.get(at(3))?.alias, 'changed');
    // The same millisecond as the first 40 cards is allowed (overlap); what matters: not all of them again.
    assert.ok(seen.rows - base <= 42 + 2, `reloaded: ${seen.rows - base} cards`);

    // Later, outside the overlap: a single change costs a handful of rows, not the whole table.
    const later = now + 10 * 60_000;
    await one.insert(late.late, `h-${late.late}`, card('late'), later);
    await two.sync();
    const mid = seen.rows;
    await one.patch(at(5), card('changed late'), later + 1000);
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
    await one.insert(late.old, `h-${late.old}`, card('old'), 1000);
    assert.equal((await two.sync()).entries.get(late.old)?.alias, 'old', 'nothing gets lost');
    const mine: string[] = [...ids, ...Object.values(late)];
    for (const id of mine) await one.remove(id);
    assert.equal([...(await two.sync()).entries.keys()].some((k) => mine.includes(k)), false);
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
    const a = randomUUID(), b = randomUUID(), c = randomUUID(), ab = `${a}:${b}`, ac = `${a}:${c}`, now = Date.now();
    for (const [id, alias] of [[a, 'A'], [b, 'B'], [c, 'C']] as const) await store.insert(id, `h-${id}`, card(alias), now);
    await store.setHello(ab, a, 1, 1);
    await store.setHello(ab, b, 1, 2);
    await store.setHello(ac, a, 1, 3);
    await store.setHello(ac, a, 0, 4);
    assert.deepEqual([...(await store.hellos(a))].sort(), [[`${ab}|${a}`, 1], [`${ab}|${b}`, 1], [`${ac}|${a}`, 0]].sort());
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
    const a = randomUUID(), b = randomUUID(), ab = `${a}:${b}`, now = Date.now();
    for (const [id, alias] of [[a, 'A'], [b, 'B']] as const) await store.insert(id, `h-${id}`, card(alias), now);
    await store.setPhoto(a, 'data:image/jpeg;base64,thumb', 'data:image/jpeg;base64,full', now);
    await store.setPhoto(b, 'data:image/jpeg;base64,tb', 'data:image/jpeg;base64,fb', now);
    await store.setPhoto(a, 'data:image/jpeg;base64,thumb2', 'data:image/jpeg;base64,full2', now);
    assert.deepEqual(await store.photo(a), { thumb: 'data:image/jpeg;base64,thumb2', full: 'data:image/jpeg;base64,full2', hidden: false });
    assert.deepEqual([...(await store.thumbs([a, b, randomUUID()]))].sort(), [[a, 'data:image/jpeg;base64,thumb2'], [b, 'data:image/jpeg;base64,tb']].sort());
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
    const o = randomUUID(), t0 = Date.now();
    await store.insert(o, `h-${o}`, card('o'), t0);
    await store.setPhoto(o, 'data:image/jpeg;base64,t', 'data:image/jpeg;base64,f', t0);
    // Only a card that was a day old when it reported counts: the last one is new and never does.
    const reporters = new Map(['r1', 'r2', 'r3', 'r4', 'r5', 'r6'].map((n) => [n, randomUUID()])), r = (n: string): string => reporters.get(n) ?? '';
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
    const id = randomUUID(), other = randomUUID(), pair = `${id}:${other}`;
    let rev = (await store.sync()).rev;
    const moved = async (what: string, write: () => Promise<unknown>): Promise<void> => {
      await write();
      const now = (await store.sync()).rev;
      assert.notEqual(now, rev, `${what} did not move the revision`);
      rev = now;
    };
    await moved('a new card', () => store.insert(id, `h-${id}`, card('R'), Date.now()));
    await moved('a changed card', () => store.patch(id, card('R2'), Date.now()));
    await moved('the other card of the pair', () => store.insert(other, `h-${other}`, card('B'), Date.now()));
    await moved('a verdict', () => store.setVerdict(pair, id, 1, 1, Date.now()));
    await moved('a yes in advance', () => store.setVerdict(pair, other, 1, 1, Date.now(), true));
    await moved('a deleted card', () => store.remove(id));
    await store.remove(other);
  } finally { await store.close(); }
});

test(`Store (${backend}): a patch sets only the fields it names, on the card as the database holds it, and brings back no deleted card`, async () => {
  const one = await openStore(await driver()), two = await openStore(await driver());
  try {
    const id = randomUUID(), now = Date.now();
    await one.insert(id, `h-${id}`, { ...card('P'), visible: true, bio: 'hi' }, now);
    await two.sync();
    // Two instances, each holding the card as it was: the fields each one sets both stay.
    await one.patch(id, { visible: false }, now + 1);
    await two.patch(id, { alias: 'Q', bio: null, self: { ...card('P').self, age: 31 } }, now + 2);
    const fresh = await openStore(await driver());
    try {
      const c = (await fresh.sync()).entries.get(id);
      assert.deepEqual([c?.alias, c?.visible, c?.bio, c?.self.age, c?.claim.country], ['Q', false, null, 31, 'ES']);
    } finally { await fresh.close(); }
    await one.remove(id);
    await one.patch(id, { visible: true }, now + 3);
    assert.equal((await one.sync()).entries.has(id), false, 'a switch that lands after the deletion does not bring the card back');
  } finally { await one.close(); await two.close(); }
});

test(`Store (${backend}): a card stored with a lone surrogate in its text can still be switched off and keeps its other fields`, async () => {
  const store = await openStore(await driver());
  try {
    // Older cards may hold one: the name rules let it through until they made text well formed, and Postgres will not read such text as jsonb.
    const id = randomUUID(), now = Date.now();
    await store.insert(id, `h-${id}`, { ...card('x'), alias: 'Ana \ud83d', visible: true, bio: 'hi' }, now);
    await store.patch(id, { visible: false }, now + 1);
    const fresh = await openStore(await driver());
    try {
      const c = (await fresh.sync()).entries.get(id);
      assert.deepEqual([c?.alias, c?.visible, c?.bio, c?.claim.country], ['Ana \ud83d', false, 'hi', 'ES']);
    } finally { await fresh.close(); }
  } finally { await store.close(); }
});

test(`Store (${backend}): a patch whose card is changed between its read and its write reads it again and keeps both changes`, async () => {
  const d = await driver();
  let between: (() => Promise<void>) | null = null;
  const one = await openStore({ ...d, all: async (sql, params) => { const go = between; if (go && sql.startsWith('UPDATE entries SET data')) { between = null; await go(); } return d.all(sql, params) as never; } });
  const two = await openStore(await driver());
  try {
    const id = randomUUID(), now = Date.now();
    await one.insert(id, `h-${id}`, { ...card('C'), visible: true }, now);
    await two.sync();
    between = () => two.patch(id, { bio: 'from two' }, now + 1);
    await one.patch(id, { visible: false }, now + 2);
    const fresh = await openStore(await driver());
    try {
      const c = (await fresh.sync()).entries.get(id);
      assert.deepEqual([c?.visible, c?.bio], [false, 'from two']);
    } finally { await fresh.close(); }
  } finally { await one.close(); await two.close(); }
});

test('Store: a change of the in-memory cards is always followed by moving the revision', async () => {
  // Reading the source is blunt, but a later write path that forgets `bump` would make a page keep a stale answer for good.
  const source = await readFile(new URL('../src/server/store.ts', import.meta.url), 'utf8');
  const lines = source.split('\n');
  const writes = lines.map((text, i) => ({ text, i })).filter(({ text }) => /^\s+change\(/.test(text));
  assert.ok(writes.length >= 4, 'the writes were found');
  for (const { text, i } of writes) assert.match(lines[i + 1] ?? '', /await bump\(/, `after "${text.trim()}" (line ${i + 1}) comes bump()`);
});

test('Store: every INSERT in store.ts names its columns', async () => {
  // Old and new instances run side by side during a deploy. An INSERT that fills a table by position breaks on SQLite once
  // the table has one more column, and on Postgres silently writes the default into it; one that names its columns does neither.
  const source = await readFile(new URL('../src/server/store.ts', import.meta.url), 'utf8');
  const inserts = [...source.matchAll(/INSERT INTO\s+(\w+)\s*(\S)/g)].map((m) => ({ table: m[1], next: m[2], line: source.slice(0, m.index).split('\n').length }));
  assert.ok(inserts.length >= 10, 'the inserts were found');
  const positional = inserts.filter(({ next }) => next !== '(').map(({ table, line }) => `${table} (line ${line})`);
  assert.deepEqual(positional, [], 'every INSERT INTO <table> is followed by its list of columns');
});

test(`Store (${backend}): a yes in advance carries its mark to other instances, a yes by hand replaces it`, async () => {
  const one = await openStore(await driver()), two = await openStore(await driver());
  try {
    const a = randomUUID(), b = randomUUID(), pair = `${a}:${b}`, now = Date.now();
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
    const c = randomUUID(), other = `${a}:${c}`;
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
    const a = randomUUID(), b = randomUUID(), pair = `${a}:${b}`, now = Date.now();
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
  const day = 86_400_000, id = randomUUID(), then = Date.now() - 170 * day, now = Date.now();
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

test(`Store (${backend}): the purge removes what is left of a card that is gone, and nothing of a card that is still there`, async () => {
  const raw = await driver(), store = await openStore(raw);
  const gone = randomUUID(), kept = randomUUID(), third = randomUUID(), now = Date.now();
  try {
    await store.insert(kept, `h-${kept}`, card('K'), now);
    await store.insert(third, `h-${third}`, card('T'), now);
    // As a request still running during a deletion left them (before this was fixed, a mail wrote its row back).
    const lost = `${gone}:${kept}`, live = `${kept}:${third}`;
    await raw.all("INSERT INTO mail VALUES (?, 'gone@example.org', ?, 1, 0, '')", [gone, `c-${gone}`]);
    await raw.all("INSERT INTO photos VALUES (?, 't', 'f', 0)", [gone]);
    await raw.all('INSERT INTO weekly VALUES (?, 0, 0)', [gone]);
    await store.startWeekly(kept, now);
    for (const [pair, person] of [[lost, gone], [lost, kept]] as const) {
      await raw.all('INSERT INTO verdicts VALUES (?, ?, 1, 1, ?)', [pair, person, now]);
      await raw.all('INSERT INTO advances VALUES (?, ?)', [pair, person]);
      await raw.all('INSERT INTO hellos VALUES (?, ?, 1, ?)', [pair, person, now]);
      await raw.all("INSERT INTO flags VALUES (?, ?, 'other', ?)", [pair, person, now]);
      await raw.all("INSERT INTO messages VALUES (?, ?, ?, 'hi', ?, NULL)", [`m-${pair}-${person}`, pair, person, now]);
    }
    await raw.all("INSERT INTO mail VALUES (?, 'kept@example.org', ?, 1, 0, '')", [kept, `c-${kept}`]);
    await store.setVerdict(live, kept, 1, 1, now);
    await store.setHello(live, third, 1, now);
    await store.addMessage({ id: `m-${live}`, pair: live, sender: third, body: 'hi', at: now, seen: null });
    assert.equal((await store.sync()).verdicts.has(`${lost}|${kept}`), true);

    assert.equal(await store.purge(now - 180 * 86_400_000), 0, 'no card is old enough');
    for (const table of ['mail', 'photos', 'weekly', 'verdicts', 'advances', 'hellos', 'flags', 'messages']) {
      const left = await raw.all(`SELECT * FROM ${table} WHERE ${table === 'mail' || table === 'photos' || table === 'weekly' ? 'id' : 'pair'} LIKE ?`, [`%${gone}%`]);
      assert.deepEqual(left, [], `${table}: nothing of the deleted card`);
    }
    assert.equal((await store.sync()).verdicts.has(`${lost}|${kept}`), false, 'and the instance forgets the verdict');
    assert.equal((await store.mail(kept))?.email, 'kept@example.org');
    assert.equal(await store.weekly(kept), now, 'the weekly note of a card that is there stays asked for');
    assert.equal((await store.sync()).verdicts.has(`${live}|${kept}`), true);
    assert.equal((await store.hellos(kept)).size, 1);
    assert.equal((await store.messages(live)).length, 1);
  } finally {
    await store.remove(kept); await store.remove(third);
    await store.close();
  }
});

test(`Store (${backend}): writes that arrive after a card was deleted leave nothing of it`, async () => {
  const store = await openStore(await driver());
  const id = randomUUID(), other = randomUUID(), pair = `${id}:${other}`, now = Date.now();
  try {
    await store.insert(id, `h-${id}`, card('A'), now);
    await store.insert(other, `h-${other}`, card('B'), now);
    await store.askMail(id, 'a@example.org', `c-${id}`);
    assert.equal(await store.confirmMail(`c-${id}`), id);
    const row = await store.mail(id);
    assert.ok(row);
    assert.equal(await store.markTold(id, row.email, row.told, 'x:match'), true, 'a mark goes onto the row as it was read');
    assert.equal(await store.markTold(id, row.email, row.told, 'x:yes'), false, 'but not twice: the first one changed it');
    await store.remove(id);
    // What a request that began before the deletion still writes afterwards.
    assert.equal(await store.markTold(id, row.email, 'x:match', 'x:match y:yes'), false);
    assert.equal(await store.confirmMail(`c-${id}`), null);
    assert.equal(await store.askMail(id, 'a@example.org', `c-${id}`), null);
    await store.addMessage({ id: `m-${id}`, pair, sender: other, body: 'are you there', at: now, seen: null });
    assert.equal(await store.setVerdict(pair, other, 1, 1, now), false, 'a yes about the deleted card');
    assert.equal(await store.setVerdict(pair, other, 1, 1, now, true), false, 'a yes in advance');
    assert.equal(await store.setHello(pair, other, 1, now), false);
    await store.flag(pair, other, 'profile', now);
    assert.equal(await store.mail(id), null);
    assert.equal((await store.messages(pair)).length, 0);
    assert.equal((await store.sync()).verdicts.has(`${pair}|${other}`), false);
    assert.equal((await store.hellos(other)).size, 0);
    assert.deepEqual(await store.flags(other), []);
  } finally {
    await store.remove(other);
    await store.close();
  }
});

test(`Store (${backend}): an address is only ever written as the request that read it expects`, async () => {
  const store = await openStore(await driver());
  const id = randomUUID(), now = Date.now();
  try {
    await store.insert(id, `h-${id}`, card('A'), now);
    await store.askMail(id, 'a@example.org', `c1-${id}`);
    await store.confirmMail(`c1-${id}`);
    const read = await store.mail(id);
    assert.ok(read);
    assert.equal(await store.markTold(id, 'a@example.org', '', 'x:match'), true);
    // The same address saved again keeps what it has: its code (the mail already sent stays valid), its confirmation, its marks.
    assert.deepEqual(await store.askMail(id, 'a@example.org', `c2-${id}`), { id, email: 'a@example.org', code: `c1-${id}`, ok: 1, asked: 0, told: 'x:match' });

    // Unsubscribed, then the same address given again: a request that read the confirmed row must not mail the new,
    // unconfirmed one.
    assert.equal(await store.stopMail(`c1-${id}`), true);
    await store.askMail(id, 'a@example.org', `c3-${id}`);
    assert.equal(await store.markTold(id, 'a@example.org', '', 'y:yes'), false, 'not confirmed');
    // Another address, confirmed meanwhile: a request that read the old one must not write onto it (it would mail the old one).
    await store.askMail(id, 'b@example.org', `c4-${id}`);
    await store.confirmMail(`c4-${id}`);
    assert.equal(await store.markTold(id, 'a@example.org', '', 'y:yes'), false, 'another address');
    assert.equal(await store.markTold(id, 'b@example.org', '', 'y:yes'), true);

    // The confirmation mail of an old address went out after the address was changed: the new one is not "asked".
    await store.askMail(id, 'c@example.org', `c5-${id}`);
    await store.markAsked(id, `c4-${id}`, now);
    assert.equal((await store.mail(id))?.asked, 0);
    await store.markAsked(id, `c5-${id}`, now);
    assert.equal((await store.mail(id))?.asked, now);
    assert.equal(await store.stopMail(`c4-${id}`), false, 'the old link stops nothing');
    assert.equal((await store.mail(id))?.email, 'c@example.org');
  } finally {
    await store.remove(id);
    await store.close();
  }
});

test(`Store (${backend}): a request id is kept for its day only: the next save on any instance clears what is older`, async () => {
  const raw = await driver(), store = await openStore(raw);
  try {
    const old = `old-${Date.now()}`, fresh = `new-${Date.now()}`, now = Date.now();
    assert.equal(await store.claimSave(old, { id: 'card-old', sealed: 's', digest: 'd' }, now - SAVE_RETRY_MS - 1000), null);
    assert.equal(await store.claimSave(fresh, { id: 'card-new', sealed: 's', digest: 'd' }, now), null);
    assert.deepEqual((await raw.all<{ rid: string }>('SELECT rid FROM saves WHERE rid IN (?, ?)', [old, fresh])).map((r) => r.rid), [fresh], 'no purge needed');
  } finally { await store.close(); }
});

test(`Store (${backend}): a write that no search reads moves the revision but not the search's generation`, async () => {
  const store = await openStore(await driver());
  try {
    const id = randomUUID(), other = randomUUID(), now = Date.now();
    const base = card('Match');
    await store.insert(id, `h-${id}`, base, now);
    const seen = async (): Promise<{ rev: number; gen: number; match: number }> => { const s = await store.sync(); return { rev: s.rev, gen: s.gen, match: s.match }; };
    const was = await seen();
    for (const [what, change] of [['visible', { visible: true }], ['bio', { bio: 'hello' }], ['advance', { advance: true }], ['email', { email: 'a@example.org' }]] as const) {
      const before = await seen();
      await store.patch(id, { ...base, ...change }, now);
      const after = await seen();
      assert.notEqual(after.rev, before.rev, `${what}: the page has to learn of it`);
      assert.equal(after.match, before.match, `${what}: the twin searches stay valid`);
    }
    const before = await seen();
    await store.patch(id, { ...base, alias: 'Other name' }, now);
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
      await two.patch(id, { ...base, visible: true }, now + 1);
      assert.ok((await store.sync()).match > mine, 'a reload after another instance wrote starts the searches again');
    } finally { await two.close(); }
  } finally { await store.close(); }
});

type Params = Parameters<Driver['all']>[1];
/** How the database would run a statement, one line per step. The statement itself is not run. */
const plan = async (d: Driver, sql: string, params: Params): Promise<string> => pg
  ? (await d.all<{ 'QUERY PLAN': string }>(`EXPLAIN ${sql}`, params)).map((r) => r['QUERY PLAN']).join('\n')
  : (await d.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`, params)).map((r) => r.detail).join('\n');
/** A driver that notes every statement it is given, with its parameters. */
const noting = (d: Driver, sent: [string, Params][]): Driver => ({ ...d, all: async (sql, params) => { sent.push([sql, params]); return d.all(sql, params) as never; } });
const PAIR_TABLES = ['hellos', 'messages', 'flags', 'verdicts', 'advances'];
/**
 * Postgres weighs the size of a table: a handful of rows it reads whole, whatever the indexes. Ten thousand rows of other
 * pairs per table, counted with ANALYZE, make it choose as it would on a live table. SQLite plans from the indexes alone.
 * Returns what takes the rows away again.
 */
async function crowded(raw: Driver): Promise<() => Promise<void>> {
  if (!pg) return async () => {};
  const pair = "gen_random_uuid()::text || ':' || gen_random_uuid()::text", rows = 'FROM generate_series(1, 10000) AS i';
  await raw.all(`INSERT INTO hellos (pair, person, state, at) SELECT ${pair}, 'crowd', 1, i ${rows}`);
  await raw.all(`INSERT INTO messages (id, pair, sender, body, at, seen) SELECT 'crowd-' || i, ${pair}, 'crowd', 'x', i, NULL ${rows}`);
  await raw.all(`INSERT INTO flags (pair, reporter, reason, at) SELECT ${pair}, 'crowd', 'other', i ${rows}`);
  await raw.all(`INSERT INTO verdicts (pair, person, confirm, share, at) SELECT ${pair}, 'crowd', 1, 1, i ${rows}`);
  await raw.all(`INSERT INTO advances (pair, person) SELECT ${pair}, 'crowd' ${rows}`);
  await raw.all(`ANALYZE ${PAIR_TABLES.join(', ')}`);
  return async () => {
    for (const [table, who] of [['hellos', 'person'], ['messages', 'sender'], ['flags', 'reporter'], ['verdicts', 'person'], ['advances', 'person']]) await raw.all(`DELETE FROM ${table} WHERE ${who} = 'crowd'`);
  };
}

// A look at one's card reads the hellos and chats of one person, a list of people their photos, and a deletion clears five
// tables: none of them may read a whole table, which grows with everybody's pairs.
test(`Store (${backend}): the pair lookups use an index`, async () => {
  const raw = await driver(), sent: [string, Params][] = [];
  const store = await openStore(noting(raw, sent));
  const tidy = await crowded(raw);
  const a = randomUUID(), b = randomUUID(), pair = `${a}:${b}`, now = Date.now();
  try {
    for (const [id, alias] of [[a, 'A'], [b, 'B']] as const) await store.insert(id, `h-${id}`, card(alias), now);
    await store.setVerdict(pair, a, 1, 1, now);
    await store.setVerdict(pair, b, 1, 1, now, true);
    await store.setHello(pair, a, 1, now);
    await store.flag(pair, a, 'photo', now);
    await store.setPhoto(b, 'data:image/webp;base64,t', 'data:image/webp;base64,f', now);
    await store.addMessage({ id: randomUUID(), pair, sender: a, body: 'hi', at: now, seen: null });
    sent.length = 0;
    await store.hellos(b); await store.flags(b); await store.inbox(b); await store.photo(b); await store.thumbs([b]);
    await store.remove(b);
    const lookups = sent.filter(([sql]) => new RegExp(`\\b(FROM|JOIN) (${PAIR_TABLES.join('|')})\\b`).test(sql));
    assert.ok(lookups.length >= 9, `the reads and the deletions were seen: ${lookups.length}`);
    // SQLite names a table by its alias in the plan ("SCAN f"), so there any whole table read counts.
    const scan = pg ? new RegExp(`Seq Scan on (${PAIR_TABLES.join('|')})\\b`) : /^SCAN /m;
    for (const [sql, params] of lookups) {
      const steps = await plan(raw, sql, params);
      assert.doesNotMatch(steps, scan, `${sql}\n${steps}`);
      assert.match(steps, pg ? /Index/ : /USING (COVERING )?INDEX/, `${sql}\n${steps}`);
    }
  } finally {
    await store.remove(a);
    await tidy();
    await store.close();
  }
});

// Every request after another instance wrote reads the verdicts given since; without the index that reads all of them.
test(`Store (${backend}): the incremental verdict read uses verdicts_at`, async () => {
  const raw = await driver(), sent: [string, Params][] = [];
  const one = await openStore(noting(raw, sent)), two = await openStore(await driver());
  const tidy = await crowded(raw);
  const a = randomUUID(), b = randomUUID(), pair = `${a}:${b}`, now = Date.now();
  try {
    for (const id of [a, b]) await two.insert(id, `h-${id}`, card('V'), now);
    await two.setVerdict(pair, a, 1, 1, now);
    await one.sync();
    await two.setVerdict(pair, b, 1, 1, now + 1);
    sent.length = 0;
    assert.deepEqual((await one.sync()).verdicts.get(`${pair}|${b}`), { confirm: 1, share: 1 });
    const read = sent.find(([sql]) => /FROM verdicts WHERE at >= \?/.test(sql));
    assert.ok(read, sent.map(([sql]) => sql).join('\n'));
    assert.ok(Number(read[1]?.[0]) > 0, 'what changed since the newest verdict this instance had seen, not everything');
    const steps = await plan(raw, ...read);
    assert.match(steps, /verdicts_at/, steps);
  } finally {
    await two.remove(a); await two.remove(b);
    await tidy();
    await one.close(); await two.close();
  }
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
