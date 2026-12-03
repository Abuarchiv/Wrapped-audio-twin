// Derselbe Test läuft gegen SQLite und, wenn TEST_DATABASE_URL gesetzt ist, gegen Postgres (so wie auf Vercel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openStore, sqliteDriver, pgDriver } from '../lib/store.js';
import { HEADERS } from '../lib/app.js';

const pg = process.env.TEST_DATABASE_URL;
const file = path.join(mkdtempSync(path.join(tmpdir(), 'wat-')), 't.db');
// Postgres: beide Instanzen teilen sich einen Pool (der Test-Server PGlite nimmt nur eine Verbindung an).
let shared = null;
const driver = async () => (pg ? (shared ??= { ...(await pgDriver(pg)), close: async () => {} }) : sqliteDriver(file));

test(`Ablage (${pg ? 'Postgres' : 'SQLite'}): zwei Instanzen sehen die Änderungen der jeweils anderen`, async () => {
  const one = await openStore(await driver()), two = await openStore(await driver());
  try {
    const id = `t-${Date.now()}`, other = `${id}-b`, pair = `${id}:${other}`, now = Date.now();
    await one.sync(); await two.sync();
    await one.insert(id, `h-${id}`, { alias: 'Ä', self: {} }, now);
    assert.equal((await two.sync()).entries.get(id).alias, 'Ä', 'zweite Instanz lädt nach');
    assert.equal(await two.idByToken(`h-${id}`), id);

    await two.insert(other, `h-${other}`, { alias: 'B', self: {} }, now);
    await two.setVerdict(pair, id, 1, 1, now);
    await one.update(id, { alias: 'neu', self: {} }, now); // schreibt mit veraltetem Stand
    const c = await one.sync();
    assert.equal(c.entries.get(other).alias, 'B', 'wer mit altem Stand schreibt, lädt danach neu');
    assert.deepEqual(c.verdicts.get(`${pair}|${id}`), { confirm: 1, share: 1 });

    await one.setMail({ id, email: 'a@b.de', code: `c-${id}`, ok: 0, asked: now, told: '' });
    await one.setMail({ ...(await two.mailByCode(`c-${id}`)), ok: 1 });
    assert.equal((await two.mail(id)).ok, 1);

    const k = `k-${id}`;
    assert.deepEqual([await one.allow(k, 2, 1000, now), await two.allow(k, 2, 1000, now), await one.allow(k, 2, 1000, now)], [true, true, false], 'Bremse gilt über Instanzen hinweg');
    assert.equal(await one.allow(k, 2, 1000, now + 2000), true, 'nach dem Zeitfenster wieder frei');

    await two.remove(id);
    const after = await one.sync();
    assert.equal(after.entries.has(id), false);
    assert.equal(after.verdicts.size ? [...after.verdicts.keys()].some((x) => x.includes(id)) : false, false, 'Urteile verschwinden mit der Karte');
    assert.equal(await one.mail(id), null);
    assert.equal(await one.purge(now + 1), 1, 'räumt alles weg, was älter ist als die Frist');
    assert.equal((await two.sync()).entries.has(other), false);
  } finally {
    await one.close(); await two.close();
  }
});

test(`Ablage (${pg ? 'Postgres' : 'SQLite'}): nach einer fremden Änderung lädt eine Instanz nur das Geänderte nach`, async () => {
  // Zählt, wie viele Karten die Datenbank an diese Instanz ausliefert (das ist bei Neon der begrenzte Datenverkehr).
  const counting = async () => { const d = await driver(); const c = { rows: 0 }; return [{ ...d, all: async (sql, p) => { const r = await d.all(sql, p); if (/^SELECT id, data/.test(sql)) c.rows += r.length; return r; } }, c]; };
  const [d1] = await counting(), [d2, seen] = await counting();
  const one = await openStore(d1), two = await openStore(d2);
  try {
    const tag = `inc-${Date.now()}`, now = Date.now(), ids = Array.from({ length: 40 }, (_, i) => `${tag}-${i}`);
    for (const id of ids) await one.insert(id, `h-${id}`, { alias: id, self: {} }, now);
    assert.equal((await two.sync()).entries.has(ids[39]), true, 'erster Abgleich lädt alles');
    const base = seen.rows;

    await one.insert(`${tag}-neu`, `h-${tag}-neu`, { alias: 'neu', self: {} }, now + 5);
    await one.update(ids[3], { alias: 'geändert', self: {} }, now + 6);
    let c = await two.sync();
    assert.equal(c.entries.get(`${tag}-neu`).alias, 'neu');
    assert.equal(c.entries.get(ids[3]).alias, 'geändert');
    // Gleiche Millisekunde wie die 40 ersten Karten wäre erlaubt (Überlappung); entscheidend: nicht noch einmal alle.
    assert.ok(seen.rows - base <= 42 + 2, `nachgeladen: ${seen.rows - base} Karten`);

    // Später, außerhalb der Überlappung: eine einzelne Änderung kostet eine Handvoll Zeilen, nicht den Bestand.
    const later = now + 10 * 60_000;
    await one.insert(`${tag}-spät`, `h-${tag}-spät`, { alias: 'spät', self: {} }, later);
    await two.sync();
    const mid = seen.rows;
    await one.update(ids[5], { alias: 'spät geändert', self: {} }, later + 1000);
    await one.setVerdict(`${ids[5]}:${ids[6]}`, ids[5], 1, 0, later + 1000);
    c = await two.sync();
    assert.equal(c.entries.get(ids[5]).alias, 'spät geändert');
    assert.deepEqual(c.verdicts.get(`${ids[5]}:${ids[6]}|${ids[5]}`), { confirm: 1, share: 0 });
    assert.ok(seen.rows - mid <= 3, `nachgeladen: ${seen.rows - mid} Karten statt aller`);

    await one.remove(ids[5]);
    c = await two.sync();
    assert.equal(c.entries.has(ids[5]), false, 'Gelöschtes verschwindet');
    assert.equal([...c.verdicts.keys()].some((k) => k.includes(ids[5])), false, 'samt Urteilen');

    // Eine Karte mit uraltem Zeitstempel (Uhr einer Instanz falsch): Die Zählung passt nicht, also wird ganz neu geladen.
    await one.insert(`${tag}-alt`, `h-${tag}-alt`, { alias: 'alt', self: {} }, 1000);
    assert.equal((await two.sync()).entries.get(`${tag}-alt`).alias, 'alt', 'nichts geht verloren');
    for (const id of [...ids, `${tag}-neu`, `${tag}-spät`, `${tag}-alt`]) await one.remove(id);
    assert.equal([...(await two.sync()).entries.keys()].some((k) => k.startsWith(tag)), false);
  } finally {
    await one.close(); await two.close();
  }
});

test('vercel.json setzt dieselben Sicherheits-Header wie der lokale Server', () => {
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const all = Object.fromEntries(v.headers.find((h) => h.source === '/(.*)').headers.map((h) => [h.key, h.value]));
  assert.deepEqual(all, HEADERS);
});
