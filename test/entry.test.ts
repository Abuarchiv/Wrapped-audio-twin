import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEntry, ValidationError } from '../src/server/entry.ts';
import { ANA } from './helpers/cards.ts';

const consent = { adult: true, store: true };
const refused = (input: unknown, message: RegExp): void => assert.throws(() => normalizeEntry(input), (e) => e instanceof ValidationError && message.test(e.message));

test('the smallest card: a clue about the twin and the one consent, nothing about the person, no contact', () => {
  const entry = normalizeEntry({ consent, claim: { country: 'PT' } });
  assert.equal(entry.contact, '', 'no contact yet: it is asked for before contact can open');
  assert.equal(entry.self.country, null);
  assert.equal(entry.self.age, null);
  assert.equal(entry.self.sign, null);
  assert.deepEqual(entry.self.artists, []);
  assert.equal(entry.claim.country, 'PT');
  // Every kind of clue that was enough before is still enough, and alone.
  assert.ok(normalizeEntry({ consent, claim: { place: { label: 'Lisbon' } } }));
  assert.ok(normalizeEntry({ consent, claim: { link: { artists: ['Neon Heron', 'Paper Orbit'] } } }));
  assert.ok(normalizeEntry({ consent, claim: { link: { song: { title: 'Afterlight', artist: 'Neon Heron' } } } }));
  assert.ok(normalizeEntry({ consent, claim: { gift: { title: 'Afterlight', artist: 'Neon Heron' } } }));
});

test('a card without a usable clue about the twin is still refused', () => {
  refused({ consent, claim: {} }, /two different artists/);
  refused({ consent }, /two different artists/);
  refused({ consent, claim: { link: { artists: ['Neon Heron', 'neon heron'] } } }, /two different artists/);
  refused({ consent, claim: { link: { artists: ['Neon Heron'] } } }, /two different artists/);
  refused({ consent, claim: { gift: { title: 'Afterlight' } } }, /two different artists/);
  refused({ consent, claim: { link: { song: { title: 'Afterlight' } } } }, /two different artists/);
  // Details about the person do not stand in for the twin's clue.
  refused({ consent, self: { country: 'DE', age: 29 }, claim: {} }, /two different artists/);
});

test('both confirmations are still required, and they cannot be implied', () => {
  const claim = { country: 'PT' };
  refused({ claim }, /at least 18/);
  refused({ claim, consent: {} }, /at least 18/);
  refused({ claim, consent: { adult: true } }, /stored/);
  refused({ claim, consent: { store: true } }, /at least 18/);
  refused({ claim, consent: { adult: 'yes', store: true } }, /at least 18/);
  refused({ claim, consent: { adult: true, store: 1 } }, /stored/);
  refused(null, /missing/);
  refused([], /missing/);
});

test('what is given is validated exactly as before, whether or not it is required', () => {
  const claim = { country: 'PT' };
  refused({ consent, claim, self: { age: 17 } }, /Your age/);
  refused({ consent, claim, self: { age: 111 } }, /Your age/);
  refused({ consent, claim, self: { age: 'abc' } }, /Your age/);
  refused({ consent, claim, self: { age: 29.5 } }, /Your age/);
  refused({ consent, claim, self: { country: 'germany' } }, /country/);
  refused({ consent, claim, self: { country: 'de' } }, /country/);
  refused({ consent, claim, self: { sign: 'dragon' } }, /star sign/);
  refused({ consent, claim, self: { listen: 'noon' } }, /listening time/);
  refused({ consent, claim, self: { joined: { y: 1999 } } }, /join date/);
  refused({ consent, claim, self: { place: { label: 'x', lat: 91, lon: 0 } } }, /out of range/);
  refused({ consent, claim, self: { artists: new Array(11).fill('a') } }, /at most 10/);
  refused({ consent, claim, contact: 'x'.repeat(121) }, /Contact/);
  refused({ consent, claim, contact: 5 }, /Contact/);
  refused({ consent, claim, email: 'not an address' }, /email/i);
  refused({ consent, claim: { country: 'PT', age: 17 } }, /Twin's age/);
  refused({ consent, claim: { country: 'PT', sign: 'dragon' } }, /Twin's star sign/);
  refused({ consent, claim: { country: 'Portugal' } }, /country/);
});

test('details that are given are kept, a contact is trimmed and optional', () => {
  const entry = normalizeEntry({ ...ANA, contact: '   @ana   ' });
  assert.equal(entry.contact, '@ana');
  assert.equal(entry.self.country, 'DE');
  assert.equal(entry.self.age, 29);
  assert.equal(normalizeEntry({ ...ANA, contact: '   ' }).contact, '', 'blank spaces are no contact');
  assert.equal(normalizeEntry({ ...ANA, contact: null }).contact, '');
  assert.equal(normalizeEntry({ consent, claim: { country: 'PT' }, self: { age: 18 } }).self.age, 18, 'only the age, no country');
  assert.equal(normalizeEntry({ consent, claim: { country: 'PT' }, self: { country: 'DE' } }).self.age, null, 'only the country, no age');
});

test('the card is listed for people like you only when that was sent as true', () => {
  assert.equal(normalizeEntry({ ...ANA, visible: true }).visible, true);
  for (const visible of [undefined, false, 'true', 1, null]) assert.equal(normalizeEntry({ ...ANA, visible }).visible, false, String(visible));
});

test('the bio is optional, at most 160 characters, without control characters', () => {
  assert.equal(normalizeEntry(ANA).bio, null);
  assert.equal(normalizeEntry({ ...ANA, bio: '  Late-night\u0007 listener\n from Berlin  ' }).bio, 'Late-night listener from Berlin');
  assert.equal(normalizeEntry({ ...ANA, bio: 'x'.repeat(160) }).bio?.length, 160);
  refused({ ...ANA, bio: 'x'.repeat(161) }, /Bio/);
  refused({ ...ANA, bio: 42 }, /Bio/);
  // Strangers read the name and the bio before anyone said hi: a number to call stays out however its groups are split.
  for (const number of ['0151,2345,6789', '+49 151 / 2345 / 6789', '0151_2345_6789']) {
    refused({ ...ANA, bio: `call me ${number}` }, /Bio/);
    refused({ ...ANA, alias: number }, /Name/);
  }
  assert.equal(normalizeEntry({ ...ANA, bio: 'Rated it 9/10, 52,340 minutes in 2026' }).bio, 'Rated it 9/10, 52,340 minutes in 2026');
});
