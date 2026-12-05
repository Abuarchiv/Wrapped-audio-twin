// Where the pull requests of the twin search (a kept search per generation and "unchanged" answers to a look that names its
// revision), of the yes in advance (judged again whenever verdicts are read) and of "my search" (a visit keeps a card, noted at
// most once a day) meet on GET /api/me. Each of them alone is tested in its own file; here is what only the three together can break.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import type { CreateEntryResponse, MeResponse, VerdictResponse } from '../src/domain/types.ts';
import { startApi } from './helpers/api-server.ts';
import { ANA, BEA } from './helpers/cards.ts';

type Server = Awaited<ReturnType<typeof startApi>>;
/** What GET /api/me answers: the whole card, or, to a look that names the revision it has, what always moves. */
type Look = Omit<MeResponse, 'entry' | 'status'> & { unchanged?: true; entry?: MeResponse['entry']; status?: MeResponse['status'] };

// Bea as Wrapped shows her to Ana: both artists of the connection card, as Ana's names them.
const BEA_SURE = { ...BEA, claim: { ...BEA.claim, link: { ...BEA.claim.link, artists: ['Trueno', 'Kacey Musgraves'] } } };
// Bea changes her card to somebody else's (it no longer mirrors Ana's), or to a bare mirror (the same two artists, nothing else).
const BEA_OTHER = { ...BEA_SURE, alias: 'Mallory', self: { ...BEA_SURE.self, country: 'US', age: 61, sign: 'leo', artists: ['Zaz'] }, claim: { ...BEA_SURE.claim, country: 'US', age: 70 } };
const BEA_BARE = { ...BEA_SURE, self: { artists: ['Zaz'] }, claim: { link: { artists: ['Trueno', 'Kacey Musgraves'] } } };

const save = async (s: Server, card: object, advance?: boolean): Promise<string> => (await s.call<CreateEntryResponse>('POST', '/api/entries', advance === undefined ? card : { ...card, advance })).json.token;
const look = async (s: Server, token: string, rev?: number): Promise<Look> => (await s.call<Look>('GET', `/api/me${rev === undefined ? '' : `?rev=${rev}`}`, undefined, token)).json;
const whole = async (s: Server, token: string): Promise<MeResponse> => (await look(s, token)) as MeResponse;

test('scale x advance: a page that holds the answer from before a change is never told "unchanged" about a yes in advance that changed with it', async () => {
  for (const changed of [BEA_OTHER, BEA_BARE]) {
    const s = await startApi();
    try {
      const ta = await save(s, ANA, true), tb = await save(s, BEA_SURE);
      const a0 = await whole(s, ta), b0 = await whole(s, tb);
      const pair = b0.status.links[0]?.pair ?? '';
      assert.deepEqual([b0.status.links[0]?.them.confirm, a0.status.links[0]?.me.early], [1, true], 'Ana\'s yes in advance stands and both pages show it');
      // Both pages keep polling with the revision they have: nothing changed, nothing is sent again.
      assert.equal((await look(s, ta, a0.rev)).unchanged, true);
      assert.equal((await look(s, tb, b0.rev)).unchanged, true);
      // Bea changes her card: it no longer mirrors Ana's. Ana never saw the new card, so her yes in advance does not stand.
      assert.equal((await s.call('PUT', '/api/me', changed, tb)).code, 200);
      const a1 = await look(s, ta, a0.rev), b1 = await look(s, tb, b0.rev);
      assert.equal(a1.unchanged, undefined, 'Ana\'s page asked with the old revision: a change of the other card is a change for her');
      assert.equal(b1.unchanged, undefined);
      assert.notEqual(a1.rev, a0.rev);
      const mine = a1.status?.links.find((l) => l.pair === pair), theirs = b1.status?.links.find((l) => l.pair === pair);
      assert.deepEqual([mine?.me.confirm ?? null, mine?.me.early ?? false], [null, false], 'Ana is asked again, as for any pair');
      assert.deepEqual([theirs?.them.confirm ?? null, theirs?.them.open ?? false], [null, false], 'and Bea is not shown a yes that was given to another card');
      // The search kept for this generation is the one that was made with the yes taken out: asking again gives the same, and "unchanged" now holds.
      assert.deepEqual((await whole(s, ta)).status, a1.status);
      assert.equal((await look(s, ta, a1.rev)).unchanged, true);
      // Bea saying yes by hand opens nothing, however often the page has looked (a look kept from before must not decide). Where
      // her new card no longer meets Ana's at all the answer is a refusal and nothing changed; where it does, a verdict is a change.
      const done = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
      assert.equal((done.json as Partial<VerdictResponse>).status?.links.find((l) => l.pair === pair)?.connected ?? false, false);
      const a2 = await look(s, ta, a1.rev);
      assert.equal(a2.unchanged, done.code === 200 ? undefined : true, done.code === 200 ? 'a verdict is a change' : 'a refused answer changed nothing');
      assert.equal((a2.status ?? a1.status)?.links.find((l) => l.pair === pair)?.connected ?? false, false);
      assert.equal(a2.chats.length, 0);
    } finally { await s.close(); }
  }
});

test('scale x advance: giving the yes later (switching the choice on for a pair that waits) is a change for both pages that hold the old answer', async () => {
  const s = await startApi();
  try {
    const ta = await save(s, ANA), tb = await save(s, BEA_SURE);
    const a0 = await whole(s, ta), b0 = await whole(s, tb);
    const pair = a0.status.links[0]?.pair ?? '';
    assert.deepEqual([a0.status.links[0]?.me.confirm, b0.status.links[0]?.them.confirm], [null, null], 'nobody has said anything');
    assert.equal((await look(s, ta, a0.rev)).unchanged, true);
    assert.equal((await s.call('PUT', '/api/me/advance', { on: true }, ta)).code, 200);
    const a1 = await look(s, ta, a0.rev), b1 = await look(s, tb, b0.rev);
    assert.equal(a1.unchanged, undefined, 'the choice and the yes it gave are a change');
    assert.equal(b1.unchanged, undefined, 'and Bea must see that Ana said yes');
    assert.deepEqual([a1.entry?.advance, a1.status?.links.find((l) => l.pair === pair)?.me.confirm, a1.status?.links.find((l) => l.pair === pair)?.me.early], [true, 1, true]);
    assert.equal(b1.status?.links.find((l) => l.pair === pair)?.them.confirm, 1);
    // The same, asked once more with the new revision, is "unchanged"; a yes by hand from Bea opens the chat for both.
    assert.equal((await look(s, tb, b1.rev)).unchanged, true);
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
    assert.equal((await look(s, ta, a1.rev)).status?.links.find((l) => l.pair === pair)?.connected, true);
  } finally { await s.close(); }
});

test('scale x waiting: a look that is answered "unchanged" still counts as the visit of the day, once, and is no change', async () => {
  const s = await startApi();
  const day = 86_400_000, t0 = Date.parse('2026-12-05T10:00:00Z');
  let now = t0;
  const clock = mock.method(Date, 'now', () => now);
  try {
    const ta = await save(s, ANA);
    await save(s, BEA);
    const visits: number[] = [];
    const real = s.store.touch.bind(s.store);
    s.store.touch = async (id, at) => { visits.push(at); return real(id, at); };
    const first = await whole(s, ta);
    assert.deepEqual(visits, [t0], 'the first look of the day notes the visit');
    // The page polls with its revision: the answer is "unchanged" and the visit is not asked for again within the day.
    now = t0 + 60_000;
    assert.equal((await look(s, ta, first.rev)).unchanged, true);
    now = t0 + 12 * 3_600_000;
    assert.equal((await look(s, ta, first.rev)).unchanged, true);
    assert.deepEqual(visits, [t0], 'at most once a day, however often the page looks');
    // A page that was open all night and polls on: the next day's first look is "unchanged" too, and it still notes the visit.
    now = t0 + day + 1_000;
    const next = await look(s, ta, first.rev);
    assert.equal(next.unchanged, true, 'a visit is no change of the cards: the page keeps its answer');
    assert.equal(next.rev, first.rev, 'and the revision did not move');
    assert.deepEqual(visits, [t0, t0 + day + 1_000], 'the unchanged answer did not skip the visit');
    // A visit that cannot be written must not fail the look: the page still gets its answer, and the next look tries again.
    s.store.touch = async () => { throw new Error('database busy'); };
    now = t0 + 2 * day + 2_000;
    const quiet = mock.method(console, 'error', () => undefined);
    assert.equal((await look(s, ta, first.rev)).unchanged, true);
    quiet.mock.restore();
    s.store.touch = async (id, at) => { visits.push(at); return real(id, at); };
    now = t0 + 2 * day + 3_000;
    await look(s, ta, first.rev);
    assert.deepEqual(visits.slice(2), [t0 + 2 * day + 3_000], 'tried again at the next look');
  } finally { clock.mock.restore(); await s.close(); }
});

test('scale x advance x waiting: every write that changes what a look answers moves the revision, a visit does not', async () => {
  const s = await startApi();
  try {
    const ta = await save(s, ANA), tb = await save(s, BEA_SURE);
    let rev = (await whole(s, ta)).rev;
    const moved = async (what: string, write: () => Promise<unknown>, expectMove = true): Promise<void> => {
      await write();
      const now = (await whole(s, ta)).rev;
      assert.equal(now !== rev, expectMove, `${what} ${expectMove ? 'did not move' : 'moved'} the revision`);
      rev = now;
    };
    const pair = (await whole(s, ta)).status.links[0]?.pair ?? '';
    await moved('the choice to say yes in advance (and the yes it gives)', () => s.call('PUT', '/api/me/advance', { on: true }, ta));
    await moved('a yes by hand', () => s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb));
    await moved('taking the yes back', () => s.call('POST', '/api/me/verdict', { pair, confirm: false, share: false }, ta));
    await moved('a changed card', () => s.call('PUT', '/api/me', BEA_OTHER, tb));
    await moved('a new card', () => save(s, { ...BEA, contact: '@another' }));
    await moved('a look (it notes the visit)', () => s.call('GET', '/api/me', undefined, ta), false);
    await moved('a deleted card', () => s.call('DELETE', '/api/me', undefined, tb));
  } finally { await s.close(); }
});
