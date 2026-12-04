// Wires the API to its surroundings, once per server instance: database, mail delivery, public address.
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createApi } from './api.ts';
import type { Api } from './api.ts';
import { mailer } from './mail.ts';
import { openStore, pgDriver, sqliteDriver } from './store.ts';
import type { Store } from './store.ts';

type Env = Record<string, string | undefined>;

/** Origin for links in emails. Configured, or the address the host reports for this deployment. Never a request header. */
export function resolvePublicUrl(env: Env = process.env): string {
  const hosted = env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL;
  return (env.PUBLIC_URL || (hosted ? `https://${hosted}` : `http://localhost:${env.PORT || 4173}`)).replace(/\/$/, '');
}

interface Runtime { api: Api; store: Store }

async function boot(env: Env = process.env): Promise<Runtime> {
  const publicUrl = resolvePublicUrl(env);
  const dbUrl = env.DATABASE_URL || env.POSTGRES_URL;
  if (dbUrl) {
    const store = await openStore(await pgDriver(dbUrl, env));
    return { store, api: createApi({ store, send: mailer(), publicUrl, salt: env.IP_SALT || dbUrl }) };
  }
  // Without a database URL only a development server may fall back to a local file. A hosted instance must not:
  // its disk is ephemeral, and cards would silently disappear. SQLITE_FILE opts in explicitly (end-to-end tests).
  const file = env.SQLITE_FILE || (env.NODE_ENV === 'production' ? '' : path.join(process.cwd(), 'data', 'twin.db'));
  if (!file) throw new Error('DATABASE_URL is not set');
  if (file !== ':memory:') await mkdir(path.dirname(file), { recursive: true });
  const outbox = path.join(file === ':memory:' ? path.join(process.cwd(), 'data') : path.dirname(file), 'outbox.log');
  const store = await openStore(await sqliteDriver(file));
  return { store, api: createApi({ store, send: mailer({ outbox }), publicUrl, salt: env.IP_SALT || 'local' }) };
}

// One instance per process. Development reloads modules on every edit, so the promise also lives on globalThis there;
// otherwise each reload would open the database again.
const cache = globalThis as typeof globalThis & { __watRuntime?: Promise<Runtime> | undefined };

/** The API of this server instance. A failed start is not cached, so the next request tries again. */
export function getRuntime(): Promise<Runtime> {
  cache.__watRuntime ??= boot().catch((e: unknown) => { cache.__watRuntime = undefined; throw e; });
  return cache.__watRuntime;
}

export const getApi = async (): Promise<Api> => (await getRuntime()).api;
