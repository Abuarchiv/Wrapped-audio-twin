// What a request costs the server: the pulse is made once per change and minute and has one address, a look at one's card asks
// the database once for each thing, a write that no search reads leaves everybody's search as it was, and the unlimited
// writes have a limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { CreateEntryResponse, MeResponse, PulseResponse } from '../src/domain/types.ts';
import { work } from '../src/domain/crowd.ts';
import { createApi, newsJitter } from '../src/server/api.ts';
import type { ApiResponse } from '../src/server/api.ts';
import { openStore, sqliteDriver } from '../src/server/store.ts';
import type { Store } from '../src/server/store.ts';
import { startApi } from './helpers/api-server.ts';
import { ANA, BEA } from './helpers/cards.ts';

const DAY = 86_400_000, HOUR = 3_600_000;

/** An API over its own in-memory store that counts what is asked of the store and of the snapshot's cards. */
async function counted(salt = '') {
  const base = await openStore(await sqliteDriver(':memory:'));
  const calls = new Map<string, number>();
  const store = new Proxy(base, { get: (target, name) => {
    const member = (target as unknown as Record<string, unknown>)[name as string];
    return typeof member === 'function' ? (...args: unknown[]) => { calls.set(String(name), (calls.get(String(name)) ?? 0) + 1); return (member as (...a: unknown[]) => unknown).apply(target, args); } : member;
  } }) as Store;
  const api = createApi({ store, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'http://localhost', cardsPerHour: 1000, salt });
  let n = 0;
  const call = (method: string, path: string, body?: unknown, key?: string, query?: Record<string, string>): Promise<ApiResponse> => api({ method, path, ip: `10.0.${Math.floor(++n / 250)}.${n % 250}`, body, ...(query ? { query } : {}), ...(key ? { authorization: `Bearer ${key}` } : {}) });
  const walked = { values: 0 };
  const snapshot = await base.sync();
  const values = snapshot.entries.values.bind(snapshot.entries);
  snapshot.entries.values = () => { walked.values++; return values(); };
  return { store: base, calls, call, walked, close: () => base.close() };
}
const keyOf = (r: ApiResponse): string => (r.body as CreateEntryResponse).token;

test('Pulse: the totals are made once per change of the cards and minute, however often they are asked for', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 1, 12, 0, 10) });
  const s = await counted();
  try {
    await s.call('POST', '/api/entries', ANA);
    await s.call('POST', '/api/entries', BEA);
    const first = await s.call('GET', '/api/pulse');
    const walkedOnce = s.walked.values;
    for (let i = 0; i < 20; i++) await s.call('GET', '/api/pulse');
    assert.equal(s.walked.values, walkedOnce, 'twenty more asks walk no card');
    assert.equal((first.body as PulseResponse).stand.day, 2);
    t.mock.timers.tick(61_000);
    await s.call('GET', '/api/pulse');
    assert.ok(s.walked.values > walkedOnce, 'the next minute makes the totals of the day and week again');
    const minute = s.walked.values;
    await s.call('POST', '/api/entries', { ...BEA, alias: 'Bea two' });
    assert.equal(((await s.call('GET', '/api/pulse')).body as PulseResponse).stand.day, 3, 'a new card shows at once');
    assert.ok(s.walked.values > minute);
  } finally { await s.close(); }
});

test('Pulse: an address with a query string is sent to the bare one before anything is read, and one connection has a limit', async () => {
  const s = await counted();
  try {
    await s.call('GET', '/api/health');
    const syncs = s.calls.get('sync') ?? 0;
    for (const query of [{ x: '1' }, { audit: Math.random().toString(36) }, { rev: '3' }] as Record<string, string>[]) {
      const res = await s.call('GET', '/api/pulse', undefined, undefined, query);
      assert.equal(res.status, 308);
      assert.equal(res.headers.location, '/api/pulse/');
      assert.match(res.headers['vercel-cdn-cache-control'] ?? '', /s-maxage/, 'the CDN keeps the redirect too');
    }
    assert.equal(s.calls.get('sync') ?? 0, syncs, 'no database read for a redirect');
    assert.equal((await s.call('GET', '/api/pulse', undefined, undefined, { rev: undefined as unknown as string })).status, 200, 'an empty query is the bare address');
  } finally { await s.close(); }
  // 120 an hour from one connection: the CDN answers nearly all of a visitor's asks, this stops a script that gets past it.
  const api = await startApi();
  try {
    const codes: number[] = [];
    for (let i = 0; i < 121; i++) codes.push((await api.call('GET', '/api/pulse')).code);
    assert.deepEqual([codes.filter((c) => c === 200).length, codes.at(-1)], [120, 429]);
  } finally { await api.close(); }
});

test('GET /api/me: each thing is asked of the database once, and the reads that do not need each other go together', async () => {
  const s = await counted();
  try {
    const key = keyOf(await s.call('POST', '/api/entries', ANA));
    await s.call('POST', '/api/entries', BEA);
    s.calls.clear();
    const res = await s.call('GET', '/api/me', undefined, key);
    assert.equal(res.status, 200);
    const asked = Object.fromEntries(s.calls);
    // `weekly` (the quiet weekly note, #142) is one of the reads that do not need each other: it goes with the others.
    assert.deepEqual({ mail: asked.mail, weekly: asked.weekly, hellos: asked.hellos, unread: asked.unread, lastMessages: asked.lastMessages, idByToken: asked.idByToken }, { mail: 1, weekly: 1, hellos: 1, unread: 1, lastMessages: 1, idByToken: 1 }, JSON.stringify(asked));
    assert.equal((res.body as MeResponse).status.links.length, 1);
  } finally { await s.close(); }
});

test('Search: a write that no search reads leaves everybody\'s twin search as it was, a card that changes one makes them again', async () => {
  const s = await startApi({ send: async () => {} });
  try {
    const ana = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const bea = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const look = async (key: string): Promise<number> => { const before = work.searches; await s.call('GET', '/api/me', undefined, key); return work.searches - before; };
    await look(ana); await look(bea);
    assert.equal((await look(ana)) + (await look(bea)), 0, 'the second makes none');
    for (const [method, path, body] of [['PUT', '/api/me/bio', { bio: 'Night bus playlists' }], ['PUT', '/api/me/visible', { on: true }], ['PUT', '/api/me/advance', { on: true }], ['PUT', '/api/me/email', { email: 'ana@example.org' }]] as const) {
      assert.equal((await s.call(method, path, body, ana)).code, 200, path);
      assert.equal((await look(bea)) + (await look(ana)), 0, `${path}: nobody's search starts again`);
    }
    const seen = (await s.call<MeResponse>('GET', '/api/me', undefined, ana)).json;
    assert.deepEqual([seen.entry.bio, seen.entry.visible, seen.entry.advance, seen.entry.email], ['Night bus playlists', true, true, 'ana@example.org'], 'and the page does see the change');
    // A card saved again with the same facts and a different listing switch is the same card to every search.
    assert.equal((await s.call('PUT', '/api/me', { ...ANA, email: 'ana@example.org' }, ana)).code, 200);
    assert.equal((await look(bea)) + (await look(ana)), 0, 'saving the same facts again');
    // A fact that a search reads.
    assert.equal((await s.call('PUT', '/api/me', { ...ANA, self: { ...ANA.self, age: ANA.self.age + 1 } }, ana)).code, 200);
    assert.ok((await look(bea)) > 0, 'another age makes everybody\'s search again');
  } finally { await s.close(); }
});

test('Limits: the switches, the profile text and a deleted photo are changed 60 times an hour at most, as one', async () => {
  const s = await startApi();
  try {
    const key = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const codes: number[] = [];
    for (let i = 0; i < 61; i++) codes.push((await s.call(['PUT', 'PUT', 'DELETE'][i % 3] as string, ['/api/me/bio', '/api/me/visible', '/api/me/photo'][i % 3] as string, [{ bio: `n${i}` }, { on: i % 2 === 0 }, undefined][i % 3], key)).code);
    assert.deepEqual([codes.slice(0, 60).every((c) => c === 200), codes[60]], [true, 429]);
    const advance = await s.call('PUT', '/api/me/advance', { on: true }, key);
    assert.equal(advance.code, 429, 'the same hour counts for the yes in advance');
    assert.equal((await s.call('GET', '/api/me', undefined, key)).code, 200, 'looking and saving the card are not touched');
  } finally { await s.close(); }
});

test('News: the answer for a country moves by a few cards that nobody can predict, so one card never decides it', async () => {
  const salts = Array.from({ length: 24 }, (_, i) => `salt-${i}`), realNow = Date.now;
  // The cards are made now; "today" does not count them, so the clock moves one day on before the question, as the attacker has to wait.
  const answer = async (planted: number, salt: string): Promise<boolean> => {
    const s = await counted(salt);
    try {
      const add = async (country: string) => keyOf(await s.call('POST', '/api/entries', { ...BEA, self: { ...BEA.self, country }, claim: { ...BEA.claim, country: 'IS' } }));
      const spy = await add('DE');
      for (let i = 0; i < planted; i++) await add('IS');
      Date.now = () => realNow() + DAY;
      return ((await s.call('POST', '/api/me/news', { since: 0 }, spy)).body as { inCountry: boolean }).inCountry;
    } finally { Date.now = realNow; await s.close(); }
  };
  const run = async (planted: number): Promise<boolean[]> => { const out: boolean[] = []; for (const salt of salts) out.push(await answer(planted, salt)); return out; };
  const [one, four, five, seven] = [await run(1), await run(4), await run(5), await run(7)];
  assert.ok(four.some(Boolean) && !four.every(Boolean), 'four cards: sometimes "several", sometimes not');
  assert.ok(five.some(Boolean) && !five.every(Boolean), 'five cards: sometimes "several", sometimes not');
  assert.ok(five.filter(Boolean).length > four.filter(Boolean).length, 'though more cards say it more often');
  assert.equal(one.some(Boolean), false, 'one card (the first one of a country) is never "several"');
  assert.equal(seven.every(Boolean), true, 'seven always are');
});

test('News: the move is the same for everybody on a day, differs between days and countries, and stays between -2 and 2', () => {
  const day = (n: number): number => Date.UTC(2026, 11, 1) + n * DAY;
  assert.equal(newsJitter('pepper', 'IS', day(3) + 5 * HOUR), newsJitter('pepper', 'IS', day(3) + 22 * HOUR), 'the same all day');
  const seen = new Set<number>();
  for (let d = 0; d < 60; d++) for (const c of ['IS', 'FO', 'DE']) { const j = newsJitter('pepper', c, day(d)); assert.ok(Number.isInteger(j) && j >= -2 && j <= 2); seen.add(j); }
  assert.deepEqual([...seen].sort((a, b) => a - b), [-2, -1, 0, 1, 2]);
  assert.notDeepEqual(Array.from({ length: 30 }, (_, d) => newsJitter('pepper', 'IS', day(d))), Array.from({ length: 30 }, (_, d) => newsJitter('other', 'IS', day(d))), 'and it follows the salt');
});

// "Where twins are wanted" (#148) is a part of the pulse that the host builds once per change of the cards and minute (#144).
test('Pulse x wanted: where twins are wanted is made with the rest of the pulse, once per change and minute, and names a country only from ten cards', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 1, 12, 0, 10) });
  const s = await counted();
  const wish = (i: number, country: string) => ({ ...BEA, alias: `Wish ${country} ${i}`, claim: { ...BEA.claim, country, age: 20 + (i % 40) } });
  const wanted = async () => ((await s.call('GET', '/api/pulse')).body as PulseResponse).stand.wanted;
  try {
    for (let i = 0; i < 9; i++) assert.equal((await s.call('POST', '/api/entries', wish(i, 'IS'))).status, 201);
    assert.deepEqual(await wanted(), [], 'nine cards that name a country are no crowd: nothing is named');
    assert.equal((await s.call('POST', '/api/entries', wish(9, 'IS'))).status, 201);
    assert.deepEqual(await wanted(), [['IS', 10]], 'the tenth card is the first that names it, and a change of the cards shows at once');
    const walked = s.walked.values;
    for (let i = 0; i < 20; i++) await wanted();
    assert.equal(s.walked.values, walked, 'twenty more asks walk no card: the list is not made again');
    t.mock.timers.tick(4 * 86_400_000);
    assert.deepEqual(await wanted(), [], 'after the last days it is not asked for any more: it is made again with the next minute');
    assert.ok(s.walked.values > walked);
    const shown = JSON.stringify((await s.call('GET', '/api/pulse')).body);
    assert.doesNotMatch(shown, /Wish|alias|example\.org/, 'only countries and counts leave the server');
  } finally { await s.close(); }
});
