// Unisono: lokaler Server ohne Abhängigkeiten. Node >= 22.5 (node:sqlite).
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFile, mkdir } from 'node:fs/promises';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeEntry, ValidationError } from './lib/entry.js';
import { statusFor, buildStats } from './lib/match.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const RETENTION_DAYS = 180;

export async function createApp({ dbFile = path.join(ROOT, 'data', 'unisono.db') } = {}) {
  if (dbFile !== ':memory:') await mkdir(path.dirname(dbFile), { recursive: true });
  const db = new DatabaseSync(dbFile);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS verdicts (pair TEXT NOT NULL, person TEXT NOT NULL, confirm INTEGER, share INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (pair, person));
  `);

  // Alles im Speicher, SQLite ist die Ablage. ponytail: ein Prozess, eine Kopie; bei mehreren Instanzen auf DB-Abfragen umstellen.
  const entries = new Map();
  const verdicts = new Map();
  let stats = null;
  const reload = () => {
    entries.clear(); verdicts.clear(); stats = null;
    for (const r of db.prepare('SELECT id, data FROM entries').all()) entries.set(r.id, { id: r.id, ...JSON.parse(r.data) });
    for (const r of db.prepare('SELECT * FROM verdicts').all()) verdicts.set(`${r.pair}|${r.person}`, { confirm: r.confirm, share: r.share });
  };
  const purge = () => {
    const cutoff = Date.now() - RETENTION_DAYS * 864e5;
    const old = db.prepare('SELECT id FROM entries WHERE updated < ?').all(cutoff);
    for (const { id } of old) remove(id);
  };
  const remove = (id) => {
    db.prepare('DELETE FROM entries WHERE id = ?').run(id);
    db.prepare("DELETE FROM verdicts WHERE pair LIKE ? OR pair LIKE ?").run(`${id}:%`, `%:${id}`);
    reload();
  };
  reload();
  purge();
  const purgeTimer = setInterval(purge, 864e5);
  purgeTimer.unref();

  const all = () => [...entries.values()];
  const currentStats = () => (stats ??= buildStats(all()));
  const hash = (t) => createHash('sha256').update(t).digest('hex');
  const auth = (req) => {
    const m = /^Bearer ([A-Za-z0-9_-]{30,80})$/.exec(req.headers.authorization || '');
    if (!m) return null;
    const row = db.prepare('SELECT id FROM entries WHERE token_hash = ?').get(hash(m[1]));
    return row ? entries.get(row.id) : null;
  };
  const status = (u) => statusFor(u, all(), verdicts, currentStats());

  // Einfache Bremse gegen Massen-Einträge: 8 neue Einträge pro Stunde und Adresse.
  const created = new Map();
  const allowCreate = (ip) => {
    const now = Date.now();
    const list = (created.get(ip) || []).filter((t) => now - t < 36e5);
    if (list.length >= 8) return false;
    list.push(now); created.set(ip, list);
    return true;
  };

  async function api(req, res, url) {
    const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
    try {
      if (req.method === 'POST' && url.pathname === '/api/entries') {
        if (!allowCreate(req.socket.remoteAddress)) return send(429, { error: 'Zu viele neue Einträge von dieser Verbindung. Versuch es in einer Stunde wieder.' });
        const entry = normalizeEntry(await body(req));
        const id = randomUUID(), token = randomBytes(32).toString('base64url'), now = Date.now();
        db.prepare('INSERT INTO entries VALUES (?, ?, ?, ?, ?)').run(id, hash(token), JSON.stringify(entry), now, now);
        entries.set(id, { id, ...entry }); stats = null;
        return send(201, { token });
      }
      if (!url.pathname.startsWith('/api/me')) return send(404, { error: 'Unbekannter Pfad' });
      const u = auth(req);
      if (!u) return send(401, { error: 'Dieser Schlüssel ist ungültig oder der Eintrag wurde gelöscht.' });

      if (url.pathname === '/api/me' && req.method === 'GET') {
        const { id, ...own } = u;
        return send(200, { entry: own, status: status(u) });
      }
      if (url.pathname === '/api/me' && req.method === 'PUT') {
        const entry = normalizeEntry(await body(req));
        db.prepare('UPDATE entries SET data = ?, updated = ? WHERE id = ?').run(JSON.stringify(entry), Date.now(), u.id);
        entries.set(u.id, { id: u.id, ...entry }); stats = null;
        return send(200, { ok: true });
      }
      if (url.pathname === '/api/me' && req.method === 'DELETE') {
        remove(u.id);
        return send(200, { ok: true });
      }
      if (url.pathname === '/api/me/verdict' && req.method === 'POST') {
        const b = await body(req);
        if (typeof b.pair !== 'string' || typeof b.confirm !== 'boolean' || typeof b.share !== 'boolean') return send(400, { error: 'pair, confirm und share erwartet' });
        // Nur über Paare entscheiden, die dieser Person gerade gezeigt werden.
        if (!status(u).links.some((l) => l.pair === b.pair)) return send(404, { error: 'Diese Verbindung ist nicht (mehr) sichtbar.' });
        db.prepare('INSERT INTO verdicts VALUES (?, ?, ?, ?, ?) ON CONFLICT(pair, person) DO UPDATE SET confirm = excluded.confirm, share = excluded.share, at = excluded.at')
          .run(b.pair, u.id, b.confirm ? 1 : 0, b.share && b.confirm ? 1 : 0, Date.now());
        verdicts.set(`${b.pair}|${u.id}`, { confirm: b.confirm ? 1 : 0, share: b.share && b.confirm ? 1 : 0 });
        return send(200, { status: status(u) });
      }
      return send(404, { error: 'Unbekannter Pfad' });
    } catch (e) {
      if (e instanceof ValidationError || e instanceof SyntaxError || e.code === 'TOO_LARGE') return send(400, { error: e.code === 'TOO_LARGE' ? 'Anfrage zu groß' : e.message });
      console.error(e);
      return send(500, { error: 'Interner Fehler' });
    }
  }

  const server = http.createServer(async (req, res) => {
    res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('permissions-policy', 'geolocation=(self), camera=(), microphone=()');
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return api(req, res, url);
    return serveStatic(url.pathname, res);
  });
  server.on('close', () => { clearInterval(purgeTimer); db.close(); });
  return server;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

async function serveStatic(pathname, res) {
  let file;
  try { file = path.normalize(path.join(PUBLIC, pathname === '/' ? 'index.html' : decodeURIComponent(pathname))); } catch { file = ''; }
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Nicht gefunden');
  }
}

function body(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 32_000) { const e = new Error('too large'); e.code = 'TOO_LARGE'; req.destroy(); reject(e); }
      else chunks.push(c);
    });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4173;
  const server = await createApp();
  server.listen(port, '127.0.0.1', () => console.log(`Unisono läuft lokal: http://localhost:${port}`));
}
