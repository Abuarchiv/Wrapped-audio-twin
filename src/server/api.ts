// The API, independent of the web framework: a request in, a response out. The Next.js route in
// src/pages/api/[...route].ts and the tests are thin adapters around `createApi`.
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { PEOPLE_FILTERS, SIGNS } from '../domain/types.ts';
import type { AdvanceResponse, CandidateResponse, ChatSummary, CreateEntryResponse, EmailResponse, ErrorCode, ErrorResponse, MailState, MessagesResponse, PeekResponse, PeopleQuery, PeopleResponse, Person, PulseCell, Status, StoredEntry, VisibleResponse } from '../domain/types.ts';
import { checkMessage } from '../domain/chat.ts';
import { MIN_CROWD, MIN_PLACE } from '../domain/stand.ts';
import { OPERATOR } from '../content/legal.ts';
import { email as normalizeEmail, normalizeEntry, plain, ValidationError } from './entry.ts';
import { mailText } from './mail.ts';
import type { Mailer, MailKind } from './mail.ts';
import { FULL_MAX, photoData, THUMB_MAX } from './photo.ts';
import { Crowd } from '../domain/crowd.ts';
import { answers, buildStats, CANDIDATE_SLACK, couldDescribe, pairKey, plausible, prepare, same, score, statusFor, strong, threshold } from '../domain/match.ts';
import { listed, MAX_OFFSET, MAX_QUERY, musicOf, peopleCounts, peopleFor, peoplePool, profileFor } from '../domain/people.ts';
import type { PeoplePool } from '../domain/people.ts';
import type { Stats, Verdict, Verdicts } from '../domain/match.ts';
import { artistNames, newsSince, standOf } from '../domain/stand.ts';
import type { Snapshot, Store } from './store.ts';

const RETENTION_DAYS = 180;
/**
 * The purge runs at most this often over all instances. Under a day, so that the daily cron, which Vercel may start
 * anywhere within its hour, finds the last run old enough every day.
 */
const PURGE_EVERY_MS = 20 * 3_600_000;
/**
 * A run takes no new slice of expired cards after this long, so that it stays far from any function time limit. At
 * 10,000 cards with 5,500 of them expired, the whole run took 2.6 s on SQLite and 1.6 s on Postgres. What a run leaves
 * goes the next day.
 */
const PURGE_BUDGET_MS = 5_000;
const DAY_MS = 86_400_000, HOUR_MS = 3_600_000;
const MAX_BODY_CHARS = 32_000;
/** Tries at a candidate's check question (its hidden artist or its gifted song), per person and hour. Right or wrong, every try counts. */
const ANSWER_TRIES = 5;
/** People-list requests and hellos per person and hour. */
const PEOPLE_PER_HOUR = 300, HELLOS_PER_HOUR = 30, PHOTOS_PER_HOUR = 20;
/** "Is a card already describing you?" questions per address and hour. */
const PEEK_PER_HOUR = 30;
/** Chat messages per person and hour. */
const CHAT_PER_HOUR = 30;
/** At most one "your twin wrote" mail per chat in this window. */
const CHAT_MAIL_MS = 6 * HOUR_MS;
/** The funnel steps the page may count. Only the name is stored, never who sent it. */
const EVENTS = ['start', 'saved', 'match', 'chat'] as const;
/**
 * Mails one address may get from us, whoever asks. A stranger can type any address into a card, or say hi to a listed
 * person from card after card, so the limit has to sit on the receiver, not only on the sender's connection.
 */
const CONFIRM_MAILS_PER_ADDRESS_DAY = 3, HELLO_MAILS_PER_ADDRESS_DAY = 3, MAILS_PER_ADDRESS_DAY = 10;
/**
 * Wrong or right, tries at the check question of one card, from everybody together and per day. The limit per person
 * alone is no limit: a new card is one request. A few days of this still stops a list of names from being run through.
 */
const ANSWER_TRIES_PER_CARD_DAY = 10;
/** Saves of the whole card per card and hour. Anyone who changes their own facts and reads back what that shows is probing other people's cards. */
const SAVES_PER_HOUR = 10;
/** Looks at "what is new" per card and hour: the page asks once when it opens. */
const NEWS_PER_HOUR = 60;
/** The artist list is fetched once per visit to the form and cached by the CDN; this only stops a script that asks over and over. */
const ARTISTS_PER_HOUR = 120;
/** Reports per person and day. */
const REPORTS_PER_DAY = 10;

export interface ApiRequest {
  method: string;
  /** Path without query string, e.g. "/api/me". */
  path: string;
  authorization?: string | undefined;
  /** The caller's address. Only a salted hash of it is stored, for at most 24 hours. */
  ip: string;
  /** The parsed JSON body. Untrusted. */
  body: unknown;
  /** The country of the caller's connection as the host reports it (two letters). Handed back to the caller only, never stored. */
  country?: string | undefined;
  /** The query string, parsed (first value of each name). */
  query?: Readonly<Record<string, string | undefined>> | undefined;
}
export interface ApiResponse {
  status: number;
  body: object;
  headers: Record<string, string>;
}
export type Api = (req: ApiRequest) => Promise<ApiResponse>;

// The home page counter is the same for everyone and may be a few minutes old: the CDN answers it itself instead of
// waking the function and the database for every visit. Browsers revalidate every time.
const PULSE_CACHE = { 'cache-control': 'public, max-age=0, must-revalidate', 'vercel-cdn-cache-control': 'public, s-maxage=300, stale-while-revalidate=3600' };

const hash = (text: string): string => createHash('sha256').update(text).digest('hex');
// The key of a card saved with a request id is kept for the retry, encrypted with a key made from the request id. Only
// the hash of the id is stored, so whoever reads the database cannot open the key; only the browser that sent the id can.
const sealKey = (request: string): Buffer => createHash('sha256').update(`seal|${request}`).digest();
function seal(token: string, request: string): string {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', sealKey(request), iv);
  const body = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}
function unseal(sealed: string, request: string): string {
  const bytes = Buffer.from(sealed, 'base64url'), decipher = createDecipheriv('aes-256-gcm', sealKey(request), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
}
/**
 * What the per-connection limits count: an IPv4 address as it is, an IPv6 address by its first 64 bits. One household or
 * phone holds a whole /64, so a person could otherwise take a fresh "connection" for every request.
 */
export function network(ip: string): string {
  const v6 = ip.includes(':') && !/^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(ip) ? ip.toLowerCase().split('%')[0] ?? '' : '';
  if (!v6) return ip.replace(/^::ffff:/i, '');
  const [head = '', tail] = v6.split('::');
  const first = head.split(':').filter(Boolean);
  const last = tail === undefined ? [] : tail.split(':').filter(Boolean);
  const groups = tail === undefined ? first : [...first, ...Array<string>(Math.max(0, 8 - first.length - last.length)).fill('0'), ...last];
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}
/**
 * The mailbox an address delivers to, so that a limit per receiver cannot be walked around with "+tags" or, at Gmail, dots:
 * victim+1@gmail.com, v.ictim@gmail.com and victim@googlemail.com are one mailbox. Other providers keep their dots.
 */
export function mailbox(address: string): string {
  const at = address.lastIndexOf('@');
  if (at < 0) return address.toLowerCase();
  let name = address.slice(0, at).toLowerCase(), host = address.slice(at + 1).toLowerCase();
  name = name.replace(/\+.*$/, '');
  if (host === 'googlemail.com') host = 'gmail.com';
  if (host === 'gmail.com') name = name.replaceAll('.', '');
  return `${name}@${host}`;
}
const other = (pair: string, id: string): string | undefined => pair.split(':').find((x) => x !== id);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const reply = (status: number, body: object, headers: Record<string, string> = {}): ApiResponse => ({ status, body, headers: { 'cache-control': 'no-store', ...headers } });
// The card's key also lives in a first-party cookie, set by the server: Safari wipes what a page script stored after seven
// days without a visit, but not a cookie from a response. The cookie only brings the key back into the page
// (src/client/session.ts); requests still authenticate with the bearer header, so the cookie opens nothing by itself.
// It is deliberately not HttpOnly: the page reads it to restore the card and clears it when signing out, and the page needs the
// key anyway (the link for another device). HttpOnly would only hide it from a script that can ask the server for it all the same.
// ponytail: one cookie for the card in use; the other cards of a device live in its storage only.
const KEY_COOKIE = 'wat_key', KEY_COOKIE_DAYS = 400;
function keyCookie(req: ApiRequest, res: ApiResponse, secure: boolean): ApiResponse {
  const bearer = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.authorization ?? '')?.[1];
  const made = req.path === '/api/entries' && res.status === 201 ? (res.body as { token?: string }).token : undefined;
  const gone = req.path.startsWith('/api/me') && (res.status === 401 || (req.method === 'DELETE' && req.path === '/api/me' && res.status === 200));
  const key = gone ? '' : made ?? (req.path.startsWith('/api/me') && res.status < 400 ? bearer : undefined);
  if (key === undefined) return res;
  const cookie = `${KEY_COOKIE}=${key}; Path=/; Max-Age=${key ? KEY_COOKIE_DAYS * DAY_MS / 1000 : 0}; SameSite=Lax${secure ? '; Secure' : ''}`;
  return { ...res, headers: { ...res.headers, 'set-cookie': cookie } };
}

const error = (status: number, code: ErrorCode, message: string): ApiResponse => reply(status, { error: message, code } satisfies ErrorResponse);

/** A people query from untrusted input, or null when anything in it is off. */
function peopleQuery(body: unknown): PeopleQuery | null {
  const { by, q, country, offset, rows } = isRecord(body) ? body : {};
  if (rows !== undefined && typeof rows !== 'boolean') return null;
  if (by !== undefined && !PEOPLE_FILTERS.some((f) => f === by)) return null;
  if (q !== undefined && (typeof q !== 'string' || q.length > MAX_QUERY)) return null;
  if (country !== undefined && (typeof country !== 'string' || !/^[A-Z]{2}$/.test(country))) return null;
  if (offset !== undefined && (typeof offset !== 'number' || !Number.isInteger(offset) || offset < 0 || offset > MAX_OFFSET)) return null;
  return { by: by as PeopleQuery['by'], q: q as string | undefined, country: country as string | undefined, offset: offset as number | undefined, ...(rows ? { rows: true } : {}) };
}

export interface ApiOptions {
  store: Store;
  send: Mailer;
  /** Origin for the links in emails. Always from configuration, never from a request header. */
  publicUrl: string;
  /** Salt for the address hash behind the rate limit. */
  salt?: string;
  /** New cards per address and hour. Raised only for the end-to-end tests, which create many cards from one address. */
  cardsPerHour?: number;
  /** Confirmation mails per connection and hour. Raised only for the end-to-end tests, whose mail tests all come from one address. */
  mailsPerHour?: number;
}

/** New cards per address and hour. Phone carriers and dorm networks put many people behind one address, so it is generous; the mail limit and the other limits still guard against abuse. */
const CARDS_PER_HOUR = 30;
/** Saves sent again (with the request id of a stored card) per connection and hour. A repeat writes and works out nothing, but it is still a request a script could send without end. */
const SAVE_REPEATS_PER_HOUR = 120;
/** How many twin searches are kept for one generation of the data. */
const MAX_KEPT_STATUSES = 20_000;
/** One new card tells at most this many people about a possible twin. A pair many cards share would otherwise mail them all. */
const CANDIDATE_MAILS = 5;

export function createApi({ store, send, publicUrl, salt = '', cardsPerHour = CARDS_PER_HOUR, mailsPerHour = 5 }: ApiOptions): Api {
  // Derived data, valid for one generation of the snapshot: whatever does not depend on who asks is built once per change of
  // the data, not once per request. `statuses` keeps each person's twin search (the card it was made for, to be sure).
  // `blocks` and `sure` serve the yeses given in advance (see `standing`), `early` is the list of those yeses.
  interface Derived {
    gen: number; list?: StoredEntry[]; stats?: Stats; indexed?: boolean; pool?: PeoplePool; statuses: Map<string, { u: StoredEntry; status: Status }>;
    pulse?: { entries: number; cells: PulseCell[] }; peek?: Map<string, number>; artists?: string[]; blocks?: Verdicts; sure?: Map<string, boolean>; early?: [string, Verdict][];
  }
  let derived: Derived = { gen: -1, statuses: new Map() };
  // The index of cards behind the twin search. It lives on from one generation to the next: only the cards that changed cost work.
  const crowd = new Crowd();
  // Cards whose visit this instance noted, and when: the page looks every few seconds, the database hears of it once a day.
  const visited = new Map<string, number>();

  async function handle(req: ApiRequest): Promise<ApiResponse> {
    // The time the request started. A write to a card or a verdict takes the clock at the write instead: other instances
    // read only what is newer than the newest change they have seen, less two minutes, so a request that waited longer
    // than that and then wrote with this time would never reach them.
    const now = Date.now();
    const db = await store.sync();
    const cutoff = now - RETENTION_DAYS * DAY_MS;
    // Uptime check: sync() above is a database read, so reaching this line proves the store answers. `purge` says when the
    // last purge run finished and how many cards wait for the next one; the uptime workflow rings when it is two days old.
    // `mail` counts the mails that failed since the last one that went out; the workflow rings at three.
    if (req.method === 'GET' && req.path === '/api/health') return reply(200, { ok: true, entries: db.entries.size, rev: db.rev, events: await store.events(), purge: await store.purgeState(cutoff), mail: { failedInARow: await store.mailFailures() } });
    // The daily deletion. The Vercel cron calls it (vercel.json), never a person's request: a run reads every table that
    // hangs on a card, and whoever happened to start it waited for that. Anyone may call it, so it is harmless: over all
    // instances one run per PURGE_EVERY_MS, decided by one statement, and every other call answers at once.
    if (req.method === 'GET' && req.path === '/api/purge') {
      if (!(await store.takePurge(now, PURGE_EVERY_MS))) return reply(200, { ran: false });
      try {
        const removed = await store.purge(cutoff, now + PURGE_BUDGET_MS);
        await store.purgeDone(Date.now());
        return reply(200, { ran: true, removed });
      } catch (e) {
        console.error('Purge failed:', e instanceof Error ? e.message : e);
        return error(500, 'internal', 'The purge failed; the next run tries again.');
      }
    }
    const memo = (): Derived => (derived.gen === db.gen ? derived : (derived = { gen: db.gen, statuses: new Map() }));
    const all = (): StoredEntry[] => (memo().list ??= [...db.entries.values()]);
    const statsOf = (): Stats => (memo().stats ??= buildStats(all()));
    const index = (): Crowd => { const m = memo(); if (!m.indexed) { crowd.update(all()); m.indexed = true; } return crowd; };
    // A yes given in advance was judged beyond doubt when it was given. It counts for as long as the pair still is: a card
    // that was changed afterwards (to someone else, or to a bare mirror) must not keep a yes that was given to the old card,
    // and nobody is asked about it, so the judgement is made again whenever a pair is read. `sureNow` looks at the pair
    // with nothing but the blocks (an answer pins a link to the page, which is no evidence), for both people.
    const blocksOnly = (): Verdicts => memo().blocks ??= new Map([...db.verdicts].filter(([, v]) => v.confirm === 0));
    const sureNow = (pair: string): boolean => {
      const known = memo().sure ??= new Map<string, boolean>();
      let sure = known.get(pair);
      if (sure === undefined) {
        sure = pair.split(':').every((id) => { const p = db.entries.get(id); return p !== undefined && statusFor(p, all(), blocksOnly(), statsOf(), index()).links.some((l) => l.pair === pair && l.sure); });
        known.set(pair, sure);
      }
      return sure;
    };
    const standing = (key: string, v: Verdict): boolean => !v.early || sureNow(key.split('|')[0] ?? '');
    // The verdicts that count for `u`: all of them, less the yeses in advance that no longer stand. The list of those yeses is
    // made once per generation, so a person without one costs nothing.
    const verdictsFor = (u: StoredEntry): Verdicts => {
      const early = (memo().early ??= [...db.verdicts].filter(([, v]) => v.early));
      if (early.length === 0) return db.verdicts;
      const stale = early.filter(([key, v]) => key.split('|')[0]?.split(':').includes(u.id) && !standing(key, v));
      return stale.length === 0 ? db.verdicts : new Map([...db.verdicts].filter(([key]) => !stale.some(([k]) => k === key)));
    };
    // One twin search per person and generation, however often the request asks (the list, the chats and the counts all need it).
    // It is made with the verdicts that count for that person, so a yes in advance that no longer stands is judged again with
    // every new generation of the data, and never kept from an older one.
    const status = (u: StoredEntry): Status => {
      const m = memo(), known = m.statuses.get(u.id);
      if (known?.u === u) return known.status;
      const result = statusFor(u, all(), verdictsFor(u), statsOf(), index());
      if (m.statuses.size >= MAX_KEPT_STATUSES) m.statuses.clear(); // a long quiet spell must not keep everyone who ever looked
      m.statuses.set(u.id, { u, status: result });
      return result;
    };
    // Connected = both cards exist and both said yes and are open to contact (twins), or both said hi (people). A pair
    // both confirmed always stays a connection (statusFor pins it), so this needs no matching: a lookup, cheap enough
    // for a chat that polls. Both kinds share one chat, keyed by the pair id.
    const connected = async (u: StoredEntry, pair: string): Promise<boolean> => {
      const x = other(pair, u.id);
      if (!x || !db.entries.has(x) || pairKey(u.id, x) !== pair) return false;
      if ([u.id, x].every((id) => { const v = db.verdicts.get(`${pair}|${id}`); return v?.confirm === 1 && v.share === 1 && standing(`${pair}|${id}`, v); })) return true;
      const said = await store.hellos(u.id);
      return said.get(`${pair}|${u.id}`) === 1 && said.get(`${pair}|${x}`) === 1;
    };
    const ip = hash(`${salt}|${network(req.ip)}`).slice(0, 24);
    // A mail that fails is counted for the uptime check (see /api/health). The log line carries the mailer's error only,
    // which names no address, code or card.
    const trySend = async (mail: Parameters<Mailer>[0]): Promise<boolean> => {
      let ok = true;
      try { await send(mail); } catch (e) { ok = false; console.error(e instanceof Error ? e.message : e); }
      // The count is for the owner only: a database that fails here must not fail a request whose mail already went out.
      await store.mailSent(ok).catch((e: unknown) => console.error(e instanceof Error ? e.message : e));
      return ok;
    };

    // The hash of a mailbox, for limits that count what one receiver gets. Salted like the connection hash and never stored in the clear.
    const receiver = (address: string): string => hash(`${salt}|to|${mailbox(address)}`).slice(0, 24);
    // New or changed address: send a confirmation link. Without a click on it no further mail ever goes out.
    async function syncMail(u: StoredEntry, again = false): Promise<MailState> {
      const row = await store.mail(u.id);
      if (!u.email) { if (row) await store.delMail(u.id); return null; }
      if (row?.email === u.email && row.ok) return 'ok';
      // A link is already on its way to this address: saving the card again changes nothing for the person and costs the
      // receiver a mail. Only "Send the mail again" (`again`) goes past this, and the caps below still count it.
      if (!again && row?.email === u.email && row.asked > 0 && now - row.asked < HOUR_MS) return 'asked';
      // The same address keeps its code (the first mail stays valid); a confirmation that arrived meanwhile stays too.
      const m = await store.askMail(u.id, u.email, randomBytes(24).toString('base64url'));
      if (!m) return null; // the card was deleted meanwhile
      if (m.ok) return 'ok';
      // The receiver's cap comes first: a mail that is refused there must not use up the sender's five an hour.
      if (!(await store.allow(`mr:${receiver(u.email)}`, CONFIRM_MAILS_PER_ADDRESS_DAY, DAY_MS, now)) || !(await store.allow(`m:${ip}`, mailsPerHour, HOUR_MS, now))) return 'limit';
      if (!(await trySend(mailText(u.lang, 'confirm', publicUrl, m.code, m.email)))) return 'failed';
      await store.markAsked(m.id, m.code, now); // only a mail that went out keeps the next ask waiting
      return 'asked';
    }
    // Every event at most once, and only if the person can also see the connection on their own page.
    // A message is reported once per window: its mark carries the window and replaces the chat's older mark.
    async function tell(id: string | undefined, pair: string, kind: Exclude<MailKind, 'confirm'>): Promise<boolean> {
      const u = id ? db.entries.get(id) : undefined;
      let row = u && (await store.mail(u.id));
      const mark = kind === 'message' ? `${pair}:message:${Math.floor(now / CHAT_MAIL_MS)}` : `${pair}:${kind}`;
      if (!u || !row?.ok || row.told.split(' ').includes(mark)) return false;
      // A hello is seen in the people list, which only people who are listed themselves see.
      if (kind === 'hello' && u.visible !== true) return false;
      // A possible twin is not a connection: one such mail per person and day, so that cards made on purpose to fit
      // someone cannot fill an inbox. The pair's own mark still keeps each pair to one mail.
      const day = `maybe:${Math.floor(now / DAY_MS)}`;
      let maybe = false;
      if (kind !== 'hello' && kind !== 'mutual') {
        const st = status(u), link = st.links.find((x) => x.pair === pair);
        // A twin pair needs its link, except that a possible twin on the page is worth the same first mail; a message
        // may also come from someone who said hi back.
        maybe = !link && kind === 'match';
        if (link ? (kind === 'open' || kind === 'message') && !link.connected : maybe ? !st.candidates.some((c) => c.pair === pair) || row.told.split(' ').includes(day) : kind !== 'message' || !(await connected(u, pair))) return false;
      }
      // The receiver's own limits: the per-pair mark above cannot stop a stranger who says hi from many cards.
      // The narrow cap comes first: a hello that is refused must not use a slot of the cap for all mails, or a flood of hellos
      // would silence the mails that complete a twin ("yes", "mutual", "message").
      if (kind === 'hello' && !(await store.allow(`mh:${receiver(row.email)}`, HELLO_MAILS_PER_ADDRESS_DAY, DAY_MS, now))) return false;
      if (!(await store.allow(`mt:${receiver(row.email)}`, MAILS_PER_ADDRESS_DAY, DAY_MS, now))) return false;
      // The slots are spent before the mark below, so a request that then loses the mark to another one has used a slot
      // without a mail. That only happens when two requests tell the same person at once, and it errs towards fewer mails:
      // taking the slot after the mark would leave a marked event unmailed whenever the cap refused it.
      // The mark goes first, and the mail only if this request set it: of two requests telling the same event at once only
      // one sends. The mark is written only onto the row as it was read (see markTold), so an address that was unsubscribed,
      // deleted or changed while this ran stays so. Another event marked meanwhile: read again and add to that.
      for (let tries = 0; ; tries++) {
        const kept = (kind === 'message' ? row.told.split(' ').filter((x) => !x.startsWith(`${pair}:message:`)) : row.told.split(' ')).filter((x) => !maybe || !x.startsWith('maybe:'));
        if (await store.markTold(row.id, row.email, row.told, [...kept, mark, ...(maybe ? [day] : [])].join(' ').trim())) break;
        row = await store.mail(u.id);
        if (tries >= 4 || !row?.ok || row.told.split(' ').includes(mark) || (maybe && row.told.split(' ').includes(day))) return false;
      }
      // A mail that fails to send keeps its mark, as it keeps its slot of the receiver's cap: the event counts as told,
      // and the next request about it does not try again.
      return trySend(mailText(u.lang, kind, publicUrl, row.code, row.email));
    }
    // Does a card that describes `u` as `r` say, deserve a mail to `u`? A strong match does. A possible twin does only when
    // both connection cards name the same two artists (what plausible() also accepts is looser) and the pair is rare
    // enough: a pair many people share fits too many. tell() still wants it on the person's own page.
    const worthAMail = (r: ReturnType<typeof score>, n: number): boolean =>
      strong(r, n) || (r.cardAgree && plausible(r, n) && r.bits >= Math.max(12, threshold(n) - CANDIDATE_SLACK));
    // One person's yes or no about a pair. After a yes the other person hears about it, once. Null when a card of the pair
    // was deleted meanwhile: nothing was written, and the caller answers as for a pair that is gone.
    async function decide(u: StoredEntry, pair: string, confirm: boolean, share: boolean): Promise<Status | null> {
      if (!(await store.setVerdict(pair, u.id, confirm ? 1 : 0, share && confirm ? 1 : 0, Date.now()))) return null;
      // Without both yeses there is no chat, and what was written goes with it.
      if (!(confirm && share)) await store.dropMessages(pair);
      // The other person's yes may have just been written on another instance: read what changed since this request began,
      // so that of two yeses given at the same moment at least the later one sees the earlier and says "you found each
      // other" (tell() checks the pair on this same snapshot).
      await store.sync();
      const st = status(u);
      if (confirm) await tell(other(pair, u.id), pair, st.links.find((l) => l.pair === pair)?.connected ? 'open' : 'yes');
      return st;
    }
    // Pairs the twin search shows to u, offers to u, or that one of the two ruled out: never in the people list.
    function twinPairs(u: StoredEntry): Set<string> {
      const st = status(u), pairs = new Set([...st.links.map((l) => l.pair), ...st.candidates.map((c) => c.pair)]);
      for (const [key, v] of db.verdicts) {
        const pair = key.split('|')[0] ?? '';
        if (v.confirm === 0 && pair.split(':').includes(u.id)) pairs.add(pair);
      }
      return pairs;
    }
    // Thumbnails are read only for the people on the page: the list decides who may be seen, the photos follow it.
    async function people(u: StoredEntry, query: PeopleQuery): Promise<PeopleResponse> {
      const r = peopleFor(u, all(), await store.hellos(u.id), twinPairs(u), query);
      const shown = [...r.people, ...(r.teaser ?? []), ...(r.groups ?? []).flatMap((g) => g.people)];
      const thumbs = await store.thumbs([...new Set(shown.map((p) => other(p.pair, u.id) ?? ''))]);
      const dress = (p: Person): Person => ({ ...p, photo: thumbs.get(other(p.pair, u.id) ?? '') ?? null });
      return { ...r, people: r.people.map(dress), ...(r.teaser ? { teaser: r.teaser.map(dress) } : {}), ...(r.groups ? { groups: r.groups.map((g) => ({ ...g, people: g.people.map(dress) })) } : {}) };
    }
    // Every open chat of one person: twins who are connected and people who said hi back, newest message first.
    async function chats(u: StoredEntry): Promise<ChatSummary[]> {
      const [unread, last, said] = await Promise.all([store.unread(u.id), store.lastMessages(u.id), store.hellos(u.id)]);
      const twins = status(u).links.filter((l) => l.connected);
      const known = new Set(twins.map((l) => l.pair));
      const persons: { pair: string; x: StoredEntry }[] = [];
      for (const [key, state] of said) {
        const [pair = '', id = ''] = key.split('|'), x = db.entries.get(id);
        if (state !== 1 || id === u.id || !x || known.has(pair) || pairKey(u.id, id) !== pair || said.get(`${pair}|${u.id}`) !== 1) continue;
        known.add(pair);
        persons.push({ pair, x });
      }
      const thumbs = await store.thumbs(persons.map((c) => c.x.id));
      const lastOf = (pair: string): ChatSummary['last'] => { const m = last.get(pair); return m ? { body: m.body, mine: m.sender === u.id, at: m.at } : null; };
      const all: ChatSummary[] = [
        ...twins.map((l): ChatSummary => ({ pair: l.pair, kind: 'twin', alias: l.alias, photo: null, unread: unread[l.pair] ?? 0, shared: [], last: lastOf(l.pair) })),
        ...persons.map(({ pair, x }): ChatSummary => ({ pair, kind: 'person', alias: x.alias, photo: thumbs.get(x.id) ?? null, unread: unread[pair] ?? 0, shared: u.self.artists.filter((a) => musicOf(x).artists.some((b) => same(a, b))).slice(0, 3), last: lastOf(pair) })),
      ];
      return all.sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0));
    }
    // After a card is saved: the people whose twin this card may be hear about it, once per pair. The links are those
    // of the new card; the possible twins take one pass over the cards, scoring the new card against each of them.
    // A yes in advance: for each pair around `u` that leaves no doubt (`Link.sure`, for both people: see `sureNow`), each of the
    // two people who asked for it (`Entry.advance`) and has said nothing about the pair says yes now, open to be contacted,
    // and the mark that it came from the choice is stored with it. That is all it does: the chat opens only when the other
    // person has said yes too, in advance or by hand, and any answer already given (yes, no, a taken-back yes) stands.
    // Returns who said yes to which pair.
    // Never for a person whose card is or was listed: their own facts and taste were readable then, and a card copied from
    // them must not open a chat by itself, however well it mirrors. A copy saved while they were listed stays when they are
    // not any more, so the rule stays too. They still hear of the pair and say yes by hand.
    async function sayYesInAdvance(u: StoredEntry): Promise<{ pair: string; person: string }[]> {
      const said: { pair: string; person: string }[] = [];
      const asked = (e: StoredEntry | undefined): boolean => e?.advance === true && e.visible !== true && e.listedOnce !== true;
      for (const l of statusFor(u, all(), blocksOnly(), statsOf(), index()).links) {
        if (!l.sure || !sureNow(l.pair)) continue;
        for (const id of [u.id, other(l.pair, u.id) ?? '']) {
          if (!asked(db.entries.get(id)) || db.verdicts.has(`${l.pair}|${id}`)) continue;
          if (await store.setVerdict(l.pair, id, 1, 1, Date.now(), true)) said.push({ pair: l.pair, person: id });
        }
      }
      return said;
    }
    // Whose yes in advance stands on this pair: the mail to that person must not ask them to decide what they already said.
    const saidInAdvance = (person: string, pair: string): boolean => {
      const v = db.verdicts.get(`${pair}|${person}`);
      return v?.confirm === 1 && v.early === true && standing(`${pair}|${person}`, v);
    };
    const tellLinks = async (u: StoredEntry): Promise<void> => {
      const early = new Set((await sayYesInAdvance(u)).map((s) => s.pair));
      // What the person who was away hears depends on what they said: a pair that opened with this card is "you found each
      // other", a pair that waits for the other's yes after theirs was given in advance is "your yes is waiting", and only
      // someone who has said nothing is told "someone fits your card".
      const told = new Set<string>();
      for (const l of status(u).links) {
        const x = other(l.pair, u.id) ?? '', kind = early.has(l.pair) && l.connected ? 'open' : saidInAdvance(x, l.pair) ? 'early' : 'match';
        if (kind !== 'match') told.add(l.pair);
        await tell(x, l.pair, kind);
      }
      const st = statsOf(), q = prepare(u, st);
      const fits: { x: StoredEntry; bits: number }[] = [];
      // Only the cards the index says could reach the bar are scored; the others cannot be worth a mail.
      for (const x of index().reaching(q, st)) {
        if (x.id === u.id || !x.email || told.has(pairKey(u.id, x.id))) continue; // told above, in the words that fit
        const r = score(q, x);
        if (worthAMail(r, st.n)) fits.push({ x, bits: r.bits });
      }
      fits.sort((a, b) => b.bits - a.bits || (a.x.id < b.x.id ? -1 : 1));
      let sent = 0;
      for (const { x } of fits) { if (sent >= CANDIDATE_MAILS) break; if (await tell(x.id, pairKey(u.id, x.id), 'match')) sent++; }
    };

    const route = `${req.method} ${req.path}`;
    // Where the connection comes from, to suggest one's own country on the card. Personal, so never cached.
    if (route === 'GET /api/where') return reply(200, { country: req.country && /^[A-Z]{2}$/.test(req.country) ? req.country : null });
    if (route === 'POST /api/entries') {
      const card = normalizeEntry(req.body), entry = card.visible ? { ...card, listedOnce: true } : card;
      // The browser names each draft with 32 random bytes and sends them again with every try of that draft. The same save
      // sent twice (a double tap, a retry after an answer that never came) then stores one card and answers with its key,
      // instead of a second card that would leave both twins without an unambiguous match.
      const request = isRecord(req.body) ? req.body.request : undefined;
      if (request !== undefined && (typeof request !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(request))) return error(400, 'invalid', 'request: 32 random bytes in base64url expected');
      let id: string = randomUUID(), token = randomBytes(32).toString('base64url'), taken = false, repeat = false;
      const rid = request === undefined ? undefined : hash(`save|${request}`);
      const gone = (): ApiResponse => error(410, 'unauthorized', 'The card this save stored has been deleted.');
      if (request !== undefined && rid !== undefined) {
        const digest = hash(`card|${JSON.stringify(entry)}`);
        const held = await store.claimSave(rid, { id, sealed: seal(token, request), digest }, now);
        taken = held === null;
        if (held && !held.sealed) return gone();
        if (held && held.digest !== digest) return error(409, 'conflict', 'This request id was sent with another card.');
        if (held) {
          id = held.id;
          token = unseal(held.sealed, request);
          // Only a card that is stored already is a repeat; one whose save broke before storing it is still new.
          repeat = db.entries.has(id) || (await store.idByToken(hash(token))) !== null;
        }
      }
      let written = false;
      if (repeat) {
        // A repeat writes nothing and works nothing out again, so it does not count as a new card; it has a cap of its own.
        if (!(await store.allow(`cr:${ip}`, SAVE_REPEATS_PER_HOUR, HOUR_MS, now))) return error(429, 'rate_limited', 'Too many requests from this connection. Try again in an hour.');
        // Stored, but not in this instance's cards: the save it repeats broke before the revision moved, or another instance
        // stored it a moment ago. `insert` writes nothing then, and moves the revision so that every instance loads the card.
        if (!db.entries.has(id) && !(await store.insert(id, hash(token), entry, Date.now(), rid)) && (await store.idByToken(hash(token))) === null) return gone();
      } else {
        // A card that is not stored yet always asks the limit, also when it repeats a save the limit refused: a request id
        // is no way past it. A refused save leaves no row behind.
        if (!(await store.allow(`c:${ip}`, cardsPerHour, HOUR_MS, now))) {
          if (taken && rid !== undefined) await store.releaseSave(rid, id);
          return error(429, 'rate_limited', 'Too many new cards from this connection. Try again in an hour.');
        }
        written = await store.insert(id, hash(token), entry, Date.now(), rid);
        // Not written: the same save sent at the same moment stored it (then this is a repeat), or the card was deleted meanwhile.
        if (!written && (await store.idByToken(hash(token))) === null) return gone();
      }
      if (!written) {
        // Only the request that stored the card mails and tells others: a double tap sends one confirmation. The answer says
        // what that request achieved, as "my search" does ('failed': an address that no mail went out to).
        const row = await store.mail(id), email = db.entries.get(id)?.email ?? entry.email;
        return reply(201, { token, mail: row?.ok ? 'ok' : row?.asked ? 'asked' : email ? 'failed' : null } satisfies CreateEntryResponse);
      }
      // From here on the card is stored, and its key is the only way to it: nothing that fails afterwards may keep it from
      // the person. A mail that could not be prepared is reported as not sent ('failed', the form then stays to try again).
      const u: StoredEntry = db.entries.get(id) ?? { ...entry, id };
      let mail: MailState = u.email ? 'failed' : null;
      try { mail = await syncMail(u); } catch (e) { console.error('Saving: the confirmation mail failed:', e instanceof Error ? e.message : e); }
      try { await tellLinks(u); } catch (e) { console.error('Saving: telling others failed:', e instanceof Error ? e.message : e); }
      return reply(201, { token, mail } satisfies CreateEntryResponse);
    }
    // "Is a card already describing you?": one number about three coarse facts, answered without storing anything.
    if (route === 'POST /api/peek') {
      const b = isRecord(req.body) ? req.body : {};
      const { country, age, sign } = b;
      if (typeof country !== 'string' || !/^[A-Z]{2}$/.test(country) || typeof age !== 'number' || !Number.isInteger(age) || age < 18 || age > 110 || !SIGNS.some((x) => x === sign)) {
        return error(400, 'invalid', 'country (two letters), age (18 to 110) and sign expected');
      }
      // Per network, not per address (see `network`). The limit slows one client down; it cannot stop a crowd of them, which is why the floor below exists.
      if (!(await store.allow(`peek:${hash(`${salt}|${network(req.ip)}`).slice(0, 24)}`, PEEK_PER_HOUR, HOUR_MS, now))) return error(429, 'rate_limited', 'Too many questions from this connection. Try again in an hour.');
      // Cards counted per country, sign and age once per generation of the snapshot; a question then adds three numbers.
      const counts = (memo().peek ??= peekCounts(all()));
      // A birthday moves the age by one, and so does the way Wrapped rounds it: a year either way counts.
      const n = [age - 1, age, age + 1].reduce((sum, a) => sum + (counts.get(`${country}|${sign as string}|${a}`) ?? 0), 0);
      // Below ten the answer is the same whether it is none or nine, as the public totals say an age or a star sign only for a crowd
      // of ten (`MIN_CROWD`): a person who chooses the country, age and sign asks for a smaller crowd than any total names, and
      // asking around a card (the ages 28 to 33) must not show that one exists.
      return reply(200, { count: n < MIN_CROWD ? null : n } satisfies PeekResponse);
    }
    if (route === 'GET /api/pulse') return reply(200, { ...(memo().pulse ??= pulseOf(db)), stand: standOf(db.entries.values(), db.created, db.verdicts, now), mail: send.ready }, PULSE_CACHE);
    // The names the form suggests while someone types: the same for everyone, so the CDN may answer it. The page filters
    // it itself, which also means that what a person types never reaches the server.
    if (route === 'GET /api/artists') {
      if (!(await store.allow(`ar:${ip}`, ARTISTS_PER_HOUR, HOUR_MS, now))) return error(429, 'rate_limited', 'Too many requests. Try again in an hour.');
      return reply(200, { artists: memo().artists ??= artistNames(db.entries.values()) }, PULSE_CACHE);
    }
    // Cookieless funnel: the page names a step, the server adds one to a public counter. Nothing about the caller is kept.
    if (route === 'POST /api/count') {
      const event = isRecord(req.body) ? req.body.event : undefined;
      if (typeof event !== 'string' || !(EVENTS as readonly string[]).includes(event)) return error(400, 'invalid', `event (${EVENTS.join(', ')}) expected`);
      if (!(await store.allow(`ev:${ip}`, 600, HOUR_MS, now))) return error(429, 'rate_limited', 'Too many events. Try again in an hour.');
      await store.bump(event);
      return reply(200, { ok: true });
    }
    // Confirming and unsubscribing use POST, so mail scanners that open links ahead of time trigger nothing.
    if (route === 'POST /api/mail') {
      const b = isRecord(req.body) ? req.body : {};
      const row = typeof b.code === 'string' && b.code.length < 80 ? await store.mailByCode(b.code) : null;
      if (!row) return error(404, 'mail_link_invalid', 'This link is no longer valid.');
      if (b.action === 'stop') {
        // By the code of the link: a newer address set meanwhile has another code, and stays with the card.
        const stopped = await store.stopMail(row.code);
        const u = db.entries.get(row.id);
        if (u && stopped) { const { id, ...own } = u; await store.update(id, { ...own, email: null }, Date.now()); }
        return reply(200, { state: 'stopped' });
      }
      // Only the row that has this code, and never brought back: unsubscribed or deleted meanwhile, the link is gone.
      if (!(await store.confirmMail(row.code))) return error(404, 'mail_link_invalid', 'This link is no longer valid.');
      // Two people rarely search at the same time: a match found before the address was confirmed is reported now.
      const u = db.entries.get(row.id);
      // Already connected pairs are past "someone fits your card": that mail would only confuse.
      if (u) {
        for (const l of status(u).links) if (!l.connected) await tell(u.id, l.pair, 'match');
        // A possible twin the same way, if its card agrees on the connection card.
        const st = statsOf();
        for (const c of status(u).candidates) {
          const x = db.entries.get(other(c.pair, u.id) ?? '');
          if (x && worthAMail(score(prepare(x, st), u), st.n)) await tell(u.id, c.pair, 'match');
        }
      }
      return reply(200, { state: 'ok' });
    }
    if (!req.path.startsWith('/api/me')) return error(404, 'not_found', 'Unknown path');

    const bearer = /^Bearer ([A-Za-z0-9_-]{30,80})$/.exec(req.authorization ?? '')?.[1];
    const userId = bearer ? await store.idByToken(hash(bearer)) : null;
    const u = userId ? db.entries.get(userId) : undefined;
    // Read together with the card and before any await: what is sent below is at least as new as this number says, never older.
    const rev = db.rev;
    // The key is right but this instance does not hold the card yet: that is our lag, not a deleted card. A 401 would
    // make the page throw the key away, so say "try again" instead.
    if (userId && !u) return error(503, 'unavailable', 'Your card is not loaded yet. Try again in a moment.');
    if (!u) return error(401, 'unauthorized', 'This key is invalid or the card has been deleted.');

    // A visit keeps the card: retention counts from the last one. Noted at most once a day, so looking again writes nothing.
    if (route === 'GET /api/me' && now - (visited.get(u.id) ?? 0) > DAY_MS) {
      if (visited.size > 5000) visited.clear();
      visited.set(u.id, now);
      // Noting a visit must not fail the look at the card; the next look tries again.
      try { await store.touch(u.id, now); } catch (e) { visited.delete(u.id); console.error('Noting a visit failed:', e instanceof Error ? e.message : e); }
    }
    if (route === 'GET /api/me') {
      const { id, ...own } = u, row = await store.mail(id);
      // Everything that waits for the database comes first, so that the counts and the twin search below are worked out in
      // one go from one generation of the cards: a card saved while this waited would otherwise give counts from two.
      const said = await store.hellos(id), unread = await store.unread(id), chatList = await chats(u);
      // The page's look at its card: only the counts of the people list, not the list (that has a route of its own).
      const m = memo(), counts = peopleCounts(u, db.entries, (m.pool ??= peoplePool(all())), said, twinPairs(u), () => index().sharing(u));
      const rest = { mail: row?.ok ? 'ok' : row?.asked ? 'asked' : null, people: counts, unread, chats: chatList } as const;
      // The page says which revision of the cards its copy of `entry` and `status` is from. Both depend on the cards and the
      // verdicts alone, which every change of them moves to a new revision, so the same one means the same answer: the
      // rest (mail, chats, counts) is always sent, as the hellos, mail and messages behind it do not move the revision. The
      // counts and the chats still need the twin search of this person, which is kept per generation: the first look of a
      // person at a generation on this instance runs it, even when the answer is "unchanged". A revision of -1 is unknown.
      const had = /^\d{1,15}$/.test(req.query?.rev ?? '') ? Number(req.query?.rev) : -1;
      if (rev >= 0 && had === rev) return reply(200, { unchanged: true, rev, ...rest });
      return reply(200, { rev, entry: own, status: status(u), ...rest });
    }
    // What is new since the person's last visit (a time only this device knows), from totals only. The country part is a
    // day-old yes or no (see `newsSince`): asking again, or asking about another time, tells nothing about single cards.
    if (route === 'POST /api/me/news') {
      const since = isRecord(req.body) ? req.body.since : undefined;
      if (typeof since !== 'number' || !Number.isInteger(since) || since < 0) return error(400, 'invalid', 'since (milliseconds) expected');
      if (!(await store.allow(`news:${u.id}`, NEWS_PER_HOUR, HOUR_MS, now))) return error(429, 'rate_limited', 'Too many requests. Try again in an hour.');
      return reply(200, newsSince(db.entries.values(), db.created, u, Math.max(now - RETENTION_DAYS * DAY_MS, Math.min(since, now)), now));
    }
    if (route === 'PUT /api/me') {
      // Whether the card is listed and its bio have switches of their own (/visible, /bio). The form only carries what it
      // loaded earlier, so an edit tab that stayed open would list again someone who switched it off in the meantime.
      // The bio it sends back is not judged either: one stored before a stricter filter would otherwise block every edit.
      const entry = { ...normalizeEntry(isRecord(req.body) ? { ...req.body, bio: null } : req.body), visible: u.visible, bio: u.bio, advance: u.advance, listedOnce: u.listedOnce };
      if (!(await store.allow(`put:${u.id}`, SAVES_PER_HOUR, HOUR_MS, now))) return error(429, 'rate_limited', 'Too many changes. Try again in an hour.');
      // Being open to contact no longer needs a contact detail (the chat is enough); an empty one is simply never shown.
      await store.update(u.id, entry, Date.now());
      const fresh: StoredEntry = { ...entry, id: u.id }, mail = await syncMail(fresh);
      await tellLinks(fresh);
      return reply(200, { ok: true, mail });
    }
    if (route === 'DELETE /api/me') {
      await store.remove(u.id);
      return reply(200, { ok: true });
    }
    // "Tell me when my twin shows up": adds, changes or removes only the notification address. The card stays as it is.
    if (route === 'PUT /api/me/email') {
      if (!send.ready) return error(409, 'unavailable', 'Email notifications are not available right now.');
      const { id, ...own } = u;
      const fresh = { ...own, email: normalizeEmail(isRecord(req.body) ? req.body.email : undefined) };
      await store.update(id, fresh, Date.now());
      return reply(200, { mail: await syncMail({ ...fresh, id }, isRecord(req.body) && req.body.again === true) } satisfies EmailResponse);
    }
    if (route === 'POST /api/me/verdict') {
      const b = isRecord(req.body) ? req.body : {};
      const { pair, confirm, share } = b;
      if (typeof pair !== 'string' || typeof confirm !== 'boolean' || typeof share !== 'boolean') return error(400, 'invalid', 'pair, confirm and share expected');
      // Only decide about pairs that are currently shown to this person.
      const st = status(u).links.some((l) => l.pair === pair) ? await decide(u, pair, confirm, share) : null;
      if (!st) return error(404, 'link_gone', 'This connection is not visible (any more).');
      return reply(200, { status: st });
    }
    // The chat of a connected pair: reads it (and marks the twin's messages as read), and sends `body` if given.
    if (route === 'POST /api/me/chat') {
      const b = isRecord(req.body) ? req.body : {};
      const { pair, body } = b;
      if (typeof pair !== 'string' || (body !== undefined && typeof body !== 'string')) return error(400, 'invalid', 'pair (and body) expected');
      // Not (or no longer) connected, for whatever reason: the same answer, which reveals nothing about the pair.
      if (!(await connected(u, pair))) return reply(200, { messages: [], open: false } satisfies MessagesResponse);
      if (typeof body === 'string') {
        const text = checkMessage(body);
        if (text === null) return error(400, 'invalid', 'Messages are plain text up to 500 characters, without links, handles or numbers.');
        if (!(await store.allow(`chat:${u.id}`, CHAT_PER_HOUR, HOUR_MS, now))) return error(429, 'rate_limited', 'Too many messages. Try again in an hour.');
        await store.addMessage({ id: randomUUID(), pair, sender: u.id, body: text, at: now, seen: null });
        await tell(other(pair, u.id), pair, 'message');
      }
      await store.markSeen(pair, u.id, now);
      const messages = (await store.messages(pair)).map((m) => ({ id: m.id, mine: m.sender === u.id, body: m.body, at: m.at, seen: m.seen != null }));
      return reply(200, { messages, open: true } satisfies MessagesResponse);
    }
    // Ends a connection for good: no chat, never shown again. With `report` a copy of the chat is kept for review. Works for
    // twins and for people who said hi to each other: the chat is the same.
    if (route === 'POST /api/me/block') {
      const b = isRecord(req.body) ? req.body : {};
      const { pair, report } = b;
      if (typeof pair !== 'string' || typeof report !== 'boolean') return error(400, 'invalid', 'pair and report expected');
      const gone = (): ApiResponse => error(404, 'link_gone', 'This connection is not visible (any more).');
      const twin = status(u).links.some((l) => l.pair === pair);
      const chatOpen = await connected(u, pair);
      if (!twin && !chatOpen) return gone();
      // A report needs something to review: a chat with messages. Otherwise it is a block like any other.
      const written = report && chatOpen ? await store.messages(pair) : [];
      if (written.length && (await store.allow(`report:${u.id}`, 5, DAY_MS, now))) {
        await store.report(pair, u.id, JSON.stringify(written), now);
        // The operator hears that there is something to review; what was written stays in the database, never in a mail.
        await trySend({ to: OPERATOR.email, subject: 'Wrapped Audio Twin: a chat was reported', text: `A chat was reported on ${new Date(now).toISOString()}.\nPair: ${pair}\nThe copy is in the reports table and is deleted after ${RETENTION_DAYS} days.` });
      }
      if (twin) { const st = await decide(u, pair, false, false); return st ? reply(200, { status: st }) : gone(); }
      if (!(await store.setHello(pair, u.id, 0, now))) return gone();
      await store.dropMessages(pair);
      return reply(200, { status: status(u) });
    }
    // A possible match that is not shown yet: "that's me" needs what only that person can name (the hidden second artist of
    // the connection card, or for a card whose connection card is not theirs the song gifted from their own top tracks),
    // "not me" hides it for good. Nothing about the other person is revealed by either answer. Both questions count the
    // same tries, so the limits below hold whichever is asked.
    if (route === 'POST /api/me/candidate') {
      const b = isRecord(req.body) ? req.body : {};
      const { pair, answer, notMe } = b;
      // An answer is one name of up to 120 characters, or for the question about both artists two on two lines.
      if (typeof pair !== 'string' || (notMe !== true && (typeof answer !== 'string' || answer.length > 241))) return error(400, 'invalid', 'pair and answer (or notMe) expected');
      const gone = (): ApiResponse => error(404, 'link_gone', 'This card is not offered (any more).');
      const offer = status(u).candidates.find((c) => c.pair === pair);
      if (!offer) return gone();
      if (notMe === true) { const st = await decide(u, pair, false, false); return st ? reply(200, { correct: false, status: st } satisfies CandidateResponse) : gone(); }
      // The limit comes before the comparison, so the artist cannot be found by trying names.
      if (!(await store.allowCandidateAnswer(u.id, ANSWER_TRIES, HOUR_MS, now))) return error(429, 'rate_limited', 'Too many tries. Try again later.');
      const x = db.entries.get(other(pair, u.id) ?? '');
      if (x && !(await store.allow(`cand:${x.id}`, ANSWER_TRIES_PER_CARD_DAY, DAY_MS, now))) return error(429, 'rate_limited', 'Too many tries. Try again later.');
      if (!x || !answers(x, offer, String(answer))) return reply(200, { correct: false, status: status(u) } satisfies CandidateResponse);
      const st = await decide(u, pair, true, false);
      return st ? reply(200, { correct: true, status: st } satisfies CandidateResponse) : gone();
    }
    // People like you: the list, filtered or searched. Someone who is not listed gets only a count.
    if (route === 'POST /api/me/people') {
      const query = peopleQuery(req.body);
      if (!query) return error(400, 'invalid', 'by, q (at most 80 characters), country and offset expected');
      if (!(await store.allow(`ppl:${u.id}`, PEOPLE_PER_HOUR, HOUR_MS, now))) return error(429, 'rate_limited', 'Too many requests. Try again in an hour.');
      return reply(200, await people(u, query));
    }
    // One person's profile, under the rules of the list. Without a pair: one's own, exactly as others see it.
    if (route === 'POST /api/me/profile') {
      const pair = isRecord(req.body) ? req.body.pair : undefined;
      if (pair !== undefined && (typeof pair !== 'string' || pair.length > 200)) return error(400, 'invalid', 'pair expected');
      if (!(await store.allow(`ppl:${u.id}`, PEOPLE_PER_HOUR, HOUR_MS, now))) return error(429, 'rate_limited', 'Too many requests. Try again in an hour.');
      const x = pair === undefined ? u : db.entries.get(other(pair, u.id) ?? '');
      // The viewer's own twin search can claim the pair: then it belongs there, not here. The other side's search is not
      // asked: whether it shows the viewer's card depends on the hidden second artist on both cards, so a profile that went
      // away there would tell a stranger that the artist their card guessed was right.
      const profile = x && (pair === undefined || pairKey(u.id, x.id) === pair) ? profileFor(u, x, await store.hellos(u.id), twinPairs(u), x.id !== u.id && couldDescribe(x, u, statsOf())) : null;
      if (!profile || !x) return error(404, 'link_gone', 'This person is not listed (any more).');
      const photo = await store.photo(x.id);
      return reply(200, { ...profile, photo: photo && !photo.hidden ? photo.full : null, ...(x.id === u.id ? { photoHidden: photo?.hidden === true } : {}) });
    }
    // The profile photo: cropped and re-encoded in the browser, checked here, stored apart from the card.
    if (route === 'PUT /api/me/photo') {
      const b = isRecord(req.body) ? req.body : {};
      const thumb = photoData(b.thumb, THUMB_MAX), full = photoData(b.full, FULL_MAX);
      if (!thumb || !full) return error(400, 'invalid', `thumb (WebP or JPEG, at most ${THUMB_MAX} characters) and full (at most ${FULL_MAX}) expected`);
      if (!(await store.allow(`photo:${u.id}`, PHOTOS_PER_HOUR, HOUR_MS, now))) return error(429, 'rate_limited', 'Too many photos. Try again in an hour.');
      await store.setPhoto(u.id, thumb, full, now);
      return reply(200, { ok: true });
    }
    if (route === 'DELETE /api/me/photo') {
      await store.delPhoto(u.id);
      return reply(200, { ok: true });
    }
    // "Show me to people like me": on lists the card and shows the list, off takes it out of every list at once.
    if (route === 'PUT /api/me/visible') {
      const on = isRecord(req.body) ? req.body.on : undefined;
      if (typeof on !== 'boolean') return error(400, 'invalid', 'on expected');
      const { id, ...own } = u;
      await store.update(id, { ...own, visible: on, ...(on ? { listedOnce: true } : {}) }, Date.now());
      return reply(200, { visible: on } satisfies VisibleResponse);
    }
    // "Say yes for me": on or off. Turning it on also covers the pairs that wait right now; turning it off takes back nothing.
    if (route === 'PUT /api/me/advance') {
      const on = isRecord(req.body) ? req.body.on : undefined;
      if (typeof on !== 'boolean') return error(400, 'invalid', 'on expected');
      const { id, ...own } = u;
      await store.update(id, { ...own, advance: on }, Date.now());
      if (on) {
        const said = await sayYesInAdvance({ ...own, advance: on, id });
        for (const pair of new Set(said.map((s) => s.pair))) {
          // As after a yes by hand: the other person hears it, once. If the other's yes was given by this switch too (a pair
          // that became clear without a card being saved), they hear it in the words that fit their yes.
          const x = other(pair, id) ?? '', open = status(u).links.find((l) => l.pair === pair)?.connected === true;
          await tell(x, pair, open ? 'open' : said.some((s) => s.pair === pair && s.person === id) ? 'yes' : 'early');
        }
      }
      return reply(200, { advance: on } satisfies AdvanceResponse);
    }
    // The short text on one's profile, changed on its own: the rest of the card stays as it is.
    if (route === 'PUT /api/me/bio') {
      const text = isRecord(req.body) ? req.body.bio : undefined;
      if (text !== null && typeof text !== 'string') return error(400, 'invalid', 'bio expected (text or null)');
      const { id, ...own } = u;
      await store.update(id, { ...own, bio: plain(text, 160, 'Bio') }, Date.now());
      return reply(200, { ok: true });
    }
    // Say hi to someone in the list, or hide them for good (both ways). Two hellos open a private chat.
    if (route === 'POST /api/me/hello') {
      const b = isRecord(req.body) ? req.body : {};
      const { pair, report } = b;
      // A report hides like "hide" and keeps a note for review.
      const hide = b.hide === true || report !== undefined;
      if (typeof pair !== 'string' || pair.length > 200 || (b.hide !== undefined && b.hide !== true) || (report !== undefined && report !== 'photo' && report !== 'profile')) return error(400, 'invalid', 'pair (and hide or report) expected');
      if (!hide && !(await store.allow(`hi:${u.id}`, HELLOS_PER_HOUR, HOUR_MS, now))) return error(429, 'rate_limited', 'Too many hellos. Try again in an hour.');
      if (report !== undefined && !(await store.allow(`flag:${u.id}`, REPORTS_PER_DAY, DAY_MS, now))) return error(429, 'rate_limited_day', 'Too many reports. Try again tomorrow.');
      const x = db.entries.get(other(pair, u.id) ?? '');
      const gone = (): ApiResponse => error(404, 'link_gone', 'This person is not listed (any more).');
      if (!x || pairKey(u.id, x.id) !== pair || !listed(u, x, await store.hellos(u.id), twinPairs(u))) return gone();
      if (hide) {
        if (!(await store.setHello(pair, u.id, 0, now))) return gone();
        if (report !== undefined) await store.flag(pair, u.id, report, now);
      } else {
        // The second hello makes it mutual: the one who said hi first hears it, once. The other one is looking at it.
        const said = await store.hellos(u.id);
        const again = said.get(`${pair}|${u.id}`) === 1, mutual = said.get(`${pair}|${x.id}`) === 1;
        if (!(await store.setHello(pair, u.id, 1, now))) return gone();
        if (!again) await tell(x.id, pair, mutual ? 'mutual' : 'hello');
      }
      return reply(200, await people(u, {}));
    }
    return error(404, 'not_found', 'Unknown path');
  }

  return async (req) => {
    try {
      if (req.body !== undefined && JSON.stringify(req.body).length > MAX_BODY_CHARS) return error(400, 'too_large', 'Request too large');
      return keyCookie(req, await handle(req), publicUrl.startsWith('https:'));
    } catch (e) {
      if (e instanceof ValidationError) return error(400, 'invalid', e.message);
      console.error(e);
      return error(500, 'internal', 'Internal error');
    }
  };
}

/** What the cards say about their twin, counted per `country|sign|age`. A card that leaves one of the three out is not counted. */
function peekCounts(entries: StoredEntry[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { claim } of entries) {
    if (!claim.country || !claim.sign || claim.age == null) continue;
    const key = `${claim.country}|${claim.sign}|${claim.age}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * Public and anonymous: how many cards are waiting, and roughly where. Places fall into 5° cells (several hundred
 * kilometres); only the cell centre is shown, at most 40 cells, and only for a cell of at least `MIN_PLACE` cards, the
 * floor a country has: a dot from one card would say more about a small country than the list of countries does.
 * Every dot has the same strength, because a strength that grows with the cards would tell how many make it.
 */
function pulseOf(db: Snapshot): { entries: number; cells: PulseCell[] } {
  const cells = new Map<string, { lon: number; lat: number; n: number }>();
  for (const e of db.entries.values()) {
    const p = e.self.place;
    if (p?.lat == null || p.lon == null) continue;
    const lon = Math.floor(p.lon / 5) * 5 + 2.5, lat = Math.floor(p.lat / 5) * 5 + 2.5, key = `${lon},${lat}`;
    const cell = cells.get(key) ?? { lon, lat, n: 0 };
    cell.n++;
    cells.set(key, cell);
  }
  // The 40 fullest cells, told in the order of their place: an order by count would say which dot has more cards.
  const top = [...cells.values()].filter((cell) => cell.n >= MIN_PLACE).sort((a, b) => b.n - a.n).slice(0, 40)
    .map(({ lon, lat }): PulseCell => [lon, lat, 1]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { entries: db.entries.size, cells: top };
}
