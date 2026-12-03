// Einstieg auf Vercel: eine Funktion für alle /api-Pfade (siehe vercel.json). Die Seiten selbst liegen statisch in public/.
import { openStore, pgDriver } from '../lib/store.js';
import { createApi } from '../lib/app.js';
import { mailer } from '../lib/mail.js';

let ready = null;
const boot = async () => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) throw new Error('DATABASE_URL fehlt');
  const publicUrl = (process.env.PUBLIC_URL || `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL}`).replace(/\/$/, '');
  return createApi({ store: await openStore(await pgDriver(dbUrl)), send: mailer(), publicUrl, salt: process.env.IP_SALT || dbUrl });
};

export default async function handler(req, res) {
  let api;
  try { api = await (ready ??= boot()); } catch (e) {
    ready = null; console.error(e);
    res.writeHead(503, { 'content-type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: 'Der Dienst ist gerade nicht erreichbar.' }));
  }
  const url = new URL(req.url, 'http://x');
  // Die Umleitung in vercel.json reicht den ursprünglichen Pfad als ?p= durch.
  const p = url.searchParams.get('p');
  if (p != null) url.pathname = `/api/${p}`;
  return api(req, res, url);
}
