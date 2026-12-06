// The private comparison: two cards, compared in this browser only.
// For people who already found each other (on Reddit, in a group chat …). No account, no screenshot upload, nothing
// stored on the server: the other person's card travels in the link fragment (#…), which browsers never send to a
// server, and both directions are scored with the same code the search uses.
import { pointsElsewhere } from '../domain/chat.ts';
import { buildStats, prepare, same, score, strong, uniq } from '../domain/match.ts';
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
/**
 * The link to send to the other person. Whoever has it sees the card's details, so it carries no contact.
 * It names no language: the site opens in the language of the device that receives it.
 */
export const compareLink = (origin: string, card: CompareCard): string => `${origin}/#/compare?c=${compareCode(card)}`;
/** A pasted link or bare code -> the card in it, or null when it is not one of ours. */
export function readCompareCode(pasted: string): CompareCard | null {
  const code = /(?:[?&]c=)?([A-Za-z0-9_-]{16,})\s*$/.exec(pasted.trim())?.[1];
  if (!code) return null;
  try {
    const data: unknown = JSON.parse(decode(code));
    return isRecord(data) && data.v === 1 && !('a' in data) ? cleanCard(data) : null; // a list of artists is no card
  } catch {
    return null;
  }
}

/** Most artists a taste link carries, and the longest name: the same limits as a card's own list. */
const TASTE_ARTISTS = 10, TASTE_NAME = 60;
/**
 * A list of artist names from outside (a link, a form): tidy, at most ten, none twice, none that points elsewhere. A
 * name that is a link or a number to call would be shown to the reader as the sender's words, so it is never kept.
 */
export function tasteList(names: readonly unknown[]): string[] {
  // Cut by characters, not by UTF-16 units: a name must not end in half an emoji.
  const clean = names.map((name) => (typeof name === 'string' ? Array.from(name.trim()).slice(0, TASTE_NAME).join('') : '')).filter((name) => name !== '' && !pointsElsewhere(name));
  return uniq(clean).slice(0, TASTE_ARTISTS);
}
/** Whether `tasteList` leaves something of what was typed out or shortens it: the sender is told, so the link never carries fewer names than they think. */
export function tasteCut(typed: readonly string[]): boolean {
  const asked = uniq(typed.map((name) => name.trim()).filter(Boolean)), kept = tasteList(asked);
  return kept.length < asked.length || asked.some((name) => Array.from(name).length > TASTE_NAME);
}
/**
 * "How alike do we listen?": a link that carries the artists the sender typed and nothing else (no card, no place, no
 * age), behind the "#" so no server sees it. The receiver gives their own artists and the score is made in their browser.
 */
export const tasteLink = (origin: string, artists: readonly string[]): string => `${origin}/#/compare?a=${encode(JSON.stringify({ v: 1, a: tasteList(artists) }))}`;
/** A pasted taste link or bare code -> the artists in it, or null when it is not one of ours (or names nobody). */
export function readTasteCode(pasted: string): string[] | null {
  const code = /(?:[?&]a=)?([A-Za-z0-9_-]{16,})\s*$/.exec(pasted.trim())?.[1];
  if (!code) return null;
  try {
    const data: unknown = JSON.parse(decode(code));
    const names = isRecord(data) && data.v === 1 && Array.isArray(data.a) ? tasteList(data.a) : [];
    return names.length ? names : null;
  } catch {
    return null;
  }
}
/**
 * How much two lists of top artists overlap: the artists both have (the same standard of "same artist" as the search, so
 * spelling and accents do not matter), and twice that over both lists, as a percentage. Plain arithmetic on what two people
 * typed; there is no crowd behind it and it says nothing about twins.
 */
export function tasteOverlap(mine: readonly string[], theirs: readonly string[]): { shared: string[]; percent: number } {
  const a = uniq(mine), b = uniq(theirs), shared = a.filter((name) => b.some((other) => same(name, other)));
  return { shared, percent: a.length + b.length ? Math.round(100 * 2 * shared.length / (a.length + b.length)) : 0 };
}

// The other person's card stays in this tab only and is gone when the tab closes.
const THEIRS_KEY = 'wat.theirs';
export const theirCard = {
  get(): CompareCard | null { try { const saved: unknown = JSON.parse(sessionStorage.getItem(THEIRS_KEY) ?? 'null'); return saved ? cleanCard(saved) : null; } catch { return null; } },
  set(card: CompareCard): void { try { sessionStorage.setItem(THEIRS_KEY, JSON.stringify(card)); } catch { /* private mode: the comparison then needs the link again */ } },
  clear(): void { try { sessionStorage.removeItem(THEIRS_KEY); } catch { /* nothing to clear */ } },
};

const THEIR_TASTE_KEY = 'wat.theirTaste';
/** The artists of a taste link, kept in this tab like the other person's card: the link leaves the address bar. */
export const theirTaste = {
  get(): string[] | null { try { const saved: unknown = JSON.parse(sessionStorage.getItem(THEIR_TASTE_KEY) ?? 'null'); const names = Array.isArray(saved) ? tasteList(saved) : []; return names.length ? names : null; } catch { return null; } },
  set(artists: readonly string[]): void { try { sessionStorage.setItem(THEIR_TASTE_KEY, JSON.stringify(artists)); } catch { /* private mode: the link is needed again */ } },
  clear(): void { try { sessionStorage.removeItem(THEIR_TASTE_KEY); } catch { /* nothing to clear */ } },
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
