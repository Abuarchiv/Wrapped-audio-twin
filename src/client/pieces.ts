// What a card can still be told, one piece at a time ("make the match surer", `Surer`): matching compares what the twin's
// card says about a person with what the person says about themselves, so each fact that is missing is a comparison that
// cannot be made. One order. The twin's age and star sign come first, and only while the card lacks them (a card that was
// typed on one screen names a city and an artist and nothing else, so the link and the poster that carry the card say too
// little for anybody to recognise themselves: a city and an artist fit thousands of people, and these two are what a twin looks
// for first on its own card). After them the order is the one in which the pieces add the most certainty, measured on invented
// one-screen pairs (1,500 cards, 183 pairs whose two cards both came this way, each piece answered with the chance of the one
// before it): asking the city right after the country lets 78 of 100 pairs show as a link on at least one side, against 62 of
// 100 when it is not asked at all, and leaves 22 against 37 as "possible twin" only. After the places, a fact of the person and
// the same fact of the twin come in turn, since a twin's description is compared with the person's own fact; the person's
// own music comes before the listening time, which is worth the least (about 2 bits, and typed from memory it is often wrong).
import type { Entry } from '../domain/types.ts';

export const PIECES = [
  { id: 'twinAge', who: 'twin', missing: (e: Entry) => e.claim.age == null },
  { id: 'twinSign', who: 'twin', missing: (e: Entry) => !e.claim.sign },
  { id: 'country', who: 'you', missing: (e: Entry) => !e.self.country },
  { id: 'place', who: 'you', missing: (e: Entry) => !e.self.place },
  { id: 'age', who: 'you', missing: (e: Entry) => e.self.age == null },
  { id: 'sign', who: 'you', missing: (e: Entry) => !e.self.sign },
  { id: 'joined', who: 'you', missing: (e: Entry) => !e.self.joined },
  { id: 'twinJoined', who: 'twin', missing: (e: Entry) => !e.claim.joined },
  // The music finds people who listen alike, and is what lets a card that describes the person but is not their twin's own find them.
  { id: 'artists', who: 'you', missing: (e: Entry) => e.self.artists.length === 0 },
  { id: 'listen', who: 'you', missing: (e: Entry) => !e.self.listen },
] as const;
export type PieceId = (typeof PIECES)[number]['id'];

/** The piece to ask for next: the first that the card lacks and that was not answered in this visit. */
export const nextPiece = (entry: Entry, done: readonly PieceId[] = []): (typeof PIECES)[number] | undefined => PIECES.find((p) => p.missing(entry) && !done.includes(p.id));

/**
 * What a person whose search shows nothing can still add, in one line, or none: a card that describes them finds them only through
 * what they say about themselves. `own`: fewer than three of country or city, age, star sign, listening time and join date (a city and
 * its country are one), so no card that describes them can fit enough to be shown; `music`: their details are there, but a card whose
 * connection card is another one (twins are not always mutual) reaches them only through their own top artists and songs or a join month.
 * Nothing when the card has no connection card to speak of (the page asks for that itself) or has all of it.
 */
export function whatToAdd(entry: Entry): 'own' | 'music' | null {
  if (entry.claim.link.artists.length < 2) return null;
  const s = entry.self;
  const facts = [Boolean(s.country || s.place), s.age != null, Boolean(s.sign), Boolean(s.listen), Boolean(s.joined)].filter(Boolean).length;
  if (facts < 3) return 'own';
  return s.artists.length === 0 && s.songs.length === 0 && !s.joined?.m ? 'music' : null;
}
