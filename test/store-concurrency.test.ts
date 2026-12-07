// What happens when requests arrive at the same time. SQLite answers one statement at a time, so a slow driver stands
// in for the network: every statement waits a few milliseconds first, and requests interleave the way they do against
// a hosted database. With TEST_DATABASE_URL the same tests run on Postgres.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { CreateEntryResponse, MeResponse } from '../src/domain/types.ts';
import type { Entry } from '../src/domain/types.ts';
import { createApi } from '../src/server/api.ts';
import { normalizeEntry } from '../src/server/entry.ts';
import { openStore, pgDriver, sqliteDriver } from '../src/server/store.ts';
import type { Driver } from '../src/server/store.ts';
import { ANA, BEA } from './helpers/cards.ts';
import { ownSchema, TEST_DATABASE_URL } from './helpers/database.ts';

const own = TEST_DATABASE_URL ? await ownSchema(TEST_DATABASE_URL) : null;
const pg = own?.url;
after(async () => { await own?.drop(); });
const backend = pg ? 'Postgres' : 'SQLite';
const file = path.join(mkdtempSync(path.join(tmpdir(), 'wat-')), 'c.db');
let shared: Driver | null = null;
const driver = async (): Promise<Driver> => (pg ? (shared ??= { ...(await pgDriver(pg)), close: async () => {} }) : sqliteDriver(file));
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const card = (alias: string): Entry => normalizeEntry({ alias, contact: '@x', consent: { adult: true, store: true }, self: { country: 'DE', age: 30 }, claim: { country: 'ES' } });
const HOUR = 3_600_000;

/** The same database, but each statement first waits `ms`, and `gate` may hold a statement back until it is released. */
function slow(inner: Driver, ms: number, gate?: (sql: string) => Promise<void> | undefined): Driver {
  return { dialect: inner.dialect, all: async (sql, params) => { await sleep(ms); await gate?.(sql); return inner.all(sql, params) as never; }, close: () => inner.close() };
}

test(`Store (${backend}): requests that arrive together on a cold instance all get the cards (none is told its card is gone)`, async () => {
  const writer = await openStore(await driver());
  const id = `cold-${Date.now()}`;
  await writer.insert(id, `h-${id}`, card('Ana'), Date.now());
  const missing: number[] = [];
  try {
    // The second request arrives 0 to 40 ms after the first: one of these lands while the first one is loading.
    for (let gap = 0; gap <= 40; gap += 2) {
      const reader = await openStore(slow(await driver(), 3));
      const seen = (): Promise<boolean> => reader.sync().then((snapshot) => snapshot.entries.has(id)); // looked at the moment sync() answers
      const [first, second] = await Promise.all([seen(), sleep(gap).then(seen)]);
      if (!first || !second) missing.push(gap);
      await reader.close();
    }
    assert.deepEqual(missing, [], 'start gaps (ms) at which a request saw an empty snapshot');
  } finally {
    await writer.remove(id);
    await writer.close();
  }
});

test(`Store (${backend}): a request that comes after another instance wrote sees the write, even while a reload is running`, async () => {
  const writer = await openStore(await driver());
  const a = `fresh-${Date.now()}`, b = `${a}-b`;
  await writer.insert(a, `h-${a}`, card('A'), Date.now());
  let release = (): void => {};
  let held = false;
  const held$ = new Promise<void>((resolve) => { release = resolve; });
  // The reload is stopped after it has read the cards, before it has read the verdicts.
  const gate = (sql: string): Promise<void> | undefined => (sql.startsWith('SELECT pair, person, confirm') && !held ? ((held = true), held$) : undefined);
  const reader = await openStore(slow(await driver(), 1, gate));
  try {
    const reading = reader.sync();
    while (!held) await sleep(1);
    await writer.insert(b, `h-${b}`, card('B'), Date.now() + 1);
    const later = reader.sync().then((snapshot) => snapshot.entries.has(b));
    await sleep(10);
    release();
    await reading;
    assert.equal(await later, true);
  } finally {
    release();
    await writer.remove(a); await writer.remove(b);
    await writer.close(); await reader.close();
  }
});

test(`Store (${backend}): a write that lands 150 s after its request started is seen by the other instance`, async (t) => {
  const start = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now: start });
  // Instance X holds the key lookup of its requests until both have arrived and the clock has moved on.
  let hold: Promise<void> | null = null, arrived = 0;
  const inner = await driver();
  const x = await openStore({ dialect: inner.dialect, all: async (sql, params) => { if (hold && sql.startsWith('SELECT id FROM entries WHERE token_hash')) { arrived++; await hold; } return inner.all(sql, params) as never; }, close: async () => {} });
  const y = await openStore(await driver()), z = await openStore(await driver());
  const api = createApi({ store: x, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'http://localhost', cardsPerHour: 1000 });
  const call = async <T>(method: string, route: string, body?: unknown, key?: string): Promise<T> => (await api({ method, path: route, body, ip: '10.3.0.1', ...(key ? { authorization: `Bearer ${key}` } : {}) })).body as T;
  const idOf = async (key: string): Promise<string> => (await x.idByToken(createHash('sha256').update(key).digest('hex'))) ?? '';
  const ta = (await call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, visible: true })).token;
  const tb = (await call<CreateEntryResponse>('POST', '/api/entries', BEA)).token;
  const ana = await idOf(ta), bea = await idOf(tb), c = `late-c-${start}`, d = `late-d-${start}`;
  const pair = (await call<MeResponse>('GET', '/api/me', undefined, ta)).status.links[0]?.pair ?? '';
  try {
    assert.equal((await y.sync()).entries.get(ana)?.visible, true);
    // Ana switches herself out of the list and blocks Bea; both requests start now and wait (a lock, a slow pool, a cold start).
    t.mock.timers.setTime(start + 1_000);
    let release = (): void => {};
    hold = new Promise<void>((resolve) => { release = resolve; });
    const off = call('PUT', '/api/me/visible', { on: false }, ta);
    const block = call('POST', '/api/me/verdict', { pair, confirm: false, share: false }, ta);
    while (arrived < 2) await sleep(1);
    // Meanwhile another instance saves cards and a verdict, and Y reads them: Y now reads only what is newer than that, less 120 s.
    t.mock.timers.setTime(start + 151_000);
    for (const id of [c, d]) await z.insert(id, `h-${id}`, card('Late'), Date.now());
    await z.setVerdict(`${c}:${d}`, c, 1, 1, Date.now());
    await y.sync();
    hold = null; release();
    await off; await block;
    const seen = await y.sync();
    assert.equal(seen.entries.get(ana)?.visible, false, 'Y no longer lists Ana');
    assert.equal(seen.verdicts.get(`${pair}|${ana}`)?.confirm, 0, 'Y holds the block');
  } finally {
    for (const id of [ana, bea, c, d]) await z.remove(id);
    await x.close(); await y.close(); await z.close();
  }
});

test(`Store (${backend}): a rate limit holds when requests arrive at the same moment`, async () => {
  const one = await openStore(slow(await driver(), 2)), two = await openStore(slow(await driver(), 2));
  try {
    const key = `burst-${Date.now()}`, now = Date.now();
    const answers = await Promise.all(Array.from({ length: 60 }, (_, i) => (i % 2 ? one : two).allow(key, 5, HOUR, now)));
    assert.equal(answers.filter(Boolean).length, 5, 'at most 5 of 60 simultaneous requests pass');
    assert.equal(await one.allow(key, 5, HOUR, now + HOUR - 1), false, 'still full inside the window');
    assert.equal(await two.allow(key, 5, HOUR, now + HOUR), true, 'free again after the window');
    // Limits are counted per key and per maximum, and a refused request does not count.
    assert.equal(await one.allow(`${key}-other`, 1, HOUR, now), true);
    assert.equal(await two.allow(`${key}-other`, 1, HOUR, now), false);
  } finally {
    await one.close(); await two.close();
  }
});

test(`Store (${backend}): a deletion that fails half-way leaves the card, so the person can delete again`, async () => {
  const id = `del-${Date.now()}`, other = `${id}-b`, pair = `${id}:${other}`, now = Date.now();
  const plain = await openStore(await driver());
  await plain.insert(id, `h-${id}`, card('A'), now);
  await plain.insert(other, `h-${other}`, card('B'), now);
  await plain.askMail(id, 'a@example.org', `c-${id}`);
  await plain.setPhoto(id, 'data:image/jpeg;base64,t', 'data:image/jpeg;base64,f', now);
  await plain.setVerdict(pair, id, 1, 1, now);
  await plain.setHello(pair, id, 1, now);
  await plain.addMessage({ id: `m-${id}`, pair, sender: id, body: 'hi', at: now, seen: null });
  let broken = true;
  // The connection fails on the statement that deletes the verdicts.
  const inner = await driver();
  const failing = await openStore({ dialect: inner.dialect, all: async (sql, params) => { if (broken && sql.startsWith('DELETE FROM verdicts')) throw new Error('connection lost'); return inner.all(sql, params) as never; }, close: async () => {} });
  try {
    await failing.sync();
    await assert.rejects(failing.remove(id), /connection lost/);
    assert.equal((await plain.sync()).entries.has(id), true, 'the card is still there: its key still opens it and deleting can be tried again');
    broken = false;
    await failing.remove(id);
    const after = await plain.sync();
    assert.equal(after.entries.has(id), false);
    assert.equal(await plain.mail(id), null, 'the address is gone');
    assert.equal(await plain.photo(id), null);
    assert.equal((await plain.messages(pair)).length, 0);
    assert.equal((await plain.hellos(other)).size, 0);
  } finally {
    await plain.remove(other);
    await plain.close(); await failing.close();
  }
});

test(`Store (${backend}): the purge removes a few hundred expired cards in a few dozen statements, and keeps fresh cards whole`, async () => {
  const run = `purge-${Date.now()}`, old = 250, then = Date.now() - 400 * 86_400_000, now = Date.now();
  const inner = await driver();
  let statements = 0;
  const store = await openStore({ dialect: inner.dialect, all: async (sql, params) => { if (/^(DELETE|SELECT id FROM entries)/.test(sql)) statements++; return inner.all(sql, params) as never; }, close: async () => {} });
  const ids = Array.from({ length: old }, (_, i) => `${run}-${i}`), fresh = `${run}-fresh`, friend = `${run}-friend`;
  try {
    for (const id of ids) await store.insert(id, `h-${id}`, card('Old'), then);
    await store.insert(fresh, `h-${fresh}`, card('fresh'), now);
    await store.insert(friend, `h-${friend}`, card('friend'), now);
    for (const id of ids) {
      await store.askMail(id, `${id}@example.org`, `c-${id}`);
      await store.setHello(`${id}:${friend}`, id, 1, then);
      await store.setVerdict(`${id}:${friend}`, id, 1, 0, then);
    }
    await store.setHello(`${fresh}:${friend}`, fresh, 1, now);
    await store.askMail(fresh, 'fresh@example.org', `c-${fresh}`);
    statements = 0;
    const rev = async (): Promise<number> => Number((await inner.all<{ v: number }>("SELECT v FROM meta WHERE k = 'rev'"))[0]?.v);
    const before = await rev();
    assert.equal(await store.purge(now - 180 * 86_400_000), old);
    assert.ok(statements <= 40, `${statements} delete statements for ${old} cards (it was 8 per card)`);
    assert.equal(await rev() - before, 1, 'one revision per run: every other instance reads the purge once, not once per batch');
    const snapshot = await store.sync();
    assert.deepEqual([...snapshot.entries.keys()].filter((id) => id.startsWith(run)).sort(), [fresh, friend].sort());
    assert.equal(await store.mail(ids[0] ?? ''), null, 'an expired card takes its address with it');
    assert.equal((await store.hellos(friend)).size, 1, 'only the fresh pair is left');
    assert.equal(await store.mail(fresh) !== null, true);
  } finally {
    await store.remove(fresh); await store.remove(friend);
    await store.close();
  }
});

test(`Store (${backend}): of two instances asking for the purge at once one gets it, and nobody again within the interval`, async () => {
  const a = await openStore(await driver()), b = await openStore(await driver());
  const every = 20 * HOUR, now = Date.now() + 1_000 * HOUR; // beyond any run another test of this file took
  try {
    assert.deepEqual((await Promise.all([a.takePurge(now, every), b.takePurge(now, every)])).sort(), [false, true]);
    assert.equal(await a.takePurge(now + every - 1, every), false);
    assert.equal(await b.takePurge(now + every - 1, every), false);
    assert.deepEqual((await Promise.all([b.takePurge(now + every, every), a.takePurge(now + every, every)])).sort(), [false, true]);
    await a.purgeDone(now + every);
    assert.equal((await b.purgeState(0)).at, now + every);
  } finally {
    await a.close(); await b.close();
  }
});

// Cards "saved" in the first seconds of 1970: due at any cutoff the tests pick, and older than any card another test leaves.
const ANCIENT = 10_000;

test(`Store (${backend}): a purge takes slices until none is due, and one whose time is up leaves the rest for the next run`, async () => {
  const store = await openStore(await driver());
  const ids = Array.from({ length: 5 }, (_, i) => `slices-${Date.now()}-${i}`);
  try {
    for (const [i, id] of ids.entries()) await store.insert(id, `h-${id}`, card('Old'), 1_000 + i);
    assert.equal(await store.purge(ANCIENT, Infinity, 2), 5, 'three slices of at most two');
    for (const [i, id] of ids.entries()) await store.insert(id, `h-${id}`, card('Old'), 1_000 + i);
    assert.equal(await store.purge(ANCIENT, Date.now() - 1, 2), 2, 'the time is up after the first slice');
    assert.equal(await store.purge(ANCIENT, Date.now() - 1, 2), 2, 'the next run takes the next slice');
    assert.equal(await store.purge(ANCIENT, Infinity, 2), 1);
    const left = (await store.sync()).entries;
    assert.deepEqual(ids.filter((id) => left.has(id)), []);
  } finally {
    for (const id of ids) await store.remove(id);
    await store.close();
  }
});

test(`Store (${backend}): a purge that breaks after deleting cards still drops them from the snapshot and tells the other instances`, async () => {
  const inner = await driver();
  const failing = await openStore({ dialect: inner.dialect, all: async (sql, params) => { if (sql.startsWith('DELETE FROM photos WHERE id NOT IN')) throw new Error('connection lost'); return inner.all(sql, params) as never; }, close: () => inner.close() });
  const other = await openStore(await driver());
  const id = `broken-${Date.now()}`;
  try {
    await failing.sync(); // current, so that its own writes keep its snapshot instead of reloading it
    await failing.insert(id, `h-${id}`, card('Old'), 1_000);
    assert.equal((await failing.sync()).entries.has(id), true);
    assert.equal((await other.sync()).entries.has(id), true);
    await assert.rejects(failing.purge(ANCIENT), /connection lost/);
    assert.equal((await failing.sync()).entries.has(id), false, 'this instance no longer offers the deleted card');
    assert.equal((await other.sync()).entries.has(id), false, 'and the other instance reads that it is gone');
  } finally {
    await other.remove(id);
    await failing.close(); await other.close();
  }
});

test('Postgres: a visit that holds the card while the purge waits for it keeps the card', { skip: !pg }, async () => {
  const { default: client } = await import('pg');
  const store = await openStore(await driver());
  const id = `held-${Date.now()}`, now = Date.now();
  const visit = new client.Client({ connectionString: pg });
  try {
    await store.insert(id, `h-${id}`, card('Held'), 1_000);
    await visit.connect();
    // The visit's transaction has written the card and holds its row; the purge's DELETE picked the card while it was due.
    await visit.query('BEGIN');
    await visit.query('UPDATE entries SET updated = $1 WHERE id = $2', [now, id]);
    const run = store.purge(ANCIENT);
    await sleep(300);
    await visit.query('COMMIT');
    assert.equal(await run, 0, 'the DELETE checks the card again as the visit left it');
    assert.equal((await store.sync()).entries.has(id), true);
  } finally {
    await visit.end();
    await store.remove(id);
    await store.close();
  }
});

test('Postgres driver: a connection that breaks while idle is logged, not thrown at the whole process', async (t) => {
  const { default: client } = await import('pg');
  const Real = client.Pool;
  const made: InstanceType<typeof Real>[] = [];
  client.Pool = class extends Real { constructor(options?: ConstructorParameters<typeof Real>[0]) { super(options); made.push(this); } } as typeof Real;
  const logged = t.mock.method(console, 'error', () => {});
  try {
    const db = await pgDriver('postgres://u:p@127.0.0.1:1/x');
    // An EventEmitter throws an 'error' nobody listens for, which kills the function instance and every request in it.
    assert.doesNotThrow(() => made[0]?.emit('error', new Error('read ECONNRESET')));
    assert.equal(logged.mock.callCount(), 1);
    await db.close();
  } finally {
    client.Pool = Real;
  }
});

test('Postgres: the server dropping an idle connection does not take the process down', { skip: !pg }, async () => {
  const url = new URL(pg ?? 'postgres://x');
  const name = `wat-idle-${process.pid}`;
  url.searchParams.set('application_name', name);
  const db = await pgDriver(url.toString());
  const admin = await pgDriver(pg ?? '');
  try {
    await db.all('SELECT 1');
    await sleep(50);
    await admin.all('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = ?', [name]);
    await sleep(300);
    assert.deepEqual(await db.all('SELECT 1 AS n'), [{ n: 1 }], 'the pool replaces the broken connection');
  } finally {
    await db.close(); await admin.close();
  }
});
