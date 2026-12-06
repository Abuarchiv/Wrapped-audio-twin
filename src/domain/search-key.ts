import type { Entry } from './types.ts';

/** The fields of a card that no part of the twin search reads (the id is the card's name, not what it says). */
const UNREAD = ['id', 'email', 'visible', 'listedOnce', 'bio', 'advance'];

/** The same text for the same value whatever the order its keys were written in. */
const canonical = (_key: string, value: unknown): unknown =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : value;

/**
 * A card as the twin search sees it: everything but the fields it does not read. Whether a person is listed, the profile
 * text, the yes in advance and the notification address change what people see and what is mailed, never who fits whom
 * (`test/search-key.test.ts` holds this to the plain scan). Two cards with the same key give every search the same answer,
 * so a write that leaves the key as it was cannot have changed any search. `listedOnce` (the card was shown to people like
 * its owner at some time) only decides whether a yes may be given in advance, which is asked when the yes is given.
 */
export function searchKey(e: Entry): string {
  const rest: Record<string, unknown> = { ...e };
  for (const field of UNREAD) delete rest[field];
  return JSON.stringify(rest, canonical);
}
