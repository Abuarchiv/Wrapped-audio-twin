import test from 'node:test';
import assert from 'node:assert/strict';
import type { CandidateResponse, CreateEntryResponse, EmailResponse, ErrorResponse, MailActionResponse, MeResponse, MessagesResponse, PulseResponse, VerdictResponse } from '../src/domain/types.ts';
import type { Mail } from '../src/server/mail.ts';
import { startApi } from './helpers/api-server.ts';
import { ANA, BEA } from './helpers/cards.ts';

test('API: add a card, get matched, confirm, contact only after two yeses, delete', async () => {
  const s = await startApi();
  try {
    const bad = await s.call<ErrorResponse>('POST', '/api/entries', { ...ANA, self: { ...ANA.self, age: 16 } });
    assert.equal(bad.code, 400);
    assert.equal(bad.json.code, 'invalid');

    const a = await s.call<CreateEntryResponse>('POST', '/api/entries', ANA);
    assert.equal(a.code, 201);
    const ta = a.json.token;
    let me = await s.call<MeResponse>('GET', '/api/me', undefined, ta);
    assert.equal(me.json.status.links.length, 0, 'alone: the search stays open');
    assert.equal(me.headers.get('cache-control'), 'no-store');

    // The second person arrives later.
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    me = await s.call<MeResponse>('GET', '/api/me', undefined, ta);
    const link = me.json.status.links[0];
    assert.ok(link);
    assert.equal(link.kind, 'mutual');
    assert.equal(link.contact, null);
    assert.equal(JSON.stringify(me.json).includes('bea.listens'), false, 'no contact before both agree');

    const foreign = await s.call<ErrorResponse>('POST', '/api/me/verdict', { pair: 'someone:else', confirm: true, share: true }, ta);
    assert.equal(foreign.code, 404);
    assert.equal(foreign.json.code, 'link_gone');
    assert.equal((await s.call('POST', '/api/me/verdict', { pair: link.pair, confirm: 'yes', share: true }, ta)).code, 400);
    await s.call('POST', '/api/me/verdict', { pair: link.pair, confirm: true, share: true }, ta);
    const bme = await s.call<MeResponse>('GET', '/api/me', undefined, tb);
    assert.equal(bme.json.status.links[0]?.them.confirm, 1);
    assert.equal(bme.json.status.links[0]?.contact, null);

    const after = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair: link.pair, confirm: true, share: true }, tb);
    assert.equal(after.json.status.links[0]?.contact?.contact, 'ana@example.org');
    me = await s.call<MeResponse>('GET', '/api/me', undefined, ta);
    assert.equal(me.json.status.links[0]?.contact?.contact, '@bea.listens');

    const unknownKey = await s.call<ErrorResponse>('GET', '/api/me', undefined, 'x'.repeat(43));
    assert.equal(unknownKey.code, 401);
    assert.equal(unknownKey.json.code, 'unauthorized');
    assert.equal((await s.call('GET', '/api/me')).code, 401, 'no key at all');
    assert.equal((await s.call('DELETE', '/api/me', undefined, tb)).code, 200);
    assert.equal((await s.call('GET', '/api/me', undefined, tb)).code, 401);
    me = await s.call<MeResponse>('GET', '/api/me', undefined, ta);
    assert.equal(me.json.status.links.length, 0, 'after deleting, the connection is gone');

    assert.equal((await s.call('GET', '/api/nothing')).code, 404);
    assert.equal((await s.call('PATCH', '/api/me', {}, ta)).code, 404);
  } finally {
    await s.close();
  }
});

test('API: a request body beyond the limit is refused without touching the database', async () => {
  const s = await startApi();
  try {
    const res = await s.call<ErrorResponse>('POST', '/api/entries', { ...ANA, alias: 'x'.repeat(40_000) });
    assert.equal(res.code, 400);
    assert.equal(res.json.code, 'too_large');
    assert.equal((await s.call<PulseResponse>('GET', '/api/pulse')).json.entries, 0);
  } finally {
    await s.close();
  }
});

test('Pulse: public data is only a count and coarse 5° cells, never an entered place', async () => {
  const s = await startApi();
  try {
    await s.call('POST', '/api/entries', ANA);
    const pulse = await s.call<PulseResponse>('GET', '/api/pulse');
    assert.match(pulse.headers.get('vercel-cdn-cache-control') ?? '', /s-maxage=300/, 'the counter may be served by the CDN');
    assert.equal((await s.call('GET', '/api/me')).headers.get('cache-control'), 'no-store', 'nothing personal ever is');
    assert.equal(pulse.json.entries, 1);
    assert.deepEqual(pulse.json.cells, [[12.5, 52.5, 0.7]]); // Berlin (13.4, 52.52) becomes the cell centre
    assert.equal(pulse.json.mail, false, 'no delivery route configured: the site offers no email field');
    assert.doesNotMatch(JSON.stringify(pulse.json), /Berlin|ana@|13\.4/);
    assert.deepEqual([pulse.json.stand.day, pulse.json.stand.countries, pulse.json.stand.places, pulse.json.stand.artists, pulse.json.stand.sign], [1, 1, [], [], null], 'one card is counted, never described');
    assert.doesNotMatch(JSON.stringify(pulse.json.stand), /DE|Trueno|pisces|29/);
  } finally {
    await s.close();
  }
});

test('Email notifications: only after confirmation, each event once, never card data in a mail, unsubscribing deletes the address', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  const codeOf = (m: Mail | undefined): string => /[?&]c=([A-Za-z0-9_-]+)/.exec(m?.text ?? '')?.[1] ?? '';
  try {
    assert.equal((await s.call<PulseResponse>('GET', '/api/pulse')).json.mail, true);
    assert.equal((await s.call('POST', '/api/entries', { ...ANA, email: 'not-an-address' })).code, 400);
    const a = await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, email: 'Ana@Example.org' });
    assert.equal(a.json.mail, 'asked');
    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.to, 'ana@example.org');
    assert.match(sent[0]?.text ?? '', /https:\/\/twin\.example\/de\/#\/mail\?do=ok&c=/, 'the link comes from the configured public URL, not from a request header, and opens the site in the language of the card');

    // Unconfirmed: the match triggers no mail.
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    assert.equal(sent.length, 1);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, a.json.token)).json.mail, 'asked');

    const wrong = await s.call<ErrorResponse>('POST', '/api/mail', { code: 'wrong', action: 'ok' });
    assert.equal(wrong.code, 404);
    assert.equal(wrong.json.code, 'mail_link_invalid');
    assert.equal((await s.call<MailActionResponse>('POST', '/api/mail', { code: codeOf(sent[0]), action: 'ok' })).json.state, 'ok');
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, a.json.token)).json.mail, 'ok');

    // The match already existed before Ana confirmed: confirming reports it once, and Bea saving again does not repeat it.
    assert.equal(sent.length, 2);
    await s.call('PUT', '/api/me', BEA, tb);
    await s.call('PUT', '/api/me', BEA, tb);
    assert.equal(sent.length, 2);
    assert.match(sent[1]?.subject ?? '', /passt zu deiner Karte/, 'in the language of the recipient');
    assert.doesNotMatch(JSON.stringify(sent[1]), /Bea|bea\.listens|Barcelona|Trueno|virgo/i, 'no card data in the mail');
    assert.match(sent[1]?.text ?? '', /twin\.example\/de\/#\/me\n/);
    assert.match(sent[1]?.text ?? '', /do=stop&c=/);

    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0]?.pair;
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
    assert.match(sent[2]?.subject ?? '', /Ja gesagt/);
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
    assert.equal(sent.length, 3, 'the same event is not reported twice');

    assert.equal((await s.call<MailActionResponse>('POST', '/api/mail', { code: codeOf(sent[1]), action: 'stop' })).json.state, 'stopped');
    const me = (await s.call<MeResponse>('GET', '/api/me', undefined, a.json.token)).json;
    assert.equal(me.mail, null);
    assert.equal(me.entry.email, null);
    assert.equal(JSON.stringify((await s.call('GET', '/api/me', undefined, tb)).json).includes('ana@example.org'), false, 'nobody else ever sees the address');
  } finally {
    await s.close();
  }
});

test('notify me later: only the notification address is added, changed or removed, the card stays as it is', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    assert.equal(sent.length, 0, 'no address, no mail');
    assert.equal((await s.call('PUT', '/api/me/email', { email: 'Ana@Example.org' })).code, 401);
    assert.equal((await s.call('PUT', '/api/me/email', { email: 'nope' }, token)).code, 400);
    assert.equal((await s.call<EmailResponse>('PUT', '/api/me/email', { email: 'Ana@Example.org' }, token)).json.mail, 'asked');
    assert.equal(sent.length, 1);
    assert.match(sent[0]?.text ?? '', /do=ok&c=/, 'the first mail asks to confirm the address');
    const me = (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json;
    assert.equal(me.entry.email, 'ana@example.org');
    assert.equal(me.entry.claim.gift.title, 'Bby Wow', 'the card itself is unchanged');
    assert.equal(me.mail, 'asked');
    assert.equal((await s.call<EmailResponse>('PUT', '/api/me/email', { email: '' }, token)).json.mail, null);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, token)).json.mail, null);
    assert.equal((await s.call<EmailResponse>('PUT', '/api/me/email', {}, token)).json.mail, null, 'no address given is no address');
  } finally {
    await s.close();
  }
});

test('Rate limit: at most 8 new cards per hour and connection', async () => {
  const s = await startApi();
  try {
    const codes: number[] = [];
    for (let i = 0; i < 9; i++) codes.push((await s.call('POST', '/api/entries', ANA)).code);
    assert.deepEqual(codes, [201, 201, 201, 201, 201, 201, 201, 201, 429]);
  } finally {
    await s.close();
  }
});

test('API: music clues are enough to add a card without a location, never enough to open contact', async () => {
  const s = await startApi();
  try {
    const add = (claim: unknown) => s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, claim });
    assert.equal((await add({ link: { artists: ['Neon Heron', 'neon heron'] } })).code, 400, 'the same artist twice is one clue');
    assert.equal((await add({ gift: { title: 'Afterlight' } })).code, 400, 'a song needs its artist');
    assert.equal((await add({})).code, 400, 'an empty card is refused');
    const good = await add({ gift: { title: 'Afterlight', artist: 'Neon Heron' } });
    assert.equal(good.code, 201);
    const me = () => s.call<MeResponse>('GET', '/api/me', undefined, good.json.token);
    assert.equal((await me()).json.status.links.length, 0);
    assert.equal((await s.call('POST', '/api/entries', BEA)).code, 201);
    const [link] = (await me()).json.status.links;
    assert.equal(link?.kind, 'inbound', 'the twin whose card describes this person still finds them');
    assert.equal(link?.contact, null);
  } finally {
    await s.close();
  }
});

test('API: a card can be saved without contact and details; contact opens only once there is one to show', async () => {
  const s = await startApi();
  try {
    const bare = { ...ANA, contact: '', self: { ...ANA.self, country: null, age: null } };
    const a = await s.call<CreateEntryResponse>('POST', '/api/entries', bare);
    assert.equal(a.code, 201, 'no contact, no country, no age');
    const ta = a.json.token;
    const stored = await s.call<MeResponse>('GET', '/api/me', undefined, ta);
    assert.equal(stored.json.entry.contact, '');
    assert.equal(stored.json.entry.self.country, null);
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const link = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0];
    assert.ok(link, 'the other person still finds the bare card');

    // Being open to contact needs no contact detail: the chat is enough.
    const opened = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair: link.pair, confirm: true, share: true }, ta);
    assert.equal(opened.code, 200);
    const seen = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0];
    assert.equal(seen?.them.open, true, 'Bea sees that Ana is open to be contacted');
    assert.equal(seen?.connected, false, 'not before Bea says yes too');
    await s.call('POST', '/api/me/verdict', { pair: link.pair, confirm: true, share: true }, tb);
    const both = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0];
    assert.equal(both?.connected, true);
    assert.equal(both?.contact, null, 'an empty contact is never shown');
    assert.ok((both?.bits ?? 0) > 20, 'the evidence travels along, as a number');
    assert.equal(both?.alias, 'Ana', 'the name appears once connected');
    assert.deepEqual(both?.together, ['Trueno', 'Kacey Musgraves'], 'and the artists both put on their own card');
    assert.equal(seen?.alias, null, 'but not before');
    assert.deepEqual(seen?.together, []);

    // A contact detail added later appears; taking it away hides it again but keeps the connection.
    assert.equal((await s.call('PUT', '/api/me', { ...bare, contact: '@ana' }, ta)).code, 200);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0]?.contact?.contact, '@ana');
    assert.equal((await s.call('PUT', '/api/me', { ...bare, contact: '' }, ta)).code, 200);
    const closed = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0];
    assert.equal(closed?.contact, null);
    assert.equal(closed?.connected, true);
  } finally {
    await s.close();
  }
});

// Una lives near Berlin. Xavi's Wrapped describes her loosely (city, age, star sign) and shows an artist pair, but Una
// herself gave almost nothing and Xavi's own details do not fit what Una's card says: too loose to be a connection.
const UNA = {
  alias: 'Una', contact: 'una@example.org', lang: 'en', consent: { adult: true, store: true },
  self: { country: 'DE', age: 29, sign: 'pisces' },
  claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 50, link: { artists: ['Neon Heron', 'Paper Orbit'] } },
};
const XAVI = {
  alias: 'Xavi-private-alias', contact: 'xavi-private@example.org', lang: 'en', consent: { adult: true, store: true },
  self: { country: 'FR', place: { label: 'Lyon-private', lat: 45.76, lon: 4.84 }, age: 44, artists: ['Xavi Own Band'], songs: ['Xavi Own Song - Xavi Own Band'] },
  claim: {
    country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces',
    link: { artists: ['Paper Orbit', 'Neon Heron'], shared: 7, genre: 'Xavi Genre', song: { title: 'Xavi Shared Song', artist: 'Neon Heron' } },
    gift: { title: 'Xavi Gift', artist: 'Neon Heron', plays: 321 },
  },
};
type Server = Awaited<ReturnType<typeof startApi>>;
const tryName = (s: Server, token: string, pair: string, answer: string) => s.call<CandidateResponse>('POST', '/api/me/candidate', { pair, answer }, token);

async function candidateSetup() {
  const s = await startApi();
  const tx = (await s.call<CreateEntryResponse>('POST', '/api/entries', XAVI)).json.token;
  const tu = (await s.call<CreateEntryResponse>('POST', '/api/entries', UNA)).json.token;
  const me = (await s.call<MeResponse>('GET', '/api/me', undefined, tu)).json;
  return { s, tx, tu, me };
}

test('candidates: Una is offered Xavi\'s card with the first artist only, never his private data or the second artist', async () => {
  const { s, tx, me } = await candidateSetup();
  try {
    assert.equal(me.status.links.length, 0);
    assert.equal(me.status.candidates.length, 1);
    const [c] = me.status.candidates;
    assert.equal(c?.artist, 'Paper Orbit');
    assert.equal(c?.card.age, 29);
    assert.equal(c?.card.place, 'Berlin');
    // Without the pair id: it is random hex, and now and then contains "321" by chance.
    const shown = JSON.stringify(me.status.candidates, (key, value: unknown) => (key === 'pair' ? undefined : value));
    for (const secret of ['Neon Heron', 'Xavi', 'xavi', 'Lyon', 'Genre', '321', '"shared"', 'example.org']) assert.ok(!shown.includes(secret), `no ${secret} in the candidate`);
    // The rest of the response has nothing of Xavi either (Una's own card naturally names her own artists).
    assert.equal(JSON.stringify({ ...me.status, candidates: [] }).includes('Xavi'), false);
    // Xavi sees nothing of Una before she answers.
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tx)).json.status.links, []);
  } finally {
    await s.close();
  }
});

test('candidates: the right second artist confirms for Una, Xavi then sees her and the two-yes flow opens contact', async () => {
  const { s, tx, tu, me } = await candidateSetup();
  try {
    const pair = me.status.candidates[0]?.pair ?? '';
    assert.equal((await s.call('POST', '/api/me/candidate', { pair: 'x:y', answer: 'Neon Heron' }, tu)).code, 404, 'only offered cards can be claimed');
    assert.equal((await s.call('POST', '/api/me/candidate', { answer: 'Neon Heron' }, tu)).code, 400);
    assert.equal((await s.call('POST', '/api/me/candidate', { pair, answer: 'Neon Heron' })).code, 401);

    const wrong = await tryName(s, tu, pair, 'Paper Orbit');
    assert.equal(wrong.code, 200);
    assert.equal(wrong.json.correct, false);
    assert.equal(wrong.json.status.candidates.length, 1, 'a wrong answer changes nothing');

    const right = await tryName(s, tu, pair, ' neon heron ');
    assert.equal(right.json.correct, true);
    assert.deepEqual(right.json.status.candidates, []);
    const link = right.json.status.links[0];
    assert.equal(link?.kind, 'inbound');
    assert.equal(link?.me.confirm, 1);
    assert.equal(link?.contact, null);

    const xavi = (await s.call<MeResponse>('GET', '/api/me', undefined, tx)).json.status.links[0];
    assert.equal(xavi?.pair, pair);
    assert.equal(xavi?.them.confirm, 1, 'Xavi sees that she said "that is me"');
    assert.equal(xavi?.contact, null);
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tx);
    const done = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tu);
    assert.equal(done.json.status.links[0]?.contact?.contact, 'xavi-private@example.org');
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, tx)).json.status.links[0]?.contact?.contact, 'una@example.org');
  } finally {
    await s.close();
  }
});

test('candidates: wrong answers are rate limited, the right one does not get through afterwards', async () => {
  const { s, tu, me } = await candidateSetup();
  try {
    const pair = me.status.candidates[0]?.pair ?? '';
    const codes: number[] = [];
    for (const guess of ['Drake', 'SZA', 'Feid', 'Karol G', 'Bad Bunny', 'Neon Heron']) codes.push((await tryName(s, tu, pair, guess)).code);
    assert.deepEqual(codes, [200, 200, 200, 200, 200, 429], 'five tries per hour, the sixth is refused even when it is right');
    const limited = await s.call<ErrorResponse>('POST', '/api/me/candidate', { pair, answer: 'Neon Heron' }, tu);
    assert.equal(limited.json.code, 'rate_limited');
    const after = (await s.call<MeResponse>('GET', '/api/me', undefined, tu)).json.status;
    assert.equal(after.links.length, 0, 'nothing was confirmed');
    assert.equal(after.candidates.length, 1);
    // "Not me" is not a guess and still works.
    assert.equal((await s.call('POST', '/api/me/candidate', { pair, notMe: true }, tu)).code, 200);
  } finally {
    await s.close();
  }
});

test('candidates: "not me" hides the card for good, for both people', async () => {
  const { s, tx, tu, me } = await candidateSetup();
  try {
    const pair = me.status.candidates[0]?.pair ?? '';
    const res = await s.call<CandidateResponse>('POST', '/api/me/candidate', { pair, notMe: true }, tu);
    assert.equal(res.json.correct, false);
    assert.deepEqual(res.json.status.candidates, []);
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tu)).json.status.candidates, []);
    assert.equal((await tryName(s, tu, pair, 'Neon Heron')).code, 404, 'it cannot be claimed afterwards either');
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tx)).json.status.links, []);
    // A later change to the card does not bring it back.
    await s.call('PUT', '/api/me', UNA, tu);
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tu)).json.status.candidates, []);
  } finally {
    await s.close();
  }
});

test('Chat: only between connected twins, text only, limited, gone on block or deletion', async () => {
  const s = await startApi();
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links[0]?.pair ?? '';
    const chat = (token: string, body?: string) => s.call<MessagesResponse>('POST', '/api/me/chat', { pair, ...(body === undefined ? {} : { body }) }, token);

    assert.equal((await chat(ta)).json.open, false, 'found is not connected');
    assert.equal((await chat(ta, 'hi')).json.messages.length, 0, 'nothing is stored before both are open');
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, ta);
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);

    const sent = await chat(ta, 'ok be honest, which Trueno track gets you');
    assert.equal(sent.code, 200);
    assert.equal(sent.json.open, true);
    assert.equal(sent.json.messages[0]?.mine, true);
    assert.equal(sent.json.messages[0]?.seen, false);
    const refused = await s.call<ErrorResponse>('POST', '/api/me/chat', { pair, body: 'insta @ana_x' }, ta);
    assert.equal(refused.code, 400);
    assert.equal(refused.json.code, 'invalid');
    const foreign = await s.call<MessagesResponse>('POST', '/api/me/chat', { pair: 'some:one', body: 'hi' }, ta);
    assert.deepEqual([foreign.code, foreign.json.open, foreign.json.messages.length], [200, false, 0], 'someone else\'s pair: nothing, and nothing stored');
    const [x, y] = pair.split(':');
    const flipped = await s.call<MessagesResponse>('POST', '/api/me/chat', { pair: `${y}:${x}`, body: 'hi' }, ta);
    assert.equal(flipped.json.open, false, 'the same two ids in the other order are not a pair');

    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.unread, { [pair]: 1 });
    const read = await chat(tb);
    assert.equal(read.json.messages[0]?.mine, false);
    assert.equal(read.json.messages[0]?.body, 'ok be honest, which Trueno track gets you');
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.unread, {}, 'opening the chat reads it');
    assert.equal((await chat(ta)).json.messages[0]?.seen, true, 'the sender sees that it was read');

    // Two tabs send at once: both arrive, in server order, nothing twice.
    await Promise.all([chat(tb, 'one'), chat(tb, 'two')]);
    const all = (await chat(ta)).json.messages;
    assert.equal(all.length, 3);
    assert.equal(new Set(all.map((m) => m.id)).size, 3);
    assert.ok(all.every((m, i) => i === 0 || m.at >= (all[i - 1]?.at ?? 0)));

    // Taking back "open to be contacted" closes the chat for both and deletes it.
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: false }, tb);
    const closed = await chat(ta);
    assert.equal(closed.json.open, false);
    assert.equal(closed.json.messages.length, 0);
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
    assert.equal((await chat(ta)).json.messages.length, 0, 'reopening starts empty');

    for (let i = 0; i < 29; i++) await chat(ta, `m${i}`);
    const limited = await s.call<ErrorResponse>('POST', '/api/me/chat', { pair, body: 'one more' }, ta);
    assert.equal(limited.code, 429);

    // Block & report: the chat ends for both; the other side no longer sees the connection at all.
    const blocked = await s.call<VerdictResponse>('POST', '/api/me/block', { pair, report: true }, tb);
    assert.equal(blocked.code, 200);
    assert.equal(blocked.json.status.links.length, 0);
    assert.equal((await chat(ta)).json.open, false);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links.length, 0);
  } finally {
    await s.close();
  }
});

test('Chat: when one card is deleted the other side learns the chat ended, never an error', async () => {
  const s = await startApi();
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links[0]?.pair ?? '';
    for (const t of [ta, tb]) await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, t);
    await s.call('POST', '/api/me/chat', { pair, body: 'hi' }, ta);
    await s.call('DELETE', '/api/me', undefined, tb);
    const gone = await s.call<MessagesResponse>('POST', '/api/me/chat', { pair }, ta);
    assert.equal(gone.code, 200);
    assert.equal(gone.json.open, false);
  } finally {
    await s.close();
  }
});

test('Chat mail: "your twin wrote" at most once per window, never the message itself', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, email: 'ana@example.org' })).json.token;
    const code = /[?&]c=([A-Za-z0-9_-]+)/.exec(sent[0]?.text ?? '')?.[1] ?? '';
    await s.call('POST', '/api/mail', { code, action: 'ok' });
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links[0]?.pair ?? '';
    for (const t of [ta, tb]) await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, t);
    const before = sent.length;
    await s.call('POST', '/api/me/chat', { pair, body: 'secret words about Trueno' }, tb);
    await s.call('POST', '/api/me/chat', { pair, body: 'and more' }, tb);
    const mails = sent.slice(before);
    assert.equal(mails.length, 1);
    assert.match(mails[0]?.subject ?? '', /Twin hat dir geschrieben/);
    assert.doesNotMatch(JSON.stringify(mails), /secret|Trueno|Bea/);
  } finally {
    await s.close();
  }
});

test('Report: the operator hears about it, without a word of the chat', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ send: async (m) => { sent.push(m); } });
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links[0]?.pair ?? '';
    for (const t of [ta, tb]) await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, t);
    await s.call('POST', '/api/me/chat', { pair, body: 'something creepy about Trueno' }, ta);
    await s.call('POST', '/api/me/block', { pair, report: false }, tb);
    assert.equal(sent.length, 0, 'blocking alone tells nobody');
    // Reporting a connection without a chat tells nobody either: there is nothing to review.
    const s3 = await startApi({ send: async (m) => { sent.push(m); } });
    try {
      const ya = (await s3.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
      await s3.call<CreateEntryResponse>('POST', '/api/entries', BEA);
      const p3 = (await s3.call<MeResponse>('GET', '/api/me', undefined, ya)).json.status.links[0]?.pair ?? '';
      assert.equal((await s3.call('POST', '/api/me/block', { pair: p3, report: true }, ya)).code, 200, 'still blocks');
      assert.equal(sent.length, 0);
    } finally {
      await s3.close();
    }
    // A second pair to report: block ends the first one for good.
    const s2 = await startApi({ send: async (m) => { sent.push(m); } });
    try {
      const xa = (await s2.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
      const xb = (await s2.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
      const p2 = (await s2.call<MeResponse>('GET', '/api/me', undefined, xa)).json.status.links[0]?.pair ?? '';
      for (const t of [xa, xb]) await s2.call('POST', '/api/me/verdict', { pair: p2, confirm: true, share: true }, t);
      await s2.call('POST', '/api/me/chat', { pair: p2, body: 'something creepy about Trueno' }, xa);
      await s2.call('POST', '/api/me/block', { pair: p2, report: true }, xb);
      assert.equal(sent.length, 1);
      assert.equal(sent[0]?.to, 'hallo@wrappedaudiotwin.com');
      assert.doesNotMatch(JSON.stringify(sent[0]), /creepy|Trueno|Ana|Bea/);
    } finally {
      await s2.close();
    }
  } finally {
    await s.close();
  }
});

test('Confirming an address after connecting sends no late "someone fits your card"', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links[0]?.pair ?? '';
    for (const t of [ta, tb]) await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, t);
    await s.call('PUT', '/api/me/email', { email: 'ana@example.org' }, ta);
    const code = /[?&]c=([A-Za-z0-9_-]+)/.exec(sent.at(-1)?.text ?? '')?.[1] ?? '';
    const before = sent.length;
    await s.call('POST', '/api/mail', { code, action: 'ok' });
    assert.equal(sent.length, before, 'no match mail for a pair that is already connected');
    await s.call('POST', '/api/me/chat', { pair, body: 'hi' }, tb);
    assert.equal(sent.length, before + 1, 'but a new message is told');
  } finally {
    await s.close();
  }
});
