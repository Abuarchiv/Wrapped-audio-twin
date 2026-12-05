import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';
import { api } from '../client/api.ts';
import { hashStore, parseHash } from '../client/hash-route.ts';
import type { HashRoute } from '../client/hash-route.ts';
import { places } from '../client/places.ts';
import type { PlaceIndex } from '../client/places.ts';
import { session } from '../client/session.ts';

const noHash = (): string => '';
/** The view named by the URL's hash. On the server and during hydration there is none. */
export function useHashRoute(): HashRoute {
  const hash = useSyncExternalStore(hashStore.subscribe, hashStore.get, noHash);
  return useMemo(() => parseHash(hash), [hash]);
}

const noKey = (): null => null;
export const useSessionKey = (): string | null => useSyncExternalStore(session.subscribe, session.key, noKey);
/** A key from a link that waits for a yes (see `session.arrive`). */
export const useOfferedKey = (): string | null => useSyncExternalStore(session.subscribe, session.offered, noKey);

/** The place index, re-rendering the caller whenever more cities have loaded. */
export function usePlaces(): PlaceIndex {
  const index = places();
  useSyncExternalStore(index.subscribe, () => index.version, () => 0);
  return index;
}

let artistList: Promise<string[]> | null = null;
/**
 * The artists the site's cards name often enough to suggest, fetched once per visit. Without them (offline, or a server
 * that is busy) the field is a plain field: suggestions only ever help.
 */
export function useArtists(): readonly string[] {
  const [known, setKnown] = useState<readonly string[]>([]);
  useEffect(() => {
    let live = true;
    artistList ??= api.artists().then((res) => res.artists, () => { artistList = null; return []; });
    void artistList.then((list) => { if (live) setKnown(list); });
    return () => { live = false; };
  }, []);
  return known;
}

/** A counter that goes up shortly after the window has been resized. */
export function useLayoutTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let timer = 0;
    const onResize = (): void => { clearTimeout(timer); timer = window.setTimeout(() => setTick((n) => n + 1), 150); };
    addEventListener('resize', onResize);
    return () => { clearTimeout(timer); removeEventListener('resize', onResize); };
  }, []);
  return tick;
}

/**
 * Moves focus to a view's heading when the view (or `step`) changes, so keyboard and screen-reader users land
 * where the new content starts. The heading needs `tabIndex={-1}`.
 */
export function useTitleFocus<T extends HTMLElement = HTMLHeadingElement>(step: unknown = 0): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, [step]);
  return ref;
}

/** Copies text and reports through `say`. Where the clipboard is unavailable, the text itself is shown to copy by hand. */
export function useCopy(say: (message: string) => void, copied: string): (text: string) => Promise<void> {
  return useCallback(async (text: string) => {
    try { await navigator.clipboard.writeText(text); say(copied); } catch { say(text); }
  }, [say, copied]);
}

export const prefersReducedMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
