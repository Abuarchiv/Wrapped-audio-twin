// Wires the API to its surroundings, once per server instance: database, mail delivery, public address.
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createApi } from './api.ts';
import type { Api } from './api.ts';
import { mailer } from './mail.ts';
import { openStore, pgDriver, sqliteDriver } from './store.ts';

type Env = Record<string, string | undefined>;

/** Origin for links in emails. Configured, or the address the host reports for this deployment. Never a request header. */
export function resolvePublicUrl(env: Env = process.env): string {
  const hosted = env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL;
  return (env.PUBLIC_URL || (hosted ? `https://${hosted}` : `http://localhost:${env.PORT || 4173}`)).replace(/\/$/, '');
}

async function boot(env: Env = process.env): Promise<Api> {
  const publicUrl = resolvePublicUrl(env);
  const dbUrl = env.DATABASE_URL || env.POSTGRES_URL;
  if (dbUrl) {
    return createApi({ store: await openStore(await pgDriver(dbUrl, env)), send: mailer(), publicUrl, salt: env.IP_SALT || dbUrl });
  }
  // Without a database URL only a development server may fall back to a local file. A hosted instance must not:
  // its disk is ephemeral, and cards would silently disappear. SQLITE_FILE opts in explicitly (end-to-end tests).
  const file = env.SQLITE_FILE || (env.NODE_ENV === 'production' ? '' : path.join(process.cwd(), 'data', 'twin.db'));
  if (!file) throw new Error('DATABASE_URL is not set');
  if (file !== ':memory:') await mkdir(path.dirname(file), { recursive: true });
  const outbox = path.join(file === ':memory:' ? path.join(process.cwd(), 'data') : path.dirname(file), 'outbox.log');
  return createApi({ store: await openStore(await sqliteDriver(file)), send: mailer({ outbox }), publicUrl, salt: env.IP_SALT || 'local', cardsPerHour: Number(env.E2E_CARDS_PER_HOUR) || undefined, mailsPerHour: Number(env.E2E_MAILS_PER_HOUR) || undefined, pulsePerHour: Number(env.E2E_PULSE_PER_HOUR) || undefined });
}

// One instance per process. Development reloads modules on every edit, so the promise also lives on globalThis there;
// otherwise each reload would open the database again.
const cache = globalThis as typeof globalThis & { __watApi?: Promise<Api> | undefined };

/** The API of this server instance. A failed start is not cached, so the next request tries again. */
export function getApi(): Promise<Api> {
  cache.__watApi ??= boot().catch((e: unknown) => { cache.__watApi = undefined; throw e; });
  return cache.__watApi;
}
