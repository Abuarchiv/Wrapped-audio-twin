// Wrapped Audio Twin: lokaler Server. Node >= 22.5 (node:sqlite). Auf Vercel übernimmt api/index.js dieselbe API.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore, sqliteDriver } from './lib/store.js';
import { createApi, HEADERS } from './lib/app.js';
import { mailer } from './lib/mail.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');

export async function createApp({ dbFile = path.join(ROOT, 'data', 'twin.db'), send, publicUrl = process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 4173}` } = {}) {
  if (dbFile !== ':memory:') await mkdir(path.dirname(dbFile), { recursive: true });
  const store = await openStore(await sqliteDriver(dbFile));
  const api = createApi({ store, publicUrl, send: send || mailer({ outbox: path.join(ROOT, 'data', 'outbox.log') }) });

  const server = http.createServer(async (req, res) => {
    for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v);
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return api(req, res, url);
    return serveStatic(url.pathname, res);
  });
  server.on('close', () => store.close());
  return server;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.gz': 'application/gzip', '.jpg': 'image/jpeg', '.xml': 'application/xml; charset=utf-8' };

async function serveStatic(pathname, res) {
  let file;
  // Ordner wie /de/ liefern ihre index.html, so wie es die Hoster auch tun.
  try { file = path.normalize(path.join(PUBLIC, decodeURIComponent(pathname), path.extname(pathname) ? '' : 'index.html')); } catch { file = ''; }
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4173;
  const server = await createApp();
  server.listen(port, '127.0.0.1', () => console.log(`Wrapped Audio Twin läuft lokal: http://localhost:${port}`));
}
