// The one HTTP entry point for /api/*: adapts a Next.js request to the framework-neutral API in src/server/api.ts.
import type { NextApiRequest, NextApiResponse } from 'next';
import type { ErrorResponse } from '../../domain/types.ts';
import { getApi } from '../../server/runtime.ts';
import { waitUntil } from '../../server/wait-until.ts';

// Cards are small. Next.js rejects larger or malformed JSON bodies before this handler runs.
export const config = { api: { bodyParser: { sizeLimit: '32kb' } } };

/** The caller's address: on Vercel the platform sets the forwarding header; anywhere else only the socket is trusted. */
function clientIp(req: NextApiRequest): string {
  const forwarded = process.env.VERCEL ? String(req.headers['x-forwarded-for'] ?? '').split(',')[0]?.trim() : '';
  return forwarded || req.socket.remoteAddress || '';
}

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  let api;
  try {
    api = await getApi();
  } catch (e) {
    console.error(e);
    res.setHeader('cache-control', 'no-store');
    res.status(503).json({ error: 'The service is unavailable right now.', code: 'unavailable' } satisfies ErrorResponse);
    return;
  }
  const segments = Array.isArray(req.query.route) ? req.query.route : [];
  const { status, body, headers, after } = await api({
    method: req.method ?? 'GET',
    path: `/api/${segments.join('/')}`,
    authorization: req.headers.authorization,
    ip: clientIp(req),
    country: typeof req.headers['x-vercel-ip-country'] === 'string' ? req.headers['x-vercel-ip-country'] : undefined,
    body: req.body === '' ? undefined : (req.body as unknown),
    // Every name that came with the address, first value of each (the API ignores what it does not know, and /api/pulse
    // sends any address with a query string to the bare one so that the CDN keeps a single copy).
    query: Object.fromEntries(Object.entries(req.query).filter(([name]) => name !== 'route').map(([name, value]) => [name, Array.isArray(value) ? value[0] : value])),
  });
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  // The mails of this request go on after the answer; on a serverless host the invocation lasts until they are done.
  if (after) waitUntil(after);
  res.status(status).json(body);
}
