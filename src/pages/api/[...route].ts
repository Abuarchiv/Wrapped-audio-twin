// The one HTTP entry point for /api/*: adapts a Next.js request to the framework-neutral API in src/server/api.ts.
import type { NextApiRequest, NextApiResponse } from 'next';
import type { CreateEntryResponse, ErrorResponse } from '../../domain/types.ts';
import { getRuntime } from '../../server/runtime.ts';
import { connectNewSpotifyCard, spotifyRoute } from '../../server/spotify.ts';

// Cards are small. Next.js rejects larger or malformed JSON bodies before this handler runs.
export const config = { api: { bodyParser: { sizeLimit: '32kb' } } };

/** The caller's address: on Vercel the platform sets the forwarding header; anywhere else only the socket is trusted. */
function clientIp(req: NextApiRequest): string {
  const forwarded = process.env.VERCEL ? String(req.headers['x-forwarded-for'] ?? '').split(',')[0]?.trim() : '';
  return forwarded || req.socket.remoteAddress || '';
}

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const segments = Array.isArray(req.query.route) ? req.query.route : [];
  if (segments[0] === 'spotify' && segments.length === 2) {
    try { await spotifyRoute(req, res, segments[1]); }
    catch { res.status(503).json({ error: 'Spotify sign-in is unavailable.' }); }
    return;
  }
  let runtime;
  try {
    runtime = await getRuntime();
  } catch (e) {
    console.error(e);
    res.setHeader('cache-control', 'no-store');
    res.status(503).json({ error: 'The service is unavailable right now.', code: 'unavailable' } satisfies ErrorResponse);
    return;
  }
  const { status, body, headers } = await runtime.api({
    method: req.method ?? 'GET',
    path: `/api/${segments.join('/')}`,
    authorization: req.headers.authorization,
    ip: clientIp(req),
    body: req.body === '' ? undefined : (req.body as unknown),
  });
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  if (status === 201 && segments.length === 1 && segments[0] === 'entries' && 'token' in body && typeof body.token === 'string') {
    const spotifyLinked = await connectNewSpotifyCard(req, res, runtime.store, body.token);
    if (spotifyLinked !== undefined) { res.status(status).json({ ...body as CreateEntryResponse, spotifyLinked }); return; }
  }
  res.status(status).json(body);
}
