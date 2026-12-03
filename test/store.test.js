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

test('vercel.json setzt dieselben Sicherheits-Header wie der lokale Server', () => {
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const all = Object.fromEntries(v.headers.find((h) => h.source === '/(.*)').headers.map((h) => [h.key, h.value]));
  assert.deepEqual(all, HEADERS);
});
