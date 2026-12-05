// What the story poster says about the twin. Built from the claim only, the part of the card that is about the twin
// (what Wrapped showed), so nothing about the poster's owner can end up on it. Pure: no canvas, no DOM.
import type { Locale } from '../domain/locales.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import type { EntryInput } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import { monthName } from './cards.ts';
import { placeText } from './places.ts';
import { cluesOfClaim } from './recognition.ts';
import type { Clues } from './recognition.ts';

export type PosterClaim = NonNullable<EntryInput['claim']>;
export type PosterTexts = Pick<Messages, 'twinPlace' | 'age' | 'sign' | 'listen' | 'joined' | 'signs' | 'listens' | 'storyHop'>;
export interface PosterRow { label: string; value: string }
export interface PosterClues {
  /** One row per fact the card carries. Facts it lacks are left out. */
  rows: PosterRow[];
  /** "You two hop from <first connection artist> to", followed by a blank. Null without a first artist. */
  hop: string | null;
}

/**
 * The twin's clues. The first connection artist is named; the second never appears here in any form, because only the
 * real twin knows it: it is the secret that proves who is who. Other fields (genre, shared song, gift) stay off as well.
 */
export function posterClues(claim: PosterClaim, t: PosterTexts, locale: Locale): PosterClues {
  return clueRows(cluesOfClaim(claim) ?? NO_CLUES, t, locale);
}

const NO_CLUES: Clues = { place: null, country: null, age: null, sign: null, listen: null, joined: null, artist: null };

/** The same rows for clues that arrived in a link: the poster, the post and the page that asks "Is this you?" read alike. */
export function clueRows(clues: Clues, t: PosterTexts, locale: Locale): PosterClues {
  const rows: PosterRow[] = [];
  const place = placeText(clues.place, clues.country, locale);
  if (place) rows.push({ label: t.twinPlace, value: place });
  if (clues.age !== null) rows.push({ label: t.age, value: String(clues.age) });
  const sign = clues.sign ? t.signs[SIGNS.indexOf(clues.sign)] : undefined;
  if (sign) rows.push({ label: t.sign, value: sign });
  const listen = clues.listen ? t.listens[LISTEN_TIMES.indexOf(clues.listen)] : undefined;
  if (listen) rows.push({ label: t.listen, value: listen });
  if (clues.joined) rows.push({ label: t.joined, value: `${clues.joined.m ? `${monthName(clues.joined.m, locale)} ` : ''}${clues.joined.y}` });
  return { rows, hop: clues.artist ? t.storyHop(clues.artist) : null };
}

export const hasClues = (clues: PosterClues): boolean => clues.rows.length > 0 || clues.hop !== null;
