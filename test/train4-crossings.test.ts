// What the weekly note (#142) and the mails behind the answer (#144) only get right together: the note goes through the same
// door as every other mail, is taken by a compare-and-set before it is sent, counts against the mailbox, and stays gone when
// the person says "No more emails" while it is on its way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { TestContext } from 'node:test';
import type { CreateEntryResponse, MeResponse } from '../src/domain/types.ts';
import { fromEntry, toPayload } from '../src/client/draft.ts';
import { setText } from '../src/client/draft-fields.ts';
import type { TextPath } from '../src/client/draft-fields.ts';
import { nextPiece } from '../src/client/pieces.ts';
import type { PieceId } from '../src/client/pieces.ts';
import { createApi } from '../src/server/api.ts';
import type { ApiResponse } from '../src/server/api.ts';
import type { Mail } from '../src/server/mail.ts';
import { openStore, sqliteDriver } from '../src/server/store.ts';
import { OG_SIZE, ogHtml, ogLines } from '../scripts/og.ts';
import { sitemapXml } from '../scripts/prebuild.ts';
import { allPagePaths, LOCALES, youPath } from '../src/domain/locales.ts';
import { LEGAL, legalOperator } from '../src/content/legal.ts';
import { SURE_FACTS } from '../src/domain/match.ts';
import { UPDATED } from '../src/content/updated.ts';
import { MESSAGES } from '../src/i18n/index.ts';
import { pageHash } from './helpers/page-hash.ts';
import { startApi } from './helpers/api-server.ts';
import { ANA, BEA } from './helpers/cards.ts';
import { fileIndex } from './helpers/places.ts';

const DAY = 86_400_000;
const START = Date.UTC(2026, 11, 1, 12);

/** Two instances (two hosts) over one store, a clock under the test's control, and a provider that can be held back or made to fail. */
async function world(t: TestContext) {
  const store = await openStore(await sqliteDriver(':memory:'));
  t.mock.timers.enable({ apis: ['Date'], now: START });
  const sent: Mail[] = [];
  const provider = { hold: null as Promise<void> | null, fail: false, started: 0 };
  const send = Object.assign(async (m: Mail) => {
    if (!/do=stopweekly/.test(m.text)) { sent.push(m); return; }
    provider.started++;
    if (provider.hold) await provider.hold;
    if (provider.fail) throw new Error('refused');
    sent.push(m);
  }, { ready: true });
  const make = () => createApi({ store, send, publicUrl: 'https://twin.example', cardsPerHour: 10_000, mailsPerHour: 10_000 });
  const apis = [make(), make()];
  let n = 0;
  const raw = (which: number, method: string, path: string, body?: unknown, key?: string): Promise<ApiResponse> =>
    apis[which]!({ method, path, ip: `10.1.${Math.floor(++n / 250)}.${n % 250}`, body, ...(key ? { authorization: `Bearer ${key}` } : {}) });
  /** A call whose mails have gone out when it returns, as they have in the test server. */
  const call = async <T = Record<string, unknown>>(method: string, path: string, body?: unknown, key?: string, which = 0) => {
    const res = await raw(which, method, path, body, key);
    await res.after;
    return { code: res.status, json: res.body as T };
  };
  const codeOf = (m: Mail | undefined): string => /[?&]c=([A-Za-z0-9_-]+)/.exec(m?.text ?? '')?.[1] ?? '';
  const subscriber = async (email: string) => {
    const key = (await call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, lang: 'en', alias: email.split('@')[0], email })).json.token;
    const code = codeOf([...sent].reverse().find((m) => m.to === email && /do=ok/.test(m.text)));
    await call('POST', '/api/mail', { code, action: 'ok' });
    assert.equal((await call('PUT', '/api/me/weekly', { on: true }, key)).code, 200);
    return { key, code };
  };
  let cards = 0;
  const crowd = async (count: number) => { for (let i = 0; i < count; i++) assert.equal((await call('POST', '/api/entries', { ...BEA, alias: `Card ${++cards}` })).code, 201); };
  const weekly = (): Mail[] => sent.filter((m) => /do=stopweekly/.test(m.text));
  const idOf = async (alias: string): Promise<string> => [...(await store.sync()).entries.values()].find((e) => e.alias?.toLowerCase() === alias)?.id ?? '';
  return { store, sent, provider, raw, call, subscriber, crowd, weekly, idOf, at: (ms: number) => t.mock.timers.setTime(ms), close: () => store.close() };
}

test('Weekly note x mails after the answer: many requests at the same moment after the week, on two hosts, give one note', async (t) => {
  const w = await world(t);
  try {
    await w.subscriber('ana@example.org');
    w.at(START + 2 * DAY);
    await w.crowd(3);
    w.at(START + 7 * DAY);
    // Sixteen checks arrive together, alternately at two instances that share the database (a cron, an uptime check and a visitor).
    const answers = await Promise.all(Array.from({ length: 16 }, (_, i) => w.raw(i % 2, 'GET', '/api/health')));
    assert.ok(answers.every((a) => a.status === 200), 'every check is answered');
    await Promise.all(answers.map((a) => a.after));
    assert.equal(w.weekly().length, 1, 'one note, not one per request and not one per host');
    assert.equal(w.weekly()[0]?.to, 'ana@example.org');
    // And the next checks, a moment later, find nothing due.
    await Promise.all(Array.from({ length: 6 }, (_, i) => w.call('GET', '/api/health', undefined, undefined, i % 2)));
    assert.equal(w.weekly().length, 1);
    // The compare-and-set of the note alone, without the hourly gate in front of it: two passes that both got through would still send one.
    w.at(START + 15 * DAY);
    await w.crowd(1);
    w.at(START + 15 * DAY + 3_600_000 * 2);
    const id = await w.idOf('ana');
    const due = await w.store.weeklyDue(Date.now() - 7 * DAY, 20);
    assert.equal(due.length, 1);
    const [a, b] = await Promise.all([1, 2].map(() => w.store.moveWeekly(id, due[0]!.last, { last: Date.now(), since: Date.now() })));
    assert.deepEqual([a, b].sort(), [false, true], 'of two writers that read the same row only one wins');
  } finally { await w.close(); }
});

test('Weekly note x mails after the answer: the check is answered while the provider holds the note back, and the note goes out behind it', async (t) => {
  const w = await world(t);
  try {
    await w.subscriber('ana@example.org');
    w.at(START + 2 * DAY);
    await w.crowd(2);
    w.at(START + 8 * DAY);
    let release!: () => void;
    w.provider.hold = new Promise<void>((resolve) => { release = resolve; });
    const res = await w.raw(0, 'GET', '/api/health');
    assert.equal(res.status, 200, 'the answer does not wait for the mail provider');
    assert.equal((res.body as { ok: boolean }).ok, true);
    assert.equal(w.weekly().length, 0, 'the note is not out yet');
    release();
    await res.after;
    assert.equal(w.weekly().length, 1, 'it went out behind the answer');
  } finally { await w.close(); }
});

test('Weekly note x "No more emails": a note on its way that then fails does not bring the yes, the address or the card\'s mail row back', async (t) => {
  const w = await world(t);
  try {
    const { key, code } = await w.subscriber('ana@example.org');
    const id = await w.idOf('ana');
    w.at(START + 2 * DAY);
    await w.crowd(2);
    w.at(START + 8 * DAY);
    let release!: () => void;
    w.provider.hold = new Promise<void>((resolve) => { release = resolve; });
    w.provider.fail = true;
    const res = await w.raw(0, 'GET', '/api/health');
    for (let i = 0; i < 50 && w.provider.started === 0; i++) await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(w.provider.started, 1, 'the note is on its way');
    // The person presses "No more emails" in the mail they got before, on the other host.
    assert.equal((await w.call('POST', '/api/mail', { code, action: 'stop' }, undefined, 1)).code, 200);
    release();
    await res.after;
    assert.equal(await w.store.weekly(id), null, 'the failure of the note does not write its row again');
    assert.equal(await w.store.mail(id), null, 'nor the address');
    assert.equal((await w.call<MeResponse>('GET', '/api/me', undefined, key)).json.weekly, false);
    w.provider.fail = false;
    w.provider.hold = null;
    w.at(START + 30 * DAY);
    await w.crowd(1);
    w.at(START + 40 * DAY);
    await w.call('GET', '/api/health');
    assert.equal(w.weekly().length, 0, 'and nothing is sent to that address afterwards');
  } finally { await w.close(); }
});

// "Make the match surer": #140 asks the twin's age and star sign first (they make the shared link recognisable), #159 orders the
// rest by the evidence each adds and adds the person's own city, #151 lets every answer be a save that does not use up the ten.
test('Make the match surer x quick save x saves per hour: one order, the twin\'s age and sign first only while the card lacks them, and no answer uses up the ten changes', async () => {
  const s = await startApi();
  const { index } = fileIndex();
  await index.loadAll();
  try {
    // What a person gets after typing a card on one screen: a city and two artists for the twin, nothing else.
    const typed = { lang: 'en', consent: { adult: true, store: true }, self: { artists: [], genres: [], songs: [] }, claim: { place: { label: 'Oslo, Norway', lat: 59.91, lon: 10.75 }, link: { artists: ['Paper Orbit', 'Neon Heron'] } } };
    const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', typed)).json.token;
    const answer = (id: PieceId): [TextPath, string][] => ({
      twinAge: [['claim.age', '31']], twinSign: [['claim.sign', 'virgo']], country: [['self.country', 'DE']],
      place: [['self.place', index.suggest('Berlin', 'en')[0] ?? 'Berlin']], age: [['self.age', '33']], sign: [['self.sign', 'leo']],
      joined: [['self.jm', '3'], ['self.jy', '2019']], twinJoined: [['claim.jm', '6'], ['claim.jy', '2020']],
      artists: [['self.artists', 'Trueno']], listen: [['self.listen', 'evening']],
    } as Record<PieceId, [TextPath, string][]>)[id];
    const asked: PieceId[] = [], codes: number[] = [];
    for (let guard = 0; guard < 20; guard++) {
      const me = await s.call<MeResponse>('GET', '/api/me', undefined, token);
      const piece = nextPiece(me.json.entry, []);
      if (!piece) break;
      asked.push(piece.id);
      // As the component does it: the card as the server holds it now, with the one piece, saved whole.
      let draft = fromEntry(me.json.entry);
      for (const [path, value] of answer(piece.id)) draft = setText(draft, path, value);
      await index.ensure(draft.claim.place, draft.self.place);
      codes.push((await s.call('PUT', '/api/me', toPayload(draft, me.json.entry.lang, index), token)).code);
    }
    assert.deepEqual(asked, ['twinAge', 'twinSign', 'country', 'place', 'age', 'sign', 'joined', 'twinJoined', 'artists', 'listen']);
    assert.deepEqual(codes, Array<number>(10).fill(200), 'every answer is a save that only fills what was empty');
    // None of the ten answers used up the ten changes of a fact that is on the card.
    const me = (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json.entry;
    assert.equal(me.self.place?.label?.startsWith('Berlin'), true, 'the own city came with its place');
    const changes: number[] = [];
    for (let i = 0; i < 11; i++) changes.push((await s.call('PUT', '/api/me', { ...toPayload(fromEntry(me), me.lang, index), self: { ...toPayload(fromEntry(me), me.lang, index).self, age: 40 + i } }, token)).code);
    assert.deepEqual(changes, [...Array<number>(10).fill(200), 429], 'ten changes, the eleventh is refused');

    // A card that already says its twin\'s age and star sign (from screenshots) is asked about the person first.
    const shot = { ...typed, claim: { ...typed.claim, age: 31, sign: 'virgo' } };
    const second = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...shot, claim: { ...shot.claim, link: { artists: ['Pale Anchor', 'Quiet Fox'] } } })).json.token;
    assert.equal(nextPiece((await s.call<MeResponse>('GET', '/api/me', undefined, second)).json.entry, [])?.id, 'country');
  } finally { await s.close(); }
});

// Three packages add pictures and pages that a chat or a search engine reads: the link pictures of four more languages (#143), the
// recognition link's page and pictures (#140), and a changed home and guides (#148). One generator draws both kinds of picture, the
// sitemap stays the pages that are for search, and the dates are the hashes' business.
test('Link pictures x sitemap: one generator draws the pictures of the pages and of the recognition link, and /<language>/you/ is in no sitemap', () => {
  const seen = new Map<string, string>();
  for (const locale of LOCALES) {
    for (const [name, kind] of [[`${locale}.jpg`, 'page'], [`you-${locale}.jpg`, 'you']] as const) {
      const jpg = readFileSync(new URL(`../public/og/${name}`, import.meta.url));
      const hash = createHash('sha256').update(jpg).digest('hex');
      assert.equal(seen.get(hash), undefined, `${name} is the same file as ${seen.get(hash)}`);
      seen.set(hash, name);
      const sof = jpg.findIndex((byte, i) => byte === 0xff && (jpg[i + 1] === 0xc0 || jpg[i + 1] === 0xc2));
      assert.deepEqual({ width: jpg.readUInt16BE(sof + 7), height: jpg.readUInt16BE(sof + 5) }, OG_SIZE, `${name}: the size link previews expect`);
      const { headline, line } = ogLines(locale, kind);
      assert.ok(ogHtml(locale, kind).includes(headline.replace(/&/g, '&amp;')) && headline.length > 3 && line.length > 20, `${name}: draws its own words`);
    }
    // What the recognition link's preview says in text is what its picture says.
    assert.deepEqual(ogLines(locale, 'you'), { headline: MESSAGES[locale].recTitle.replace(/\u00a0/g, ' '), line: MESSAGES[locale].youLine.replace(/\u00a0/g, ' ') });
  }
  const sitemap = sitemapXml('https://twin.example');
  assert.equal(sitemap.match(/<loc>/g)?.length, 13 * LOCALES.length, 'thirteen pages in nine languages');
  assert.equal(allPagePaths().length, 13 * LOCALES.length);
  assert.doesNotMatch(sitemap, /\/you\//, 'a page for previews is not for search');
  for (const locale of LOCALES) { assert.ok(youPath(locale).endsWith('/you/')); assert.ok(!allPagePaths().some((p) => p.path === youPath(locale))); }
  // The date of every page is the one its text earned: nothing here is the day of a deploy, and the hash of what is in the sitemap holds.
  for (const [slug, d] of Object.entries(UPDATED)) assert.equal(pageHash(slug as keyof typeof UPDATED), d.hash, `"${slug}": the date and the hash belong to the text`);
});

// #159 asks for three facts of the person in each direction before a yes is given in advance, and about 8 % of real mutual pairs
// qualify. Everything that tells a person what the choice does has to say the same in every language, or nobody knows what they switched on.
test('The yes in advance x its texts: the three facts the code asks for are named by the switch\'s hint and by the privacy text in every language', () => {
  assert.equal(SURE_FACTS, 3);
  const three: Record<string, RegExp> = { en: /three/, de: /drei/, es: /tres/, pt: /três/, fr: /trois/, it: /\btre\b/, nl: /drie/, pl: /trzech/, tr: /üç/ };
  const facts: Record<string, RegExp> = { en: /country or city, age, star sign, listening time, join date/, de: /Land oder Stadt, Alter, Sternzeichen, Hörzeit, Beitrittsdatum/, es: /país o ciudad, edad, signo, hora de escucha, fecha de alta/, pt: /país ou cidade, idade, signo, horário de escuta, data de entrada/, fr: /pays ou ville, âge, signe, moment d’écoute, date d’inscription/, it: /paese o città, età, segno, momento di ascolto, data di iscrizione/, nl: /land of stad, leeftijd, sterrenbeeld, luistertijd, aanmeldingsdatum/, pl: /kraj lub miasto, wiek, znak zodiaku, pora słuchania, data dołączenia/, tr: /ülke ya da şehir, yaş, burç, dinleme zamanı, katılma tarihi/ };
  for (const locale of LOCALES) {
    const hint = MESSAGES[locale].advanceHint;
    assert.match(hint, three[locale]!, `${locale}: the hint names the number of facts`);
    assert.match(hint, facts[locale]!, `${locale}: the hint names the five kinds of fact`);
    const privacy = LEGAL[locale].privacy[1](legalOperator(locale));
    assert.match(privacy, three[locale]!, `${locale}: the privacy text names the number of facts`);
    assert.match(privacy, facts[locale]!, `${locale}: the privacy text names the five kinds of fact`);
    // What the hint and the privacy text promise to keep: the chat opens only with the other yes, and the yes can be taken back.
    assert.ok(privacy.includes('180'), locale);
  }
});
