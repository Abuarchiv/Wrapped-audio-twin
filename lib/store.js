// Ablage: ein SQL für zwei Treiber. Lokal node:sqlite, auf Vercel Postgres.
// Abgeglichen wird im Speicher. Jede Anfrage fragt erst die Versionsnummer ab (meta.rev). Hat eine andere Instanz
// geschrieben, lädt diese nur nach, was sich seither geändert hat; alles lädt sie nur beim Start.
// ponytail: der Abgleich selbst liest je Statusabfrage alle Karten (O(N)), gut bis etwa 10.000. Danach Vorauswahl in SQL.

const DDL = [
  'CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, data TEXT NOT NULL, created BIGINT NOT NULL, updated BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS verdicts (pair TEXT NOT NULL, person TEXT NOT NULL, confirm INTEGER, share INTEGER NOT NULL DEFAULT 0, at BIGINT NOT NULL, PRIMARY KEY (pair, person))',
  // Benachrichtigung: Adresse, Code für Bestätigen/Abmelden, ok = bestätigt, told = schon gemeldete Ereignisse.
  "CREATE TABLE IF NOT EXISTS mail (id TEXT PRIMARY KEY, email TEXT NOT NULL, code TEXT UNIQUE NOT NULL, ok INTEGER NOT NULL DEFAULT 0, asked BIGINT NOT NULL, told TEXT NOT NULL DEFAULT '')",
  'CREATE TABLE IF NOT EXISTS hits (k TEXT NOT NULL, at BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v BIGINT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS entries_updated ON entries (updated)',
];
// Zeitstempel kommen von den Uhren der Instanzen. So weit dürfen sie auseinanderliegen, ohne dass das Nachladen etwas übersieht.
const OVERLAP_MS = 120_000;

export async function sqliteDriver(file) {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL');
  return { all: async (sql, p = []) => db.prepare(sql).all(...p), close: async () => db.close() };
}

export async function pgDriver(url) {
  const { default: pg } = await import('pg');
  pg.types.setTypeParser(20, Number); // BIGINT kommt sonst als Text; unsere Werte sind Millisekunden und Zähler
  const ca = process.env.DB_SSL_CA_B64;
  let ssl;
  if (ca) {
    // pg-connection-string would replace the SSL object for any inline ssl* parameter.
    const connection = new URL(url);
    if ([...connection.searchParams.keys()].some((key) => key.startsWith('ssl'))) throw new Error('Use DATABASE_URL without ssl parameters with DB_SSL_CA_B64');
    ssl = { ca: Buffer.from(ca, 'base64').toString('utf8'), rejectUnauthorized: true };
  }
  const pool = new pg.Pool({ connectionString: url, max: 3, connectionTimeoutMillis: 6000, ...(ssl ? { ssl } : {}) });
  return {
    all: async (sql, p = []) => { let i = 0; return (await pool.query(sql.replace(/\?/g, () => `$${++i}`), p)).rows; },
    close: () => pool.end(),
  };
}

export async function openStore(db) {
  for (const s of DDL) await db.all(s);
  const cache = { rev: -1, gen: 0, entries: new Map(), verdicts: new Map() };
  let loaded = false, mark = 0, vmark = 0; // mark/vmark: jüngster gesehener Zeitstempel bei Karten und Urteilen

  const drop = (id) => {
    cache.entries.delete(id);
    for (const k of [...cache.verdicts.keys()]) if (k.split('|')[0].split(':').includes(id)) cache.verdicts.delete(k);
  };
  async function pull(since, vsince) {
    for (const r of await db.all('SELECT id, data, updated FROM entries WHERE updated >= ?', [since])) { cache.entries.set(r.id, { id: r.id, ...JSON.parse(r.data) }); mark = Math.max(mark, r.updated); }
    for (const r of await db.all('SELECT pair, person, confirm, share, at FROM verdicts WHERE at >= ?', [vsince])) { cache.verdicts.set(`${r.pair}|${r.person}`, { confirm: r.confirm, share: r.share }); vmark = Math.max(vmark, r.at); }
  }
  const count = async () => Number((await db.all('SELECT COUNT(*) AS n FROM entries'))[0].n);
  async function sync() {
    const rev = (await db.all("SELECT v FROM meta WHERE k = 'rev'"))[0]?.v ?? 0;
    if (rev === cache.rev) return cache;
    if (loaded) {
      await pull(mark - OVERLAP_MS, vmark - OVERLAP_MS);
      let n = await count();
      if (n < cache.entries.size) { // andere haben gelöscht: nur die Kennungen holen und Fehlendes entfernen
        const alive = new Set((await db.all('SELECT id FROM entries')).map((r) => r.id));
        for (const id of [...cache.entries.keys()]) if (!alive.has(id)) drop(id);
        n = alive.size;
      }
      loaded = n === cache.entries.size; // sonst fehlt etwas (Uhr einer Instanz weit daneben): ganz neu laden
    }
    if (!loaded) { cache.entries.clear(); cache.verdicts.clear(); mark = vmark = 0; await pull(0, 0); loaded = true; }
    cache.rev = rev; cache.gen++;
    return cache;
  }
  // Nach jedem Schreiben: Nummer hochzählen. Liegt sie genau eins über der eigenen, hat niemand dazwischen geschrieben.
  async function bump() {
    const [{ v }] = await db.all("INSERT INTO meta VALUES ('rev', 1) ON CONFLICT(k) DO UPDATE SET v = meta.v + 1 RETURNING v");
    cache.rev = v === cache.rev + 1 ? v : -1;
    cache.gen++;
  }
  async function remove(id) {
    await db.all('DELETE FROM entries WHERE id = ?', [id]);
    await db.all('DELETE FROM verdicts WHERE pair LIKE ? OR pair LIKE ?', [`${id}:%`, `%:${id}`]);
    await db.all('DELETE FROM mail WHERE id = ?', [id]);
    drop(id);
    await bump();
  }

  return {
    sync,
    idByToken: async (hash) => (await db.all('SELECT id FROM entries WHERE token_hash = ?', [hash]))[0]?.id ?? null,
    async insert(id, hash, entry, now) {
      await db.all('INSERT INTO entries VALUES (?, ?, ?, ?, ?)', [id, hash, JSON.stringify(entry), now, now]);
      cache.entries.set(id, { id, ...entry });
      await bump();
    },
    async update(id, entry, now) {
      await db.all('UPDATE entries SET data = ?, updated = ? WHERE id = ?', [JSON.stringify(entry), now, id]);
      cache.entries.set(id, { id, ...entry });
      await bump();
    },
    remove,
    async purge(cutoff) {
      const old = await db.all('SELECT id FROM entries WHERE updated < ?', [cutoff]);
      for (const { id } of old) await remove(id);
      return old.length;
    },
    async setVerdict(pair, person, confirm, share, now) {
      await db.all('INSERT INTO verdicts VALUES (?, ?, ?, ?, ?) ON CONFLICT(pair, person) DO UPDATE SET confirm = excluded.confirm, share = excluded.share, at = excluded.at', [pair, person, confirm, share, now]);
      cache.verdicts.set(`${pair}|${person}`, { confirm, share });
      await bump();
    },
    // Bremse, die auch über mehrere Instanzen hält: höchstens `max` Treffer je Schlüssel im Zeitfenster.
    async allow(k, max, windowMs, now) {
      await db.all('DELETE FROM hits WHERE at < ?', [now - 864e5]);
      const [{ n }] = await db.all('SELECT COUNT(*) AS n FROM hits WHERE k = ? AND at > ?', [k, now - windowMs]);
      if (Number(n) >= max) return false;
      await db.all('INSERT INTO hits VALUES (?, ?)', [k, now]);
      return true;
    },
    mail: async (id) => (await db.all('SELECT * FROM mail WHERE id = ?', [id]))[0] ?? null,
    mailByCode: async (code) => (await db.all('SELECT * FROM mail WHERE code = ?', [code]))[0] ?? null,
    setMail: (m) => db.all('INSERT INTO mail VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET email = excluded.email, code = excluded.code, ok = excluded.ok, asked = excluded.asked, told = excluded.told', [m.id, m.email, m.code, m.ok, m.asked, m.told]),
    delMail: (id) => db.all('DELETE FROM mail WHERE id = ?', [id]),
    close: () => db.close(),
  };
}
