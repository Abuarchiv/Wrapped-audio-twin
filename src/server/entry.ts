// Validation and normalisation of a card. Everything that arrives from a browser is untrusted.
import { pointsElsewhere } from '../domain/chat.ts';
import { isLocale } from '../domain/locales.ts';
import { tidyName, tidyPlace } from '../domain/people.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import type { ClaimCard, Entry, Joined, Place, Song } from '../domain/types.ts';

export class ValidationError extends Error {
  override name = 'ValidationError';
}

const fail = (message: string): never => { throw new ValidationError(message); };
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const record = (v: unknown): Record<string, unknown> => (isRecord(v) ? v : {});

export function str(v: unknown, max: number, field: string): string | null {
  if (v == null || v === '') return null;
  if (typeof v !== 'string') return fail(`${field}: text expected`);
   
  // Half of a surrogate pair (an emoji cut in two) is no character anyone can read, and Postgres refuses it inside JSON.
  const s = v.toWellFormed().replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > max) fail(`${field}: at most ${max} characters`);
  return s || null;
}

/**
 * Text that strangers read before anyone has said hi (name, short profile text): the chat's rule applies, so a profile
 * cannot carry the link, handle or number that the chat would refuse.
 */
export function plain(v: unknown, max: number, field: string): string | null {
  const s = str(v, max, field);
  if (s && pointsElsewhere(s)) fail(`${field}: plain text only, without links, handles or numbers`);
  return s;
}

function int(v: unknown, min: number, max: number, field: string): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) fail(`${field}: whole number between ${min} and ${max} expected`);
  return n;
}

function oneOf<T extends string>(v: unknown, list: readonly T[], field: string): T | null {
  if (v == null || v === '') return null;
  return list.find((x) => x === v) ?? fail(`${field}: unknown value`);
}

function country(v: unknown, field: string): string | null {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || !/^[A-Z]{2}$/.test(v)) return fail(`${field}: two-letter country code expected`);
  return v;
}

function coordinate(v: unknown, limit: number, field: string): number | null {
  if (v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < -limit || n > limit) fail(`${field} is out of range`);
  return n;
}

function place(v: unknown, field: string, round: boolean): Place | null {
  if (v == null) return null;
  if (!isRecord(v)) return fail(`${field}: place expected`);
  const label = tidyPlace(str(v.label, 80, field));
  let lat = coordinate(v.lat, 90, `${field}: latitude`);
  let lon = coordinate(v.lon, 180, `${field}: longitude`);
  if (lat == null || lon == null) lat = lon = null;
  // A person's own location is rounded to about 10 km: precise enough for matching, not enough for an address.
  else if (round) { lat = Math.round(lat * 10) / 10; lon = Math.round(lon * 10) / 10; }
  if (!label && lat == null) return null;
  return { label, lat, lon };
}

/** A notification address, lower-cased, or null when none was given. */
export function email(v: unknown, field = 'Email for notifications'): string | null {
  const s = str(v, 254, field);
  if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) fail(`${field}: this does not look like an email address`);
  return s ? s.toLowerCase() : null;
}

function joined(v: unknown, field: string): Joined | null {
  if (v == null) return null;
  if (!isRecord(v)) return fail(`${field}: year and month expected`);
  const y = int(v.y, 2006, 2030, `${field} (year)`);
  const m = int(v.m, 1, 12, `${field} (month)`);
  return y == null ? null : { y, m }; // a month without a year carries no information
}

function list(v: unknown, max: number, field: string, itemMax = 80): string[] {
  if (v == null) return [];
  if (!Array.isArray(v)) return fail(`${field}: list expected`);
  if (v.length > max) fail(`${field}: at most ${max} items`);
  return v.map((x, i) => str(x, itemMax, `${field} ${i + 1}`)).filter((x): x is string => x !== null);
}

function song(v: unknown, field: string): Song | null {
  if (v == null) return null;
  if (!isRecord(v)) return fail(`${field}: song expected`);
  const title = str(v.title, 120, `${field} (title)`);
  const artist = str(v.artist, 120, `${field} (artist)`);
  return title ? { title, artist } : null;
}

/** "Title – Artist" or "Title - Artist". */
export function splitSong(text: string): Song {
  const [title = '', ...rest] = text.split(/\s+[–—-]\s+/);
  return { title: title.trim(), artist: rest.join(' - ').trim() || null };
}

/** Turns untrusted input into a storable card, or throws a `ValidationError` naming the first problem. */
export function normalizeEntry(input: unknown): Entry {
  if (!isRecord(input)) return fail('Card is missing');
  const s = record(input.self), c = record(input.claim), link = record(c.link), gift = record(c.gift), consent = record(input.consent);

  if (consent.adult !== true) fail('Confirm that you are at least 18');
  if (consent.store !== true) fail('Agree to your card being stored');

  const giftSong = song(c.gift, 'Gift song');
  const claim: ClaimCard = {
    country: country(c.country, "Twin's country"),
    place: place(c.place, "Twin's place", false),
    age: int(c.age, 18, 110, "Twin's age"),
    sign: oneOf(c.sign, SIGNS, "Twin's star sign"),
    listen: oneOf(c.listen, LISTEN_TIMES, "Twin's listening time"),
    joined: joined(c.joined, "Twin's join date"),
    link: {
      artists: list(link.artists, 2, 'Artists on the connection card'),
      shared: int(link.shared, 0, 50, 'Shared top artists'),
      genre: str(link.genre, 80, 'Shared genre'),
      song: song(link.song, 'Shared song'),
    },
    gift: { title: giftSong?.title ?? null, artist: giftSong?.artist ?? null, plays: int(gift.plays, 0, 100_000, 'Plays') },
  };
  const contact = str(input.contact, 120, 'Contact');
  const entry: Entry = {
    alias: tidyName(plain(input.alias, 40, 'Name')),
    // Legacy field: no longer asked for and never shown. '' means none.
    contact: contact ?? '',
    email: email(input.email, 'Email for notifications'),
    lang: isLocale(input.lang) ? input.lang : 'en',
    self: {
      country: country(s.country, 'Your country'),
      place: place(s.place, 'Your place', true),
      age: int(s.age, 18, 110, 'Your age'),
      sign: oneOf(s.sign, SIGNS, 'Your star sign'),
      listen: oneOf(s.listen, LISTEN_TIMES, 'Your listening time'),
      joined: joined(s.joined, 'Your join date'),
      artists: list(s.artists, 10, 'Your artists'),
      genres: list(s.genres, 10, 'Your genres'),
      songs: list(s.songs, 10, 'Your songs', 240).map(splitSong).filter((x) => x.title),
    },
    claim,
    // Only an explicit yes lists the card for people like this person.
    visible: input.visible === true,
    // Likewise only an explicit yes: the person who says yes for me has to have asked for it.
    advance: input.advance === true,
    bio: plain(input.bio, 160, 'Bio'),
  };

  // A card without a location is still worth storing when it carries a clue that can single someone out.
  const artistPair = new Set(claim.link.artists.map((a) => a.toLowerCase())).size === 2;
  const fullSong = (song: { title: string | null; artist: string | null } | null): boolean => Boolean(song?.title && song.artist);
  if (!claim.country && !claim.place && !artistPair && !fullSong(claim.link.song) && !fullSong(claim.gift)) {
    fail('Without a location we need two different artists, or a song with title and artist');
  }
  return entry;
}

const isEmptyFact = (v: unknown): boolean => v == null || v === '' || (Array.isArray(v) && v.length === 0);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Whether `after` only puts something where `before` had nothing: no fact that is on the card is changed or taken away.
 * "Make the match surer" asks a missing piece at a time, and each answer is one save. A save that fills an empty place
 * cannot be used to try a value against what other cards show (the empty place cannot be filled again without a change
 * that this does not count), so it does not use up the saves of the hour. Only the fields `after` carries are looked at.
 */
export function onlyFills(before: unknown, after: unknown): boolean {
  if (isObject(after) && isObject(before)) return Object.keys(after).every((key) => onlyFills(before[key], after[key]));
  if (isEmptyFact(before)) return true;
  return JSON.stringify(before) === JSON.stringify(after);
}
