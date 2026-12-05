// What a card can still be told, one piece at a time ("make the match surer", `Surer`): matching compares what the twin's
// card says about a person with what the person says about themselves, so each fact that is missing is a comparison that
// cannot be made. The twin's age and star sign come first: a card that was typed on one screen names a city and an artist
// and nothing else, so the link and the poster that carry the card say too little for anybody to recognise themselves
// (a city and an artist fit thousands of people), and these two are what a twin looks for first on its own card. After
// them the order is the one in which the pieces add the most certainty.
import type { Entry } from '../domain/types.ts';

export const PIECES = [
  { id: 'twinAge', who: 'twin', missing: (e: Entry) => e.claim.age == null },
  { id: 'twinSign', who: 'twin', missing: (e: Entry) => !e.claim.sign },
  { id: 'country', who: 'you', missing: (e: Entry) => !e.self.country },
  { id: 'age', who: 'you', missing: (e: Entry) => e.self.age == null },
  { id: 'twinJoined', who: 'twin', missing: (e: Entry) => !e.claim.joined },
  { id: 'joined', who: 'you', missing: (e: Entry) => !e.self.joined },
  // What the twin's card names about the person, once more; then the music, which finds people who listen alike.
  { id: 'sign', who: 'you', missing: (e: Entry) => !e.self.sign },
  { id: 'listen', who: 'you', missing: (e: Entry) => !e.self.listen },
  { id: 'artists', who: 'you', missing: (e: Entry) => e.self.artists.length === 0 },
] as const;
export type PieceId = (typeof PIECES)[number]['id'];

/** The piece to ask for next: the first that the card lacks and that was not answered in this visit. */
export const nextPiece = (entry: Entry, done: readonly PieceId[] = []): (typeof PIECES)[number] | undefined => PIECES.find((p) => p.missing(entry) && !done.includes(p.id));
