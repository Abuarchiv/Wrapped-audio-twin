// "Count returns without counting people": the device works out from its own last-visit note how long it was away, and
// the server only ever hears a bare event name, at most one per day.
import test from 'node:test';
import assert from 'node:assert/strict';
import { awayDays, enterVisit, returnEvent } from '../src/client/visit.ts';
import { openStore, sqliteDriver } from '../src/server/store.ts';
import { startApi } from './helpers/api-server.ts';

const DAY = 86_400_000;
function fakeStorage(): void {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) },
  });
}
const KEY = 'abcdefgh-the-rest-of-the-key';

test('returns: a first look and looks within a day are no return, later ones are 1, 7 or 30 days', () => {
  fakeStorage();
  const t0 = Date.UTC(2026, 11, 1, 9);
  assert.equal(awayDays(KEY, t0), null, 'no note yet: the first visit');
  enterVisit(KEY, t0);
  assert.equal(awayDays(KEY, t0 + 3_600_000), 0, 'an hour later');
  assert.equal(returnEvent(awayDays(KEY, t0 + DAY - 60_000)), null, 'under a day is not a return');
  assert.equal(returnEvent(awayDays(KEY, t0 + DAY)), 'back1');
  assert.equal(returnEvent(awayDays(KEY, t0 + 6 * DAY)), 'back1');
  assert.equal(returnEvent(awayDays(KEY, t0 + 7 * DAY)), 'back7');
  assert.equal(returnEvent(awayDays(KEY, t0 + 29 * DAY)), 'back7');
  assert.equal(returnEvent(awayDays(KEY, t0 + 30 * DAY)), 'back30');
  assert.equal(returnEvent(awayDays(KEY, t0 + 170 * DAY)), 'back30');
  // Looking does not move the note: only entering a visit does, so counting a return twice for one visit is the caller's to avoid.
  enterVisit(KEY, t0 + 8 * DAY);
  assert.equal(returnEvent(awayDays(KEY, t0 + 8 * DAY + 60_000)), null, 'the visit that was just counted leaves nothing to count');
  assert.equal(awayDays('another-card-key', t0 + DAY), null, 'another card on the device has its own note');
});

test('returns: a note that something else wrote is no return', () => {
  fakeStorage();
  localStorage.setItem('wat.visit', '[1,2,3]');
  assert.equal(awayDays(KEY, Date.now()), null);
  localStorage.setItem('wat.visit', JSON.stringify({ abcdefgh: { at: 'yesterday' } }));
  assert.equal(awayDays(KEY, Date.now()), null);
  localStorage.setItem('wat.visit', JSON.stringify({ abcdefgh: { at: Date.now() + 10 * DAY } }));
  assert.equal(returnEvent(awayDays(KEY, Date.now())), null, 'a clock set backwards is no return');
});

test('returns: the server counts back1, back7 and back30 as bare names and nothing else about them', async () => {
  const s = await startApi();
  try {
    for (const event of ['back1', 'back7', 'back7', 'back30']) assert.equal((await s.call('POST', '/api/count', { event })).code, 200, event);
    assert.equal((await s.call('POST', '/api/count', { event: 'back2' })).code, 400);
    const health = await s.call<{ events: Record<string, number> }>('GET', '/api/health');
    assert.deepEqual(health.json.events, { back1: 1, back7: 2, back30: 1 });
  } finally {
    await s.close();
  }
});

test('returns: every counter is also kept per day, so a trend needs no snapshots, and old days go', async () => {
  const store = await openStore(await sqliteDriver(':memory:'));
  try {
    const day = (d: number, h = 12): number => Date.UTC(2026, 11, d, h);
    await store.bump('back7', day(1, 23));
    await store.bump('back7', day(2, 0));
    await store.bump('back7', day(2, 5));
    await store.bump('back1', day(2, 6));
    await store.bump('far', day(20));
    assert.deepEqual(await store.events(), { back7: 3, back1: 1, far: 1 }, 'the totals are as before');
    assert.deepEqual(await store.eventDays(day(2), 14), { '2026-12-01': { back7: 1 }, '2026-12-02': { back7: 2, back1: 1 } }, 'the day is the UTC date; later days are not in it');
    assert.deepEqual(await store.eventDays(day(2), 1), { '2026-12-02': { back7: 2, back1: 1 } }, 'one day is the day itself');
    assert.deepEqual(Object.keys(await store.eventDays(day(20), 14)), ['2026-12-20'], 'a window of 14 days reaches back 13 days from today');
    await store.purge(day(10));
    assert.deepEqual(Object.keys(await store.eventDays(day(20), 30)), ['2026-12-20'], 'the counters of days before the purge date are deleted, the totals stay');
    assert.equal((await store.events()).back7, 3);
  } finally { await store.close(); }
});

test('returns: /api/health shows the days and how many cards ask for the weekly note, as totals', async () => {
  const s = await startApi();
  try {
    await s.call('POST', '/api/count', { event: 'far' });
    await s.call('POST', '/api/count', { event: 'back1' });
    const health = (await s.call<{ events: Record<string, number>; days: Record<string, Record<string, number>>; weekly: number }>('GET', '/api/health')).json;
    assert.deepEqual(health.events, { far: 1, back1: 1 });
    assert.deepEqual(Object.values(health.days), [{ far: 1, back1: 1 }], 'today');
    assert.equal(health.weekly, 0);
  } finally { await s.close(); }
});
