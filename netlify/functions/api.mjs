// Einstieg auf Netlify: eine Funktion für alle /api-Pfade (dieselbe API wie lokal und auf Vercel).
// Die Seiten selbst liegen statisch in public/.
import { openStore, pgDriver } from '../../lib/store.js';
import { createApi, HEADERS } from '../../lib/app.js';
import { mailer } from '../../lib/mail.js';

const fail = (status, error) => Response.json({ error }, { status, headers: { ...HEADERS, 'cache-control': 'no-store' } });

// Übersetzt zwischen Netlifys Request/Response und der Node-Schnittstelle, die lib/app.js erwartet.
export const asNetlifyHandler = (getApi) => async (request, context) => {
  let api;
  try { api = await getApi(); } catch (e) { console.error(e); return fail(503, 'Der Dienst ist gerade nicht erreichbar.'); }
  const hasBody = request.method === 'POST' || request.method === 'PUT';
  const body = hasBody ? await request.text() : undefined;
  if (body && body.length > 32_000) return fail(413, 'Anfrage zu groß');
  // Die Adresse des Aufrufers kommt von Netlify (context.ip), nie aus einem Header, den der Aufrufer selbst setzen kann.
  const req = { method: request.method, headers: Object.fromEntries(request.headers), socket: { remoteAddress: context?.ip || '' }, body };
  let status = 200, text = null;
  const headers = new Headers(HEADERS); // netlify.toml setzt Header nur für Dateien, nicht für Funktionen
  await api(req, {
    writeHead(code, out = {}) { status = code; for (const [k, v] of Object.entries(out)) headers.set(k, v); },
    end(value) { text = value ?? null; },
  }, new URL(request.url));
  return new Response(text, { status, headers });
};

let ready = null;
const boot = async () => {
  const dbUrl = process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL;
  if (!dbUrl) throw new Error('DATABASE_URL fehlt');
  const publicUrl = (process.env.PUBLIC_URL || process.env.URL || '').replace(/\/$/, '');
  if (!publicUrl.startsWith('https://')) throw new Error('PUBLIC_URL fehlt');
  return createApi({ store: await openStore(await pgDriver(dbUrl)), send: mailer(), publicUrl, salt: process.env.IP_SALT || dbUrl });
};

export default asNetlifyHandler(() => (ready ??= boot().catch((e) => { ready = null; throw e; })));
export const config = { path: '/api/*' };
