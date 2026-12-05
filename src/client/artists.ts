// Spelling the artists of the connection card one way for everybody. The cards of a pair name the same two artists, and
// matching depends on them, so the form suggests the spellings that other cards already use (the list the site offers
// from artists that at least five cards name) and notices a slip of a letter. Everything happens here, in the browser:
// what a person types is never sent to look anything up.
import { norm, sameOnCard } from '../domain/match.ts';

/** The names that start like the text, then those with a word that does, at most `limit`. Nothing for less than two letters. */
export function suggestArtists(known: readonly string[], typed: string, limit = 6): string[] {
  const want = norm(typed);
  if (want.length < 2) return [];
  const starts: string[] = [], words: string[] = [];
  for (const name of known) {
    const key = norm(name);
    if (key === want) continue; // already exactly that: nothing to suggest
    if (key.startsWith(want)) starts.push(name);
    else if (key.split(' ').some((word) => word.startsWith(want))) words.push(name);
  }
  return [...starts, ...words].slice(0, limit);
}

/** The listed spelling of an artist that is typed otherwise (case, accents, "the", punctuation), or the text itself. */
export function canonicalArtist(known: readonly string[], typed: string): string {
  const key = norm(typed);
  return key ? known.find((name) => norm(name) === key) ?? typed.trim() : typed.trim();
}

/**
 * A listed artist that the text is one slip away from (a dropped or swapped letter), when the text is not listed itself.
 * The tolerance is the one matching gives two connection cards, so a "did you mean" always names an artist that
 * the cards would have matched anyway.
 */
export function didYouMean(known: readonly string[], typed: string): string | null {
  const key = norm(typed);
  if (key.length < 4 || known.some((name) => norm(name) === key)) return null;
  return known.find((name) => sameOnCard(typed, name)) ?? null;
}
