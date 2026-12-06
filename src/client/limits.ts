// The limits the server puts on a card (src/server/entry.ts), checked in the form first: a field that is too long or
// out of range is named where the person is typing, in their language, instead of a whole card failing at the end with
// "Please check your details". The server checks everything again; this only has to say which field and why.
import { pointsElsewhere } from '../domain/chat.ts';
import type { Messages } from '../i18n/index.ts';
import type { TextPath } from './draft-fields.ts';
import { getText } from './draft-fields.ts';
import type { Draft } from './draft.ts';

/** A field that cannot be saved, and what to tell the person about it. */
export interface Problem { path: TextPath; text: string }

type Rule = { path: TextPath; label(t: Messages): string } & ({ max: number; each?: true } | { min: number; max: number });
const text = (path: TextPath, label: Rule['label'], max: number, each = false): Rule => ({ path, label, max, ...(each ? { each: true as const } : {}) });
const count = (path: TextPath, label: Rule['label'], min: number, max: number): Rule => ({ path, label, min, max });

/** The label each field has in the form, so the message names what the person sees. The two artists share one name: "to" alone says nothing in an error. */
const RULES: readonly Rule[] = [
  text('claim.place', (t) => t.twinPlace, 80),
  count('claim.age', (t) => t.age, 18, 110),
  text('claim.a1', (t) => t.f.cardPair, 80),
  text('claim.a2', (t) => t.f.cardPair, 80),
  count('claim.shared', (t) => t.linkShared, 0, 50),
  text('claim.genre', (t) => t.linkGenre, 80),
  text('claim.songT', (t) => `${t.linkSong}: ${t.songTitle}`, 120),
  text('claim.songA', (t) => `${t.linkSong}: ${t.songArtist}`, 120),
  text('claim.giftT', (t) => `${t.f.giftSong}: ${t.songTitle}`, 120),
  text('claim.giftA', (t) => `${t.f.giftSong}: ${t.songArtist}`, 120),
  count('claim.plays', (t) => t.plays, 0, 100_000),
  text('self.place', (t) => t.myPlace, 80),
  count('self.age', (t) => t.myAge, 18, 110),
  text('self.artists', (t) => t.myArtists, 80, true),
  text('self.genres', (t) => t.myGenres, 80, true),
  text('self.songs', (t) => t.mySongs, 240, true),
  text('alias', (t) => t.alias, 40),
];

/**
 * The first field of `paths` (all of them by default) that the server would refuse, named with the label the form shows.
 * Letters in a number field count: they would otherwise leave as nothing and the field would silently stay empty.
 */
export function limitProblem(draft: Draft, t: Messages, paths?: readonly TextPath[]): Problem | null {
  for (const rule of RULES) {
    if (paths && !paths.includes(rule.path)) continue;
    const value = getText(draft, rule.path).trim();
    if (!value) continue;
    if ('min' in rule) {
      if (!/^\d+$/.test(value) || Number(value) < rule.min || Number(value) > rule.max) return { path: rule.path, text: t.errRange(rule.label(t), rule.min, rule.max) };
    } else if ((rule.each ? value.split('\n') : [value]).some((line) => line.trim().replace(/\s+/g, ' ').length > rule.max)) {
      return { path: rule.path, text: t.errLong(rule.label(t), rule.max) };
    } else if (rule.path === 'alias' && pointsElsewhere(value)) {
      // Strangers read the name before anyone said hi: the server refuses a link, handle or number in it (src/server/entry.ts).
      return { path: rule.path, text: `${rule.label(t)}: ${t.chat.refused}` };
    }
  }
  return null;
}
