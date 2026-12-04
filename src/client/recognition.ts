// The recognition link: "Is this you?". What Wrapped told the sender about their twin (place, age, sign, listening
// time, join date, the first connection artist) travels in the link's fragment, after the "#", which no browser sends
// to a server. Nothing is stored and nothing is looked up: the page that opens reads the link and asks one person.
// Only the twin's side of a card goes in, never the second connection artist (the proof that tells the real twin from
// a guesser) and never anything about the sender.
import { checkMessage } from '../domain/chat.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import type { ListenTime, Sign } from '../domain/types.ts';
import type { Locale } from '../domain/locales.ts';
import type { Messages } from '../i18n/index.ts';
import { monthName } from './cards.ts';
import { JOIN_YEARS } from './draft.ts';
import type { Draft, SelfDraft } from './draft.ts';
import { PUBLIC_HOST } from './invite.ts';
import { COUNTRIES, placeText } from './places.ts';
import type { PosterClaim } from './poster-text.ts';

export interface Clues {
  place: string | null;
  /** ISO 3166-1 alpha-2, so the reader sees the country in their own language. */
  country: string | null;
  age: number | null;
  sign: Sign | null;
  listen: ListenTime | null;
  joined: { y: number; m: number | null } | null;
  /** The first connection artist. */
  artist: string | null;
}

const PLACE_MAX = 80, ARTIST_MAX = 60;

/** The clues a twin card carries, or null when it carries none. The twin's side only: the card's owner never appears. */
export function cluesOfClaim(claim: PosterClaim): Clues | null {
  // Storage drops empty artist slots, so a lone artist could be the second one: only a pair names the first.
  const artists = claim.link?.artists ?? [];
  const clues: Clues = {
    place: claim.place?.label?.trim() || null, country: claim.country ?? null, age: claim.age ?? null, sign: claim.sign ?? null, listen: claim.listen ?? null,
    joined: claim.joined ? { y: claim.joined.y, m: claim.joined.m ?? null } : null,
    artist: artists.length >= 2 ? artists[0]?.trim() || null : null,
  };
  return Object.values(clues).some((value) => value !== null) ? clues : null;
}

/** The link to send. It always points at the public site, also when it is made on a preview or a local build, and names no language: it opens in the reader's. */
export function recognitionLink(clues: Clues): string {
  const query = new URLSearchParams();
  if (clues.place) query.set('p', clues.place);
  if (clues.country) query.set('c', clues.country);
  if (clues.age !== null) query.set('a', String(clues.age));
  if (clues.sign) query.set('s', clues.sign);
  if (clues.listen) query.set('l', clues.listen);
  if (clues.joined) query.set('j', clues.joined.m ? `${clues.joined.y}-${clues.joined.m}` : String(clues.joined.y));
  if (clues.artist) query.set('r', clues.artist);
  return `https://${PUBLIC_HOST}/#/you?${query}`;
}

/** Text from a link: no control or direction characters, no markup, nothing the chat would refuse (links, handles, numbers to call), not long. */
function plain(value: string | null, max: number): string | null {
  const text = (value ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!text || [...text].length > max || /[<>]/.test(text)) return null;
  return checkMessage(text);
}
/** A whole number written with digits only, within its range. */
function whole(value: string | null, min: number, max: number): number | null {
  if (value === null || !/^\d{1,4}$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

/**
 * What a link says, or null when nothing in it is usable. Everything here arrives from a stranger: each fact is
 * checked on its own and a fact that fails is left out, so one bad field cannot hide the rest or reach the screen.
 */
export function readRecognition(params: URLSearchParams): Clues | null {
  const country = params.get('c');
  const sign = SIGNS.find((name) => name === params.get('s')) ?? null;
  const listen = LISTEN_TIMES.find((name) => name === params.get('l')) ?? null;
  const when = /^(\d{4})(?:-(\d{1,2}))?$/.exec(params.get('j') ?? '');
  const year = whole(when?.[1] ?? null, JOIN_YEARS.first, JOIN_YEARS.last);
  const month = when?.[2] === undefined ? null : whole(when[2], 1, 12);
  const clues: Clues = {
    place: plain(params.get('p'), PLACE_MAX),
    country: country !== null && /^[A-Z]{2}$/.test(country) && COUNTRIES.includes(country) ? country : null,
    age: whole(params.get('a'), 18, 110), sign, listen,
    // A month that is not one drops the whole date, not just the month: half a date would say something nobody wrote.
    joined: year !== null && (when?.[2] === undefined || month !== null) ? { y: year, m: month } : null,
    artist: plain(params.get('r'), ARTIST_MAX),
  };
  return Object.values(clues).some((value) => value !== null) ? clues : null;
}

/**
 * "That's me": the clues are what Wrapped said about this person, so they become the reader's own details. The facts
 * the link names replace the same facts in the draft (the old coordinates go with an old place); everything else, and
 * the card about their own twin, stays as it was. The artist is not carried: it is a clue to recognise oneself by, and
 * the reader's own connection card says which artists they really see.
 */
export function withClues(draft: Draft, clues: Clues): Draft {
  const self = { ...draft.self };
  if (clues.place !== null) { self.place = clues.place; self.geo = null; }
  if (clues.country !== null) self.country = clues.country;
  if (clues.age !== null) self.age = String(clues.age);
  if (clues.sign !== null) self.sign = clues.sign;
  if (clues.listen !== null) self.listen = clues.listen;
  if (clues.joined !== null) { self.jy = String(clues.joined.y); self.jm = clues.joined.m === null ? '' : String(clues.joined.m); }
  return { ...draft, self };
}

/** What a draft says about its own person, as one line: where the link's details are shown to the person who said "That's me". */
export function ownFacts(self: SelfDraft, t: Pick<Messages, 'signs' | 'listens'>, locale: Locale): string {
  const sign = SIGNS.indexOf(self.sign as Sign), listen = LISTEN_TIMES.indexOf(self.listen as ListenTime);
  return [
    placeText(self.place, self.country, locale), self.age,
    sign >= 0 ? t.signs[sign] : '', listen >= 0 ? t.listens[listen] : '',
    self.jy ? `${self.jm ? `${monthName(Number(self.jm), locale)} ` : ''}${self.jy}` : '',
  ].filter(Boolean).join(', ');
}
