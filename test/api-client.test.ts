import test from 'node:test';
import assert from 'node:assert/strict';
import { api, ApiError } from '../src/client/api.ts';
import { session } from '../src/client/session.ts';

const KEY = 'k'.repeat(43);

function browser(answer: () => Response): { calls: () => number } {
  const store = new Map<string, string>();
  let calls = 0;
  Object.assign(globalThis, {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    document: { cookie: '' },
    fetch: async () => { calls++; return answer(); },
  });
  return { calls: () => calls };
}

test('the page and its header asking in the same moment share one request; a later look is a new one', async () => {
  const b = browser(() => new Response(JSON.stringify({ code: 'unauthorized', error: 'no' }), { status: 401 }));
  session.set(KEY);
  const looks = await Promise.allSettled([api.me(), api.me()]);
  assert.equal(b.calls(), 1);
  for (const look of looks) assert.ok(look.status === 'rejected' && look.reason instanceof ApiError && look.reason.status === 401);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await api.me().catch(() => undefined);
  assert.equal(b.calls(), 2);
});
