// The private comparison: two cards, compared in this browser only.
// For people who already found each other (on Reddit, in a group chat …). No account, no screenshot upload, nothing
// stored on the server: the other person's card travels in the link fragment (#…), which browsers never send to a
// server, and both directions are scored with the same code the search uses.
import { homePath } from '../domain/locales.ts';
import type { Locale } from '../domain/locales.ts';
import { buildStats, prepare, score, strong } from '../domain/match.ts';
import type { Score } from '../domain/match.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import type { Checks, ClaimCard, Place, SelfCard, Song } from '../domain/types.ts';

/** The part of a card the comparison needs. No alias, no contact, no email. */
export interface CompareCard { self: SelfCard; claim: ClaimCard }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const text = (v: unknown, max = 120): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const list = (v: unknown, max = 10): string[] => (Array.isArray(v) ? v.map((item) => text(item)).filter((item) => item !== null).slice(0, max) : []);

/** A song as the server stores it, or as the form holds it: "Title – Artist" on one line. */
function songOf(x: unknown): Song | null {
  if (isRecord(x)) return typeof x.title === 'string' && x.title ? { title: x.title.slice(0, 120), artist: typeof x.artist === 'string' ? x.artist.slice(0, 120) : null } : null;
  if (typeof x !== 'string' || !x.trim()) return null;
  const [title = '', ...rest] = x.split(/\s+[–—-]\s+/);
  return { title: title.trim().slice(0, 120), artist: rest.join(' - ').trim().slice(0, 120) || null };
}
function placeOf(p: unknown): Place | null {
  if (!isRecord(p)) return null;
  const lat = finite(p.lat), lon = finite(p.lon), label = text(p.label, 80);
  const onEarth = lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  return label || onEarth ? { label, lat: onEarth ? lat : null, lon: onEarth ? lon : null } : null;
}
function profileOf(o: Record<string, unknown>) {
  const year = isRecord(o.joined) ? finite(o.joined.y) : null;
  return {
    country: typeof o.country === 'string' && /^[A-Z]{2}$/.test(o.country) ? o.country : null,
    place: placeOf(o.place), age: finite(o.age),
    sign: SIGNS.find((sign) => sign === o.sign) ?? null, listen: LISTEN_TIMES.find((time) => time === o.listen) ?? null,
    joined: isRecord(o.joined) && year ? { y: year, m: finite(o.joined.m) } : null,
  };
}

/**
 * Everything decoded from a link is untrusted: only the known shape is kept, so scoring cannot break and nothing
 * unexpected is shown.
 */
export function cleanCard(x: unknown): CompareCard {
  const whole = isRecord(x) ? x : {};
  const self = isRecord(whole.self) ? whole.self : {}, claim = isRecord(whole.claim) ? whole.claim : {};
  const link = isRecord(claim.link) ? claim.link : {}, gift = isRecord(claim.gift) ? claim.gift : {};
  return {
    self: { ...profileOf(self), artists: list(self.artists), genres: list(self.genres), songs: (Array.isArray(self.songs) ? self.songs : []).map(songOf).filter((song) => song !== null).slice(0, 10) },
    claim: {
      ...profileOf(claim),
      link: { artists: list(link.artists, 2), shared: finite(link.shared), genre: text(link.genre, 80), song: songOf(link.song) },
      gift: { ...(songOf(gift) ?? { title: null, artist: null }), plays: finite(gift.plays) },
    },
  };
}

// base64url of UTF-8, so the code survives being pasted into a chat.
const encode = (plain: string): string => btoa(Array.from(new TextEncoder().encode(plain), (byte) => String.fromCharCode(byte)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (code: string): string => new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export const compareCode = (card: CompareCard): string => encode(JSON.stringify({ v: 1, self: card.self, claim: card.claim }));
/** The link to send to the other person. Whoever has it sees the card's details, so it carries no contact. */
export const compareLink = (origin: string, locale: Locale, card: CompareCard): string => `${origin}${homePath(locale)}#/compare?c=${compareCode(card)}`;
/** A pasted link or bare code -> the card in it, or null when it is not one of ours. */
export function readCompareCode(pasted: string): CompareCard | null {
  const code = /(?:[?&]c=)?([A-Za-z0-9_-]{16,})\s*$/.exec(pasted.trim())?.[1];
  if (!code) return null;
  try {
    const data: unknown = JSON.parse(decode(code));
    return isRecord(data) && data.v === 1 ? cleanCard(data) : null;
  } catch {
    return null;
  }
}

// The other person's card stays in this tab only and is gone when the tab closes.
const THEIRS_KEY = 'wat.theirs';
export const theirCard = {
  get(): CompareCard | null { try { const saved: unknown = JSON.parse(sessionStorage.getItem(THEIRS_KEY) ?? 'null'); return saved ? cleanCard(saved) : null; } catch { return null; } },
  set(card: CompareCard): void { try { sessionStorage.setItem(THEIRS_KEY, JSON.stringify(card)); } catch { /* private mode: the comparison then needs the link again */ } },
  clear(): void { try { sessionStorage.removeItem(THEIRS_KEY); } catch { /* nothing to clear */ } },
};

export interface Direction {
  /** The outcome per field of one person's twin card, measured against the other person. */
  checks: Checks;
  /** Whether the twin card carries anything that could be checked. */
  empty: boolean;
}
export interface Comparison {
  /** `contra`: fields disagree. `both`: each card points at the other. `one`: one direction is clear. `thin`: too little to say. */
  verdict: 'contra' | 'both' | 'one' | 'thin';
  /** The fields that disagree, in either direction. */
  contradicting: string[];
  /** How many rare clues (music, the month someone joined) agree, both directions added. */
  rare: number;
  /** My twin card against the other person, and their twin card against me. */
  outbound: Direction;
  inbound: Direction;
}

/** Scores both directions by the standard the search uses. There is no crowd to estimate from: priors only. */
export function compareCards(mine: CompareCard, theirs: CompareCard): Comparison {
  const stats = buildStats([]);
  const out = score(prepare(mine, stats), theirs), inn = score(prepare(theirs, stats), mine);
  const direction = (result: Score): Direction => ({ checks: Object.fromEntries(result.fields.map((field) => [field.f, field.o])), empty: result.fields.length === 0 });
  // The genre name depends on the app language, so two twins may see different words: no contradiction.
  const contradicting = [...new Set([...out.fields, ...inn.fields].filter((field) => field.o === 'disagree' && field.f !== 'cardGenre').map((field) => field.f))];
  const strongOut = strong(out, 2), strongIn = strong(inn, 2);
  return {
    verdict: contradicting.length ? 'contra' : strongOut && strongIn ? 'both' : strongOut || strongIn ? 'one' : 'thin',
    contradicting, rare: out.rareAgree + inn.rareAgree, outbound: direction(out), inbound: direction(inn),
  };
}
