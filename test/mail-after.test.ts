// Mails keep their promises when they are slow or arrive together: the answer does not wait for them, an address that was
// removed while one is on its way stays removed, and "one possible-twin mail per person and day" holds for saves at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { CreateEntryResponse, EmailResponse, MeResponse } from '../src/domain/types.ts';
import type { Mail } from '../src/server/mail.ts';
import { startApi } from './helpers/api-server.ts';
import { ANA, BEA } from './helpers/cards.ts';

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const codeOf = (m: Mail | undefined): string => /[?&]c=([A-Za-z0-9_-]+)/.exec(m?.text ?? '')?.[1] ?? '';
const UNA = {
  alias: 'Una', contact: 'una@example.org', lang: 'en', consent: { adult: true, store: true },
  self: { country: 'DE', age: 29, sign: 'pisces' },
  claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 50, link: { artists: ['Neon Heron', 'Paper Orbit'] } },
};
const XAVI = {
  alias: 'Xavi', contact: 'xavi@example.org', lang: 'en', consent: { adult: true, store: true },
  self: { country: 'FR', place: { label: 'Lyon', lat: 45.76, lon: 4.84 }, age: 44, artists: ['Xavi Own Band'], songs: ['Xavi Own Song - Xavi Own Band'] },
  claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', link: { artists: ['Paper Orbit', 'Neon Heron'], shared: 7, genre: 'Xavi Genre' }, gift: { title: 'Xavi Gift', artist: 'Neon Heron', plays: 321 } },
};

/** A mail provider that holds every mail until `open()` is called, and keeps what it was given. */
function gate(): { send(mail: Mail): Promise<void>; open(): void; sent: Mail[]; started: Mail[] } {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => { open = resolve; });
  const sent: Mail[] = [], started: Mail[] = [];
  return { send: async (m) => { started.push(m); await opened; sent.push(m); }, open, sent, started };
}

test('Mails: a confirmation mail that the provider holds back delays the answer by a few seconds at most, and still goes out', async () => {
  const provider = gate();
  const s = await startApi({ send: provider.send, answerFirst: true });
  try {
    const begun = Date.now();
    const ana = await s.call<CreateEntryResponse>('POST', '/api/entries', { ...UNA, email: 'una@example.org' });
    assert.equal(ana.code, 201);
    assert.equal(ana.json.mail, 'asked', 'a slow provider is no failure');
    assert.ok(Date.now() - begun < 6000, 'the person did not wait for the eight seconds the provider may take');
    assert.equal(provider.started.length, 1);
    assert.equal(provider.sent.length, 0, 'the mail is still held');
    provider.open();
    await s.settled();
    assert.equal(provider.sent.length, 1, 'and goes out');
    const row = await s.store.mailByCode(codeOf(provider.sent[0]));
    assert.ok(row && row.asked > 0, 'it is noted as asked once it went out');
  } finally { provider.open(); await s.close(); }
});

test('Mails: a card that fits somebody is saved and its key returned while the mail to that somebody is held back, and the mail still goes out', async () => {
  const held: { mail: Mail; release: () => void }[] = [];
  let blockFrom = Infinity, calls = 0;
  const sent: Mail[] = [];
  const send = async (mail: Mail): Promise<void> => {
    calls++;
    if (calls > blockFrom) await new Promise<void>((release) => held.push({ mail, release }));
    sent.push(mail);
  };
  const s = await startApi({ send, answerFirst: true });
  try {
    await s.call('POST', '/api/entries', { ...UNA, email: 'una@example.org' });
    await s.call('POST', '/api/mail', { code: codeOf(sent[0]), action: 'ok' });
    blockFrom = calls; // from now on the provider hangs
    const begun = Date.now();
    const saved = await s.call<CreateEntryResponse>('POST', '/api/entries', XAVI);
    assert.equal(saved.code, 201);
    assert.ok(saved.json.token.length >= 43, 'the key is there');
    assert.ok(Date.now() - begun < 1500, 'the answer did not wait for the provider');
    await sleep(100);
    assert.equal(held.length, 1, 'the mail to Una is waiting in the provider');
    assert.equal(sent.length, 1, 'and has not gone out yet');
    held[0]?.release();
    await s.settled();
    assert.deepEqual(sent.map((m) => [m.to, /Someone fits your card/.test(m.subject)]), [['una@example.org', false], ['una@example.org', true]], 'it goes out after the answer');
  } finally { for (const h of held) h.release(); await s.close(); }
});

test('Mails: "No more emails" while a mail is on its way keeps the address removed, and nothing is mailed to it afterwards', async () => {
  const held: (() => void)[] = [];
  let hold = false;
  const sent: Mail[] = [];
  const send = async (mail: Mail): Promise<void> => {
    if (hold) await new Promise<void>((release) => held.push(release));
    sent.push(mail);
  };
  const s = await startApi({ send, answerFirst: true });
  try {
    const una = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...UNA, email: 'una@example.org' })).json.token;
    const code = codeOf(sent[0]);
    await s.call('POST', '/api/mail', { code, action: 'ok' });
    hold = true;
    await s.call('POST', '/api/entries', XAVI); // the mail "someone fits your card" is now in flight
    await sleep(50);
    assert.equal(held.length, 1);
    assert.equal((await s.call('POST', '/api/mail', { code, action: 'stop' })).code, 200);
    held[0]?.();
    await s.settled();
    const me = (await s.call<MeResponse>('GET', '/api/me', undefined, una)).json;
    assert.equal(me.mail, null, 'the page does not say that notifications are on');
    assert.equal(me.entry.email, null);
    assert.equal(await s.store.mailByCode(code), null, 'the row did not come back');
    assert.equal((await s.call('POST', '/api/mail', { code, action: 'ok' })).code, 404);
  } finally { for (const h of held) h(); await s.close(); }
});

test('Mails: an address changed while a mail is on its way is not written over, and the old code stops working', async () => {
  const held: (() => void)[] = [];
  let hold = false;
  const sent: Mail[] = [];
  const send = async (mail: Mail): Promise<void> => {
    if (hold && /Someone fits/.test(mail.subject)) await new Promise<void>((release) => held.push(release));
    sent.push(mail);
  };
  const s = await startApi({ send, answerFirst: true });
  try {
    const una = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...UNA, email: 'una@example.org' })).json.token;
    await s.call('POST', '/api/mail', { code: codeOf(sent[0]), action: 'ok' });
    hold = true;
    await s.call('POST', '/api/entries', XAVI);
    await sleep(50);
    assert.equal((await s.call<EmailResponse>('PUT', '/api/me/email', { email: 'una.new@example.org' }, una)).json.mail, 'asked');
    held[0]?.();
    await s.settled();
    const me = (await s.call<MeResponse>('GET', '/api/me', undefined, una)).json;
    assert.equal(me.entry.email, 'una.new@example.org');
    assert.equal(me.mail, 'asked', 'the new address waits for its click: the old one is not back');
    const id = [...(await s.store.sync()).entries.values()].find((e) => e.alias === 'Una')?.id ?? '';
    assert.equal((await s.store.mail(id))?.email, 'una.new@example.org');
  } finally { for (const h of held) h(); await s.close(); }
});

test('Mails: six cards saved at once that fit one person tell her once, not six times', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ send: async (m) => { await sleep(40); sent.push(m); }, answerFirst: true });
  try {
    await s.call('POST', '/api/entries', { ...UNA, email: 'una@example.org' });
    await s.call('POST', '/api/mail', { code: codeOf(sent[0]), action: 'ok' });
    sent.length = 0;
    const saved = await Promise.all(Array.from({ length: 6 }, (_, i) => s.call<CreateEntryResponse>('POST', '/api/entries', { ...XAVI, alias: `Xavi ${i}` })));
    assert.deepEqual(saved.map((r) => r.code), [201, 201, 201, 201, 201, 201]);
    await s.settled();
    assert.equal(sent.filter((m) => /Someone fits your card/.test(m.subject)).length, 1, 'one possible-twin mail a day');
    // The same day, one after the other, is the case that always held.
    await s.call('POST', '/api/entries', { ...XAVI, alias: 'Xavi late' });
    await s.settled();
    assert.equal(sent.filter((m) => /Someone fits your card/.test(m.subject)).length, 1);
  } finally { await s.close(); }
});

test('Mails: two events for the same person that start together are both told, once each', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ send: async (m) => { await sleep(20); sent.push(m); }, answerFirst: true });
  try {
    const ana = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, email: 'ana@example.org' })).json.token;
    await s.call('POST', '/api/mail', { code: codeOf(sent[0]), action: 'ok' });
    sent.length = 0;
    const bea = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    await s.settled();
    assert.equal(sent.length, 1, 'a match: Ana is told');
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, bea)).json.status.links[0]?.pair;
    // Bea says yes twice at once: the pair's mark is taken once.
    await Promise.all([1, 2].map(() => s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, bea)));
    await s.settled();
    assert.equal(sent.length, 2, 'the yes is reported once');
    assert.ok(ana);
  } finally { await s.close(); }
});
