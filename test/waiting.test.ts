// What makes "my search" worth coming back to: the visit this device remembers, and the one detail the card still lacks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { enterVisit, forgetVisit } from '../src/client/visit.ts';
import { nextPiece, whatToAdd } from '../src/client/pieces.ts';
import type { PieceId } from '../src/client/pieces.ts';
import { fromEntry, toPayload } from '../src/client/draft.ts';
import { setText } from '../src/client/draft-fields.ts';
import { fileIndex } from './helpers/places.ts';
import type { Entry } from '../src/domain/types.ts';
import { normalizeEntry } from '../src/server/entry.ts';

const A = 'a'.repeat(43), B = 'b'.repeat(43), MIN = 60_000, DAY = 86_400_000;
function device(): void {
  const store = new Map<string, string>();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } });
}

test('the visit: the first time there is nothing to compare, a return after a pause compares with the last look, and a reload does not erase it', () => {
  device();
  const t0 = 1_800_000_000_000;
  assert.equal(enterVisit(A, t0), null, 'first time on this device');
  assert.equal(enterVisit(A, t0 + 5 * MIN), null, 'five minutes later it is the same visit');
  assert.equal(enterVisit(A, t0 + 2 * DAY), t0 + 5 * MIN, 'two days later: since the last look');
  assert.equal(enterVisit(A, t0 + 2 * DAY + MIN), t0 + 5 * MIN, 'a reload or a detour to the privacy text keeps the same "since"');
  assert.equal(enterVisit(A, t0 + 2 * DAY + 20 * MIN), t0 + 5 * MIN, 'still the same visit while the person keeps using the page');
  assert.equal(enterVisit(A, t0 + 4 * DAY), t0 + 2 * DAY + 20 * MIN, 'the next visit starts where the last one stopped');
  assert.equal(enterVisit(B, t0 + 4 * DAY), null, 'another card on this device has its own visits');
});

test('the visit survives storage that refuses to answer', () => {
  Object.assign(globalThis, { localStorage: { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => undefined } });
  assert.equal(enterVisit(A, 1_800_000_000_000), null);
});

test('a missing detail is asked for once, one piece at a time, in the order that adds the most certainty (the one component, Surer, for the saved screen and for "my search")', () => {
  const card = (self: object, claim: object): Entry => normalizeEntry({ consent: { adult: true, store: true }, self, claim: { link: { artists: ['Radiohead', 'Björk'] }, ...claim } }) as Entry;
  const place = { label: 'Berlin', lat: 52.52, lon: 13.4 };
  const full = { country: 'DE', place, age: 30, sign: 'leo', listen: 'morning', joined: { y: 2019, m: 3 }, artists: ['Radiohead'] };
  const twin = { age: 31, joined: { y: 2020, m: 5 }, sign: 'virgo' };
  const asked: (string | undefined)[] = [];
  asked.push(nextPiece(card({}, {}))?.id);
  asked.push(nextPiece(card({ country: 'DE' }, {}))?.id);
  asked.push(nextPiece(card({ country: 'DE', place }, {}))?.id);
  asked.push(nextPiece(card({ country: 'DE', place, age: 30 }, {}))?.id);
  asked.push(nextPiece(card({ country: 'DE', place, age: 30 }, { age: 31 }))?.id);
  asked.push(nextPiece(card({ country: 'DE', place, age: 30, sign: 'leo' }, { age: 31 }))?.id);
  asked.push(nextPiece(card({ country: 'DE', place, age: 30, sign: 'leo' }, { age: 31, sign: 'virgo' }))?.id);
  asked.push(nextPiece(card({ country: 'DE', place, age: 30, sign: 'leo', joined: { y: 2019, m: 3 } }, { age: 31, sign: 'virgo' }))?.id);
  asked.push(nextPiece(card({ country: 'DE', place, age: 30, sign: 'leo', joined: { y: 2019, m: 3 } }, twin))?.id);
  asked.push(nextPiece(card({ ...full, artists: [] }, twin))?.id);
  asked.push(nextPiece(card({ ...full, listen: null }, twin))?.id);
  asked.push(nextPiece(card(full, twin))?.id);
  assert.deepEqual(asked, ['twinAge', 'twinAge', 'twinAge', 'twinAge', 'twinSign', 'twinSign', 'joined', 'twinJoined', 'artists', 'artists', 'listen', undefined]);
  // A card typed on one screen names a city and two artists: the twin's age and star sign come before anything about oneself, since they
  // are what the link and the poster show for the twin to recognise themselves by; then the order of the evidence they add.
  const typed = card({}, {}), order: (string | undefined)[] = [], done: PieceId[] = [];
  for (let i = 0; i < 12; i++) { const piece = nextPiece(typed, done); order.push(piece?.id); if (!piece) break; done.push(piece.id); }
  assert.deepEqual(order, ['twinAge', 'twinSign', 'country', 'place', 'age', 'sign', 'joined', 'twinJoined', 'artists', 'listen', undefined]);
  // What was answered in this visit is not asked again, whatever the card says.
  assert.equal(nextPiece(card({}, {}), ['twinAge', 'twinSign', 'country'])?.id, 'place');
  assert.equal(nextPiece(card(full, twin), []), undefined);
});

test('a person whose search shows nothing is told in one line what to add: their own details first, then their own music, and nothing when the card is whole', () => {
  const card = (self: object, claim: object = {}): Entry => normalizeEntry({ consent: { adult: true, store: true }, self, claim: { link: { artists: ['Radiohead', 'Björk'] }, ...claim } }) as Entry;
  const place = { label: 'Berlin', lat: 52.52, lon: 13.4 };
  assert.equal(whatToAdd(card({})), 'own', 'nothing about oneself: no card that describes this person can be shown to them');
  assert.equal(whatToAdd(card({ country: 'DE', place, age: 30 })), 'own', 'a city and its country are one fact: two are not three');
  assert.equal(whatToAdd(card({ country: 'DE', age: 30, sign: 'leo' })), 'music', 'three facts, and a card that is another one reaches them only through music or the join month');
  assert.equal(whatToAdd(card({ country: 'DE', age: 30, sign: 'leo', artists: ['Radiohead'] })), null);
  assert.equal(whatToAdd(card({ country: 'DE', age: 30, sign: 'leo', joined: { y: 2019, m: 3 } })), null);
  assert.equal(whatToAdd(card({ country: 'DE', age: 30, sign: 'leo', joined: { y: 2019, m: null } })), 'music', 'a year without its month is no rare detail');
  assert.equal(whatToAdd(normalizeEntry({ consent: { adult: true, store: true }, self: {}, claim: { link: { artists: ['Radiohead'] }, place } }) as Entry), null, 'a card without its connection card is asked for that elsewhere');
});

test('the visit memory survives what other scripts or old versions may have stored, and goes when the card goes', () => {
  device();
  for (const odd of ['null', '7', '"x"', '[]', '{"aaaaaaaa":null}', '{"aaaaaaaa":{"at":"x"}}', '{']) {
    localStorage.setItem('wat.visit', odd);
    assert.equal(enterVisit(A, 1_800_000_000_000), null, odd);
  }
  device();
  enterVisit(A, 1_800_000_000_000); enterVisit(B, 1_800_000_000_000);
  forgetVisit(A);
  assert.equal(enterVisit(A, 1_800_000_000_000 + DAY), null, 'a card signed out starts over');
  assert.deepEqual(Object.keys(JSON.parse(localStorage.getItem('wat.visit') ?? '{}')).sort(), ['aaaaaaaa', 'bbbbbbbb']);
  forgetVisit(A);
  assert.deepEqual(Object.keys(JSON.parse(localStorage.getItem('wat.visit') ?? '{}')), ['bbbbbbbb'], 'nothing of the key stays behind');
});

test('saving one piece sends the whole card as the server expects it, music lines included, and changes nothing else', async () => {
  const entry: Entry = {
    ...normalizeEntry({
      alias: 'Ana', consent: { adult: true, store: true },
      self: { country: 'DE', place: { label: 'Berlin', lat: 52.5, lon: 13.4 }, songs: ['Nude – Radiohead', 'Untitled'] },
      claim: { country: 'IS', age: 26, link: { artists: ['Beach House', 'Mitski'], shared: 4, genre: 'dream pop' }, gift: { title: 'Myth', artist: 'Beach House', plays: 12 } },
    }),
    email: 'ana@example.org', visible: true, bio: 'Hello',
  };
  const { index } = fileIndex();
  await index.loadAll();
  const sent = (draft: ReturnType<typeof fromEntry>) => normalizeEntry(JSON.parse(JSON.stringify(toPayload(draft, 'en', index))));
  const withAge = sent(setText(fromEntry(entry), 'self.age', '31'));
  assert.equal(withAge.self.age, 31);
  assert.deepEqual(withAge.self.songs, entry.self.songs);
  assert.deepEqual({ ...withAge, self: { ...withAge.self, age: null } }, { ...entry, contact: '', self: { ...entry.self, age: null } });
  // Music is typed one artist per line: a comma belongs to a name.
  const music = sent(setText(fromEntry(entry), 'self.artists', 'Tyler, The Creator\nEarth, Wind & Fire'));
  assert.deepEqual(music.self.artists, ['Tyler, The Creator', 'Earth, Wind & Fire']);
});
