// What the story poster says about the twin. Built from the claim only, the part of the card that is about the twin
// (what Wrapped showed), so nothing about the poster's owner can end up on it. Pure: no canvas, no DOM.
import type { Locale } from '../domain/locales.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import type { EntryInput } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import { monthName } from './cards.ts';
import { regionName } from './places.ts';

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
  const rows: PosterRow[] = [];
  const label = claim.place?.label?.trim();
  const place = label ? (label.includes(',') || !claim.country ? label : `${label}, ${regionName(claim.country, locale)}`) : claim.country ? regionName(claim.country, locale) : null;
  if (place) rows.push({ label: t.twinPlace, value: place });
  if (claim.age != null) rows.push({ label: t.age, value: String(claim.age) });
  const sign = claim.sign ? t.signs[SIGNS.indexOf(claim.sign)] : undefined;
  if (sign) rows.push({ label: t.sign, value: sign });
  const listen = claim.listen ? t.listens[LISTEN_TIMES.indexOf(claim.listen)] : undefined;
  if (listen) rows.push({ label: t.listen, value: listen });
  if (claim.joined) rows.push({ label: t.joined, value: `${claim.joined.m ? `${monthName(claim.joined.m, locale)} ` : ''}${claim.joined.y}` });
  // Storage drops empty artist slots, so a lone artist could be the second one.
  const artists = claim.link?.artists ?? [];
  const first = artists.length >= 2 ? artists[0]?.trim() : undefined;
  return { rows, hop: first ? t.storyHop(first) : null };
}

export const hasClues = (clues: PosterClues): boolean => clues.rows.length > 0 || clues.hop !== null;
