import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';
import { hashStore, parseHash } from '../client/hash-route.ts';
import type { HashRoute } from '../client/hash-route.ts';
import { places } from '../client/places.ts';
import type { PlaceIndex } from '../client/places.ts';
import { session } from '../client/session.ts';
import { loadTexts } from '../client/twin-texts.ts';
import type { Locale } from '../domain/locales.ts';
import { twinLocale } from '../domain/preferred-locale.ts';
import type { Messages } from '../i18n/index.ts';
import { useApp } from './app-context.ts';

const noHash = (): string => '';
/** The view named by the URL's hash. On the server and during hydration there is none. */
export function useHashRoute(): HashRoute {
  const hash = useSyncExternalStore(hashStore.subscribe, hashStore.get, noHash);
  return useMemo(() => parseHash(hash), [hash]);
}

const noKey = (): null => null;
export const useSessionKey = (): string | null => useSyncExternalStore(session.subscribe, session.key, noKey);

/** The place index, re-rendering the caller whenever more cities have loaded. */
export function usePlaces(): PlaceIndex {
  const index = places();
  useSyncExternalStore(index.subscribe, () => index.version, () => 0);
  return index;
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

export interface TwinTexts { t: Messages; locale: Locale; /** The texts of the twin's language have arrived: until then these are the reader's own. */ ready: boolean }

/**
 * The texts a post and a poster for a twin in `country` are written in: that country's language where it is one of
 * ours, otherwise English (see `twinLocale`). The reader's own language needs no download.
 */
export function useTwinTexts(country: string | null | undefined): TwinTexts {
  const { t, locale } = useApp();
  const wanted = twinLocale(country);
  const [loaded, setLoaded] = useState<{ locale: Locale; t: Messages | null } | null>(null);
  useEffect(() => {
    if (wanted === locale) return;
    let live = true;
    // A language that cannot be fetched leaves the reader's own: a post in it still works.
    loadTexts(wanted).then((texts) => { if (live) setLoaded({ locale: wanted, t: texts }); }, () => { if (live) setLoaded({ locale: wanted, t: null }); });
    return () => { live = false; };
  }, [wanted, locale]);
  if (wanted === locale) return { t, locale, ready: true };
  if (loaded?.locale !== wanted) return { t, locale, ready: false };
  return loaded.t ? { t: loaded.t, locale: wanted, ready: true } : { t, locale, ready: true };
}
