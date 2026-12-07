// Storage: one SQL dialect for two drivers. SQLite (node:sqlite) locally, Postgres when hosted.
// Matching runs in memory. Every request first reads a revision counter (meta.rev). If another instance has written,
// this one only reloads what changed since; it loads everything only at start.
// ponytail: matching reads all cards per status request (O(N)), fine up to about 10,000. Beyond that, preselect in SQL.
import type { Entry, StoredEntry } from '../domain/types.ts';
import type { Verdict } from '../domain/match.ts';
import { tidied } from '../domain/people.ts';
import { searchKey } from '../domain/search-key.ts';
import type { HelloState } from '../domain/people.ts';
import type { PhotoReason } from './photo.ts';

type Param = string | number | null;
type Row = Record<string, unknown>;
export interface Driver {
  all<T extends Row = Row>(sql: string, params?: readonly Param[]): Promise<T[]>;
  /** Creates the tables and indexes. Where instances start together, this must serialise them (see `pgDriver`); without it the statements run one after the other. */
  schema?(statements: readonly string[]): Promise<void>;
  close(): Promise<void>;
}

/** A photo that this many different people reported is shown to no one until its owner uploads a new one. */
export const PHOTO_REPORTS = 3;
/** A report counts only from a card that was a day old when it reported: new cards cost nothing, so three of them must not be able to hide anyone's photo. */
export const REPORTER_AGE_MS = 86_400_000;
/**
 * The two halves of a pair. Card ids are UUIDs (`randomUUID()`, 36 characters, since the first card), so a pair `a:b` splits
 * at fixed places. Each table of pairs has an index on each of these two expressions, and a query has to write them exactly
 * so (with a table's alias at most) for SQLite and Postgres to use it: `pair LIKE '%:id'` can use no index at all.
 */
const FIRST = 'substr(pair, 1, 36)', SECOND = 'substr(pair, 38)';
/** The tables keyed by a pair. */
const PAIR_TABLES = ['hellos', 'messages', 'flags', 'verdicts', 'advances'] as const;
/**
 * How many different established people reported photo `p` since it was uploaded (SQL, for a row `p` of photos). `p.id || ''`
 * and not `p.id`: SQLite would compare the half as text of the column and then pass the index by.
 */
const REPORTS = `(SELECT COUNT(DISTINCT f.reporter) FROM flags f JOIN entries r ON r.id = f.reporter WHERE (substr(f.pair, 1, 36) = p.id || '' OR substr(f.pair, 38) = p.id || '') AND f.reporter <> p.id AND f.reason = 'photo' AND f.at >= p.at AND r.created <= f.at - ${REPORTER_AGE_MS})`;

const DDL = [
  'CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, data TEXT NOT NULL, created BIGINT NOT NULL, updated BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS verdicts (pair TEXT NOT NULL, person TEXT NOT NULL, confirm INTEGER, share INTEGER NOT NULL DEFAULT 0, at BIGINT NOT NULL, PRIMARY KEY (pair, person))',
  // Which yeses were given by the choice to say yes in advance (a pair, and the person who said it). Joined to the verdict when it is read.
  'CREATE TABLE IF NOT EXISTS advances (pair TEXT NOT NULL, person TEXT NOT NULL, PRIMARY KEY (pair, person))',
  // Notifications: address, code for confirming and unsubscribing, ok = confirmed, told = events already reported.
  "CREATE TABLE IF NOT EXISTS mail (id TEXT PRIMARY KEY, email TEXT NOT NULL, code TEXT UNIQUE NOT NULL, ok INTEGER NOT NULL DEFAULT 0, asked BIGINT NOT NULL, told TEXT NOT NULL DEFAULT '')",
  // Rate limits before `limits`. Nothing has written here since `limits` came, and the rows were deleted a day after they
  // were written. The table stays because the schema only ever grows: an old instance still running during a deploy deletes from it.
  'CREATE TABLE IF NOT EXISTS hits (k TEXT NOT NULL, at BIGINT NOT NULL)',
  // Rate limits: one counter per key, so that counting and refusing are a single statement (see allow()).
  'CREATE TABLE IF NOT EXISTS limits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, since BIGINT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS limits_since ON limits (since)',
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v BIGINT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS entries_updated ON entries (updated)',
  // People like you: who said hi to (1) or hid (0) whom. Read per request, not part of the snapshot.
  'CREATE TABLE IF NOT EXISTS hellos (pair TEXT NOT NULL, person TEXT NOT NULL, state INTEGER NOT NULL, at BIGINT NOT NULL, PRIMARY KEY (pair, person))',
  // Profile photos as data URLs: outside the card and the snapshot, read only for the people who may see them.
  // "full" is quoted: it is a reserved word in Postgres.
  'CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, thumb TEXT NOT NULL, "full" TEXT NOT NULL, at BIGINT NOT NULL)',
  // Reported profiles and photos, kept for review. Not called "reports": that name is taken on another branch.
  'CREATE TABLE IF NOT EXISTS flags (pair TEXT NOT NULL, reporter TEXT NOT NULL, reason TEXT NOT NULL, at BIGINT NOT NULL)',
  // The chat between two connected twins. seen = when the other person read it.
  'CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, pair TEXT NOT NULL, sender TEXT NOT NULL, body TEXT NOT NULL, at BIGINT NOT NULL, seen BIGINT)',
  'CREATE INDEX IF NOT EXISTS messages_pair ON messages (pair, at)',
  // The daily purge deletes by age.
  'CREATE INDEX IF NOT EXISTS messages_at ON messages (at)',
  // A copy of a chat, kept only when someone reported it, for review. Deleted with the retention period.
  'CREATE TABLE IF NOT EXISTS reports (pair TEXT NOT NULL, reporter TEXT NOT NULL, at BIGINT NOT NULL, copy TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS reports_at ON reports (at)',
  // Saves of a new card that came with a request id, for a day, so that the same save sent again answers with the same
  // card and key instead of storing a second card. rid and digest are hashes; the key is sealed with the request id, which
  // only the browser holds (see POST /api/entries). Deleted with the card and by the daily purge.
  'CREATE TABLE IF NOT EXISTS saves (rid TEXT PRIMARY KEY, id TEXT NOT NULL, sealed TEXT NOT NULL, digest TEXT NOT NULL, at BIGINT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS saves_at ON saves (at)',
  // The weekly note: a row means "yes, send me the note". `since` is where the cards it counts begin (the yes, then the last note);
  // `last` is when it was last tried, and moves on its own after a note that could not be sent. Goes with the address and the card.
  'CREATE TABLE IF NOT EXISTS weekly (id TEXT PRIMARY KEY, last BIGINT NOT NULL, since BIGINT NOT NULL)',
  // A person's pairs: by either half (see FIRST). On Postgres a new index blocks writes to its table while it is built,
  // which at a few thousand rows is a few milliseconds; on every later cold start `IF NOT EXISTS` still takes a short
  // ShareLock on the table until this block commits, as the other indexes here already do.
  ...PAIR_TABLES.flatMap((t) => [`CREATE INDEX IF NOT EXISTS ${t}_a ON ${t} (${FIRST})`, `CREATE INDEX IF NOT EXISTS ${t}_b ON ${t} (${SECOND})`]),
  // What another instance changed is read by `verdicts.at` (see `pull`).
  'CREATE INDEX IF NOT EXISTS verdicts_at ON verdicts (at)',
];
/** The key of the advisory lock that serialises the creation of the tables (any number, the same for every instance). */
const SCHEMA_LOCK = 727_410_917;
/** How many messages of one chat are kept and returned: the newest ones. */
const CHAT_KEEP = 200;
// Timestamps come from the instances' clocks. This is how far they may drift apart without a reload missing a change.
const OVERLAP_MS = 120_000;
const DAY_MS = 86_400_000;
/** How long a request id of a new card brings back the card it saved: long enough for any retry, short because until then it is as good as the key. */
export const SAVE_RETRY_MS = DAY_MS;
/** The UTC date a time falls on, as the counters of the day are named. */
const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10);
/** How often an instance deletes expired rate-limit rows. */
const PRUNE_MS = 60_000;
/** Cards deleted per statement when a person deletes theirs; cards the purge deletes per statement. */
const BATCH = 100, PURGE_SLICE = 2000;
/**
 * The other half of `pair`, for a row whose column `half` names one half. Ids hold no ':', so the pair is `half:other`
 * or `other:half`. Only substr, length and || : the same on SQLite and Postgres.
 */
const partner = (half: string): string =>
  `(CASE WHEN substr(pair, 1, length(${half}) + 1) = ${half} || ':' THEN substr(pair, length(${half}) + 2) ELSE substr(pair, 1, length(pair) - length(${half}) - 1) END)`;
/**
 * Both cards of a pair still exist (parameters: the two halves, see `halves`). A request that checked the pair and then
 * writes about it may run while one of the two cards is deleted: the row is then not written, instead of staying behind.
 */
const BOTH = 'EXISTS (SELECT 1 FROM entries WHERE id = ?) AND EXISTS (SELECT 1 FROM entries WHERE id = ?)';
const halves = (pair: string): [string, string] => { const [a = '', b = ''] = pair.split(':'); return [a, b]; };
/** A verdict row as an INSERT ... SELECT takes it (Postgres types a bare parameter there as text). */
const VERDICT = 'SELECT CAST(? AS TEXT), CAST(? AS TEXT), CAST(? AS INTEGER), CAST(? AS INTEGER), CAST(? AS BIGINT)';
/** Rows of a pair table whose either half has no card any more (`half` is the column that names one half). */
const orphaned = (half: string): string => `${half} NOT IN (SELECT id FROM entries) OR ${partner(half)} NOT IN (SELECT id FROM entries)`;

export async function sqliteDriver(file: string): Promise<Driver> {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL');
  return {
    all: async <T extends Row>(sql: string, params: readonly Param[] = []) => db.prepare(sql).all(...params) as T[],
    close: async () => db.close(),
  };
}

/**
 * Supabase's pooler serves two modes on one host: port 5432 holds one database connection per client ("session"), at
 * most 15 in all; port 6543 lends a connection per statement ("transaction"). Server instances that were put to sleep
 * keep their sockets, so in session mode a few deployments in a row use up all 15 and every request fails
 * (EMAXCONNSESSION, the outage of 2026-12-04). This driver sends single statements only, so it always takes the
 * transaction port there. Any other address is left as it is.
 */
export function pooledUrl(url: string): string {
  const u = new URL(url);
  if (!u.hostname.endsWith('.pooler.supabase.com') || (u.port !== '5432' && u.port !== '')) return url;
  u.port = '6543';
  return u.toString();
}

export async function pgDriver(url: string, env: Record<string, string | undefined> = process.env): Promise<Driver> {
  const { default: pg } = await import('pg');
  pg.types.setTypeParser(20, Number); // BIGINT would arrive as text; our values are milliseconds and counters
  const ca = env.DB_SSL_CA_B64;
  let ssl: { ca: string; rejectUnauthorized: true } | undefined;
  if (ca) {
    // pg-connection-string would replace the SSL object for any inline ssl* parameter.
    if ([...new URL(url).searchParams.keys()].some((key) => key.startsWith('ssl'))) throw new Error('Use DATABASE_URL without ssl parameters with DB_SSL_CA_B64');
    ssl = { ca: Buffer.from(ca, 'base64').toString('utf8'), rejectUnauthorized: true };
  }
  // Idle connections go back after five seconds, so an instance that is about to sleep holds as few as possible.
  const pool = new pg.Pool({ connectionString: pooledUrl(url), max: 3, connectionTimeoutMillis: 6000, idleTimeoutMillis: 5000, ...(ssl ? { ssl } : {}) });
  // A pooler or the database may drop a connection that sits idle. pg reports that on the pool, and an 'error' nobody
  // listens for is thrown at the whole process: every request in flight dies with it. With a listener pg just discards
  // the broken connection and the next statement takes a new one.
  pool.on('error', (e) => console.error('Database: an idle connection was dropped:', e.message));
  return {
    all: async <T extends Row>(sql: string, params: readonly Param[] = []) => { let i = 0; return (await pool.query(sql.replace(/\?/g, () => `$${++i}`), [...params])).rows as T[]; },
    // CREATE TABLE IF NOT EXISTS is not safe when two sessions create the same new table at once: both pass the check and the
    // second fails on the catalogue (duplicate key in pg_type, pg_class). After a deploy that adds a table, every instance that
    // starts in the same moment would answer 503 once. The statements go as one block behind an advisory lock, so they run one
    // instance after the other. A block is one statement, hence one transaction: the lock (the `xact` kind) ends with it and
    // also holds behind a pooler that lends a connection per statement, where a lock of the session could never be released.
    schema: async (statements) => { await pool.query(`DO $$ BEGIN PERFORM pg_advisory_xact_lock(${SCHEMA_LOCK}); ${statements.join('; ')}; END $$`); },
    close: () => pool.end(),
  };
}

/** One chat message. `seen` is when the other person read it. */
export interface MessageRow { id: string; pair: string; sender: string; body: string; at: number; seen: number | null }

/** A save of a new card made with a request id: the card it stored, its key sealed with the request id, and a hash of the card. */
export interface SaveRow { id: string; sealed: string; digest: string }

/** A notification subscription. `ok` is 1 once the address is confirmed; `told` lists the events already sent. */
export interface MailRow { id: string; email: string; code: string; ok: number; asked: number; told: string }

/**
 * The in-memory view of all cards and verdicts. `gen` changes whenever the content may have changed.
 * `rev` is what GET /api/me tells the page, which then asks again with it: the same `rev` must mean the same cards and
 * verdicts. So every change of `entries`, `created` or `verdicts` goes through `change` and is followed by `bump` (a test
 * reads this file for it), and a new kind of data that the answers depend on has to move `rev` the same way.
 */
export interface Snapshot {
  rev: number;
  gen: number;
  /**
   * Changes whenever the twin search may have changed: a card with another own or claimed detail, a new or deleted card, a
   * verdict, and anything another instance wrote. A write that no part of the search reads (see `searchKey`: the listing
   * switch, the profile text, the yes in advance and the notification address) moves `gen` and `rev` but not this, so
   * what was worked out from the cards alone stays valid.
   */
  match: number;
  entries: Map<string, StoredEntry>;
  /** When each card was first saved. */
  created: Map<string, number>;
  verdicts: Map<string, Verdict>;
}

export interface Store {
  /**
   * Brings the in-memory view up to date and returns it. It reads cards by `entries.updated` and verdicts (with their
   * marks) by `verdicts.at`, from the newest it has seen less OVERLAP_MS: so the `now` of insert, patch and setVerdict
   * is the time of the write, not of the request that makes it.
   */
  sync(): Promise<Snapshot>;
  idByToken(tokenHash: string): Promise<string | null>;
  /**
   * Returns whether the card was written: false when a card with this id (a save sent again) is already stored, or, with
   * `rid`, when that request id no longer holds the card (it was deleted meanwhile, see `removeMany`).
   */
  insert(id: string, tokenHash: string, entry: Entry, now: number, rid?: string): Promise<boolean>;
  /**
   * Takes the request id `rid` (a hash) for this save. A save that holds it from the last `SAVE_RETRY_MS` keeps it: then
   * that save is returned (with `sealed` empty when its card was deleted), and null when it was taken now. Two saves that
   * arrive together get one answer between them.
   */
  claimSave(rid: string, row: SaveRow, now: number): Promise<SaveRow | null>;
  /** Gives back a request id this save took and then did not use (the limit refused the card). */
  releaseSave(rid: string, id: string): Promise<void>;
  /**
   * Sets only these fields of a stored card, on the card as the database holds it at that moment. Requests about the same
   * card run side by side (a form save, a switch, another tab): writing back the whole card as one of them read it would
   * undo a field another one set meanwhile, such as "Show me to people like me" switched off.
   */
  patch(id: string, fields: Partial<Entry>, now: number): Promise<void>;
  remove(id: string): Promise<void>;
  /**
   * Removes every card that was neither changed nor visited since `cutoff`, with everything that belongs to it, and moves
   * the revision once if anything went. Takes slices of `slice` cards until none is due or the clock passes `until`.
   * Returns how many cards went.
   */
  purge(cutoff: number, until?: number, slice?: number): Promise<number>;
  /**
   * Takes the purge run, unless one was taken less than `everyMs` before `now`. One statement, so that of several instances
   * (or callers) asking at once exactly one gets it.
   */
  takePurge(now: number, everyMs: number): Promise<boolean>;
  /** Notes that a purge run finished at `now`. */
  purgeDone(now: number): Promise<void>;
  /** When the last purge run finished, and how many cards are due for the purge at `cutoff`. */
  purgeState(cutoff: number): Promise<{ at: number; due: number }>;
  /** Notes a visit: the card then counts as changed for the purge, at most once a day. Nothing else about it changes. */
  touch(id: string, now: number): Promise<void>;
  /**
   * `early`: the yes comes from the person's choice to say yes in advance. It is written only if the person has no answer
   * yet (a no, or a yes with or without the chat, given meanwhile on another instance, stands); any other verdict
   * replaces the mark. Nothing is written once a card of the pair is gone. Returns whether the verdict was written.
   */
  setVerdict(pair: string, person: string, confirm: 0 | 1, share: 0 | 1, now: number, early?: boolean): Promise<boolean>;
  /** Every hello and hide that involves this person, keyed `${pair}|${personId}`. */
  hellos(person: string): Promise<Map<string, HelloState>>;
  /** Returns whether it was written: not once a card of the pair is gone. */
  setHello(pair: string, person: string, state: HelloState, now: number): Promise<boolean>;
  setPhoto(id: string, thumb: string, full: string, now: number): Promise<void>;
  delPhoto(id: string): Promise<void>;
  /** `hidden`: reported (reason photo) by PHOTO_REPORTS different people since it was uploaded. */
  photo(id: string): Promise<{ thumb: string; full: string; hidden: boolean } | null>;
  /** The thumbnails of these cards, for those that have one that is not hidden. */
  thumbs(ids: readonly string[]): Promise<Map<string, string>>;
  /** Not written once a card of the pair is gone. */
  flag(pair: string, reporter: string, reason: PhotoReason, now: number): Promise<void>;
  /** Every flag on a pair this person is part of. */
  flags(person: string): Promise<{ pair: string; reporter: string; reason: string }[]>;
  /** A rate limit that holds across instances and for requests that arrive together: at most `max` requests per key in a window of at most a day. */
  allow(key: string, max: number, windowMs: number, now: number): Promise<boolean>;
  /** Reserves one of a person's answer slots, including when multiple instances answer at once. */
  allowCandidateAnswer(person: string, max: number, windowMs: number, now: number): Promise<boolean>;
  /** Adds one to a public counter (a funnel step), in the total and in the count of the day `now` falls on. No person is attached. */
  bump(event: string, now?: number): Promise<void>;
  /** The public counters, by event name. */
  events(): Promise<Record<string, number>>;
  /** Notes whether a mail went out: a failure adds one to the failures in a row, a mail that went out sets them back to 0. */
  mailSent(ok: boolean): Promise<void>;
  /** How many mails failed since the last one that went out. */
  mailFailures(): Promise<number>;
  /** The same counters for each of the last `days` days up to `now` (UTC dates, days without an event left out): a trend without snapshots. */
  eventDays(now: number, days: number): Promise<Record<string, Record<string, number>>>;
  /** How many cards ask for the weekly note: a total, nobody. */
  weeklyCount(): Promise<number>;
  mail(id: string): Promise<MailRow | null>;
  /** The newest messages of a pair, oldest first. */
  messages(pair: string): Promise<MessageRow[]>;
  addMessage(row: MessageRow): Promise<void>;
  /** Marks the other person's messages as read by `reader`. */
  markSeen(pair: string, reader: string, now: number): Promise<void>;
  /** For every chat this person is in: how many messages they have not read (pairs without any left out), and the newest message. */
  inbox(person: string): Promise<{ unread: Record<string, number>; last: Map<string, MessageRow> }>;
  dropMessages(pair: string): Promise<void>;
  /** Keeps a copy of a chat for review. */
  report(pair: string, reporter: string, copy: string, now: number): Promise<void>;
  /** When the weekly note of a card was last tried (or asked for), or null while it is off. */
  weekly(id: string): Promise<number | null>;
  /** Turns the weekly note on, counted from `now`. Does nothing for a card that has it on already. */
  startWeekly(id: string, now: number): Promise<void>;
  delWeekly(id: string): Promise<void>;
  /** Cards that want the note and have a confirmed address, whose last try is no newer than `before`: the one with the oldest news first. */
  weeklyDue(before: number, limit: number): Promise<{ id: string; last: number; since: number }[]>;
  /** Moves the last try from `from` to `to.last` (and where the counting begins to `to.since`), only if nobody else did meanwhile: the one that gets true sends the note. */
  moveWeekly(id: string, from: number, to: { last: number; since: number }): Promise<boolean>;
  mailByCode(code: string): Promise<MailRow | null>;
  /**
   * Sets the address of a card that exists, and returns the row as stored. The same address keeps its code, its
   * confirmation and its marks; another address gets `code`, unconfirmed and without marks. A card deleted meanwhile
   * gets no row: a request that is still running must not bring an address back.
   */
  askMail(id: string, email: string, code: string): Promise<MailRow | null>;
  /** Notes that the confirmation mail went out, if the row still has this code (another address has another one). */
  markAsked(id: string, code: string, now: number): Promise<void>;
  /** Confirms the address that has this code. Returns its card id, or null if there is no such row (any more). */
  confirmMail(code: string): Promise<string | null>;
  /**
   * Replaces the marks of what was told, only if the address is still `email`, still confirmed and the marks are still
   * `before`: one statement, so that of two requests telling at once only one gets it, and an address that was
   * unsubscribed, deleted or changed meanwhile is never written back. Returns whether it was replaced.
   */
  markTold(id: string, email: string, before: string, after: string): Promise<boolean>;
  delMail(id: string): Promise<void>;
  /** Unsubscribes the address that has this code, and only that one. Returns whether there was such a row. */
  stopMail(code: string): Promise<boolean>;
  close(): Promise<void>;
}

/** The three maps of a snapshot, so that a whole set can be built aside and swapped in. */
type Maps = Pick<Snapshot, 'entries' | 'created' | 'verdicts'>;
const emptyMaps = (): Maps => ({ entries: new Map(), created: new Map(), verdicts: new Map() });
const forget = (m: Maps, ids: ReadonlySet<string>): void => {
  for (const id of ids) { m.entries.delete(id); m.created.delete(id); }
  for (const k of [...m.verdicts.keys()]) if (k.split('|')[0]?.split(':').some((id) => ids.has(id))) m.verdicts.delete(k);
};

export async function openStore(db: Driver): Promise<Store> {
  if (db.schema) await db.schema(DDL); else for (const s of DDL) await db.all(s);
  // The uptime check counts the days since the last purge run from the first start of a version that runs it, not from
  // nothing, so that it does not ring before the first daily run had its chance.
  await db.all("INSERT INTO meta (k, v) VALUES ('purged', ?) ON CONFLICT(k) DO NOTHING", [Date.now()]);
  const cache: Snapshot = { rev: -1, gen: 0, match: 0, ...emptyMaps() };
  // marks: newest timestamp seen for cards and verdicts
  let loaded = false, marks = { cards: 0, verdicts: 0 };
  // While the snapshot is read anew, the writes made here are kept and replayed onto the new maps before they go live.
  let journal: ((into: Maps) => void)[] | null = null;
  const change = (apply: (into: Maps) => void): void => { apply(cache); journal?.push(apply); };

  async function pull(into: Maps, top: typeof marks, since: number, vsince: number): Promise<void> {
    for (const r of await db.all<{ id: string; data: string; created: number; updated: number }>('SELECT id, data, created, updated FROM entries WHERE updated >= ?', [since])) {
      into.entries.set(r.id, tidied({ ...(JSON.parse(r.data) as Entry), id: r.id }));
      into.created.set(r.id, Number(r.created)); // BIGINT arrives as a string from Postgres
      top.cards = Math.max(top.cards, r.updated);
    }
    for (const r of await db.all<{ pair: string; person: string; confirm: 0 | 1 | null; share: 0 | 1; at: number }>('SELECT pair, person, confirm, share, at FROM verdicts WHERE at >= ?', [vsince])) {
      into.verdicts.set(`${r.pair}|${r.person}`, { confirm: r.confirm, share: r.share });
      top.verdicts = Math.max(top.verdicts, r.at);
    }
    // The marks of the yeses just read. A yes is written after its mark, so a verdict is read with the mark it was given with.
    for (const r of await db.all<{ pair: string; person: string }>('SELECT a.pair, a.person FROM advances a JOIN verdicts v ON v.pair = a.pair AND v.person = a.person WHERE v.at >= ?', [vsince])) {
      const key = `${r.pair}|${r.person}`, v = into.verdicts.get(key);
      if (v) into.verdicts.set(key, { ...v, early: true });
    }
  }
  const count = async (): Promise<number> => Number((await db.all<{ n: number }>('SELECT COUNT(*) AS n FROM entries'))[0]?.n ?? 0);
  const revision = async (): Promise<number> => (await db.all<{ v: number }>("SELECT v FROM meta WHERE k = 'rev'"))[0]?.v ?? 0;

  // Brings the snapshot up to the revision read at the start. Only one runs at a time (see sync()).
  async function refresh(): Promise<void> {
    const rev = await revision();
    if (loaded) {
      await pull(cache, marks, marks.cards - OVERLAP_MS, marks.verdicts - OVERLAP_MS);
      let n = await count();
      if (n < cache.entries.size) { // others deleted: fetch only the ids and remove what is gone
        const alive = new Set((await db.all<{ id: string }>('SELECT id FROM entries')).map((r) => r.id));
        forget(cache, new Set([...cache.entries.keys()].filter((id) => !alive.has(id))));
        n = alive.size;
      }
      loaded = n === cache.entries.size; // otherwise something is missing (an instance's clock is far off): reload everything
      if (!loaded) cache.rev = -1; // should reading everything fail, the next request must not take this snapshot for current
    }
    if (!loaded) {
      // Read into maps of their own and swap them in at once. Emptying the shared maps first would show every request
      // that is running an empty set of cards: its card is "gone", and the page throws the key away.
      const next = emptyMaps(), top = { cards: 0, verdicts: 0 };
      journal = [];
      try {
        await pull(next, top, 0, 0);
        for (const apply of journal) apply(next);
        Object.assign(cache, next);
        marks = top;
        loaded = true;
      } finally {
        journal = null;
      }
    }
    cache.rev = rev; cache.gen++; cache.match++; // what another instance wrote is not known: everything derived is made again
  }
  // Requests that arrive while the snapshot is being read wait for that one read instead of starting their own.
  let flight: Promise<void> | null = null;
  async function sync(): Promise<Snapshot> {
    for (let attempt = 0; ; attempt++) {
      const rev = await revision();
      if (rev === cache.rev) return cache;
      await (flight ??= refresh().finally(() => { flight = null; }));
      // The read we waited for began before our revision was written, if its revision is older: go round once more.
      if (cache.rev >= rev || attempt >= 2) return cache;
    }
  }
  // After every write: bump the counter. If it is exactly one above our own, nobody wrote in between.
  // `matching`: the change reaches the twin search (see `Snapshot.match`).
  async function bump(matching: boolean): Promise<void> {
    const v = (await db.all<{ v: number }>("INSERT INTO meta (k, v) VALUES ('rev', 1) ON CONFLICT(k) DO UPDATE SET v = meta.v + 1 RETURNING v"))[0]?.v ?? -1;
    cache.rev = v === cache.rev + 1 ? v : -1;
    cache.gen++;
    if (matching) cache.match++;
  }
  // Everything that hangs on the card goes first and the card itself last: a deletion that breaks half-way then leaves a
  // card that can be deleted again, instead of an address or a photo that nobody can reach any more.
  // Several cards go together, a batch per statement, so that the purge costs a handful of round trips and not eight per card.
  async function removeMany(ids: readonly string[]): Promise<void> {
    for (let i = 0; i < ids.length; i += BATCH) {
      const batch = ids.slice(i, i + BATCH), marks = batch.map(() => '?').join(', ');
      const pairs = `${FIRST} IN (${marks}) OR ${SECOND} IN (${marks})`;
      await db.all(`DELETE FROM mail WHERE id IN (${marks})`, batch);
      await db.all(`DELETE FROM weekly WHERE id IN (${marks})`, batch);
      await db.all(`DELETE FROM photos WHERE id IN (${marks})`, batch);
      // The request ids of these cards stay until their day is over, emptied: the key and the hash of the card go now, and a
      // save sent again is told the card was deleted instead of bringing it back (`insert` checks this mark).
      await db.all(`UPDATE saves SET sealed = '', digest = '' WHERE id IN (${marks})`, batch);
      for (const table of ['messages', 'flags', 'hellos', 'verdicts', 'advances']) await db.all(`DELETE FROM ${table} WHERE ${pairs}`, [...batch, ...batch]);
      await db.all(`DELETE FROM entries WHERE id IN (${marks})`, batch);
      change((into) => forget(into, new Set(batch)));
      await bump(true);
    }
  }
  const remove = (id: string): Promise<void> => removeMany([id]);
  let pruned = 0;
  const mailRow = async (where: 'id' | 'code', value: string): Promise<MailRow | null> => (await db.all<MailRow & Row>(`SELECT * FROM mail WHERE ${where} = ?`, [value]))[0] ?? null;

  return {
    sync,
    remove,
    idByToken: async (tokenHash) => (await db.all<{ id: string }>('SELECT id FROM entries WHERE token_hash = ?', [tokenHash]))[0]?.id ?? null,
    async insert(id, tokenHash, entry, now, rid) {
      const values = [id, tokenHash, JSON.stringify(entry), now, now];
      const written = rid === undefined
        ? await db.all('INSERT INTO entries (id, token_hash, data, created, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id', values)
        // Only while the request id still holds the card: a retry that runs into a deletion must not bring the card back.
        : await db.all("INSERT INTO entries (id, token_hash, data, created, updated) SELECT CAST(? AS TEXT), CAST(? AS TEXT), CAST(? AS TEXT), CAST(? AS BIGINT), CAST(? AS BIGINT) WHERE EXISTS (SELECT 1 FROM saves WHERE rid = ? AND id = ? AND sealed <> '') ON CONFLICT DO NOTHING RETURNING id", [...values, rid, id]);
      if (written.length === 0) {
        // A save sent again. The one it repeats may have broken right after its INSERT, before the revision moved: move it
        // now, and read anew, so that this instance and every other one load the card that is there.
        await bump(true);
        cache.rev = -1;
        return false;
      }
      change((into) => { into.entries.set(id, tidied({ ...entry, id })); into.created.set(id, now); });
      await bump(true);
      return true;
    },
    async claimSave(rid, row, now) {
      const since = now - SAVE_RETRY_MS;
      // Every save clears the ids whose day is over, so a sealed key never outlives its day by more than the next save.
      await db.all('DELETE FROM saves WHERE at < ?', [since]);
      for (let attempt = 0; attempt < 3; attempt++) {
        // One statement takes the id, or leaves it to the save that holds it: requests that arrive together cannot both win.
        // A hold older than `since` is over and is taken like a free id.
        const taken = await db.all(
          'INSERT INTO saves (rid, id, sealed, digest, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(rid) DO UPDATE SET id = excluded.id, sealed = excluded.sealed, digest = excluded.digest, at = excluded.at WHERE saves.at < ? RETURNING rid',
          [rid, row.id, row.sealed, row.digest, now, since],
        );
        if (taken.length) return null;
        const held = (await db.all<SaveRow & Row>('SELECT id, sealed, digest FROM saves WHERE rid = ? AND at >= ?', [rid, since]))[0];
        if (held) return { id: held.id, sealed: held.sealed, digest: held.digest };
        // The hold ended between the two statements (its card was deleted): try again.
      }
      throw new Error('A request id could not be taken');
    },
    async releaseSave(rid, id) { await db.all('DELETE FROM saves WHERE rid = ? AND id = ?', [rid, id]); },
    async patch(id, fields, now) {
      // The card is read, the named fields are set on it, and it is written back only if it is still the text that was
      // read; otherwise it is read again. Only plain SQL on the stored text, so it works on every card: Postgres refuses
      // to read as jsonb the text of a card that holds a lone surrogate, which cards saved before `str` made text well
      // formed may do, and such a person must still be able to take their card off the list.
      // ponytail: random pause of up to 20 ms times the try between lost tries; a real queue per card if one card is ever
      // written by many at once (measured: 8 writers at the same moment lost 3 of 8 with 5 tries and no pause).
      for (let attempt = 0; attempt < 10; attempt++) {
        if (attempt) await new Promise((wake) => setTimeout(wake, Math.random() * 20 * attempt));
        const row = (await db.all<{ data: string }>('SELECT data FROM entries WHERE id = ?', [id]))[0];
        if (!row) return; // deleted meanwhile: nothing is written, and the card is not brought back into the snapshot
        const next = JSON.stringify({ ...(JSON.parse(row.data) as Entry), ...fields });
        const written = await db.all('UPDATE entries SET data = ?, updated = ? WHERE id = ? AND data = ? RETURNING id', [next, now, id, row.data]);
        if (!written.length) continue;
        // Judged against the card as this instance holds it: if another instance changed it meanwhile, the revision no
        // longer follows ours and the next read starts everything again (`refresh`), so a wrong "no change" cannot outlive it.
        const was = cache.entries.get(id), matching = !was || searchKey(was) !== searchKey({ ...was, ...fields });
        change((into) => { const card = into.entries.get(id); if (card) into.entries.set(id, { ...card, ...fields, id }); });
        await bump(matching);
        // A card this instance has not loaded yet is read with the next request, with the fields just set.
        if (!was) cache.rev = -1;
        return;
      }
      throw new Error('The card changed on every try to change it');
    },
    async touch(id, now) {
      // Not a change of the card: the snapshot and its revision stay as they are, and a card visited today is not written again.
      await db.all('UPDATE entries SET updated = ? WHERE id = ? AND updated < ?', [now, id, now - DAY_MS]);
    },
    async purge(cutoff, until = Infinity, slice = PURGE_SLICE) {
      // The expired cards go first, a slice per statement, and the sweep below takes what belonged to them. Deleting them
      // one batch at a time with everything attached (removeMany) matched every pair against 200 patterns that no index
      // serves: 70 s for 2,000 cards at 10,000. The sweep reads each table once, whatever the number of cards. A run that
      // breaks in between leaves rows without a card, which the next run's sweep removes. The card is deleted only while
      // it is still due (the outer `updated < ?`: on Postgres a DELETE that waited for a visit's row lock checks the row
      // again as the visit left it), so a visit or a change that lands meanwhile keeps it.
      const ids = new Set<string>();
      let gone: { pair: string; person: string }[] = [];
      try {
        for (;;) {
          const taken = await db.all<{ id: string }>('DELETE FROM entries WHERE id IN (SELECT id FROM entries WHERE updated < ? ORDER BY updated LIMIT ?) AND updated < ? RETURNING id', [cutoff, slice, cutoff]);
          for (const r of taken) ids.add(r.id);
          if (taken.length < slice || Date.now() > until) break;
        }
        // Rows whose card is gone: those of the cards just deleted, and any that a request still running during a deletion
        // wrote afterwards (an address written back after a mail, a message sent while the twin deleted). Every pair table
        // names one half in a column of its own.
        await db.all('DELETE FROM mail WHERE id NOT IN (SELECT id FROM entries)');
        await db.all('DELETE FROM photos WHERE id NOT IN (SELECT id FROM entries)');
        await db.all('DELETE FROM weekly WHERE id NOT IN (SELECT id FROM entries)');
        for (const [table, half] of [['messages', 'sender'], ['flags', 'reporter'], ['hellos', 'person'], ['advances', 'person']] as const) await db.all(`DELETE FROM ${table} WHERE ${orphaned(half)}`);
        gone = await db.all<{ pair: string; person: string }>(`DELETE FROM verdicts WHERE ${orphaned('person')} RETURNING pair, person`);
      } finally {
        // Also when the sweep broke: cards already deleted must leave this snapshot, and the other instances must hear of
        // it, or a deleted card goes on showing up as somebody's twin. Once per run, and only when something went.
        if (ids.size || gone.length) {
          change((into) => { forget(into, ids); for (const v of gone) into.verdicts.delete(`${v.pair}|${v.person}`); });
          await bump(true);
        }
      }
      await db.all('DELETE FROM messages WHERE at < ?', [cutoff]);
      await db.all('DELETE FROM reports WHERE at < ?', [cutoff]);
      await db.all("DELETE FROM meta WHERE k LIKE 'evd:%' AND k < ?", [`evd:${dayOf(cutoff)}`]); // the counters of a day go with the cards of that age
      await db.all('DELETE FROM saves WHERE at < ?', [Date.now() - SAVE_RETRY_MS]); // a request id is kept for its day only
      return ids.size;
    },
    // The same guarded upsert as a slot in allowCandidateAnswer: the row is written only if the last run is old enough.
    takePurge: async (now, everyMs) =>
      (await db.all("INSERT INTO meta (k, v) VALUES ('purge', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v WHERE meta.v <= ? RETURNING k", [now, now - everyMs])).length > 0,
    async purgeDone(now) { await db.all("INSERT INTO meta (k, v) VALUES ('purged', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", [now]); },
    async purgeState(cutoff) {
      const [at, due] = await Promise.all([
        db.all<{ v: number }>("SELECT v FROM meta WHERE k = 'purged'"),
        db.all<{ n: number }>('SELECT COUNT(*) AS n FROM entries WHERE updated < ?', [cutoff]),
      ]);
      return { at: Number(at[0]?.v ?? 0), due: Number(due[0]?.n ?? 0) };
    },
    async setVerdict(pair, person, confirm, share, now, early = false) {
      if (early) {
        // The mark goes first, and only while there is no answer, so that a verdict is never read without its mark (see the
        // read above); then the verdict, which yields to an answer written in between.
        await db.all(`INSERT INTO advances (pair, person) SELECT CAST(? AS TEXT), CAST(? AS TEXT) WHERE NOT EXISTS (SELECT 1 FROM verdicts WHERE pair = ? AND person = ?) AND ${BOTH} ON CONFLICT(pair, person) DO NOTHING`, [pair, person, pair, person, ...halves(pair)]);
        const written = await db.all(`INSERT INTO verdicts (pair, person, confirm, share, at) ${VERDICT} WHERE ${BOTH} ON CONFLICT(pair, person) DO NOTHING RETURNING pair`, [pair, person, confirm, share, now, ...halves(pair)]);
        if (written.length === 0) return false;
        change((into) => { into.verdicts.set(`${pair}|${person}`, { confirm, share, early: true }); });
        await bump(true);
        return true;
      }
      await db.all('DELETE FROM advances WHERE pair = ? AND person = ?', [pair, person]);
      const written = await db.all(`INSERT INTO verdicts (pair, person, confirm, share, at) ${VERDICT} WHERE ${BOTH} ON CONFLICT(pair, person) DO UPDATE SET confirm = excluded.confirm, share = excluded.share, at = excluded.at RETURNING pair`, [pair, person, confirm, share, now, ...halves(pair)]);
      if (written.length === 0) return false;
      change((into) => { into.verdicts.set(`${pair}|${person}`, { confirm, share }); });
      await bump(true);
      return true;
    },
    async hellos(person) {
      const rows = await db.all<{ pair: string; person: string; state: HelloState }>(`SELECT pair, person, state FROM hellos WHERE ${FIRST} = ? OR ${SECOND} = ?`, [person, person]);
      return new Map(rows.map((r) => [`${r.pair}|${r.person}`, Number(r.state) as HelloState]));
    },
    setHello: async (pair, person, state, now) =>
      (await db.all(`INSERT INTO hellos (pair, person, state, at) SELECT CAST(? AS TEXT), CAST(? AS TEXT), CAST(? AS INTEGER), CAST(? AS BIGINT) WHERE ${BOTH} ON CONFLICT(pair, person) DO UPDATE SET state = excluded.state, at = excluded.at RETURNING pair`, [pair, person, state, now, ...halves(pair)])).length > 0,
    async setPhoto(id, thumb, full, now) {
      await db.all('INSERT INTO photos (id, thumb, "full", at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET thumb = excluded.thumb, "full" = excluded."full", at = excluded.at', [id, thumb, full, now]);
    },
    async delPhoto(id) { await db.all('DELETE FROM photos WHERE id = ?', [id]); },
    async photo(id) {
      const row = (await db.all<{ thumb: string; full: string; reports: number | string }>(`SELECT thumb, "full", ${REPORTS} AS reports FROM photos p WHERE id = ?`, [id]))[0];
      return row ? { thumb: row.thumb, full: row.full, hidden: Number(row.reports) >= PHOTO_REPORTS } : null;
    },
    async thumbs(ids) {
      if (!ids.length) return new Map();
      const rows = await db.all<{ id: string; thumb: string }>(`SELECT id, thumb FROM photos p WHERE id IN (${ids.map(() => '?').join(', ')}) AND ${REPORTS} < ${PHOTO_REPORTS}`, ids);
      return new Map(rows.map((r) => [r.id, r.thumb]));
    },
    async flag(pair, reporter, reason, now) { await db.all(`INSERT INTO flags (pair, reporter, reason, at) SELECT CAST(? AS TEXT), CAST(? AS TEXT), CAST(? AS TEXT), CAST(? AS BIGINT) WHERE ${BOTH}`, [pair, reporter, reason, now, ...halves(pair)]); },
    flags: async (person) => (await db.all<{ pair: string; reporter: string; reason: string }>(`SELECT pair, reporter, reason FROM flags WHERE ${FIRST} = ? OR ${SECOND} = ?`, [person, person]))
      .map(({ pair, reporter, reason }) => ({ pair, reporter, reason })),
    async allow(key, max, windowMs, now) {
      // Expired counters go after a day, so no address hash is kept longer than that.
      if (now - pruned > PRUNE_MS) {
        pruned = now;
        await db.all('DELETE FROM limits WHERE since < ?', [now - DAY_MS]);
      }
      // One statement does the counting and the refusing, because several requests (and instances) ask at once and a
      // count that is read first and written later lets them all through. The row is locked while it is updated, so each
      // request sees the count the one before it left. A window starts with its first hit and lasts `windowMs`.
      const start = now - windowMs;
      const taken = await db.all(
        `INSERT INTO limits (k, n, since) VALUES (?, 1, ?)
         ON CONFLICT(k) DO UPDATE SET n = CASE WHEN limits.since <= ? THEN 1 ELSE limits.n + 1 END, since = CASE WHEN limits.since <= ? THEN excluded.since ELSE limits.since END
         WHERE limits.since <= ? OR limits.n < ?
         RETURNING n`,
        [key, now, start, start, start, max],
      );
      return taken.length > 0;
    },
    async allowCandidateAnswer(person, max, windowMs, now) {
      await db.all("DELETE FROM meta WHERE k LIKE 'candidate-guess:%' AND v < ?", [now - DAY_MS]);
      // Each slot has a unique key. Its guarded upsert reserves it even when requests arrive together.
      for (let slot = 0; slot < max; slot++) {
        const reserved = await db.all(
          'INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v WHERE meta.v <= ? RETURNING k',
          [`candidate-guess:${person}:${slot}`, now, now - windowMs],
        );
        if (reserved.length) return true;
      }
      return false;
    },
    async bump(event, now = Date.now()) {
      // `meta.v`, not `v`: Postgres refuses the bare name as ambiguous between the stored and the new row.
      for (const k of [`ev:${event}`, `evd:${dayOf(now)}:${event}`]) await db.all('INSERT INTO meta (k, v) VALUES (?, 1) ON CONFLICT(k) DO UPDATE SET v = meta.v + 1', [k]);
    },
    async eventDays(now, days) {
      const rows = await db.all<{ k: string; v: number }>("SELECT k, v FROM meta WHERE k LIKE 'evd:%' AND k >= ? AND k < ? ORDER BY k", [`evd:${dayOf(now - (days - 1) * DAY_MS)}`, `evd:${dayOf(now + DAY_MS)}`]);
      const out: Record<string, Record<string, number>> = {};
      for (const r of rows) {
        const [, day = '', ...name] = r.k.split(':');
        (out[day] ??= {})[name.join(':')] = Number(r.v);
      }
      return out;
    },
    async weeklyCount() { return Number((await db.all<{ n: number }>('SELECT COUNT(*) AS n FROM weekly'))[0]?.n ?? 0); },
    async events() {
      const rows = await db.all<{ k: string; v: number }>("SELECT k, v FROM meta WHERE k LIKE 'ev:%'");
      return Object.fromEntries(rows.map((r) => [r.k.slice('ev:'.length), Number(r.v)]));
    },
    async mailSent(ok) {
      // One row in meta, written only when it changes: mails that keep going out write nothing.
      await db.all(ok ? "UPDATE meta SET v = 0 WHERE k = 'mail-failed' AND v <> 0" : "INSERT INTO meta (k, v) VALUES ('mail-failed', 1) ON CONFLICT(k) DO UPDATE SET v = meta.v + 1");
    },
    mailFailures: async () => Number((await db.all<{ v: number }>("SELECT v FROM meta WHERE k = 'mail-failed'"))[0]?.v ?? 0),
    mail: (id) => mailRow('id', id),
    messages: async (pair) => (await db.all<MessageRow & Row>('SELECT * FROM messages WHERE pair = ? ORDER BY at DESC, id DESC LIMIT ?', [pair, CHAT_KEEP])).reverse(),
    async addMessage(m) {
      // Only while both cards exist: a message sent while the twin deletes their card must not stay behind them.
      await db.all(`INSERT INTO messages (id, pair, sender, body, at, seen) SELECT CAST(? AS TEXT), CAST(? AS TEXT), CAST(? AS TEXT), CAST(? AS TEXT), CAST(? AS BIGINT), CAST(? AS BIGINT) WHERE ${BOTH}`, [m.id, m.pair, m.sender, m.body, m.at, m.seen, ...halves(m.pair)]);
      // Only the newest messages of a chat are kept, in storage as well as on screen.
      await db.all('DELETE FROM messages WHERE pair = ? AND id NOT IN (SELECT id FROM messages WHERE pair = ? ORDER BY at DESC, id DESC LIMIT ?)', [m.pair, m.pair, CHAT_KEEP]);
    },
    async markSeen(pair, reader, now) {
      await db.all('UPDATE messages SET seen = ? WHERE pair = ? AND sender <> ? AND seen IS NULL', [now, pair, reader]);
    },
    async inbox(person) {
      // One statement: every chat that has a message has a newest one, so its row also carries the count of unread ones.
      const rows = await db.all<MessageRow & Row & { unread: number }>(
        `SELECT m.id, m.pair, m.sender, m.body, m.at, m.seen, (SELECT COUNT(*) FROM messages u WHERE u.pair = m.pair AND u.sender <> ? AND u.seen IS NULL) AS unread
         FROM messages m WHERE (substr(m.pair, 1, 36) = ? OR substr(m.pair, 38) = ?) AND m.at = (SELECT MAX(l.at) FROM messages l WHERE l.pair = m.pair) ORDER BY m.id`,
        [person, person, person],
      );
      return {
        unread: Object.fromEntries(rows.filter((r) => Number(r.unread) > 0).map((r) => [r.pair, Number(r.unread)])),
        last: new Map(rows.map((r) => [r.pair, { id: r.id, pair: r.pair, sender: r.sender, body: r.body, at: Number(r.at), seen: r.seen == null ? null : Number(r.seen) }])),
      };
    },
    async dropMessages(pair) { await db.all('DELETE FROM messages WHERE pair = ?', [pair]); },
    async report(pair, reporter, copy, now) { await db.all('INSERT INTO reports (pair, reporter, at, copy) VALUES (?, ?, ?, ?)', [pair, reporter, now, copy]); },
    async weekly(id) {
      const row = (await db.all<{ last: number }>('SELECT last FROM weekly WHERE id = ?', [id]))[0];
      return row ? Number(row.last) : null;
    },
    async startWeekly(id, now) { await db.all('INSERT INTO weekly (id, last, since) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING', [id, now, now]); },
    async delWeekly(id) { await db.all('DELETE FROM weekly WHERE id = ?', [id]); },
    async weeklyDue(before, limit) {
      // By `since`, not `last`: whoever has news waits behind nobody who has none (their count begins later than the newest card).
      const rows = await db.all<{ id: string; last: number; since: number }>('SELECT w.id, w.last, w.since FROM weekly w JOIN mail m ON m.id = w.id WHERE m.ok = 1 AND w.last <= ? ORDER BY w.since, w.id LIMIT ?', [before, limit]);
      return rows.map((r) => ({ id: r.id, last: Number(r.last), since: Number(r.since) }));
    },
    async moveWeekly(id, from, to) { return (await db.all('UPDATE weekly SET last = ?, since = ? WHERE id = ? AND last = ? RETURNING id', [to.last, to.since, id, from])).length > 0; },
    mailByCode: (code) => mailRow('code', code),
    async askMail(id, email, code) {
      // One statement that never reads first: a confirmation or a mark written meanwhile for the same address stays. The
      // right-hand sides of SET read the stored row (`mail.`), on both databases, whatever the order. `asked` starts over:
      // it is set again once the mail has gone out (markAsked).
      const same = 'mail.email = excluded.email';
      const rows = await db.all<MailRow & Row>(
        `INSERT INTO mail (id, email, code, ok, asked, told) SELECT CAST(? AS TEXT), CAST(? AS TEXT), CAST(? AS TEXT), 0, 0, '' WHERE EXISTS (SELECT 1 FROM entries WHERE id = ?)
         ON CONFLICT(id) DO UPDATE SET code = CASE WHEN ${same} THEN mail.code ELSE excluded.code END, ok = CASE WHEN ${same} THEN mail.ok ELSE 0 END,
         told = CASE WHEN ${same} THEN mail.told ELSE '' END, asked = 0, email = excluded.email
         RETURNING *`,
        [id, email, code, id],
      );
      const r = rows[0];
      return r ? { id: r.id, email: r.email, code: r.code, ok: Number(r.ok), asked: Number(r.asked), told: r.told } : null;
    },
    async markAsked(id, code, now) { await db.all('UPDATE mail SET asked = ? WHERE id = ? AND code = ?', [now, id, code]); },
    confirmMail: async (code) => (await db.all<{ id: string }>('UPDATE mail SET ok = 1 WHERE code = ? RETURNING id', [code]))[0]?.id ?? null,
    markTold: async (id, email, before, after) =>
      (await db.all('UPDATE mail SET told = ? WHERE id = ? AND email = ? AND ok = 1 AND told = ? RETURNING id', [after, id, email, before])).length > 0,
    async delMail(id) { await db.all('DELETE FROM mail WHERE id = ?', [id]); },
    stopMail: async (code) => (await db.all('DELETE FROM mail WHERE code = ? RETURNING id', [code])).length > 0,
    close: () => db.close(),
  };
}
