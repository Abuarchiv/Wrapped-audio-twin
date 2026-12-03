// Ablage: ein SQL für zwei Treiber. Lokal node:sqlite, auf Vercel Postgres.
// Abgeglichen wird im Speicher. Jede Anfrage fragt erst die Versionsnummer ab (meta.rev) und lädt nur neu,
// wenn eine andere Instanz geschrieben hat.
// ponytail: lädt bei fremden Änderungen alle Karten neu, gut bis einige zehntausend. Danach Vorauswahl in SQL.

const DDL = [
  'CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, data TEXT NOT NULL, created BIGINT NOT NULL, updated BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS verdicts (pair TEXT NOT NULL, person TEXT NOT NULL, confirm INTEGER, share INTEGER NOT NULL DEFAULT 0, at BIGINT NOT NULL, PRIMARY KEY (pair, person))',
  // Benachrichtigung: Adresse, Code für Bestätigen/Abmelden, ok = bestätigt, told = schon gemeldete Ereignisse.
  "CREATE TABLE IF NOT EXISTS mail (id TEXT PRIMARY KEY, email TEXT NOT NULL, code TEXT UNIQUE NOT NULL, ok INTEGER NOT NULL DEFAULT 0, asked BIGINT NOT NULL, told TEXT NOT NULL DEFAULT '')",
  'CREATE TABLE IF NOT EXISTS hits (k TEXT NOT NULL, at BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v BIGINT NOT NULL)',
];

export async function sqliteDriver(file) {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL');
  return { all: async (sql, p = []) => db.prepare(sql).all(...p), close: async () => db.close() };
}

export async function pgDriver(url) {
  const { default: pg } = await import('pg');
  pg.types.setTypeParser(20, Number); // BIGINT kommt sonst als Text; unsere Werte sind Millisekunden und Zähler
  const pool = new pg.Pool({ connectionString: url, max: 3 });
  return {
    all: async (sql, p = []) => { let i = 0; return (await pool.query(sql.replace(/\?/g, () => `$${++i}`), p)).rows; },
    close: () => pool.end(),
  };
}

export async function openStore(db) {
  for (const s of DDL) await db.all(s);
  const cache = { rev: -1, gen: 0, entries: new Map(), verdicts: new Map() };

  async function sync() {
    const rev = (await db.all("SELECT v FROM meta WHERE k = 'rev'"))[0]?.v ?? 0;
    if (rev === cache.rev) return cache;
    cache.entries.clear(); cache.verdicts.clear();
    for (const r of await db.all('SELECT id, data FROM entries')) cache.entries.set(r.id, { id: r.id, ...JSON.parse(r.data) });
    for (const r of await db.all('SELECT pair, person, confirm, share FROM verdicts')) cache.verdicts.set(`${r.pair}|${r.person}`, { confirm: r.confirm, share: r.share });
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
    cache.entries.delete(id);
    for (const k of [...cache.verdicts.keys()]) if (k.split('|')[0].split(':').includes(id)) cache.verdicts.delete(k);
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
