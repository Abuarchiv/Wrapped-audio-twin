// Holes a stranger with a few free cards could use: mail to other people's addresses, guessing a check answer,
// links and handles in names and bios, a photo that is not a photo, hiding someone's photo, reading coordinates back.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { CandidateResponse, CreateEntryResponse, ErrorResponse, MailActionResponse, MeResponse, PeopleResponse, Person, PersonProfile, StoredEntry } from '../src/domain/types.ts';
import { answers, buildStats, norm, pairKey, prepare, sameOnCard, score, statusFor, threshold } from '../src/domain/match.ts';
import { profileFor } from '../src/domain/people.ts';
import { normalizeEntry } from '../src/server/entry.ts';
import type { Mail } from '../src/server/mail.ts';
import { createApi, mailbox, network } from '../src/server/api.ts';
import { photoData } from '../src/server/photo.ts';
import { openStore, REPORTER_AGE_MS, sqliteDriver } from '../src/server/store.ts';
import { startApi } from './helpers/api-server.ts';
import { ANA, BEA } from './helpers/cards.ts';
import { population, reseed } from './helpers/populations.ts';

type Server = Awaited<ReturnType<typeof startApi>>;
const codeOf = (m: Mail | undefined): string => /[?&]c=([A-Za-z0-9_-]+)/.exec(m?.text ?? '')?.[1] ?? '';
const person = (alias: string, extra: object = {}) => ({
  alias, contact: '', lang: 'en', consent: { adult: true, store: true }, visible: true,
  self: { country: 'DE', age: 30, artists: ['Shared Star', 'Common Band', `${alias} Solo`], genres: ['dream pop'] },
  claim: { country: 'NZ', place: { label: 'Auckland', lat: -36.85, lon: 174.76 }, age: 80, link: { artists: [`${alias} Twin One`, `${alias} Twin Two`] } },
  ...extra,
});
const add = async (s: Server, alias: string, extra: object = {}): Promise<string> => (await s.call<CreateEntryResponse>('POST', '/api/entries', person(alias, extra))).json.token;
const listOf = (s: Server, token: string) => s.call<PeopleResponse>('POST', '/api/me/people', {}, token);

test('mail: one address gets at most three confirmation mails a day, however many cards name it', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const states: (string | null)[] = [];
    for (let i = 0; i < 5; i++) states.push((await s.call<CreateEntryResponse>('POST', '/api/entries', { ...person(`Fake${i}`), email: 'victim@example.org' })).json.mail);
    assert.deepEqual(states, ['asked', 'asked', 'asked', 'limit', 'limit']);
    assert.equal(sent.filter((m) => m.to === 'victim@example.org').length, 3);
    // Another case of the address does not get around it.
    assert.equal((await s.call<CreateEntryResponse>('POST', '/api/entries', { ...person('Fake9'), email: 'Victim@Example.org' })).json.mail, 'limit');
    assert.equal(sent.length, 3);
  } finally {
    await s.close();
  }
});

test('mail: saving the same unconfirmed address again does not send it again within the hour; a mail that failed can be asked for at once', async () => {
  const sent: Mail[] = [];
  let broken = true;
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { if (broken) throw new Error('down'); sent.push(m); } });
  try {
    const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...person('Mia'), email: 'mia@example.org' })).json.token;
    assert.equal(sent.length, 0);
    broken = false;
    const put = async () => (await s.call<{ mail: string }>('PUT', '/api/me/email', { email: 'mia@example.org' }, token)).json.mail;
    assert.equal(await put(), 'asked');
    assert.equal(sent.length, 1, 'the first mail had failed, so this one goes out');
    for (let i = 0; i < 4; i++) assert.equal(await put(), 'asked');
    assert.equal(sent.length, 1, 'a link is on its way: asking again sends nothing');
    assert.equal((await s.call<MailActionResponse>('POST', '/api/mail', { code: codeOf(sent[0]), action: 'ok' })).json.state, 'ok');
    assert.equal(await put(), 'ok');
  } finally {
    await s.close();
  }
});

test('mail: "Send the mail again" goes past the one-hour wait, and the address still gets three confirmation mails a day at most', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...person('Ola'), email: 'ola@example.org' })).json.token;
    const put = async (again: boolean) => (await s.call<{ mail: string }>('PUT', '/api/me/email', { email: 'ola@example.org', again }, token)).json.mail;
    assert.equal(await put(false), 'asked');
    assert.equal(sent.length, 1, 'a plain save of the same address sends nothing new');
    assert.equal(await put(true), 'asked');
    assert.equal(await put(true), 'asked');
    assert.equal(sent.length, 3, 'asked for again, it is sent again');
    assert.equal(await put(true), 'limit', 'but never past the daily cap of the address');
    assert.equal(sent.length, 3);
  } finally {
    await s.close();
  }
});

test('mail: a person who is said hi to by many new cards gets three hello mails a day', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const victim = await add(s, 'Vic', { email: 'vic@example.org' });
    await s.call('POST', '/api/mail', { code: codeOf(sent[0]), action: 'ok' });
    sent.length = 0;
    for (let i = 0; i < 6; i++) {
      const t = await add(s, `Spam${i}`);
      const pair = (await listOf(s, t)).json.people.find((p) => p.alias === 'Vic')?.pair;
      assert.equal((await s.call('POST', '/api/me/hello', { pair }, t)).code, 200);
    }
    assert.equal(sent.filter((m) => m.to === 'vic@example.org').length, 3);
    // They all still show in the list: the cap is on mail, not on saying hi.
    assert.equal((await listOf(s, victim)).json.hi, 6);
  } finally {
    await s.close();
  }
});

test('mail: a flood of hellos does not use up the mails that matter: a refused hello costs no slot of the all-mails cap', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const vic = await add(s, 'Vic', { email: 'vic@example.org' }), real = await add(s, 'Real');
    const pairOf = async (token: string, alias: string) => (await listOf(s, token)).json.people.find((p) => p.alias === alias)?.pair;
    assert.equal((await s.call('POST', '/api/me/hello', { pair: await pairOf(vic, 'Real') }, vic)).code, 200);
    await s.call('POST', '/api/mail', { code: codeOf(sent[0]), action: 'ok' });
    sent.length = 0;
    for (let i = 0; i < 12; i++) {
      const t = await add(s, `Spam${i}`);
      await s.call('POST', '/api/me/hello', { pair: await pairOf(t, 'Vic') }, t);
    }
    assert.equal(sent.length, 3, 'only three hello mails go out');
    sent.length = 0;
    assert.equal((await s.call('POST', '/api/me/hello', { pair: await pairOf(real, 'Vic') }, real)).code, 200);
    assert.equal(sent.length, 1, 'the mutual hello still reaches Vic');
    assert.equal(sent[0]?.to, 'vic@example.org');
  } finally {
    await s.close();
  }
});

test('mail: asks that the receiver\'s cap refuses do not use up the five an hour of the asking connection', async () => {
  const s = await startApi({ publicUrl: 'https://twin.example', send: async () => {} });
  try {
    const ask = async (i: number, address: string) => (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...person(`Ask${i}`), email: address })).json.mail;
    const states: (string | null)[] = [];
    for (let i = 0; i < 10; i++) states.push(await ask(i, 'busy@example.org'));
    for (let i = 10; i < 13; i++) states.push(await ask(i, `own${i}@example.org`));
    assert.deepEqual(states, ['asked', 'asked', 'asked', ...Array<string>(7).fill('limit'), 'asked', 'asked', 'limit']);
  } finally {
    await s.close();
  }
});

test('mail: sub-addresses and dots of one mailbox count as one address', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const states: (string | null)[] = [];
    for (const [i, address] of ['victim+1@gmail.com', 'victim+2@gmail.com', 'v.ictim@gmail.com', 'victim@googlemail.com', 'v.i.c.t.i.m+x@GMAIL.com'].entries()) {
      states.push((await s.call<CreateEntryResponse>('POST', '/api/entries', { ...person(`Sub${i}`), email: address })).json.mail);
    }
    assert.deepEqual(states, ['asked', 'asked', 'asked', 'limit', 'limit']);
  } finally {
    await s.close();
  }
});

test('mail: a confirmation that was limited or never went out is not reported as waiting for a click', async () => {
  let broken = true;
  const s = await startApi({ publicUrl: 'https://twin.example', send: async () => { if (broken) throw new Error('down'); } });
  try {
    const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...person('Mia'), email: 'mia@example.org' })).json.token;
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, token)).json.mail, null, 'no mail went out');
    broken = false;
    assert.equal((await s.call<{ mail: string }>('PUT', '/api/me/email', { email: 'mia@example.org' }, token)).json.mail, 'asked');
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, token)).json.mail, 'asked');
  } finally {
    await s.close();
  }
});

test('network: the per-connection limits count a whole IPv6 /64 as one connection', async () => {
  const store = await openStore(await sqliteDriver(':memory:'));
  try {
    const api = createApi({ store, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'https://twin.example', cardsPerHour: 1 });
    const post = (ip: string, alias: string) => api({ method: 'POST', path: '/api/entries', ip, body: person(alias) });
    assert.equal((await post('2001:db8:1:2::1', 'A')).status, 201);
    assert.equal((await post('2001:db8:1:2:ffff::9', 'B')).status, 429, 'another address of the same /64');
    assert.equal((await post('2001:db8:1:3::1', 'C')).status, 201, 'another /64');
  } finally {
    await store.close();
  }
});

test('mailbox: the +tag goes everywhere, dots and googlemail only at Gmail', () => {
  assert.equal(mailbox('Bea.Smith+news@Example.org'), 'bea.smith@example.org');
  assert.notEqual(mailbox('a.b@example.org'), mailbox('ab@example.org'));
  assert.equal(mailbox('b.e.a@gmail.com'), mailbox('bea+x@googlemail.com'));
  assert.equal(mailbox('not an address'), 'not an address');
});

test('network: a connection counts by its IPv4 address or its IPv6 /64', () => {
  assert.equal(network('203.0.113.7'), '203.0.113.7');
  assert.equal(network('::ffff:203.0.113.7'), '203.0.113.7');
  assert.equal(network('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), '2001:db8:1:2::/64');
  assert.equal(network('2001:db8:1:2:1::1'), network('2001:0DB8:1:2:ffff:ffff:ffff:ffff'));
  assert.equal(network('2001:db8::5'), '2001:db8:0:0::/64');
  assert.equal(network('::1'), '0:0:0:0::/64');
  assert.notEqual(network('2001:db8:1:2::1'), network('2001:db8:1:3::1'));
  assert.equal(network(''), '');
});

// Una's card is too loose to match Xavi's, so he is offered to her behind a check question (see api.test.ts).
const UNA = { alias: 'Una', contact: '', lang: 'en', consent: { adult: true, store: true }, self: { country: 'DE', age: 29, sign: 'pisces' }, claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 50, link: { artists: ['Neon Heron', 'Paper Orbit'] } } };
const XAVI = {
  alias: 'Xavi', contact: '', lang: 'en', consent: { adult: true, store: true },
  self: { country: 'FR', place: { label: 'Lyon', lat: 45.76, lon: 4.84 }, age: 44, artists: ['Xavi Own Band'] },
  claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', link: { artists: ['Paper Orbit', 'Neon Heron'] } },
};

test('candidates: free throw-away cards cannot run a list of names through one card, the guesses of all of them are counted together', async () => {
  const s = await startApi();
  try {
    await s.call('POST', '/api/entries', XAVI);
    const askers: { token: string; pair: string }[] = [];
    for (let i = 0; i < 4; i++) {
      const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...UNA, alias: `Una${i}` })).json.token;
      const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json.status.candidates[0]?.pair ?? '';
      assert.ok(pair, 'every look-alike card is offered Xavi');
      askers.push({ token, pair });
    }
    const guess = (i: number, answer: string) => s.call<CandidateResponse & ErrorResponse>('POST', '/api/me/candidate', { pair: askers[i]?.pair, answer }, askers[i]?.token);
    const codes: number[] = [];
    for (const [i, n] of [[0, 4], [1, 4], [2, 2]] as const) for (let k = 0; k < n; k++) codes.push((await guess(i, `Wrong ${i} ${k}`)).code);
    assert.deepEqual(codes, [200, 200, 200, 200, 200, 200, 200, 200, 200, 200]);
    const late = await guess(2, 'Wrong again');
    assert.deepEqual([late.code, late.json.code], [429, 'rate_limited'], 'ten tries at one card a day, whoever asks');
    assert.doesNotMatch(JSON.stringify(late.json), /this card/i, 'the reply does not tell the asker that others have been trying that card');
    const right = await guess(3, 'Neon Heron');
    assert.equal(right.code, 429, 'a right answer does not get through once the day is used up');
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, askers[3]?.token)).json.status.links.length, 0);
  } finally {
    await s.close();
  }
});

test('a card cannot be saved over and over to read back what other cards show: ten saves an hour', async () => {
  const s = await startApi();
  try {
    const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const codes: number[] = [];
    for (let i = 0; i < 11; i++) codes.push((await s.call('PUT', '/api/me', { ...ANA, self: { ...ANA.self, age: 20 + i } }, token)).code);
    assert.deepEqual(codes, [...Array<number>(10).fill(200), 429]);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, token)).code, 200, 'reading is not limited');
  } finally {
    await s.close();
  }
});

test('name and bio: links, handles and numbers are refused as in the chat, on a new card, a saved card and the bio', async () => {
  const s = await startApi();
  try {
    for (const alias of ['@spam http://x.io', 'call 0151 1234567', 'bea at gmail dot com']) {
      const r = await s.call<ErrorResponse>('POST', '/api/entries', person('x', { alias }));
      assert.deepEqual([r.code, r.json.code], [400, 'invalid'], alias);
    }
    for (const bio of ['add me @spam_account', 'see https://evil.example/x', 'whatsapp me: 0176.3456.7890', 'my insta is bea_listens']) {
      assert.equal((await s.call('POST', '/api/entries', person('x', { bio }))).code, 400, bio);
    }
    const token = await add(s, 'Ok', { bio: 'Night shifts, vinyl and 3 a.m. playlists' });
    assert.equal((await s.call('PUT', '/api/me/bio', { bio: 'Dreampop since 2016, 3-hour drives' }, token)).code, 200);
    for (const bio of ['add me @spam_account or https://evil.example/x call 0151 1234567', 'discord: bea#1234', '٠١٧٦٣٤٥٦٧٨٩']) {
      const r = await s.call<ErrorResponse>('PUT', '/api/me/bio', { bio }, token);
      assert.deepEqual([r.code, r.json.code], [400, 'invalid'], bio);
    }
    assert.equal((await s.call('PUT', '/api/me/bio', { bio: null }, token)).code, 200, 'a bio can still be cleared');
    assert.equal((await s.call<ErrorResponse>('PUT', '/api/me', person('http://x.io'), token)).code, 400);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, token)).json.entry.bio, null);
  } finally {
    await s.close();
  }
});

// A small but whole JPEG: start, JFIF header, one frame of 8x8, a scan, end. `extra` segments go in front of the frame.
const seg = (marker: number, body: Buffer): Buffer => Buffer.concat([Buffer.from([0xff, marker]), Buffer.from([(body.length + 2) >> 8, (body.length + 2) & 0xff]), body]);
const jpeg = (pad = 100, ...extra: Buffer[]): Buffer => Buffer.concat([
  Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0')), ...extra,
  seg(0xc0, Buffer.from([8, 0, 8, 0, 8, 1, 1, 0x11, 0])), seg(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0])), Buffer.alloc(pad, 0x55), Buffer.from([0xff, 0xd9]),
]);
const chunk = (name: string, body: Buffer): Buffer => Buffer.concat([Buffer.from(name, 'latin1'), Buffer.from([body.length & 255, (body.length >> 8) & 255, 0, 0]), body, body.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
const webp = (...chunks: Buffer[]): Buffer => { const body = Buffer.concat([Buffer.from('WEBP'), ...chunks]); const head = Buffer.alloc(8); head.write('RIFF'); head.writeUInt32LE(body.length, 4); return Buffer.concat([head, body]); };
const url = (kind: string, b: Buffer): string => `data:image/${kind};base64,${b.toString('base64')}`;
const GPS = Buffer.from('Exif\0\0GPSLatitude 52.52 GPSLongitude 13.40');

test('photo: only a whole JPEG or WebP is kept, and location data inside it is cut out', () => {
  const good = jpeg();
  assert.equal(photoData(url('jpeg', good), 22_000), url('jpeg', good), 'a clean photo stays as it is');
  const dirty = photoData(url('jpeg', jpeg(100, seg(0xe1, GPS), seg(0xfe, Buffer.from('comment')))), 22_000);
  assert.equal(dirty, url('jpeg', good), 'EXIF and comments are removed');
  // Only the segments a decoder needs stay: any other application segment could carry up to 22 KB of anything.
  const payload = Buffer.from('smuggled bytes');
  assert.equal(photoData(url('jpeg', jpeg(100, seg(0xe2, Buffer.concat([Buffer.from('ICC_PROFILE\0'), payload])), seg(0xeb, payload), seg(0xe5, payload), seg(0xe0, Buffer.concat([Buffer.from('JFXX\0'), payload])))), 22_000), url('jpeg', good), 'APP2, APP11, APP5 and a JFXX thumbnail are removed');
  const adobe = seg(0xee, Buffer.from('Adobe\0\x64\0\0\0\0\0'));
  assert.equal(photoData(url('jpeg', jpeg(100, adobe)), 22_000), url('jpeg', jpeg(100, adobe)), 'the Adobe colour segment stays: without it CMYK decodes wrongly');
  assert.equal(photoData(url('jpeg', jpeg(100, seg(0xf5, payload))), 22_000), null, 'a reserved marker is no JPEG segment');
  for (const bad of [
    Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('<script>alert(1)</script>GPS')]), // the old check passed this
    Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(16_000)]),
    jpeg().subarray(0, 40), // cut off
    jpeg().subarray(0, -2), // no end marker
    Buffer.concat([jpeg(), Buffer.from('x')]), // something after the end
    Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0])), Buffer.from([1, 2, 0xff, 0xd9])]), // a scan without a frame
  ]) assert.equal(photoData(url('jpeg', bad), 22_000), null, bad.subarray(0, 24).toString('latin1'));

  const vp8 = chunk('VP8 ', Buffer.alloc(50, 1));
  const clean = webp(vp8);
  assert.equal(photoData(url('webp', clean), 22_000), url('webp', clean));
  const withExif = webp(chunk('VP8X', Buffer.from([0x0c, 0, 0, 0, 7, 0, 0, 7, 0, 0])), vp8, chunk('EXIF', GPS), chunk('XMP ', Buffer.from('<x:xmpmeta/>')));
  const stripped = photoData(url('webp', withExif), 22_000);
  assert.ok(stripped);
  const bytes = Buffer.from(stripped.split(',')[1] ?? '', 'base64');
  assert.equal(bytes.includes('GPS'), false);
  assert.equal(bytes.includes('xmpmeta'), false);
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8, 'the container size follows');
  assert.equal(bytes[20], 0, 'and the header no longer announces EXIF or XMP');
  for (const bad of [
    Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(300)]), // the old check passed this
    webp(chunk('EXIF', GPS)), // no image in it
    clean.subarray(0, -5),
    webp(chunk('JUNK', Buffer.alloc(8)), vp8),
  ]) assert.equal(photoData(url('webp', bad), 22_000), null);
});

test('photo reports: three cards made a minute ago cannot hide anyone\'s photo; three that were a day old can', async () => {
  const s = await startApi();
  try {
    const owner = await add(s, 'Owen');
    const thumb = url('webp', webp(chunk('VP8 ', Buffer.alloc(50, 1))));
    await s.call('PUT', '/api/me/photo', { thumb, full: thumb }, owner);
    const viewers = [await add(s, 'Vera'), await add(s, 'Walt'), await add(s, 'Xena'), await add(s, 'Yuri')];
    const owenFor = async (t: string) => (await listOf(s, t)).json.people.find((p) => p.alias === 'Owen');
    const pair = (await owenFor(viewers[3] ?? ''))?.pair ?? '';
    for (const v of viewers.slice(0, 3)) assert.equal((await s.call('POST', '/api/me/hello', { pair: (await owenFor(v))?.pair, report: 'photo' }, v)).code, 200);
    assert.equal((await owenFor(viewers[3] ?? ''))?.photo, thumb, 'fresh cards: the photo stays');
    assert.equal((await s.call<PersonProfile>('POST', '/api/me/profile', {}, owner)).json.photoHidden, false);
    // The same three reporters, a day and a bit later (the store takes the time as an argument).
    const all = await s.store.sync();
    const later = Date.now() + REPORTER_AGE_MS + 60_000;
    for (const [id, e] of all.entries) if (['Vera', 'Walt', 'Xena'].includes(e.alias ?? '')) await s.store.flag(pair, id, 'photo', later);
    assert.equal((await owenFor(viewers[3] ?? ''))?.photo, null, 'established cards: hidden');
    assert.equal((await s.call<PersonProfile>('POST', '/api/me/profile', {}, owner)).json.photoHidden, true);
  } finally {
    await s.close();
  }
});

test('reports: ten a day per person', async () => {
  const s = await startApi();
  try {
    const reporter = await add(s, 'Rep');
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) {
      await add(s, `Target${i}`);
      const first = (await listOf(s, reporter)).json.people[0];
      codes.push(first ? (await s.call('POST', '/api/me/hello', { pair: first.pair, report: 'profile' }, reporter)).code : -1);
    }
    assert.deepEqual(codes, [...Array<number>(10).fill(200), 429, 429]);
  } finally {
    await s.close();
  }
});

test('distance: a profile shows none for a card that gives coordinates but no place, so nobody can search for them by moving their own place', async () => {
  const s = await startApi();
  try {
    const here = { lat: 52.5, lon: 13.4 };
    const prober = await add(s, 'Prober', { self: { country: 'DE', age: 30, place: { label: 'Berlin', ...here }, artists: ['Shared Star'] } });
    await add(s, 'Hidden', { self: { country: 'DE', age: 30, place: { lat: 64.1, lon: 21.9 }, artists: ['Shared Star'] } });
    await add(s, 'Named', { self: { country: 'DE', age: 30, place: { label: 'Reykjavik', lat: 64.1, lon: 21.9 }, artists: ['Shared Star'] } });
    const people = (await listOf(s, prober)).json.people;
    const profile = async (alias: string) => (await s.call<PersonProfile>('POST', '/api/me/profile', { pair: people.find((p) => p.alias === alias)?.pair }, prober)).json;
    assert.equal((await profile('Hidden')).distance, null);
    assert.equal((await profile('Named')).distance, 1400, 'with a place named, the distance stays');
  } finally {
    await s.close();
  }
});

// A listed person whose own lists hold what their connection card shares, as twins' lists do: both connection artists
// (the second spelled one letter off), the song the card names, a song by the second artist and the gifted song.
const OPEN_BOOK = {
  ...ANA, visible: true,
  self: { ...ANA.self, artists: ['Trueno', 'Rosalía', 'Bad Bunny', 'Kacey Musgravs', 'Feid', 'Quevedo', 'Karol G', 'Mora'], genres: ['latin r&b', 'reggaeton'],
    songs: ['Tusa - Karol G', 'Golden Hour - Kacey Musgraves', 'Mamichula - Trueno', 'Bby Wow - Karol G', 'Despechá - Rosalía'] },
  claim: { ...ANA.claim, link: { ...ANA.claim.link, song: { title: 'Mamichula', artist: 'Trueno' } } },
};
/** Every text in a reply, as a stranger reads it. */
const textsOf = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(textsOf) : v && typeof v === 'object' ? Object.values(v).flatMap(textsOf) : []);
/** Whether a text names `secret` the way the matcher compares the two connection cards, or holds it as a word. */
const names = (text: string, secret: string): boolean => sameOnCard(text, secret) || ` ${norm(text)} `.includes(` ${norm(secret)} `);
const SECRETS = ['Kacey Musgraves', 'Mamichula', 'Bby Wow'];

test('a listed person\'s list entry, profile and first look never give away the second connection artist, the card\'s song or the gifted song, not even one letter off', async () => {
  const s = await startApi();
  try {
    const owner = (await s.call<CreateEntryResponse>('POST', '/api/entries', OPEN_BOOK)).json.token;
    // Viewers who hold every secret themselves: what they share with the person would name it.
    const mine = { country: 'FR', age: 40, artists: ['Trueno', 'Kacey Musgraves', 'Rosalía'], songs: ['Golden Hour - Kacey Musgraves', 'Mamichula - Trueno', 'Bby Wow - Karol G'] };
    const scout = (await s.call<CreateEntryResponse>('POST', '/api/entries', person('Scout', { self: mine }))).json.token;
    const peek = (await s.call<CreateEntryResponse>('POST', '/api/entries', person('Peek', { visible: false, self: mine }))).json.token;
    const list = (await s.call<PeopleResponse>('POST', '/api/me/people', {}, scout)).json;
    const pair = list.people.find((p) => p.alias === 'Ana')?.pair;
    assert.ok(pair, 'the person is listed for the scout');
    // Of the lists, what they say about her: the scout is listed too, and their own artists are theirs to show.
    const hers = (people: readonly Person[] | undefined): Person[] => (people ?? []).filter((p) => p.alias === 'Ana');
    const rows = (await s.call<PeopleResponse>('POST', '/api/me/people', { rows: true }, scout)).json;
    const firstLook = hers((await s.call<PeopleResponse>('POST', '/api/me/people', {}, peek)).json.teaser);
    assert.equal(firstLook.length, 1, 'the first look shows her');
    const replies = {
      list: hers(list.people), rows: (rows.groups ?? []).map((g) => ({ ...g, people: hers(g.people) })), firstLook,
      profile: (await s.call<PersonProfile>('POST', '/api/me/profile', { pair }, scout)).json,
      own: (await s.call('POST', '/api/me/profile', {}, owner)).json,
      pulse: (await s.call('GET', '/api/pulse')).json, artists: (await s.call('GET', '/api/artists')).json,
    };
    for (const [where, reply] of Object.entries(replies)) {
      for (const text of textsOf(reply)) for (const secret of SECRETS) assert.equal(names(text, secret), false, `${where}: "${text}" gives away "${secret}"`);
    }
    assert.deepEqual(replies.profile.twin, { artist: 'Trueno' }, 'of the twin card only the first connection artist, which the card\'s own invitations show');
    // Searching the list for the hidden artist does not find the person either.
    assert.equal((await s.call<PeopleResponse>('POST', '/api/me/people', { q: 'Kacey' }, scout)).json.people.some((p) => p.alias === 'Ana'), false);
  } finally {
    await s.close();
  }
});

/** Invented cards around the person: the dense populations of the stress tests, as many as asked for. */
function crowdOf(n: number): StoredEntry[] {
  const out: StoredEntry[] = [];
  for (let k = 0; out.length < n; k++) {
    reseed(1000 + k);
    for (const e of population({ niche: k % 2 === 1 }).list) if (out.length < n) out.push({ ...e, id: `k${k}-${e.id}` });
  }
  reseed(42);
  return out;
}
const stored = (id: string, card: object): StoredEntry => ({ ...normalizeEntry({ contact: '', consent: { adult: true, store: true }, ...card }), id });

/**
 * Every card a stranger could write from what they can read about the person (their list entry, their profile and their first
 * look hold nothing the profile does not): the person's own facts as the twin's, the profile's twin card as one's own, and
 * each artist the person shows tried as the second connection artist. The strongest a copy can be.
 */
function copies(p: PersonProfile): { name: string; card: object }[] {
  const first = p.twin && 'artist' in p.twin ? p.twin.artist : null;
  const t = (p.twin ?? {}) as Partial<Record<'country' | 'place' | 'age' | 'sign' | 'listen' | 'joined' | 'shared' | 'genre' | 'song' | 'gift', unknown>>;
  const songs = p.songs.map((x) => (x.artist ? `${x.title} - ${x.artist}` : x.title));
  const claimed = { country: p.country, place: p.place ? { label: p.place, lat: 52.52, lon: 13.4 } : null, age: p.age, sign: p.sign, listen: p.listen, joined: p.joined };
  const own = { country: t.country ?? null, place: typeof t.place === 'string' ? { label: t.place, lat: 41.39, lon: 2.17 } : null, age: t.age ?? null, sign: t.sign ?? null, listen: t.listen ?? null, joined: t.joined ?? null };
  const gift = t.gift as { title: string; artist: string | null } | undefined;
  const out: { name: string; card: object }[] = [];
  for (const one of first ? [first] : p.artists) {
    for (const second of [null, ...p.artists.filter((a) => a !== one)]) {
      const pair = second ? [one, second] : [one];
      const link = { artists: pair, shared: t.shared ?? null, genre: t.genre ?? p.genres[0] ?? null, song: t.song ?? p.songs[0] ?? null };
      out.push({ name: `mirror ${pair.join(' + ')}`, card: {
        self: { ...own, artists: [...new Set([...pair, ...p.artists])].slice(0, 10), genres: [t.genre, ...p.genres].filter(Boolean).slice(0, 10), songs: [gift ? `${gift.title} - ${gift.artist ?? ''}` : null, ...songs].filter(Boolean).slice(0, 10) },
        claim: { ...claimed, link, gift: p.songs[1] ?? null },
      } });
    }
  }
  return out;
}

for (const n of [2000, 5000]) {
  test(`a card copied from a listed person's profile is never their twin, with ${n.toLocaleString('en')} other cards, with and without the real twin`, () => {
    const crowd = crowdOf(n);
    const ana = stored('ana', OPEN_BOOK), scout = stored('scout', person('Scout', { self: { country: 'FR', age: 40, artists: ['Trueno'] } }));
    const bea = stored('bea', { ...BEA, claim: { ...BEA.claim, link: { ...BEA.claim.link, artists: ['Kacey Musgraves', 'Trueno'], song: { title: 'Mamichula', artist: 'Trueno' } } } });
    const p = profileFor(scout, ana, new Map(), new Set());
    assert.ok(p);
    for (const twin of [false, true]) {
      const cards = [...crowd, ana, scout, ...(twin ? [bea] : [])];
      let strongest = { name: '', out: -Infinity };
      for (const { name, card } of copies(p)) {
        const fake = stored('fake', card), all = [...cards, fake], st = buildStats(all);
        const mine = statusFor(ana, all, new Map(), st), hers = statusFor(fake, all, new Map(), st);
        const l = mine.links.find((x) => x.pair === pairKey('ana', 'fake'));
        // Her own facts are in the list for anyone to read, so a copy of them reads like a card that describes her: a one-way
        // card, as any real one-way twin's. What it must never be is her twin: found from her own card too, or beyond doubt.
        assert.ok(!l || (l.kind === 'inbound' && !l.sure), `${name}: ${l?.kind}${l?.sure ? ', sure' : ''}`);
        assert.equal(hers.links.some((x) => x.pair === pairKey('ana', 'fake')), false, `${name}: the copy sees her`);
        if (twin) assert.ok(mine.links.some((x) => x.pair === pairKey('ana', 'bea') && x.kind === 'mutual' && x.sure), `${name}: the real twin is still found beyond doubt`);
        const out = score(prepare(ana, st), fake).bits;
        if (out > strongest.out) strongest = { name, out };
      }
      // Her own taste holds her connection card's first artist and genre, so a copy gets bits from her twin card too. It cannot
      // get what would make them count: three of the twin's basics, or the second artist.
      console.log(`  ${n} cards, real twin ${twin ? 'there' : 'away'}: the strongest copy (${strongest.name}) gets ${strongest.out.toFixed(1)} bits from her own twin card, none from its basics (bar ${threshold(cards.length + 1).toFixed(1)} with three basics, or the pair)`);
    }
  });
}

test('the check question of a possible twin cannot be answered with anything a stranger can read about the person', async () => {
  const s = await startApi();
  try {
    await s.call('POST', '/api/entries', OPEN_BOOK);
    const scout = (await s.call<CreateEntryResponse>('POST', '/api/entries', person('Scout', { self: { country: 'FR', age: 40, artists: ['Trueno'] } }))).json.token;
    const pair = (await s.call<PeopleResponse>('POST', '/api/me/people', {}, scout)).json.people.find((p) => p.alias === 'Ana')?.pair;
    const profile = (await s.call<PersonProfile>('POST', '/api/me/profile', { pair }, scout)).json;
    const readable = [...new Set([...textsOf(profile), ...profile.songs.map((x) => `${x.title} - ${x.artist ?? ''}`)])];
    // Every question a card can ask, against everything the profile shows: the other artist than any one shown, both
    // artists, and the gifted song.
    const ana = stored('ana', OPEN_BOOK);
    const right = readable.filter((guess) => readable.some((shown) => answers(ana, { ask: 'artist', artist: shown }, guess) || answers(ana, { ask: 'pair', artist: '' }, `${shown}\n${guess}`))
      || answers(ana, { ask: 'song', artist: '' }, guess));
    assert.deepEqual(right, []);
  } finally {
    await s.close();
  }
});

// The same person, but the hidden names sit in credits that a name comparison strips ("feat.", "ft.", "with", a remix
// in brackets) or inside an artist entry that credits two artists, and once spelled one letter off.
const CREDITS = {
  ...OPEN_BOOK,
  self: { ...OPEN_BOOK.self, artists: ['Trueno', 'Rosalía', 'Feid', 'Quevedo', 'Mora feat. Kacey Musgraves', 'Karol G & Kacey Musgravs', 'KaceyMusgraves', 'Kacey Mus\u200bgraves', 'Musgraves, Kacey'],
    songs: ['Hielo (feat. Kacey Musgraves)', 'Duet ft. Kacey Musgraves - Trueno', 'Night Drive (with Kacey Musgravs) - Feid', 'Tusa [Kacey Musgraves Remix] - Karol G', 'Despechá - Rosalía',
      'BbyWow - Karol G', 'Mamich ula - Trueno', 'Golden Hour - Kacey Mus\u00adgraves', 'Rain - Musgraves Kacey'] },
};

test('a name in a credit, a remix or a shared artist entry gives the hidden artist away as well, and is left out wherever a stranger reads the person', async () => {
  const s = await startApi();
  try {
    const owner = (await s.call<CreateEntryResponse>('POST', '/api/entries', CREDITS)).json.token;
    const mine = { country: 'FR', age: 40, artists: ['Trueno', 'Feid', 'Rosalía'] };
    const scout = (await s.call<CreateEntryResponse>('POST', '/api/entries', person('Scout', { self: mine }))).json.token;
    const peek = (await s.call<CreateEntryResponse>('POST', '/api/entries', person('Peek', { visible: false, self: mine }))).json.token;
    const hers = (people: readonly Person[] | undefined): Person[] => (people ?? []).filter((p) => p.alias === 'Ana');
    const pair = (await s.call<PeopleResponse>('POST', '/api/me/people', {}, scout)).json.people.find((p) => p.alias === 'Ana')?.pair ?? '';
    // Both say hi: the chat list shows the artists the two share.
    await s.call('POST', '/api/me/hello', { pair }, scout);
    await s.call('POST', '/api/me/hello', { pair }, owner);
    const replies = {
      list: hers((await s.call<PeopleResponse>('POST', '/api/me/people', {}, scout)).json.people),
      search: hers((await s.call<PeopleResponse>('POST', '/api/me/people', { q: 'Mora' }, scout)).json.people),
      firstLook: hers((await s.call<PeopleResponse>('POST', '/api/me/people', {}, peek)).json.teaser),
      profile: (await s.call<PersonProfile>('POST', '/api/me/profile', { pair }, scout)).json,
      chats: (await s.call<MeResponse>('GET', '/api/me', undefined, scout)).json.chats,
    };
    assert.equal(replies.firstLook.length, 1, 'the first look shows her');
    assert.ok(replies.chats.some((c) => c.pair === pair), 'the two have a chat');
    const secret = 'Kacey Musgraves', parts = (text: string): string[] => text.split(/[\s()[\],&-]+/).filter(Boolean);
    for (const [where, reply] of Object.entries(replies)) {
      for (const text of textsOf(reply)) {
        // Every run of two words of the text, compared as the connection cards are: one letter off counts.
        const words = parts(text), pairs = words.slice(1).map((w, i) => `${words[i]} ${w}`);
        assert.equal(pairs.some((p) => sameOnCard(p, secret)), false, `${where}: "${text}" gives away "${secret}"`);
      }
    }
    // A space too many or too few, a letter that prints nothing, the words in another order: none of it is a way round.
    assert.deepEqual(replies.profile.artists, ['Trueno', 'Rosalía', 'Feid', 'Quevedo'], 'only the artists that name no secret');
    assert.deepEqual(replies.profile.songs.map((x) => x.title), ['Despechá'], 'the song with no credit stays');
  } finally {
    await s.close();
  }
});

test('a short hidden artist hides any longer name that holds it as a word: more than needed, never too little', () => {
  const card = stored('air', { ...OPEN_BOOK, self: { ...OPEN_BOOK.self, artists: ['Trueno', 'Air Supply', 'Fairground'] }, claim: { ...OPEN_BOOK.claim, link: { ...OPEN_BOOK.claim.link, artists: ['Trueno', 'Air'] } } });
  // "Air Supply" could just as well be a credit of Air; a name that only holds the letters ("Fairground") stays.
  assert.deepEqual(profileFor(stored('v', person('Viewer')), { ...card, visible: true }, new Map(), new Set())?.artists, ['Trueno', 'Fairground']);
});

test('a changed card is filtered anew: what its lists hide follows the connection card it has now', async () => {
  const s = await startApi();
  try {
    const owner = (await s.call<CreateEntryResponse>('POST', '/api/entries', OPEN_BOOK)).json.token;
    const scout = (await s.call<CreateEntryResponse>('POST', '/api/entries', person('Scout', { self: { country: 'FR', age: 40, artists: ['Trueno'] } }))).json.token;
    const artists = async (): Promise<string[]> => (await s.call<PeopleResponse>('POST', '/api/me/people', {}, scout)).json.people.find((p) => p.alias === 'Ana')?.artists ?? [];
    assert.equal((await artists()).includes('Feid'), true);
    // Her connection card now names Feid second: the list hides Feid, and shows again what was hidden for the old card.
    await s.call('PUT', '/api/me', { ...OPEN_BOOK, claim: { ...OPEN_BOOK.claim, link: { ...OPEN_BOOK.claim.link, artists: ['Trueno', 'Feid'] } } }, owner);
    const now = await artists();
    assert.equal(now.includes('Feid'), false, now.join(', '));
    assert.equal(now.includes('Kacey Musgravs'), true, now.join(', '));
  } finally {
    await s.close();
  }
});

// What an offer of a possible twin shows. It used to carry the offered card's six facts about its twin; a stranger whose card
// shared the person's music was offered the person and read their twin's facts there, and with them wrote a card that mirrors
// the person's. Now it shows the viewer's own facts, only where the card says the same.
test('an offer shows a stranger nothing about the card they did not type themselves, and a twin who typed little their own facts confirmed', () => {
  const crowd = crowdOf(500);
  // Not listed, so that a card with nothing but the pair is offered at all (a listed card's offers follow below). The real twin
  // is there too, so that the cards below are offers and not her twin.
  const ana = stored('ana', { ...OPEN_BOOK, visible: false });
  const bea = stored('bea', { ...BEA, claim: { ...BEA.claim, link: { ...BEA.claim.link, artists: ['Kacey Musgraves', 'Trueno'] } } });
  const taste = { artists: ['Trueno', 'Kacey Musgraves', 'Karol G'], genres: ['latin r&b'] }, claim = { link: { artists: ['Trueno', 'Kacey Musgraves'] } };
  const nothing = stored('v0', person('Nothing', { visible: false, self: taste, claim }));
  // Twenty kilometres from the place on her card, a year off in age, the join year without the month.
  const little = stored('v1', person('Little', { visible: false, self: { ...taste, country: 'ES', place: { label: 'Sabadell', lat: 41.55, lon: 2.11 }, age: 34, joined: { y: 2020, m: null } }, claim }));
  const all = [...crowd, ana, bea, nothing, little], st = buildStats(all);
  const offer = (u: StoredEntry) => statusFor(u, all, new Map(), st).candidates.find((c) => c.pair === pairKey(u.id, 'ana'));
  const none = offer(nothing), some = offer(little);
  assert.ok(none && some, 'both are offered her card');
  assert.deepEqual([none.card, none.checks], [{ country: null, place: null, age: null, sign: null, listen: null, joined: null }, {}], 'typed nothing, shown nothing');
  assert.deepEqual([some.card, some.checks], [{ country: 'ES', place: 'Sabadell', age: null, sign: null, listen: null, joined: { y: 2020, m: null } }, { country: 'agree', place: 'agree', joined: 'agree' }],
    'the own facts the card agrees with, in the viewer\'s own words; the age it puts one year off is not shown');
  // Her card says Barcelona, 33, Virgo, late at night, June 2020: none of it is in an offer.
  for (const c of [none, some]) for (const secret of ['Barcelona', '33', 'virgo', 'latenight', '"m":6', 'disagree', 'near']) assert.equal(JSON.stringify(c).includes(secret), false, `${secret} in ${JSON.stringify(c)}`);
});

/** The facts an offer shows, as the facts of one's own card. */
const offerFacts = (c: { card: { country: string | null; place: string | null; age: number | null; sign: string | null; listen: string | null; joined: object | null } }): object =>
  Object.fromEntries(Object.entries({ ...c.card, place: c.card.place ? { label: c.card.place, lat: 41.39, lon: 2.17 } : null }).filter(([, v]) => v != null));

// An offer used to name the first artist the offered card typed. A real twin who typed the pair the other way round than the
// listed person was offered to a card that copied only her public facts and her public artist (the one she typed first),
// and that offer named the very artist her profile hides. An offer now names an artist only where the viewer's own card
// names it, and otherwise asks for both.
for (const n of [2000, 5000]) {
  test(`a card built from everything a stranger can read, offers included, never sees a listed person's hidden artist, cannot answer a check from it, nor becomes her twin, whichever order either twin typed, with ${n.toLocaleString('en')} other cards`, () => {
    const crowd = crowdOf(n);
    const scout = stored('scout', person('Scout', { self: { country: 'FR', age: 40, artists: ['Trueno'] } }));
    const pairs = [['Trueno', 'Kacey Musgraves'], ['Kacey Musgraves', 'Trueno']];
    let offers = 0;
    for (const mine of pairs) for (const theirs of pairs) {
      // Listed, as the API stores a card that is or was listed; her real twin is not.
      const ana: StoredEntry = { ...stored('ana', { ...OPEN_BOOK, claim: { ...OPEN_BOOK.claim, link: { ...OPEN_BOOK.claim.link, artists: mine } } }), listedOnce: true };
      const bea = stored('bea', { ...BEA, claim: { ...BEA.claim, link: { ...BEA.claim.link, artists: theirs, song: { title: 'Mamichula', artist: 'Trueno' } } } });
      const p = profileFor(scout, ana, new Map(), new Set());
      assert.ok(p);
      const [shown = '', hidden = ''] = mine, order = `hers ${mine.join(' + ')}, the twin's ${theirs.join(' + ')}`;
      assert.deepEqual(p.twin, { artist: shown }, `${order}: the profile shows the artist she typed first`);
      assert.equal(JSON.stringify(p).includes(hidden), false, `${order}: the profile names ${hidden}`);
      const readable = [...new Set(textsOf(p))];
      for (const twin of [false, true]) {
        const cards = [...crowd, ana, scout, ...(twin ? [bea] : [])], byId = new Map(cards.map((c) => [c.id, c]));
        // What the copy is shown of the two of them, and whether anything it can read answers the check of an offer.
        const seen = (name: string, fake: StoredEntry, all: StoredEntry[], st = buildStats(all)) => {
          const s = statusFor(fake, all, new Map(), st), theirs = { links: s.links.filter((l) => /ana|bea/.test(l.pair)), candidates: s.candidates.filter((c) => /ana|bea/.test(c.pair)) };
          assert.equal(JSON.stringify(theirs).includes(hidden), false, `${order}, ${name}: its page names ${hidden}`);
          for (const o of theirs.candidates) {
            offers++;
            const x = byId.get(o.pair.split(':').find((id) => id !== 'fake') ?? '') as StoredEntry, known = [...readable, o.artist].filter(Boolean);
            const right = known.filter((g) => answers(x, o, g) || known.some((h) => answers(x, o, `${h}\n${g}`)));
            assert.deepEqual(right, [], `${order}, ${name}: answers the ${o.ask} question of ${x.id}`);
          }
          return theirs.candidates;
        };
        // The copies of the profile, then each card again with what its offers showed as its own: the facts as its own facts,
        // the artist as the second one of its pair.
        const first = copies(p);
        const second = first.flatMap(({ name, card }) => {
          const fake = stored('fake', card), c = card as { self: object; claim: { link: { artists: string[] } } };
          return seen(name, fake, [...cards, fake]).map((o) => {
            const one = c.claim.link.artists[0] ?? '';
            return { name: `${name}, with what its offer showed`, card: { ...c, self: { ...c.self, ...offerFacts(o) }, claim: { ...c.claim, link: { ...c.claim.link, artists: o.artist && o.artist !== one ? [one, o.artist] : c.claim.link.artists } } } };
          });
        });
        for (const { name, card } of second) {
          const fake = stored('fake', card), all = [...cards, fake];
          seen(name, fake, all);
        }
        for (const { name, card } of [...first, ...second]) {
          const fake = stored('fake', card), all = [...cards, fake], st = buildStats(all);
          const l = statusFor(ana, all, new Map(), st).links.find((x) => x.pair === pairKey('ana', 'fake'));
          assert.ok(!l || (l.kind === 'inbound' && !l.sure), `${order}, ${name}: ${l?.kind}${l?.sure ? ', sure' : ''}`);
          assert.equal(statusFor(fake, all, new Map(), st).links.some((x) => x.pair === pairKey('ana', 'fake')), false, `${order}, ${name}: the copy sees her`);
        }
      }
    }
    assert.ok(offers > 0, 'the copies are offered the twin\'s card at all');
    console.log(`  ${n} cards: ${offers} offers to copies, none naming or answerable with the hidden artist`);
  });
}

/** A local site with `n` invented cards and the listed person, saved through the API as a listed card is. */
async function siteWith(n: number): Promise<Server> {
  const s = await startApi();
  // Ids in the shape the site gives (UUIDs: the store finds a person's pairs by position), the same on every site built here.
  for (const [i, { id, ...card }] of crowdOf(n).entries()) await s.store.insert(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, `hash-${id}`, card, Date.now());
  await s.call('POST', '/api/entries', OPEN_BOOK);
  return s;
}
/** Everything one card reads of the site, with the ids of pairs (random) and the revision (moves with every card) left out. */
async function everythingSeen(s: Server, token: string): Promise<string> {
  const seen: Record<string, unknown> = {};
  const me = (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json;
  seen.me = { status: me.status, people: me.people, chats: me.chats, mail: me.mail, unread: me.unread };
  for (const by of ['all', 'music', 'country', 'age', 'sign', 'listen'] as const) for (const offset of [0, 20]) seen[`people ${by} ${offset}`] = (await s.call('POST', '/api/me/people', { by, offset }, token)).json;
  for (const q of ['Trueno', 'Ana', 'Kacey']) seen[`people q ${q}`] = (await s.call('POST', '/api/me/people', { q }, token)).json;
  seen.rows = (await s.call('POST', '/api/me/people', { rows: true }, token)).json;
  // The people search matches music and places, not names: her first artist finds her.
  const ana = (await s.call<PeopleResponse>('POST', '/api/me/people', { q: 'Trueno' }, token)).json.people.find((x) => x.alias === 'Ana');
  seen.found = ana !== undefined;
  if (ana) {
    const profile = await s.call<PersonProfile>('POST', '/api/me/profile', { pair: ana.pair }, token);
    seen.twinFits = profile.json.twinFits;
    seen.profile = [profile.code, profile.json];
    const hello = await s.call('POST', '/api/me/hello', { pair: ana.pair }, token);
    seen.hello = [hello.code, hello.json];
  }
  return JSON.stringify(seen, (key, value: unknown) => (key === 'pair' || key === 'rev' ? undefined : value));
}

test('guessing the second artist with a card whose own facts her card does not describe learns nothing: neither that card\'s own page nor the people list tells a right guess from a wrong one', async () => {
  // What a stranger reads of her: her facts, her taste, and Trueno as the artist anyone may see. Each guess card is a card
  // of its own on a site of its own, so that the guesses do not see each other.
  const facts = { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 } };
  const taste = { artists: ['Trueno', 'Rosalía', 'Bad Bunny', 'Feid', 'Karol G'], genres: ['latin r&b', 'reggaeton'] };
  const some = (k: number): object => Object.fromEntries(Object.entries(facts).slice(0, k));
  // Not here: a guess card whose own facts her card does not contradict (one that names nothing of itself, or copies her
  // taste). With the right guess her card describes it as it describes her real twin who typed as little, and it sees
  // her card as a twin's or an offer. No rule tells the two apart without costing real pairs; docs/architecture.md, "Not
  // stopped", names the route.
  const shapes: Record<string, (second: string) => object> = Object.fromEntries([0, 2, 4, 6].map((k) => [`listed, ${k} of her facts as the twin's`,
    (second: string) => ({ self: { country: 'FR', age: 40, ...taste }, claim: { ...some(k), link: { artists: ['Trueno', second] } } })]));
  for (const [shape, card] of Object.entries(shapes)) {
    const seen: string[] = [];
    // The wrong guess is a name that neither her lists nor the guessing card show, as the right one: a name the card shows
    // itself is ordered differently in its own view of her list, which tells it nothing about her.
    for (const second of ['Bizarrap', 'Kacey Musgraves']) {
      const s = await siteWith(300);
      try {
        const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', person('Guess', card(second)))).json.token;
        seen.push(await everythingSeen(s, token));
      } finally {
        await s.close();
      }
    }
    assert.equal(seen[1], seen[0], `${shape}: the right guess reads differently`);
    console.log(`  ${shape}: ${JSON.parse(seen[0] ?? '{}').found ? 'finds her, opens her profile and says hi' : 'does not find her'}`);
  }
});

test('the check question\'s daily limit counts per offered card, whichever card asks', async () => {
  const s = await startApi();
  try {
    // Xavi's card is offered to every card that says what Una's says.
    await s.call('POST', '/api/entries', { alias: 'Xavi', contact: '', lang: 'en', consent: { adult: true, store: true }, self: { country: 'FR', age: 44 },
      claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', link: { artists: ['Paper Orbit', 'Neon Heron'], shared: 7 } } });
    const una = { alias: 'Una', contact: '', lang: 'en', consent: { adult: true, store: true }, self: { country: 'DE', age: 29, sign: 'pisces' }, claim: { country: 'FR', age: 50, link: { artists: ['Neon Heron', 'Paper Orbit'] } } };
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) {
      const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', una)).json.token;
      const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json.status.candidates[0]?.pair ?? '';
      assert.ok(pair, `card ${i + 1} is offered his card`);
      // Four tries each: below one card's own limit of five an hour.
      for (let k = 0; k < 4; k++) codes.push((await s.call('POST', '/api/me/candidate', { pair, answer: `Guess ${i}-${k}` }, token)).code);
    }
    assert.deepEqual(codes, [...Array(10).fill(200), ...Array(6).fill(429)], 'ten tries a day on his card, from all four cards together');
  } finally {
    await s.close();
  }
});

test('the both-artists question counts the same tries: five an hour per card, ten a day on the offered card, whichever card asks', async () => {
  const s = await startApi();
  try {
    // Xavi's card is offered to every card that says what Una's says. Una's cards name no connection artist, so they are
    // shown none and asked for both. The join date is a fifth fact that agrees: with four, his card is no longer offered once
    // several cards say the same about their owner.
    await s.call('POST', '/api/entries', { alias: 'Xavi', contact: '', lang: 'en', consent: { adult: true, store: true }, self: { country: 'FR', age: 44 },
      claim: { country: 'DE', place: { label: 'Leipzig', lat: 51.34, lon: 12.37 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 3 }, link: { artists: ['Paper Orbit', 'Neon Heron'], shared: 7 } } });
    const una = { alias: 'Una', contact: '', lang: 'en', consent: { adult: true, store: true }, self: { country: 'DE', place: { label: 'Leipzig', lat: 51.34, lon: 12.37 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 3 } }, claim: { country: 'FR', age: 50 } };
    const offered = async (): Promise<{ token: string; pair: string }> => {
      const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', una)).json.token;
      const [c] = (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json.status.candidates;
      assert.deepEqual([c?.ask, c?.artist], ['pair', ''], 'asked for both artists, shown none');
      return { token, pair: c?.pair ?? '' };
    };
    const tryPair = async ({ token, pair }: { token: string; pair: string }, k: string): Promise<number> => (await s.call('POST', '/api/me/candidate', { pair, answer: `Guess ${k}\nPaper Orbit` }, token)).code;
    // One card: five tries an hour.
    const one = await offered(), hour: number[] = [];
    for (let k = 0; k < 6; k++) hour.push(await tryPair(one, `h${k}`));
    assert.deepEqual(hour, [...Array(5).fill(200), 429], 'five tries an hour for one card');
    // Three more cards, four tries each: ten a day on his card from all of them together (five used above).
    const day: number[] = [];
    for (let i = 0; i < 3; i++) { const c = await offered(); for (let k = 0; k < 4; k++) day.push(await tryPair(c, `${i}-${k}`)); }
    assert.deepEqual(day, [...Array(5).fill(200), ...Array(7).fill(429)], 'ten tries a day on his card, whichever card asks');
  } finally {
    await s.close();
  }
});
