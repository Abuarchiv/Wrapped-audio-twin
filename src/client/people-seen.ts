// "New since your last visit": the people this browser has shown for a card, kept per card like the story markers.
const KEY = 'wat.people';
/** The most recent pair ids kept per card. Older ones count as new again, which does no harm. */
export const SEEN_MAX = 500;

type Seen = Record<string, string[]>;
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Records `pairs` as seen for the card `key` and returns those not seen before. The very first visit returns none:
 * nobody is new "since your last visit" when there was none.
 */
export function notePeople(key: string, pairs: readonly string[], store: Store | undefined = globalThis.localStorage): string[] {
  if (!store) return [];
  const id = key.slice(0, 8);
  let all: Seen = {};
  try { all = JSON.parse(store.getItem(KEY) ?? '{}') as Seen; } catch { /* starts afresh */ }
  const before = Array.isArray(all[id]) ? all[id] : null;
  const known = new Set(before ?? []);
  const fresh = before ? pairs.filter((p) => !known.has(p)) : [];
  const kept = [...(before ?? []).filter((p) => !pairs.includes(p)), ...pairs].slice(-SEEN_MAX);
  try { store.setItem(KEY, JSON.stringify({ ...all, [id]: kept })); } catch { /* then everyone stays new */ }
  return fresh;
}
