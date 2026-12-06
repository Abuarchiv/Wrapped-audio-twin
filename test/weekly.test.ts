// The quiet weekly note: off until a person asks for it, at most one a week, only when something changed, totals only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import type { TestContext } from 'node:test';
import type { CreateEntryResponse, ErrorResponse, MeResponse, StoredEntry } from '../src/domain/types.ts';
import { LOCALES } from '../src/domain/locales.ts';
import { weeklyTotals } from '../src/domain/stand.ts';
import { createApi } from '../src/server/api.ts';
import { mailText, weeklyMail } from '../src/server/mail.ts';
import type { Mail } from '../src/server/mail.ts';
import { openStore, sqliteDriver } from '../src/server/store.ts';
import { ANA, BEA } from './helpers/cards.ts';

const DAY = 86_400_000, HOUR = 3_600_000;
const START = Date.UTC(2026, 11, 1, 12);

/** An API over its own store, with the clock under the test's control and every mail kept. */
async function world(t: TestContext) {
  const store = await openStore(await sqliteDriver(':memory:'));
  t.mock.timers.enable({ apis: ['Date'], now: START });
  const sent: Mail[] = [];
  /** Addresses whose mail is refused by the provider (a bounce, a full mailbox). */
  const broken = new Set<string>();
  const tried: string[] = [];
  const api = createApi({ store, send: Object.assign(async (m: Mail) => { if (/do=stopweekly/.test(m.text)) tried.push(m.to); if (broken.has(m.to)) throw new Error('refused'); sent.push(m); }, { ready: true }), publicUrl: 'https://twin.example', cardsPerHour: 10_000, mailsPerHour: 10_000 });
  let n = 0;
  const call = async <T = Record<string, unknown>>(method: string, path: string, body?: unknown, key?: string) => {
    const res = await api({ method, path, ip: `10.0.${Math.floor(++n / 250)}.${n % 250}`, body, ...(key ? { authorization: `Bearer ${key}` } : {}) });
    await res.after; // the mails go out behind the answer (as on the host); a test that counts them waits for them
    return { code: res.status, json: res.body as T };
  };
  const codeOf = (m: Mail | undefined): string => /[?&]c=([A-Za-z0-9_-]+)/.exec(m?.text ?? '')?.[1] ?? '';
  /** A card with an address that is confirmed, and the weekly note asked for. */
  const subscriber = async (email: string, weekly = true, card: object = {}) => {
    const key = (await call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, lang: 'en', alias: email.split('@')[0], email, ...card })).json.token;
    const confirm = [...sent].reverse().find((m) => m.to === email && /do=ok/.test(m.text));
    await call('POST', '/api/mail', { code: codeOf(confirm), action: 'ok' });
    if (weekly) assert.equal((await call('PUT', '/api/me/weekly', { on: true }, key)).code, 200);
    return { key, code: codeOf(confirm) };
  };
  /** Cards from `country`, added now: what the note counts. */
  let cards = 0;
  const crowd = async (n: number, country = 'ES') => { for (let i = 0; i < n; i++) assert.equal((await call('POST', '/api/entries', { ...BEA, alias: `Card ${++cards}`, self: { ...BEA.self, country } })).code, 201); };
  const weekly = (to?: string): Mail[] => sent.filter((m) => /do=stopweekly/.test(m.text) && (!to || m.to === to));
  const at = (ms: number): void => t.mock.timers.setTime(ms);
  const idOf = async (alias: string): Promise<string> => [...(await store.sync()).entries.values()].find((e) => e.alias?.toLowerCase() === alias)?.id ?? '';
  const pass = async (): Promise<void> => { await call('GET', '/api/health'); };
  return { store, sent, broken, tried, call, codeOf, subscriber, crowd, weekly, at, pass, idOf, close: () => store.close() };
}

test('weekly note: off by default, its own switch needs an address, and it follows that address', async (t) => {
  const w = await world(t);
  try {
    const bare = (await w.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, lang: 'en', alias: 'Bare' })).json.token;
    assert.equal((await w.call('PUT', '/api/me/weekly', { on: true }, bare)).code, 400, 'no address, nothing to write to');
    assert.equal((await w.call<MeResponse>('GET', '/api/me', undefined, bare)).json.weekly, false);

    const { key } = await w.subscriber('ana@example.org', false);
    assert.equal((await w.call<MeResponse>('GET', '/api/me', undefined, key)).json.weekly, false, 'a confirmed address alone is not a yes to the weekly note');
    assert.equal((await w.call<ErrorResponse>('PUT', '/api/me/weekly', { on: 'yes' }, key)).code, 400);
    assert.equal((await w.call('PUT', '/api/me/weekly', { on: true }, key)).code, 200);
    assert.equal((await w.call<MeResponse>('GET', '/api/me', undefined, key)).json.weekly, true);
    assert.equal((await w.call('PUT', '/api/me/weekly', { on: false }, key)).code, 200);
    assert.equal((await w.call<MeResponse>('GET', '/api/me', undefined, key)).json.weekly, false);

    // The yes belongs to the address: a new address has to be agreed to on its own, the same address keeps it.
    assert.equal((await w.call('PUT', '/api/me/email', { email: 'ana@example.org', weekly: true }, key)).code, 200);
    assert.equal((await w.call<MeResponse>('GET', '/api/me', undefined, key)).json.weekly, true, 'asked for together with the address');
    await w.call('PUT', '/api/me/email', { email: 'ana@example.org' }, key);
    assert.equal((await w.call<MeResponse>('GET', '/api/me', undefined, key)).json.weekly, true, 'saying the same address again changes nothing');
    await w.call('PUT', '/api/me', { ...ANA, alias: 'ana', lang: 'en', email: 'ana@example.org' }, key);
    assert.equal((await w.call<MeResponse>('GET', '/api/me', undefined, key)).json.weekly, true, 'saving the card with the same address keeps it');
    await w.call('PUT', '/api/me/email', { email: 'other@example.org' }, key);
    assert.equal((await w.call<MeResponse>('GET', '/api/me', undefined, key)).json.weekly, false, 'another address: not agreed to yet');
    await w.call('PUT', '/api/me/email', { email: 'other@example.org', weekly: true }, key);
    await w.call('PUT', '/api/me', { ...ANA, alias: 'ana', lang: 'en', email: null }, key);
    assert.equal((await w.call<MeResponse>('GET', '/api/me', undefined, key)).json.weekly, false, 'no address: no note');
    assert.equal(await w.store.weekly(await w.idOf('ana')), null);
    // Deleting the card takes the yes with it.
    const id = await w.idOf('ana');
    await w.call('PUT', '/api/me/email', { email: 'ana@example.org', weekly: true }, key);
    assert.notEqual(await w.store.weekly(id), null);
    assert.equal((await w.call('DELETE', '/api/me', undefined, key)).code, 200);
    assert.equal(await w.store.weekly(id), null);
  } finally { await w.close(); }
});

test('weekly note: one note after a week with news, totals only, from the first request after the week has passed', async (t) => {
  const w = await world(t);
  try {
    await w.subscriber('ana@example.org');
    w.at(START + 2 * DAY);
    await w.crowd(3);
    w.at(START + 6 * DAY);
    await w.pass();
    assert.equal(w.weekly().length, 0, 'not before the week is over');
    w.at(START + 7 * DAY);
    await w.pass();
    await w.pass();
    const [note, ...more] = w.weekly();
    assert.ok(note && more.length === 0, 'one note, however often the request comes');
    assert.equal(note.to, 'ana@example.org');
    assert.match(note.subject, /weekly note/i);
    // Ana's own card does not count; the three new ones do. Three cards are too few to name a country.
    assert.match(note.text, /New cards since December 1, 2026: 3\./, 'counted from the day it was asked for, and says so');
    assert.doesNotMatch(note.text, /country your twin/, 'a country is not named below ten cards');
    assert.match(note.text, /https:\/\/twin\.example\/#\/me/);
    assert.match(note.text, /https:\/\/twin\.example\/#\/mail\?do=stopweekly&c=[A-Za-z0-9_-]+/, 'its own unsubscribe');
    assert.match(note.html ?? '', /do=stopweekly/);
    assert.doesNotMatch(`${note.subject}\n${note.text}\n${note.html}`, /Ana|ana@example|Trueno|Kacey|Berlin|Barcelona|Spain|España|\bES\b|\bDE\b|Deutschland|Germany/, 'no card detail: not even the country');

    // At most one a week: a busy week after it waits for the next one.
    w.at(START + 8 * DAY);
    await w.crowd(2);
    w.at(START + 13 * DAY);
    await w.pass();
    assert.equal(w.weekly().length, 1, 'six days after the last note');
    w.at(START + 14 * DAY);
    await w.pass();
    assert.equal(w.weekly().length, 2);
    assert.match(w.weekly()[1]?.text ?? '', /since December 8, 2026: 2\./, 'counted from the last note');
  } finally { await w.close(); }
});

test('weekly note: the cron\'s one request of the day, the purge, sends what is due as well', async (t) => {
  const w = await world(t);
  try {
    await w.subscriber('ana@example.org');
    w.at(START + 2 * DAY);
    await w.crowd(3);
    w.at(START + 7 * DAY);
    assert.equal((await w.call('GET', '/api/purge')).code, 200);
    assert.equal(w.weekly('ana@example.org').length, 1, 'no request to /api/health was needed');
  } finally { await w.close(); }
});

test('weekly note: only when something changed, and the card is not asked about by saying nothing', async (t) => {
  const w = await world(t);
  try {
    await w.subscriber('ana@example.org');
    for (const day of [7, 8, 20]) { w.at(START + day * DAY); await w.pass(); }
    assert.equal(w.weekly().length, 0, 'a quiet three weeks send nothing');
    w.at(START + 21 * DAY);
    await w.crowd(1);
    w.at(START + 22 * DAY);
    await w.pass();
    assert.equal(w.weekly().length, 1, 'the first news after the quiet spell is told at once');
    assert.match(w.weekly()[0]?.text ?? '', /: 1\./);
  } finally { await w.close(); }
});

test('weekly note: the country is told from ten cards on, rounded down to ten, and only about cards the note counts', async (t) => {
  const w = await world(t);
  try {
    await w.subscriber('ana@example.org');
    w.at(START + DAY);
    await w.crowd(9);
    await w.crowd(4, 'FR');
    w.at(START + 7 * DAY);
    await w.pass();
    assert.doesNotMatch(w.weekly()[0]?.text ?? '', /country your twin/, 'nine cards from the twin country are not told');
    assert.match(w.weekly()[0]?.text ?? '', /since December 1, 2026: 13\./);
    w.at(START + 9 * DAY);
    await w.crowd(17);
    w.at(START + 14 * DAY);
    await w.pass();
    const text = w.weekly()[1]?.text ?? '';
    assert.match(text, /: 17\./);
    assert.match(text, /At least 10 of them name the country your twin lives in\./, 'seventeen are told as "at least ten": a number that moves by one card cannot be probed');
    assert.doesNotMatch(text, /\b17 of them/);
  } finally { await w.close(); }
});

test('weekly note: the country number counts the same cards as the first number: a card from before the yes is in neither', async (t) => {
  const w = await world(t);
  try {
    // Twelve cards from the twin country, made six hours before the person asks for the note, the same UTC day.
    await w.crowd(12);
    w.at(START + 6 * HOUR);
    await w.subscriber('ana@example.org');
    w.at(START + 2 * DAY);
    await w.crowd(1);
    w.at(START + 8 * DAY);
    await w.pass();
    const text = w.weekly()[0]?.text ?? '';
    assert.match(text, /: 1\./, 'only the card after the yes');
    assert.doesNotMatch(text, /country your twin/, 'the twelve older cards are not a part of the one');
  } finally { await w.close(); }
});

test('weekly note: someone whose twin is connected gets no note about a search that is over', async (t) => {
  const w = await world(t);
  try {
    const ana = await w.subscriber('ana@example.org');
    const bea = (await w.call<CreateEntryResponse>('POST', '/api/entries', { ...BEA, alias: 'Bea' })).json.token;
    const pair = (await w.call<MeResponse>('GET', '/api/me', undefined, ana.key)).json.status.links[0]?.pair;
    assert.ok(pair, 'the two cards describe each other');
    for (const key of [ana.key, bea]) await w.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, key);
    assert.equal((await w.call<MeResponse>('GET', '/api/me', undefined, ana.key)).json.status.links[0]?.connected, true);
    w.at(START + 2 * DAY);
    await w.crowd(2);
    w.at(START + 8 * DAY);
    await w.pass();
    assert.equal(w.weekly().length, 0, 'not even a note that says the search is still open');
    assert.notEqual(await w.store.weekly(await w.idOf('ana')), null, 'the yes stays: it is only not used while the search is over');
  } finally { await w.close(); }
});

test('weekly note: a note that cannot be sent is tried again a day later, and never holds up the people behind it', async (t) => {
  const w = await world(t);
  try {
    const people = Array.from({ length: 25 }, (_, i) => `p${String(i).padStart(2, '0')}@example.org`);
    for (const address of people) await w.subscriber(address);
    // The twenty at the head of the queue (all asked at the same time, so by id) are the ones that bounce.
    const byId = await Promise.all(people.map(async (address) => ({ address, id: await w.idOf(address.split('@')[0] ?? '') })));
    byId.sort((a, b) => (a.id < b.id ? -1 : 1));
    const bouncing = byId.slice(0, 20).map((p) => p.address), others = byId.slice(20).map((p) => p.address).sort();
    for (const address of bouncing) w.broken.add(address);
    w.at(START + 2 * DAY);
    await w.crowd(1);
    w.at(START + 8 * DAY);
    await w.pass();
    assert.equal(w.weekly().length, 0, 'the first twenty all bounce');
    w.at(START + 8 * DAY + 2 * HOUR);
    await w.pass();
    assert.deepEqual(w.weekly().map((m) => m.to).sort(), others, 'the next pass reaches the other five: the bouncing ones are not asked again within the hour');
    const asked = w.tried.length;
    w.at(START + 9 * DAY + 3 * HOUR);
    await w.pass();
    assert.equal(w.tried.length - asked, 20, 'a day later they are tried once more');
    // What the note says is still counted from when it was asked for, not from the failed try.
    w.broken.clear();
    w.at(START + 10 * DAY + 4 * HOUR);
    await w.pass();
    assert.match(w.weekly(bouncing[0])[0]?.text ?? '', /since December 1, 2026: 1\./);
  } finally { await w.close(); }
});

test('weekly note: only people who asked and confirmed, one unsubscribe of its own, and every other mail stays', async (t) => {
  const w = await world(t);
  try {
    await w.subscriber('quiet@example.org', false);
    const { key, code } = await w.subscriber('ana@example.org');
    // An address nobody confirmed gets nothing, whatever it was asked for.
    const unconfirmed = (await w.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, lang: 'en', alias: 'Unsure', email: 'unsure@example.org' })).json.token;
    await w.call('PUT', '/api/me/weekly', { on: true }, unconfirmed);
    w.at(START + 2 * DAY);
    await w.crowd(2);
    w.at(START + 8 * DAY);
    await w.pass();
    assert.deepEqual(w.weekly().map((m) => m.to), ['ana@example.org']);

    const stop = /do=stopweekly&c=([A-Za-z0-9_-]+)/.exec(w.weekly()[0]?.text ?? '')?.[1];
    assert.equal(stop, code, 'the code of the address');
    assert.equal((await w.call<ErrorResponse>('POST', '/api/mail', { code: 'wrong', action: 'stopweekly' })).code, 404);
    assert.equal((await w.call('POST', '/api/mail', { code: stop, action: 'stopweekly' })).code, 200);
    const me = (await w.call<MeResponse>('GET', '/api/me', undefined, key)).json;
    assert.equal(me.weekly, false);
    assert.equal(me.mail, 'ok', 'the address and the mails about the twin stay');
    w.at(START + 30 * DAY);
    await w.crowd(1);
    w.at(START + 40 * DAY);
    await w.pass();
    assert.equal(w.weekly('ana@example.org').length, 1, 'no second note after stopping');
    // Stopping all mail stops this one too.
    await w.call('PUT', '/api/me/weekly', { on: true }, key);
    await w.call('POST', '/api/mail', { code, action: 'stop' });
    assert.equal(await w.store.weekly(await w.idOf('ana')), null);
  } finally { await w.close(); }
});

test('weekly note: a pass sends a few at a time', async (t) => {
  const w = await world(t);
  try {
    const people = Array.from({ length: 23 }, (_, i) => `p${i}@example.org`);
    for (const address of people) await w.subscriber(address);
    w.at(START + 2 * DAY);
    await w.crowd(1);
    w.at(START + 8 * DAY);
    await w.pass();
    assert.equal(w.weekly().length, 20, 'bounded per pass');
    await w.pass();
    assert.equal(w.weekly().length, 20, 'and a pass is not run again within the hour');
    w.at(START + 8 * DAY + 2 * HOUR);
    await w.pass();
    assert.equal(w.weekly().length, 23, 'the rest follow, nobody twice');
    assert.equal(new Set(w.weekly().map((m) => m.to)).size, 23);

  } finally { await w.close(); }
});

test('weekly note: the caps on a mailbox count the note: ten mails in a day are the most one address gets', async (t) => {
  const w = await world(t);
  try {
    await w.subscriber('busy@example.org');
    const mailbox = createHash('sha256').update('|to|busy@example.org').digest('hex').slice(0, 24);
    w.at(START + 2 * DAY);
    await w.crowd(1);
    w.at(START + 8 * DAY);
    for (let i = 0; i < 10; i++) await w.store.allow(`mt:${mailbox}`, 10, DAY, Date.now());
    await w.pass();
    assert.equal(w.weekly().length, 0, 'the cap refused it');
    w.at(START + 8 * DAY + 2 * HOUR);
    await w.pass();
    assert.equal(w.weekly().length, 0, 'still inside that day');
    w.at(START + 9 * DAY + 2 * HOUR);
    await w.pass();
    assert.equal(w.weekly().length, 1, 'it is sent once the day has passed: nothing was lost');
  } finally { await w.close(); }
});

test('weekly note: the totals of a person: the country is a part of the added cards, rounded down to ten', () => {
  const day = 86_400_000, now = Date.UTC(2026, 11, 10, 15);
  const card = (id: string, country: string | null, claimCountry: string | null = null) => ({ ...BEA, id, alias: id, self: { ...BEA.self, country }, claim: { ...BEA.claim, country: claimCountry } }) as unknown as StoredEntry;
  const viewer = card('v', 'DE', 'ES');
  const entries = [viewer, ...Array.from({ length: 12 }, (_, i) => card(`e${i}`, 'ES'))];
  const created = new Map<string, number>([['v', now - 20 * day], ...entries.slice(1).map((e, i): [string, number] => [(e as { id: string }).id, now - (i < 10 ? 3 : 0.1) * day])]);
  assert.deepEqual(weeklyTotals(entries, created, viewer, now - 7 * day, now), { added: 12, inCountry: 10 }, 'twelve are rounded down to ten');
  assert.deepEqual(weeklyTotals(entries, created, viewer, now - 1 * day, now), { added: 2, inCountry: null }, 'below ten there is no number');
  assert.deepEqual(weeklyTotals(entries, created, viewer, now - 0.5 * day, now), { added: 2, inCountry: null });
  // A card made before the window is in neither number, even on the same day: the second never exceeds the first.
  for (const since of [now - 9 * day, now - 3.05 * day, now - 3 * day + 1, now - 0.2 * day]) {
    const { added, inCountry } = weeklyTotals(entries, created, viewer, since, now);
    assert.ok(inCountry === null || inCountry <= added, `${since}: ${inCountry} of ${added}`);
  }
  assert.deepEqual(weeklyTotals(entries, created, { ...viewer, claim: { ...viewer.claim, country: null } }, now - 7 * day, now), { added: 12, inCountry: null }, 'no twin country, no number');
});

test('weekly note: the mail exists in all nine languages, with its own unsubscribe and nothing of a card', () => {
  for (const lang of LOCALES) {
    const mail = weeklyMail(lang, 'https://twin.example', 'CODE123', 'a@b.example', { added: 42, inCountry: 10, since: START });
    assert.match(mail.text, /42/, lang);
    assert.match(mail.text, /10/, lang);
    assert.ok(mail.text.includes(new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(START)), `${lang}: says from which day it counts`);
    assert.match(mail.text, /https:\/\/twin\.example(\/[a-z]{2})?\/#\/mail\?do=stopweekly&c=CODE123/, lang);
    assert.doesNotMatch(mail.text, /do=stop&/, `${lang}: the weekly note offers its own unsubscribe, not the one for all mail`);
    assert.match(mail.html, /do=stopweekly/, lang);
    assert.ok(mail.subject.length > 20 && !/undefined|\[object/.test(mail.text + mail.html), lang);
    assert.doesNotMatch(weeklyMail(lang, 'https://twin.example', 'CODE123', 'a@b.example', { added: 42, inCountry: null, since: START }).text, /\b10\b/);
    assert.notEqual(mailText(lang, 'match', 'https://twin.example', 'c', 'a@b.example').subject, mail.subject);
  }
  assert.notEqual(weeklyMail('de', 'https://x.example', 'c', 'a@b.example', { added: 1, inCountry: null, since: START }).subject, weeklyMail('en', 'https://x.example', 'c', 'a@b.example', { added: 1, inCountry: null, since: START }).subject);
});
