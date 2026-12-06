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
import { JOIN_YEARS } from './draft.ts';
import type { Draft, SelfDraft } from './draft.ts';
import { PUBLIC_HOST } from './invite.ts';
import { youPath } from '../domain/locales.ts';
import { COUNTRIES, cityName, placeText } from './places.ts';
import type { PlaceIndex } from './places.ts';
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

/**
 * The link to send. It always points at the public site, also when it is made on a preview or a local build. It names the
 * language of the post that carries it (the twin's), and only that: the preview a chat builds from it is read from the path,
 * because the clues after the "#" never reach a server, and a preview in the language of the post is the one the twin
 * can read. The language is no clue the post does not already give: the text beside the link is written in it.
 */
export function recognitionLink(clues: Clues, locale: Locale): string {
  const query = new URLSearchParams();
  if (clues.place) query.set('p', clues.place);
  if (clues.country) query.set('c', clues.country);
  if (clues.age !== null) query.set('a', String(clues.age));
  if (clues.sign) query.set('s', clues.sign);
  if (clues.listen) query.set('l', clues.listen);
  if (clues.joined) query.set('j', clues.joined.m ? `${clues.joined.y}-${clues.joined.m}` : String(clues.joined.y));
  if (clues.artist) query.set('r', clues.artist);
  return `https://${PUBLIC_HOST}${youPath(locale)}#/you?${query}`;
}

/**
 * Control, direction and other invisible format characters become spaces, except the two joiners: they hold an emoji
 * sequence ("👨‍🎤") or a Persian or Indic name together, and stripping them would turn those into something else.
 */
const JOINERS = /[\u200C\u200D]/g;
const invisible = (char: string): string => (/[\u200C\u200D]/.test(char) ? char : ' ');
/** Text from a link: no control or direction characters, no markup, nothing the chat would refuse (links, handles, numbers to call), not long. */
function plain(value: string | null, max: number): string | null {
  const text = (value ?? '').replace(/[\p{Cc}\p{Cf}]/gu, invisible).replace(/\s+/g, ' ').trim();
  if (!text || [...text].length > max || /[<>]/.test(text)) return null;
  // The joiners are invisible, so "evil\u200D.com" would slip past the link filter that reads "evil.com": it looks at the text without them.
  return checkMessage(text.replace(JOINERS, '')) === null ? null : text;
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
 * A place from a link is shown, and carried over, only when it is a city we know (in the country the link names, if it
 * names one): a link can say anything in 80 characters, and a sentence in the place row would read as if Wrapped had
 * printed it. The caller loads the cities the place could be filed under first (`index.ensure`). The place then reads
 * in the reader's language, and a link that names a city but no country gets the city's.
 */
export function verifyPlace(clues: Clues, index: PlaceIndex, locale: Locale): Clues {
  if (clues.place === null) return clues;
  const city = index.resolve(clues.place, clues.country);
  const same = city !== null && (clues.country === null || city.cc === clues.country);
  return { ...clues, place: same ? cityName(city, locale) : null, country: same ? city.cc : clues.country };
}

/** The reader's own details that "That's me" fills in. */
export type Carried = Partial<Pick<SelfDraft, 'place' | 'country' | 'age' | 'sign' | 'listen' | 'jy'>>;

/**
 * What a link may fill in as the reader's own details. The join month stays out on purpose: matching treats a month
 * that two cards share as a rare detail, and the clues in a link are the sender's claim word for word, so a person who
 * tapped "That's me" without being the twin would otherwise agree with the sender's card on every detail, rare ones
 * included. The reader types the month from their own memory. The first artist is not carried either: it is a clue to
 * recognise oneself by, and the reader's own connection card says which artists they really see.
 */
export function carriedOf(clues: Clues): Carried {
  const carried: Carried = {};
  if (clues.place !== null) carried.place = clues.place;
  if (clues.country !== null) carried.country = clues.country;
  if (clues.age !== null) carried.age = String(clues.age);
  if (clues.sign !== null) carried.sign = clues.sign;
  if (clues.listen !== null) carried.listen = clues.listen;
  if (clues.joined !== null) carried.jy = String(clues.joined.y);
  return carried;
}

/**
 * "That's me": the clues are what Wrapped said about this person, so they become the reader's own details. The facts
 * the link names replace the same facts in the draft (the old coordinates go with an old place, and a month typed for
 * another year goes with that year); everything else, and the card about their own twin, stays as it was.
 */
export function withClues(draft: Draft, clues: Clues): Draft {
  const carried = carriedOf(clues);
  const self = { ...draft.self, ...carried };
  if (carried.place !== undefined) self.geo = null;
  if (carried.jy !== undefined && carried.jy !== draft.self.jy) self.jm = '';
  return { ...draft, self };
}

const CARRIED_KEY = 'wat.carried';
/** Hands what was carried to the form for its one note. Session storage, like the draft: it ends with the tab. */
export function rememberCarried(carried: Carried): void {
  try { sessionStorage.setItem(CARRIED_KEY, JSON.stringify(carried)); } catch { /* the note just does not appear */ }
}
/** What "That's me" carried. Read when the form opens; `forgetCarried` follows, so the note is said once. */
export function peekCarried(): Carried | null {
  try {
    const text = sessionStorage.getItem(CARRIED_KEY);
    const parsed: unknown = text ? JSON.parse(text) : null;
    if (typeof parsed !== 'object' || parsed === null) return null;
    const carried: Carried = {};
    for (const key of ['place', 'country', 'age', 'sign', 'listen', 'jy'] as const) {
      const value = (parsed as Record<string, unknown>)[key];
      if (typeof value === 'string' && value.length <= 80) carried[key] = value;
    }
    return Object.keys(carried).length ? carried : null;
  } catch { return null; }
}
export function forgetCarried(): void {
  try { sessionStorage.removeItem(CARRIED_KEY); } catch { /* it ends with the tab anyway */ }
}

/** What was carried over, as one line, for the note that tells the person who said "That's me" which details came from the link. */
export function ownFacts(carried: Carried, t: Pick<Messages, 'signs' | 'listens' | 'f'>, locale: Locale): string {
  const sign = SIGNS.indexOf(carried.sign as Sign), listen = LISTEN_TIMES.indexOf(carried.listen as ListenTime);
  return [
    // A bare "33" or "2020" says nothing on its own: the two numbers carry their field's name.
    placeText(carried.place, carried.country, locale), carried.age ? `${t.f.age} ${carried.age}` : '',
    sign >= 0 ? t.signs[sign] : '', listen >= 0 ? t.listens[listen] : '', carried.jy ? `${t.f.joined} ${carried.jy}` : '',
  ].filter(Boolean).join(', ');
}
