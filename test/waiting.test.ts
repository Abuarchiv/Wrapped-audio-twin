// What makes "my search" worth coming back to: the visit this device remembers, and the one detail the card still lacks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { enterVisit, forgetVisit } from '../src/client/visit.ts';
import { detailInput, nextDetail, parseArtists } from '../src/client/next-detail.ts';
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

const BLANK = { country: null, place: null, age: null, sign: null, listen: null, joined: null, artists: [], genres: [], songs: [] } as Entry['self'];

test('the next detail is asked for in the order the matching needs it: country and age, sign, listening time, join date, then music', () => {
  const order: [Partial<Entry['self']>, string | null][] = [
    [{}, 'country'], [{ country: 'DE' }, 'age'], [{ country: 'DE', age: 30 }, 'sign'], [{ country: 'DE', age: 30, sign: 'leo' }, 'listen'],
    [{ country: 'DE', age: 30, sign: 'leo', listen: 'morning' }, 'joined'], [{ country: 'DE', age: 30, sign: 'leo', listen: 'morning', joined: { y: 2019, m: null } }, 'artists'],
    [{ country: 'DE', age: 30, sign: 'leo', listen: 'morning', joined: { y: 2019, m: 3 }, artists: ['Radiohead'] }, null],
  ];
  for (const [self, want] of order) assert.equal(nextDetail({ ...BLANK, ...self }), want, JSON.stringify(self));
});

test('artists are typed one per line: commas belong to a name, repeats are tidied, at most ten', () => {
  assert.deepEqual(parseArtists(' Radiohead\nBjörk ;\nradiohead\n\n Fishmans '), ['Radiohead', 'Björk', 'Fishmans']);
  assert.deepEqual(parseArtists('Tyler, The Creator\nEarth, Wind & Fire'), ['Tyler, The Creator', 'Earth, Wind & Fire']);
  assert.equal(parseArtists(Array.from({ length: 14 }, (_, i) => `Artist ${i}`).join('\n')).length, 10);
  assert.deepEqual(parseArtists('  '), []);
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

test('saving one detail sends the whole card as the server expects it, and changes nothing else', () => {
  const entry: Entry = {
    ...normalizeEntry({
      alias: 'Ana', consent: { adult: true, store: true },
      self: { country: 'DE', place: { label: 'Berlin', lat: 52.5, lon: 13.4 }, songs: ['Nude – Radiohead', 'Untitled'] },
      claim: { country: 'IS', age: 26, link: { artists: ['Beach House', 'Mitski'], shared: 4, genre: 'dream pop' }, gift: { title: 'Myth', artist: 'Beach House', plays: 12 } },
    }),
    email: 'ana@example.org', visible: true, bio: 'Hello',
  };
  const input = detailInput(entry, { age: 31 });
  assert.equal(input.self?.age, 31);
  assert.deepEqual(input.self?.songs, ['Nude – Radiohead', 'Untitled']);
  assert.deepEqual(input.consent, { adult: true, store: true });
  // What the server stores afterwards is the same card, with the one detail added.
  const stored = normalizeEntry(input);
  assert.deepEqual({ ...stored, self: { ...stored.self, age: null } }, { ...entry, contact: '', self: { ...entry.self, age: null } });
  assert.equal(stored.self.age, 31);
});
