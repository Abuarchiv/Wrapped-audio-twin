// A real HTTP server around the framework-neutral API, backed by an in-memory SQLite database, or, with
// TEST_DATABASE_URL set, by a schema of its own in that Postgres (the database production runs on).
// Tests talk to it with fetch, exactly as a browser would talk to the Next.js route.
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApi } from '../../src/server/api.ts';
import { mailer } from '../../src/server/mail.ts';
import type { Mail, Mailer } from '../../src/server/mail.ts';
import { openStore, pgDriver, sqliteDriver } from '../../src/server/store.ts';
import type { Store } from '../../src/server/store.ts';
import { ownSchema, TEST_DATABASE_URL } from './database.ts';

export interface TestServer {
  base: string;
  /** Sends a JSON request and returns status, parsed body and headers. */
  call<T = Record<string, unknown>>(method: string, path: string, body?: unknown, token?: string): Promise<{ code: number; json: T; headers: Headers }>;
  close(): Promise<void>;
  /** The database behind it, for what no route shows (such as flags kept for review). */
  store: Store;
  /** Waits until the mails that went out behind the answers so far are all done (with `answerFirst`; otherwise they are done when the answer arrives). */
  settled(): Promise<void>;
}

/** An empty store. On Postgres every call gets a schema of its own, so tests do not see each other's cards. */
async function emptyStore(): Promise<{ store: Store; dispose(): Promise<void> }> {
  if (!TEST_DATABASE_URL) { const store = await openStore(await sqliteDriver(':memory:')); return { store, dispose: () => store.close() }; }
  const own = await ownSchema(TEST_DATABASE_URL);
  const store = await openStore(await pgDriver(own.url));
  return { store, dispose: async () => { await store.close(); await own.drop(); } };
}

/**
 * `answerFirst`: the answer goes out as the API hands it over, with the mails still on their way, as on the real host. By
 * default the answer waits for them, so that a test can count the mails right after the call.
 * `wrap`: the store as the API sees it, for a test that holds a request at one of its steps (on SQLite and Postgres alike).
 */
export async function startApi({ send, publicUrl = 'http://localhost:4173', answerFirst = false, salt, cardsPerHour, wrap }: { send?: (mail: Mail) => Promise<void>; publicUrl?: string; answerFirst?: boolean; salt?: string; cardsPerHour?: number; wrap?: (store: Store) => Store } = {}): Promise<TestServer> {
  const { store, dispose } = await emptyStore();
  const delivery: Mailer = send ? Object.assign(send, { ready: true }) : mailer();
  const api = createApi({ store: wrap ? wrap(store) : store, send: delivery, publicUrl, ...(salt === undefined ? {} : { salt }), ...(cardsPerHour === undefined ? {} : { cardsPerHour }) });
  const pending = new Set<Promise<void>>();
  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const text = Buffer.concat(chunks).toString('utf8');
    const { status, body, headers, after } = await api({
      method: req.method ?? 'GET',
      path: new URL(req.url ?? '/', 'http://localhost').pathname,
      query: Object.fromEntries(new URL(req.url ?? '/', 'http://localhost').searchParams),
      authorization: req.headers.authorization,
      ip: req.socket.remoteAddress ?? '',
      // As on Vercel: the host names the connection's country in a header.
      country: typeof req.headers['x-vercel-ip-country'] === 'string' ? req.headers['x-vercel-ip-country'] : undefined,
      body: text ? (JSON.parse(text) as unknown) : undefined,
    });
    if (after) { pending.add(after); void after.finally(() => pending.delete(after)); if (!answerFirst) await after; }
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers });
    res.end(JSON.stringify(body));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    base, store,
    async settled() { while (pending.size) await Promise.all([...pending]); },
    async call<T>(method: string, path: string, body?: unknown, token?: string) {
      const res = await fetch(base + path, {
        method,
        headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { code: res.status, json: (await res.json()) as T, headers: res.headers };
    },
    async close() {
      await Promise.all([...pending]);
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await dispose();
    },
  };
}
