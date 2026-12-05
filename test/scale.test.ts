// What keeps the page's look at the card cheap when there are many cards: the counts of the people list without the list, one
// twin search per request, and "unchanged" for a look at a card that has not changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { CreateEntryResponse, MeResponse, MessagesResponse, StoredEntry } from '../src/domain/types.ts';
import { pairKey } from '../src/domain/match.ts';
import { Crowd, work } from '../src/domain/crowd.ts';
import { peopleCounts, peopleFor, peoplePool } from '../src/domain/people.ts';
import type { HelloState } from '../src/domain/people.ts';
import { startApi } from './helpers/api-server.ts';
import { ANA, BEA } from './helpers/cards.ts';
import { CROWDED, crowd, random } from './helpers/crowd.ts';

test('people counts: the same visible, total and hi as the whole list, for listed and unlisted people, with hides, hellos and twin pairs', () => {
  let seen = { visible: 0, hidden: 0, hi: 0, loose: 0, out: 0 };
  for (let seed = 1; seed <= 300; seed++) {
    const rnd = random(seed), { list } = crowd({ ...CROWDED, seed, n: 40, bare: 0.5 });
    // A card that says only a genre, or nothing but a year: shown only by a shared genre or a hello.
    const cards: StoredEntry[] = list.map((e) => {
      const roll = rnd();
      if (roll < 0.1) return { ...e, alias: null, self: { ...e.self, country: null, place: null, age: null, sign: null, listen: null, artists: [], genres: ['indie'], songs: [] }, claim: { ...e.claim, link: { ...e.claim.link, artists: [], genre: null } } };
      if (roll < 0.15) return { ...e, alias: null, self: { ...e.self, country: null, place: { label: '', lat: e.self.place?.lat ?? 1, lon: e.self.place?.lon ?? 1 }, age: null, sign: null, listen: null, artists: [], genres: [], songs: [] }, claim: { ...e.claim, link: { ...e.claim.link, artists: [], genre: null } } };
      return e;
    });
    const byId = new Map(cards.map((e) => [e.id, e])), index = new Crowd();
    index.update(cards);
    for (const u of cards.slice(0, 12)) {
      // The same viewer twice with other hellos and twin pairs: the second look finds the kept count and must still be right.
      const kept = peoplePool(cards);
      for (let look = 0; look < 2; look++) {
        const hellos = new Map<string, HelloState>(), twins = new Set<string>();
        for (const x of cards) {
          if (x.id === u.id) continue;
          const pair = pairKey(u.id, x.id), roll = rnd();
          if (roll < 0.05) twins.add(pair);
          else if (roll < 0.12) hellos.set(`${pair}|${x.id}`, 1);
          else if (roll < 0.16) hellos.set(`${pair}|${u.id}`, 0);
          else if (roll < 0.19) hellos.set(`${pair}|${x.id}`, 0);
          else if (roll < 0.22) { hellos.set(`${pair}|${x.id}`, 1); hellos.set(`${pair}|${u.id}`, 1); }
        }
        const whole = peopleFor(u, cards, hellos, twins, {});
        const counts = { visible: whole.visible, total: whole.total, hi: whole.hi };
        assert.deepEqual(peopleCounts(u, byId, peoplePool(cards), hellos, twins), counts, `seed ${seed} ${u.id}, compared with everybody`);
        assert.deepEqual(peopleCounts(u, byId, peoplePool(cards), hellos, twins, () => index.sharing(u)), counts, `seed ${seed} ${u.id}, with the index`);
        assert.deepEqual(peopleCounts(u, byId, kept, hellos, twins, () => index.sharing(u)), counts, `seed ${seed} ${u.id}, look ${look}, with the count kept`);
        // The viewer saved a changed card (a new object under the same id): the kept count is of the old one and may not be used.
        const moved: StoredEntry = { ...u, self: { ...u.self, country: 'ZZ', age: 23, sign: 'leo' } };
        const after = peopleFor(moved, cards, hellos, twins, {});
        assert.deepEqual(peopleCounts(moved, byId, kept, hellos, twins, () => index.sharing(moved)), { visible: after.visible, total: after.total, hi: after.hi }, `seed ${seed} ${u.id}, changed card`);
        seen = { visible: seen.visible + Number(whole.visible), hidden: seen.hidden + Number(!whole.visible), hi: seen.hi + whole.hi, loose: seen.loose + kept.loose.length, out: seen.out + twins.size };
      }
    }
  }
  assert.ok(seen.visible > 500 && seen.hidden > 500 && seen.hi > 100 && seen.loose > 100 && seen.out > 100, JSON.stringify(seen));
});

type Server = Awaited<ReturnType<typeof startApi>>;
/** What GET /api/me answers: the whole card, or (after a look that names its revision) the part that always moves. */
type Look = Omit<MeResponse, 'entry' | 'status'> & { unchanged?: true; entry?: unknown; status?: unknown };
const lookAt = async (s: Server, token: string, query = ''): Promise<Look> => (await s.call<Look>('GET', `/api/me${query}`, undefined, token)).json;
const meOf = async (s: Server, token: string): Promise<MeResponse> => (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json;

test('API: a look at the card runs the twin search once, and not again while the cards stay as they are', async () => {
  const s = await startApi();
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    await s.call('POST', '/api/entries', BEA);
    work.searches = 0;
    const first = await meOf(s, ta);
    assert.equal(first.status.links.length, 1);
    assert.equal(work.searches, 1, 'the list, the chats and the status share one search');
    work.searches = 0;
    assert.deepEqual((await meOf(s, ta)).status, first.status);
    assert.equal(work.searches, 0, 'nothing changed: nothing to search again');
    await s.call('POST', '/api/entries', { ...BEA, contact: '@other' });
    work.searches = 0;
    await meOf(s, ta);
    assert.equal(work.searches, 1, 'a new card is a change');
  } finally { await s.close(); }
});

test('API: a look that names the revision it has is told "unchanged" with what always moves, and gets the whole answer after a change', async () => {
  const s = await startApi();
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const full = await meOf(s, ta);
    assert.ok(full.rev >= 0 && full.entry && full.status);
    const same = await lookAt(s, ta, `?rev=${full.rev}`);
    assert.equal(same.unchanged, true);
    assert.equal(same.rev, full.rev);
    assert.ok(!('entry' in same) && !('status' in same), 'what cannot have changed is not sent again');
    assert.deepEqual([same.mail, same.people, same.unread, same.chats], [full.mail, full.people, full.unread, full.chats]);
    assert.equal((await lookAt(s, ta, `?rev=${full.rev + 1}`)).unchanged, undefined, 'a revision that is not the current one gets the whole answer');
    assert.equal((await lookAt(s, ta, '?rev=abc')).unchanged, undefined, 'and so does a revision that is not a number');

    // Two yeses open the chat. Messages are not part of the cards: they reach the page in an "unchanged" answer.
    const pair = full.status.links[0]?.pair ?? '';
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, ta);
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
    const open = await meOf(s, ta);
    assert.notEqual(open.rev, full.rev, 'a verdict is a change');
    assert.equal(open.status.links[0]?.connected, true);
    assert.equal((await lookAt(s, ta, `?rev=${open.rev}`)).chats.length, 1);
    assert.equal((await s.call<MessagesResponse>('POST', '/api/me/chat', { pair, body: 'hello' }, tb)).code, 200);
    const after = await lookAt(s, ta, `?rev=${open.rev}`);
    assert.equal(after.unchanged, true);
    assert.equal(after.unread[pair], 1);
    assert.equal(after.chats[0]?.last?.body, 'hello');
  } finally { await s.close(); }
});

test('API: a card saved while a look waits for the database gives counts of one set of cards, the one the answer is worked out from', async () => {
  const s = await startApi();
  try {
    const person = (alias: string): object => ({
      alias, contact: `@${alias.toLowerCase()}`, lang: 'en', consent: { adult: true, store: true }, visible: true,
      self: { country: 'DE', age: 30, artists: ['Shared Star', `${alias} Solo`], genres: [] },
      claim: { country: 'NZ', place: { label: 'Auckland', lat: -36.85, lon: 174.76 }, age: 80, link: { artists: [`${alias} Twin One`, `${alias} Twin Two`] } },
    });
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', person('Alma'))).json.token;
    await s.call('POST', '/api/entries', person('Bruno'));
    assert.equal((await meOf(s, ta)).people.total, 1);
    // Cleo saves her card in the moment this look waits for the hellos.
    const real = s.store.hellos.bind(s.store);
    let once = true;
    s.store.hellos = async (id) => {
      if (once) { once = false; await s.call('POST', '/api/entries', person('Cleo')); }
      return real(id);
    };
    assert.equal((await meOf(s, ta)).people.total, 2, 'Bruno and Cleo, not Bruno alone with a count of the old cards');
  } finally { await s.close(); }
});
