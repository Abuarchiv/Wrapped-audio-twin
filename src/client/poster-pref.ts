// Whether the twin's clues go out with the card: one switch ("Show my twin's clues on the poster") for everything that
// is posted, not only for the picture. The picture, the text for the networks, the copied text and the link all read
// it, so turning it off cannot leave the clues in a post. It lives here and not in a component because the switch and
// the share buttons are siblings, and because the choice has to survive a blocked or full storage for as long as the tab does.
const KEY = 'wat.posterClues';

let memory: boolean | null = null;
const listeners = new Set<() => void>();

/** The clues go out unless their owner turned them down: a card is made to be posted so that the twin recognises it. */
export function cluesWanted(): boolean {
  if (memory !== null) return memory;
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}

export function wantClues(on: boolean): void {
  memory = on;
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* the choice just does not stick */ }
  for (const listener of listeners) listener();
}

export function subscribeClues(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
