// Storage: one SQL dialect for two drivers. SQLite (node:sqlite) locally, Postgres when hosted.
// Matching runs in memory. Every request first reads a revision counter (meta.rev). If another instance has written,
// this one only reloads what changed since; it loads everything only at start.
// ponytail: matching reads all cards per status request (O(N)), fine up to about 10,000. Beyond that, preselect in SQL.
import type { Entry, StoredEntry } from '../domain/types.ts';
import type { Verdict } from '../domain/match.ts';
import { tidied } from '../domain/people.ts';
import type { HelloState } from '../domain/people.ts';
import type { PhotoReason } from './photo.ts';

type Param = string | number | null;
type Row = Record<string, unknown>;
export interface Driver {
  all<T extends Row = Row>(sql: string, params?: readonly Param[]): Promise<T[]>;
  close(): Promise<void>;
}

/** A photo that this many different people reported is shown to no one until its owner uploads a new one. */
export const PHOTO_REPORTS = 3;
/** A report counts only from a card that was a day old when it reported: new cards cost nothing, so three of them must not be able to hide anyone's photo. */
export const REPORTER_AGE_MS = 86_400_000;
/** How many different established people reported photo `p` since it was uploaded (SQL, for a row `p` of photos). */
const REPORTS = `(SELECT COUNT(DISTINCT f.reporter) FROM flags f JOIN entries r ON r.id = f.reporter WHERE (f.pair LIKE p.id || ':%' OR f.pair LIKE '%:' || p.id) AND f.reporter <> p.id AND f.reason = 'photo' AND f.at >= p.at AND r.created <= f.at - ${REPORTER_AGE_MS})`;

const DDL = [
  'CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, data TEXT NOT NULL, created BIGINT NOT NULL, updated BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS verdicts (pair TEXT NOT NULL, person TEXT NOT NULL, confirm INTEGER, share INTEGER NOT NULL DEFAULT 0, at BIGINT NOT NULL, PRIMARY KEY (pair, person))',
  // Notifications: address, code for confirming and unsubscribing, ok = confirmed, told = events already reported.
  "CREATE TABLE IF NOT EXISTS mail (id TEXT PRIMARY KEY, email TEXT NOT NULL, code TEXT UNIQUE NOT NULL, ok INTEGER NOT NULL DEFAULT 0, asked BIGINT NOT NULL, told TEXT NOT NULL DEFAULT '')",
  'CREATE TABLE IF NOT EXISTS hits (k TEXT NOT NULL, at BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v BIGINT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS entries_updated ON entries (updated)',
  // `allow()` prunes hits on every rate-limit check: without this index that is a full scan.
  'CREATE INDEX IF NOT EXISTS hits_k_at ON hits (k, at)',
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
];
/** How many messages of one chat are kept and returned: the newest ones. */
const CHAT_KEEP = 200;
// Timestamps come from the instances' clocks. This is how far they may drift apart without a reload missing a change.
const OVERLAP_MS = 120_000;
const DAY_MS = 86_400_000;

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
  return {
    all: async <T extends Row>(sql: string, params: readonly Param[] = []) => { let i = 0; return (await pool.query(sql.replace(/\?/g, () => `$${++i}`), [...params])).rows as T[]; },
    close: () => pool.end(),
  };
}

/** One chat message. `seen` is when the other person read it. */
export interface MessageRow { id: string; pair: string; sender: string; body: string; at: number; seen: number | null }

/** A notification subscription. `ok` is 1 once the address is confirmed; `told` lists the events already sent. */
export interface MailRow { id: string; email: string; code: string; ok: number; asked: number; told: string }

/** The in-memory view of all cards and verdicts. `gen` changes whenever the content may have changed. */
export interface Snapshot {
  rev: number;
  gen: number;
  entries: Map<string, StoredEntry>;
  /** When each card was first saved. */
  created: Map<string, number>;
  verdicts: Map<string, Verdict>;
}

export interface Store {
  /** Brings the in-memory view up to date and returns it. */
  sync(): Promise<Snapshot>;
  idByToken(tokenHash: string): Promise<string | null>;
  insert(id: string, tokenHash: string, entry: Entry, now: number): Promise<void>;
  update(id: string, entry: Entry, now: number): Promise<void>;
  remove(id: string): Promise<void>;
  /** Removes every card not changed since `cutoff`. Returns how many. */
  purge(cutoff: number): Promise<number>;
  setVerdict(pair: string, person: string, confirm: 0 | 1, share: 0 | 1, now: number): Promise<void>;
  /** Every hello and hide that involves this person, keyed `${pair}|${personId}`. */
  hellos(person: string): Promise<Map<string, HelloState>>;
  setHello(pair: string, person: string, state: HelloState, now: number): Promise<void>;
  setPhoto(id: string, thumb: string, full: string, now: number): Promise<void>;
  delPhoto(id: string): Promise<void>;
  /** `hidden`: reported (reason photo) by PHOTO_REPORTS different people since it was uploaded. */
  photo(id: string): Promise<{ thumb: string; full: string; hidden: boolean } | null>;
  /** The thumbnails of these cards, for those that have one that is not hidden. */
  thumbs(ids: readonly string[]): Promise<Map<string, string>>;
  flag(pair: string, reporter: string, reason: PhotoReason, now: number): Promise<void>;
  /** Every flag on a pair this person is part of. */
  flags(person: string): Promise<{ pair: string; reporter: string; reason: string }[]>;
  /** A rate limit that holds across instances: at most `max` hits per key within the window. */
  allow(key: string, max: number, windowMs: number, now: number): Promise<boolean>;
  /** Reserves one of a person's answer slots, including when multiple instances answer at once. */
  allowCandidateAnswer(person: string, max: number, windowMs: number, now: number): Promise<boolean>;
  /** Adds one to a public counter (a funnel step). No person is attached. */
  bump(event: string): Promise<void>;
  /** The public counters, by event name. */
  events(): Promise<Record<string, number>>;
  mail(id: string): Promise<MailRow | null>;
  /** The newest messages of a pair, oldest first. */
  messages(pair: string): Promise<MessageRow[]>;
  addMessage(row: MessageRow): Promise<void>;
  /** Marks the other person's messages as read by `reader`. */
  markSeen(pair: string, reader: string, now: number): Promise<void>;
  /** Unread messages per pair for one person. Pairs without any are left out. */
  unread(person: string): Promise<Record<string, number>>;
  /** The newest message of every chat this person is in. */
  lastMessages(person: string): Promise<Map<string, MessageRow>>;
  dropMessages(pair: string): Promise<void>;
  /** Keeps a copy of a chat for review. */
  report(pair: string, reporter: string, copy: string, now: number): Promise<void>;
  mailByCode(code: string): Promise<MailRow | null>;
  setMail(row: MailRow): Promise<void>;
  delMail(id: string): Promise<void>;
  close(): Promise<void>;
}

export async function openStore(db: Driver): Promise<Store> {
  for (const s of DDL) await db.all(s);
  const cache: Snapshot = { rev: -1, gen: 0, entries: new Map(), created: new Map(), verdicts: new Map() };
  let loaded = false, mark = 0, vmark = 0; // mark/vmark: newest timestamp seen for cards and verdicts

  const drop = (id: string): void => {
    cache.entries.delete(id);
    cache.created.delete(id);
    for (const k of [...cache.verdicts.keys()]) if (k.split('|')[0]?.split(':').includes(id)) cache.verdicts.delete(k);
  };
  async function pull(since: number, vsince: number): Promise<void> {
    for (const r of await db.all<{ id: string; data: string; created: number; updated: number }>('SELECT id, data, created, updated FROM entries WHERE updated >= ?', [since])) {
      cache.entries.set(r.id, tidied({ ...(JSON.parse(r.data) as Entry), id: r.id }));
      cache.created.set(r.id, Number(r.created)); // BIGINT arrives as a string from Postgres
      mark = Math.max(mark, r.updated);
    }
    for (const r of await db.all<{ pair: string; person: string; confirm: 0 | 1 | null; share: 0 | 1; at: number }>('SELECT pair, person, confirm, share, at FROM verdicts WHERE at >= ?', [vsince])) {
      cache.verdicts.set(`${r.pair}|${r.person}`, { confirm: r.confirm, share: r.share });
      vmark = Math.max(vmark, r.at);
    }
  }
  const count = async (): Promise<number> => Number((await db.all<{ n: number }>('SELECT COUNT(*) AS n FROM entries'))[0]?.n ?? 0);
  async function sync(): Promise<Snapshot> {
    const rev = (await db.all<{ v: number }>("SELECT v FROM meta WHERE k = 'rev'"))[0]?.v ?? 0;
    if (rev === cache.rev) return cache;
    if (loaded) {
      await pull(mark - OVERLAP_MS, vmark - OVERLAP_MS);
      let n = await count();
      if (n < cache.entries.size) { // others deleted: fetch only the ids and remove what is gone
        const alive = new Set((await db.all<{ id: string }>('SELECT id FROM entries')).map((r) => r.id));
        for (const id of [...cache.entries.keys()]) if (!alive.has(id)) drop(id);
        n = alive.size;
      }
      loaded = n === cache.entries.size; // otherwise something is missing (an instance's clock is far off): reload everything
    }
    if (!loaded) { cache.entries.clear(); cache.created.clear(); cache.verdicts.clear(); mark = vmark = 0; await pull(0, 0); loaded = true; }
    cache.rev = rev; cache.gen++;
    return cache;
  }
  // After every write: bump the counter. If it is exactly one above our own, nobody wrote in between.
  async function bump(): Promise<void> {
    const v = (await db.all<{ v: number }>("INSERT INTO meta VALUES ('rev', 1) ON CONFLICT(k) DO UPDATE SET v = meta.v + 1 RETURNING v"))[0]?.v ?? -1;
    cache.rev = v === cache.rev + 1 ? v : -1;
    cache.gen++;
  }
  async function remove(id: string): Promise<void> {
    await db.all('DELETE FROM entries WHERE id = ?', [id]);
    await db.all('DELETE FROM verdicts WHERE pair LIKE ? OR pair LIKE ?', [`${id}:%`, `%:${id}`]);
    await db.all('DELETE FROM hellos WHERE pair LIKE ? OR pair LIKE ?', [`${id}:%`, `%:${id}`]);
    await db.all('DELETE FROM flags WHERE pair LIKE ? OR pair LIKE ?', [`${id}:%`, `%:${id}`]);
    await db.all('DELETE FROM photos WHERE id = ?', [id]);
    await db.all('DELETE FROM mail WHERE id = ?', [id]);
    await db.all('DELETE FROM messages WHERE pair LIKE ? OR pair LIKE ?', [`${id}:%`, `%:${id}`]);
    drop(id);
    await bump();
  }
  const mailRow = async (where: 'id' | 'code', value: string): Promise<MailRow | null> => (await db.all<MailRow & Row>(`SELECT * FROM mail WHERE ${where} = ?`, [value]))[0] ?? null;

  return {
    sync,
    remove,
    idByToken: async (tokenHash) => (await db.all<{ id: string }>('SELECT id FROM entries WHERE token_hash = ?', [tokenHash]))[0]?.id ?? null,
    async insert(id, tokenHash, entry, now) {
      await db.all('INSERT INTO entries VALUES (?, ?, ?, ?, ?)', [id, tokenHash, JSON.stringify(entry), now, now]);
      cache.entries.set(id, tidied({ ...entry, id }));
      cache.created.set(id, now);
      await bump();
    },
    async update(id, entry, now) {
      await db.all('UPDATE entries SET data = ?, updated = ? WHERE id = ?', [JSON.stringify(entry), now, id]);
      cache.entries.set(id, { ...entry, id });
      await bump();
    },
    async purge(cutoff) {
      const old = await db.all<{ id: string }>('SELECT id FROM entries WHERE updated < ?', [cutoff]);
      for (const { id } of old) await remove(id);
      await db.all('DELETE FROM messages WHERE at < ?', [cutoff]);
      await db.all('DELETE FROM reports WHERE at < ?', [cutoff]);
      return old.length;
    },
    async setVerdict(pair, person, confirm, share, now) {
      await db.all('INSERT INTO verdicts VALUES (?, ?, ?, ?, ?) ON CONFLICT(pair, person) DO UPDATE SET confirm = excluded.confirm, share = excluded.share, at = excluded.at', [pair, person, confirm, share, now]);
      cache.verdicts.set(`${pair}|${person}`, { confirm, share });
      await bump();
    },
    async hellos(person) {
      const rows = await db.all<{ pair: string; person: string; state: HelloState }>('SELECT pair, person, state FROM hellos WHERE pair LIKE ? OR pair LIKE ?', [`${person}:%`, `%:${person}`]);
      return new Map(rows.map((r) => [`${r.pair}|${r.person}`, Number(r.state) as HelloState]));
    },
    async setHello(pair, person, state, now) {
      await db.all('INSERT INTO hellos VALUES (?, ?, ?, ?) ON CONFLICT(pair, person) DO UPDATE SET state = excluded.state, at = excluded.at', [pair, person, state, now]);
    },
    async setPhoto(id, thumb, full, now) {
      await db.all('INSERT INTO photos VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET thumb = excluded.thumb, "full" = excluded."full", at = excluded.at', [id, thumb, full, now]);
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
    async flag(pair, reporter, reason, now) { await db.all('INSERT INTO flags VALUES (?, ?, ?, ?)', [pair, reporter, reason, now]); },
    flags: async (person) => (await db.all<{ pair: string; reporter: string; reason: string }>('SELECT pair, reporter, reason FROM flags WHERE pair LIKE ? OR pair LIKE ?', [`${person}:%`, `%:${person}`]))
      .map(({ pair, reporter, reason }) => ({ pair, reporter, reason })),
    async allow(key, max, windowMs, now) {
      await db.all('DELETE FROM hits WHERE at < ?', [now - DAY_MS]);
      const n = Number((await db.all<{ n: number }>('SELECT COUNT(*) AS n FROM hits WHERE k = ? AND at > ?', [key, now - windowMs]))[0]?.n ?? 0);
      if (n >= max) return false;
      await db.all('INSERT INTO hits VALUES (?, ?)', [key, now]);
      return true;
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
    async bump(event) {
      await db.all('INSERT INTO meta (k, v) VALUES (?, 1) ON CONFLICT(k) DO UPDATE SET v = v + 1', [`ev:${event}`]);
    },
    async events() {
      const rows = await db.all<{ k: string; v: number }>("SELECT k, v FROM meta WHERE k LIKE 'ev:%'");
      return Object.fromEntries(rows.map((r) => [r.k.slice('ev:'.length), Number(r.v)]));
    },
    mail: (id) => mailRow('id', id),
    messages: async (pair) => (await db.all<MessageRow & Row>('SELECT * FROM messages WHERE pair = ? ORDER BY at DESC, id DESC LIMIT ?', [pair, CHAT_KEEP])).reverse(),
    async addMessage(m) {
      await db.all('INSERT INTO messages VALUES (?, ?, ?, ?, ?, ?)', [m.id, m.pair, m.sender, m.body, m.at, m.seen]);
      // Only the newest messages of a chat are kept, in storage as well as on screen.
      await db.all('DELETE FROM messages WHERE pair = ? AND id NOT IN (SELECT id FROM messages WHERE pair = ? ORDER BY at DESC, id DESC LIMIT ?)', [m.pair, m.pair, CHAT_KEEP]);
    },
    async markSeen(pair, reader, now) {
      await db.all('UPDATE messages SET seen = ? WHERE pair = ? AND sender <> ? AND seen IS NULL', [now, pair, reader]);
    },
    async unread(person) {
      const rows = await db.all<{ pair: string; n: number }>('SELECT pair, COUNT(*) AS n FROM messages WHERE (pair LIKE ? OR pair LIKE ?) AND sender <> ? AND seen IS NULL GROUP BY pair', [`${person}:%`, `%:${person}`, person]);
      return Object.fromEntries(rows.map((r) => [r.pair, Number(r.n)]));
    },
    async lastMessages(person) {
      const rows = await db.all<MessageRow & Row>('SELECT m.* FROM messages m WHERE (m.pair LIKE ? OR m.pair LIKE ?) AND m.at = (SELECT MAX(l.at) FROM messages l WHERE l.pair = m.pair) ORDER BY m.id', [`${person}:%`, `%:${person}`]);
      return new Map(rows.map((r) => [r.pair, { id: r.id, pair: r.pair, sender: r.sender, body: r.body, at: Number(r.at), seen: r.seen == null ? null : Number(r.seen) }]));
    },
    async dropMessages(pair) { await db.all('DELETE FROM messages WHERE pair = ?', [pair]); },
    async report(pair, reporter, copy, now) { await db.all('INSERT INTO reports VALUES (?, ?, ?, ?)', [pair, reporter, now, copy]); },
    mailByCode: (code) => mailRow('code', code),
    async setMail(m) {
      await db.all('INSERT INTO mail VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET email = excluded.email, code = excluded.code, ok = excluded.ok, asked = excluded.asked, told = excluded.told', [m.id, m.email, m.code, m.ok, m.asked, m.told]);
    },
    async delMail(id) { await db.all('DELETE FROM mail WHERE id = ?', [id]); },
    close: () => db.close(),
  };
}
