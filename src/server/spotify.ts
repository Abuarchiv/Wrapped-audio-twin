import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { SpotifyApi } from '@spotify/web-api-ts-sdk';
import type { AccessToken } from '@spotify/web-api-ts-sdk';
import type { NextApiRequest, NextApiResponse } from 'next';
import { homePath, isLocale } from '../domain/locales.ts';
import type { Locale } from '../domain/locales.ts';
import { getRuntime } from './runtime.ts';
import type { Store } from './store.ts';

const STATE = 'wat_spotify_state';
const GRANT = 'wat_spotify_grant';
const STATE_TTL = 600;
const GRANT_TTL = 1800;
const CALLBACK = '/api/spotify/callback/';
const random = () => randomBytes(32).toString('base64url');
const digest = (value: string) => createHash('sha256').update(value);
const cardKey = /^Bearer ([A-Za-z0-9_-]{43})$/;

interface Settings { client: string; redirect: URL; secret: Buffer }
interface Flow { state: string; verifier: string; locale: Locale; token?: string; expires: number }
interface Grant { account: string; expires: number }

function settings(): Settings | null {
  const { SPOTIFY_CLIENT_ID: client, SPOTIFY_REDIRECT_URI: uri, SPOTIFY_LOGIN_SECRET: secret } = process.env;
  if (!client || !uri || !secret || !/^[0-9a-f]{64}$/i.test(secret)) return null;
  try {
    const redirect = new URL(uri);
    const secure = redirect.protocol === 'https:' || (redirect.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(redirect.hostname));
    if (!secure || redirect.pathname !== CALLBACK || redirect.search || redirect.hash || redirect.username || redirect.password) return null;
    return { client, redirect, secret: Buffer.from(secret, 'hex') };
  } catch { return null; }
}

function seal(value: unknown, purpose: string, config: Settings): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', config.secret, iv);
  cipher.setAAD(Buffer.from(purpose));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

function unseal<T>(value: string | undefined, purpose: string, config: Settings): T | null {
  if (!value || value.length > 2000) return null;
  try {
    const bytes = Buffer.from(value, 'base64url');
    const cipher = createDecipheriv('aes-256-gcm', config.secret, bytes.subarray(0, 12));
    cipher.setAAD(Buffer.from(purpose));
    cipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString()) as T;
  } catch { return null; }
}

function cookie(name: string, value: string, seconds: number, config: Settings): string {
  return `${name}=${value}; Path=/api/; Max-Age=${seconds}; HttpOnly; SameSite=Lax${config.redirect.protocol === 'https:' ? '; Secure' : ''}`;
}

function writeCookie(res: NextApiResponse, name: string, value: string, seconds: number, config: Settings): void {
  const previous = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', [...(Array.isArray(previous) ? previous : previous ? [String(previous)] : []), cookie(name, value, seconds, config)]);
}

const credentialPurpose = (account: string) => `spotify-card:${account}`;

async function link(store: Store, account: string, token: string, config: Settings): Promise<boolean> {
  return store.linkSpotifyCard(account, digest(token).digest('hex'), seal(token, credentialPurpose(account), config));
}

function readGrant(req: NextApiRequest, config: Settings): Grant | null {
  const grant = unseal<Grant>(req.cookies[GRANT], GRANT, config);
  return grant && grant.expires > Date.now() ? grant : null;
}

/** A successful card save stands on its own if the optional Spotify link cannot be made. */
export async function connectNewSpotifyCard(req: NextApiRequest, res: NextApiResponse, store: Store, token: string): Promise<boolean | undefined> {
  const config = settings();
  if (!config || req.headers.origin !== config.redirect.origin) return;
  const grant = readGrant(req, config);
  if (!grant) return;
  writeCookie(res, GRANT, '', 0, config);
  try { return await link(store, grant.account, token, config); }
  catch { return false; }
}

async function profileAccount(code: string, verifier: string, config: Settings): Promise<string> {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'authorization_code', client_id: config.client, redirect_uri: config.redirect.href, code_verifier: verifier, code }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Spotify token exchange failed');
  const token = await response.json() as AccessToken;
  if (typeof token?.access_token !== 'string' || !token.access_token || !Number.isFinite(token.expires_in) || token.expires_in <= 0) throw new Error('Invalid Spotify token');
  const sdk = SpotifyApi.withAccessToken(config.client, token, { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8000) }) });
  const profile = await sdk.currentUser.profile();
  if (!profile || !('account_id' in profile) || typeof profile.account_id !== 'string' || !profile.account_id || profile.account_id.length > 255) throw new Error('Missing Spotify account ID');
  return createHmac('sha256', config.secret).update('spotify-account\0').update(profile.account_id).digest('hex');
}

async function callback(req: NextApiRequest, res: NextApiResponse, config: Settings): Promise<void> {
  const flow = unseal<Flow>(req.cookies[STATE], STATE, config);
  const home = homePath(flow?.locale ?? 'en');
  const failed = `${home}#/${flow?.token ? 'me' : 'key'}?spotify=error`;
  const { code, state } = req.query;
  writeCookie(res, STATE, '', 0, config);
  if (!flow || flow.expires <= Date.now() || typeof code !== 'string' || !code || code.length > 4096 || typeof state !== 'string'
      || !/^[A-Za-z0-9_-]{43}$/.test(state) || !timingSafeEqual(Buffer.from(state), Buffer.from(flow.state))) {
    res.redirect(303, failed);
    return;
  }
  try {
    const account = await profileAccount(code, flow.verifier, config);
    if (flow.token) {
      const { store } = await getRuntime();
      const linked = await link(store, account, flow.token, config);
      res.redirect(303, linked ? `${home}#/me` : `${home}#/me?spotify=conflict`);
      return;
    }
    writeCookie(res, GRANT, seal({ account, expires: Date.now() + GRANT_TTL * 1000 }, GRANT, config), GRANT_TTL, config);
    res.redirect(303, `${home}#/key?spotify=return`);
  } catch {
    res.redirect(303, failed);
  }
}

export async function spotifyRoute(req: NextApiRequest, res: NextApiResponse, action: string | undefined): Promise<void> {
  res.setHeader('Cache-Control', 'private, no-store');
  const config = settings();
  const method = req.method;
  if (action === 'status' && method === 'GET') {
    const token = cardKey.exec(req.headers.authorization ?? '')?.[1];
    const { store } = token ? await getRuntime() : { store: null };
    const card = token && store ? await store.idByToken(digest(token).digest('hex')) : null;
    res.status(200).json({ enabled: !!config, linked: !!(card && store && await store.hasSpotifyCard(card)) });
    return;
  }
  if (!config) { res.status(503).json({ error: 'Spotify sign-in is unavailable.' }); return; }
  if (action === 'callback' && method === 'GET') { await callback(req, res, config); return; }
  if (method !== 'POST' || req.headers.origin !== config.redirect.origin) { res.status(403).json({ error: 'Invalid origin or method.' }); return; }
  if (action === 'start') {
    const locale = isLocale(req.body?.locale) ? req.body.locale : 'en';
    const token = req.body?.link === true ? cardKey.exec(req.headers.authorization ?? '')?.[1] : undefined;
    if (req.body?.link === true && (!token || !(await (await getRuntime()).store.idByToken(digest(token).digest('hex'))))) {
      res.status(401).json({ error: 'Invalid card key.' });
      return;
    }
    const state = random(), verifier = random();
    const nonce = seal({ state, verifier, locale, token, expires: Date.now() + STATE_TTL * 1000 }, STATE, config);
    const authorize = new URL('https://accounts.spotify.com/authorize');
    authorize.search = new URLSearchParams({ response_type: 'code', client_id: config.client, redirect_uri: config.redirect.href,
      state, code_challenge_method: 'S256', code_challenge: digest(verifier).digest('base64url') }).toString();
    writeCookie(res, STATE, nonce, STATE_TTL, config);
    writeCookie(res, GRANT, '', 0, config);
    res.status(200).json({ url: authorize.href });
    return;
  }
  if (action === 'redeem') {
    const grant = readGrant(req, config);
    if (!grant) { res.status(401).json({ error: 'Spotify sign-in expired.' }); return; }
    const { store } = await getRuntime();
    const credential = await store.spotifyCard(grant.account);
    const token = unseal<string>(credential ?? undefined, credentialPurpose(grant.account), config);
    if (credential && !token) { res.status(503).json({ error: 'Spotify connection is unavailable.' }); return; }
    if (token) writeCookie(res, GRANT, '', 0, config);
    res.status(200).json({ token });
    return;
  }
  if (action === 'unlink') {
    const token = cardKey.exec(req.headers.authorization ?? '')?.[1];
    const { store } = await getRuntime();
    const card = token && await store.idByToken(digest(token).digest('hex'));
    if (!card) { res.status(401).json({ error: 'Invalid card key.' }); return; }
    await store.unlinkSpotifyCard(card);
    writeCookie(res, GRANT, '', 0, config);
    res.status(200).json({ ok: true });
    return;
  }
  res.status(404).json({ error: 'Unknown Spotify route.' });
}
