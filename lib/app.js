// Die API, unabhängig davon, wo sie läuft: lokal hinter server.js, auf Vercel hinter api/index.js.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { normalizeEntry, email as normalizeEmail, ValidationError } from './entry.js';
import { statusFor, buildStats } from './match.js';
import { mailText } from './mail.js';

const RETENTION_DAYS = 180;
const hash = (t) => createHash('sha256').update(t).digest('hex');
const other = (pair, id) => pair.split(':').find((x) => x !== id);

// 'wasm-unsafe-eval' braucht die Texterkennung für Screenshots; sie läuft nur im Browser.
export const HEADERS = {
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'permissions-policy': 'geolocation=(self), camera=(), microphone=()',
};

// Der Zähler der Startseite ist für alle gleich und darf ein paar Minuten alt sein: Netlifys CDN beantwortet ihn selbst,
// statt für jeden Besuch die Funktion und die Datenbank zu wecken. Der Browser fragt jedes Mal nach.
const PULSE_CACHE = { 'cache-control': 'public, max-age=0, must-revalidate', 'netlify-cdn-cache-control': 'public, durable, max-age=300, stale-while-revalidate=3600', 'vercel-cdn-cache-control': 'public, s-maxage=300, stale-while-revalidate=3600' };

export function createApi({ store, send, publicUrl, salt = '' }) {
  let derived = { gen: -1 }, lastPurge = 0;

  return async function api(req, res, url) {
    const reply = (code, body, extra) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra }); res.end(JSON.stringify(body)); };
    try {
      const now = Date.now();
      if (now - lastPurge > 864e5) { lastPurge = now; await store.purge(now - RETENTION_DAYS * 864e5); }
      const db = await store.sync();
      const all = () => [...db.entries.values()];
      const d = () => (derived.gen === db.gen ? derived : (derived = { gen: db.gen }));
      const status = (u) => statusFor(u, all(), db.verdicts, (d().stats ??= buildStats(all())));
      // Hinter Vercel steht die echte Adresse im Header, lokal im Socket. Gespeichert wird nur ein Hash, für höchstens 24 Stunden.
      const ip = hash(`${salt}|${(process.env.VERCEL && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket?.remoteAddress || ''}`).slice(0, 24);
      const trySend = async (mail) => { try { await send(mail); return true; } catch (e) { console.error(e.message); return false; } };

      // Adresse neu oder geändert: Bestätigungslink schicken. Ohne Klick darauf geht nie eine weitere Mail raus.
      async function syncMail(u) {
        const row = await store.mail(u.id);
        if (!u.email) { if (row) await store.delMail(u.id); return null; }
        if (row?.email === u.email && row.ok) return 'ok';
        const m = { id: u.id, email: u.email, code: row?.email === u.email ? row.code : randomBytes(24).toString('base64url'), ok: 0, asked: now, told: '' };
        await store.setMail(m);
        if (!(await store.allow(`m:${ip}`, 5, 36e5, now))) return 'limit';
        return (await trySend(mailText(u.lang, 'confirm', publicUrl, m.code, m.email))) ? 'asked' : 'failed';
      }
      // Jedes Ereignis höchstens einmal, und nur, wenn die Person die Verbindung auf ihrer Seite auch sieht.
      async function tell(id, pair, kind) {
        const u = db.entries.get(id), row = u && (await store.mail(id));
        if (!row?.ok || row.told.split(' ').includes(`${pair}:${kind}`)) return;
        const l = status(u).links.find((x) => x.pair === pair);
        if (!l || (kind === 'open' && !l.contact)) return;
        if (await trySend(mailText(u.lang, kind, publicUrl, row.code, row.email))) await store.setMail({ ...row, told: `${row.told} ${pair}:${kind}`.trim() });
      }
      const tellLinks = async (u) => { for (const l of status(u).links) await tell(other(l.pair, u.id), l.pair, 'match'); };

      if (req.method === 'POST' && url.pathname === '/api/entries') {
        const entry = normalizeEntry(await readBody(req));
        if (!(await store.allow(`c:${ip}`, 8, 36e5, now))) return reply(429, { error: 'Zu viele neue Einträge von dieser Verbindung. Versuch es in einer Stunde wieder.' });
        const id = randomUUID(), token = randomBytes(32).toString('base64url');
        await store.insert(id, hash(token), entry, now);
        const u = db.entries.get(id), mail = await syncMail(u);
        await tellLinks(u);
        return reply(201, { token, mail });
      }
      if (req.method === 'GET' && url.pathname === '/api/pulse') return reply(200, { ...(d().pulse ??= pulseOf(db.entries)), mail: send.ready !== false }, PULSE_CACHE);
      // Bestätigen und Abmelden laufen über POST, damit Mail-Scanner, die Links vorab öffnen, nichts auslösen.
      if (req.method === 'POST' && url.pathname === '/api/mail') {
        const b = await readBody(req);
        const row = typeof b.code === 'string' && b.code.length < 80 ? await store.mailByCode(b.code) : null;
        if (!row) return reply(404, { error: 'Dieser Link ist nicht mehr gültig.' });
        if (b.action === 'stop') {
          await store.delMail(row.id);
          const u = db.entries.get(row.id);
          if (u) { const { id, ...own } = u; await store.update(id, { ...own, email: null }, now); }
          return reply(200, { state: 'stopped' });
        }
        await store.setMail({ ...row, ok: 1 });
        // Both people search, rarely at the same time: a match found before the address was confirmed is reported now.
        const u = db.entries.get(row.id);
        if (u) for (const l of status(u).links) await tell(u.id, l.pair, 'match');
        return reply(200, { state: 'ok' });
      }
      if (!url.pathname.startsWith('/api/me')) return reply(404, { error: 'Unbekannter Pfad' });

      const m = /^Bearer ([A-Za-z0-9_-]{30,80})$/.exec(req.headers.authorization || '');
      const u = m && db.entries.get(await store.idByToken(hash(m[1])));
      if (!u) return reply(401, { error: 'Dieser Schlüssel ist ungültig oder der Eintrag wurde gelöscht.' });

      if (url.pathname === '/api/me' && req.method === 'GET') {
        const { id, ...own } = u, row = await store.mail(id);
        return reply(200, { entry: own, status: status(u), mail: row ? (row.ok ? 'ok' : 'asked') : null });
      }
      if (url.pathname === '/api/me' && req.method === 'PUT') {
        const entry = normalizeEntry(await readBody(req));
        await store.update(u.id, entry, now);
        const fresh = db.entries.get(u.id), mail = await syncMail(fresh);
        await tellLinks(fresh);
        return reply(200, { ok: true, mail });
      }
      if (url.pathname === '/api/me' && req.method === 'DELETE') {
        await store.remove(u.id);
        return reply(200, { ok: true });
      }
      // "Tell me when my twin shows up": add, change or remove only the notification address, without resending the card.
      if (url.pathname === '/api/me/email' && req.method === 'PUT') {
        if (send.ready === false) return reply(409, { error: 'E-Mail-Bescheid ist gerade nicht verfügbar.' });
        const b = await readBody(req);
        const { id, ...own } = u;
        await store.update(id, { ...own, email: normalizeEmail(b.email, 'E-Mail für den Bescheid') }, now);
        return reply(200, { mail: await syncMail(db.entries.get(id)) });
      }
      if (url.pathname === '/api/me/verdict' && req.method === 'POST') {
        const b = await readBody(req);
        if (typeof b.pair !== 'string' || typeof b.confirm !== 'boolean' || typeof b.share !== 'boolean') return reply(400, { error: 'pair, confirm und share erwartet' });
        // Nur über Paare entscheiden, die dieser Person gerade gezeigt werden.
        if (!status(u).links.some((l) => l.pair === b.pair)) return reply(404, { error: 'Diese Verbindung ist nicht (mehr) sichtbar.' });
        await store.setVerdict(b.pair, u.id, b.confirm ? 1 : 0, b.share && b.confirm ? 1 : 0, now);
        const st = status(u);
        if (b.confirm) await tell(other(b.pair, u.id), b.pair, st.links.find((l) => l.pair === b.pair)?.contact ? 'open' : 'yes');
        return reply(200, { status: st });
      }
      return reply(404, { error: 'Unbekannter Pfad' });
    } catch (e) {
      if (e instanceof ValidationError || e instanceof SyntaxError || e.code === 'TOO_LARGE') return reply(400, { error: e.code === 'TOO_LARGE' ? 'Anfrage zu groß' : e.message });
      console.error(e);
      return reply(500, { error: 'Interner Fehler' });
    }
  };
}

// Öffentlich und anonym: wie viele Karten warten, und grob wo. Orte landen in 5°-Zellen (mehrere hundert Kilometer),
// gezeigt wird nur die Zellenmitte, höchstens 40 Zellen. Einzelne Einträge sind daraus nicht ablesbar.
function pulseOf(entries) {
  const cells = new Map();
  for (const e of entries.values()) {
    const p = e.self.place;
    if (p?.lat == null) continue;
    const key = `${Math.floor(p.lon / 5) * 5 + 2.5},${Math.floor(p.lat / 5) * 5 + 2.5}`;
    cells.set(key, (cells.get(key) || 0) + 1);
  }
  const top = [...cells].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, n]) => [...k.split(',').map(Number), Math.min(1, Math.round((0.55 + n * 0.15) * 100) / 100)]);
  return { entries: entries.size, cells: top };
}

const tooLarge = () => Object.assign(new Error('too large'), { code: 'TOO_LARGE' });
function readBody(req) {
  // Vercel liest den Body selbst und legt ihn als req.body ab; lokal kommt er als Strom.
  if (req.body !== undefined) {
    const b = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : req.body;
    const obj = typeof b === 'string' ? JSON.parse(b || '{}') : b ?? {};
    if (JSON.stringify(obj).length > 32_000) throw tooLarge();
    return obj;
  }
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 32_000) { req.destroy(); reject(tooLarge()); } else chunks.push(c);
    });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
