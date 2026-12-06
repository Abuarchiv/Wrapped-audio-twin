// When this device last looked at "my search", so that the page can say what is new since. The time stays on the device:
// the server is only asked what changed since a time, and does not learn which visit that was.
const KEY = 'wat.visit';
/** A pause this long between two looks makes the next one a new visit. A reload or a detour to another view is not one. */
const GAP_MS = 30 * 60_000;
const DAY_MS = 86_400_000;
/** `since`: where the visit being shown started (what is "new" is counted from there). `at`: the latest look. */
interface Mark { since: number | null; at: number }
type Marks = Record<string, Mark>;

// Whatever is stored (another script, an older version, a hand edit) must not break the page: anything but an object of looks is no memory.
const read = (): Marks => {
  try { const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return all && typeof all === 'object' && !Array.isArray(all) ? all as Marks : {}; } catch { return {}; }
};
// Per card, in case one device knows several. Only the start of a key: nothing here opens a card.
const idOf = (key: string | null): string => (key ?? '').slice(0, 8);

/**
 * How many whole days this device was away from the card before now, from the note of its last look; null when there is
 * no usable note (a first visit, or something else wrote there). Only reads: the note moves with `enterVisit`.
 */
export function awayDays(key: string | null, now: number): number | null {
  const found: Partial<Mark> | undefined = read()[idOf(key)];
  return typeof found?.at === 'number' && Number.isFinite(found.at) ? Math.max(0, Math.floor((now - found.at) / DAY_MS)) : null;
}

/** The name of the anonymous counter a return adds to: after at least 1, 7 or 30 days, the longest of them. Less than a day is no return. */
export function returnEvent(days: number | null): 'back1' | 'back7' | 'back30' | null {
  return days === null || days < 1 ? null : days >= 30 ? 'back30' : days >= 7 ? 'back7' : 'back1';
}

/**
 * Notes that the page is open now and returns the time to count news from: the latest look of an earlier visit, or null
 * on the first visit. Asking again within the same visit gives the same answer, so a reload does not erase the news.
 */
export function enterVisit(key: string | null, now: number): number | null {
  const all = read(), id = idOf(key), found: Partial<Mark> | undefined = all[id];
  const mark = typeof found?.at === 'number' ? { at: found.at, since: typeof found.since === 'number' ? found.since : null } : null;
  const since = !mark ? null : now - mark.at > GAP_MS ? mark.at : mark.since;
  try { localStorage.setItem(KEY, JSON.stringify({ ...all, [id]: { since, at: now } })); } catch { /* without memory there is no "since": the page just says nothing */ }
  return since;
}

/** Signing a card out of this device (or deleting it) takes its visits with it: nothing of the key stays behind. */
export function forgetVisit(key: string): void {
  const all = read();
  if (!(idOf(key) in all)) return;
  delete all[idOf(key)];
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage refused: nothing more to do */ }
}
