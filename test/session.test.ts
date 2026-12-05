import test from 'node:test';
import assert from 'node:assert/strict';
import { session } from '../src/client/session.ts';

const A = 'a'.repeat(43), B = 'b'.repeat(43);
// A fresh browser for each test: storage and cookies of this device only.
function device(cookie = ''): { jar: () => string } {
  const store = new Map<string, string>();
  let jar = cookie;
  Object.assign(globalThis, {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    document: { get cookie() { return jar; }, set cookie(v: string) { if (/Max-Age=0/.test(v)) jar = ''; } },
  });
  return { jar: () => jar };
}

test('a second card on this device keeps the first, and signing out of one keeps the other', () => {
  device();
  session.set(A);
  session.set(B);
  assert.equal(session.key(), B);
  assert.deepEqual(session.keys(), [B, A]);
  session.use(A);
  assert.equal(session.key(), A);
  session.clear();
  assert.equal(session.key(), B);
  assert.deepEqual(session.keys(), [B]);
  session.clear();
  assert.equal(session.key(), null);
});

test('a key from before this change (one key, no list) is still known', () => {
  device();
  localStorage.setItem('wat.key', A);
  assert.equal(session.key(), A);
  assert.deepEqual(session.keys(), [A]);
});

test('when the browser has wiped its storage, the cookie the server set brings the card back', () => {
  const d = device(`NEXT_LOCALE=de; wat_key=${A}`);
  assert.equal(session.key(), A);
  assert.deepEqual(session.keys(), [A]);
  // Signing out also removes the cookie, or the card would come straight back.
  session.clear();
  assert.equal(d.jar(), '');
  assert.equal(session.key(), null);
});

test('a malformed cookie is ignored', () => {
  device('wat_key=<script>');
  assert.equal(session.key(), null);
});

test('a key the server refused is signed out, and a link cannot sign the same dead key in again', () => {
  device();
  session.set(A);
  session.refuse(A);
  assert.equal(session.key(), null);
  assert.equal(session.refused(A), true);
  assert.equal(session.refused(B), false);
});

const C = 'c'.repeat(43), D = 'd'.repeat(43); // keys the other tests never refuse: refusals live as long as the page
test('a link with a key opens a card on a bare device at once, but asks first where another card is shown', () => {
  device();
  session.arrive(C);
  assert.equal(session.key(), C, 'no card yet: signed in');
  session.arrive(C);
  assert.equal(session.offered(), null, 'the same card again: nothing to ask');
  session.arrive(D);
  assert.equal(session.key(), C, 'another card: not swapped by the link alone');
  assert.equal(session.offered(), D);
  session.decline();
  assert.deepEqual([session.key(), session.offered(), session.keys()], [C, null, [C]]);
  session.arrive(D);
  session.accept();
  assert.deepEqual([session.key(), session.offered(), session.keys()], [D, null, [D, C]], 'the yes keeps the old card in the list');
  session.arrive(C);
  assert.equal(session.key(), C, 'a card this device already knows is no stranger: it opens at once');
  session.refuse(D);
  session.arrive(D);
  assert.equal(session.offered(), null, 'a key the server refused is never offered');
});

test('storage that refuses a write does not make set() or clear() throw: the cookie still carries the card', () => {
  const d = device(`wat_key=${A}`);
  // A full or blocked storage: every write throws, as a QuotaExceededError or a SecurityError does.
  const refuse = (): never => { throw new DOMException('full', 'QuotaExceededError'); };
  Object.assign(localStorage, { setItem: refuse, removeItem: refuse });
  Object.assign(globalThis, { addEventListener: () => undefined, removeEventListener: () => undefined });
  const heard: number[] = [];
  const stop = session.subscribe(() => heard.push(1));
  assert.doesNotThrow(() => session.set(B), 'a card that was just created must not be reported as a failure');
  assert.equal(heard.length, 1, 'the page still hears of the new card');
  assert.doesNotThrow(() => session.clear());
  assert.equal(d.jar(), '', 'signing out still removes the cookie');
  stop();
});
