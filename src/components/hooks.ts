import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';
import { api } from '../client/api.ts';
import { hashStore, parseHash } from '../client/hash-route.ts';
import type { HashRoute } from '../client/hash-route.ts';
import { places } from '../client/places.ts';
import type { PlaceIndex } from '../client/places.ts';
import { session } from '../client/session.ts';
import type { PosterClaim } from '../client/poster-text.ts';
import { twinCountry } from '../client/share-kit.ts';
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

export interface TwinTexts {
  t: Messages;
  locale: Locale;
  /** The texts are final: the twin's language has arrived, or it was given up on. Until then these are the reader's own, and a post written with them would be in the wrong language. */
  ready: boolean;
  /** The twin's language could not be fetched: `t` and `locale` are the reader's own for good, which the page should say. */
  failed: boolean;
  /** The language that was wanted, whether or not it arrived. */
  wanted: Locale;
}

/**
 * The texts a post and a poster for a twin in `country` are written in: that country's language where it is one of
 * ours, otherwise English (see `twinLocale`). The reader's own language needs no download. With `follow` off nothing
 * about the twin goes out, so nothing about the twin (not even the language, which says the country) picks the words.
 */
export function useTwinTexts(country: string | null | undefined, follow = true): TwinTexts {
  const { t, locale } = useApp();
  const wanted = follow ? twinLocale(country) : locale;
  const [loaded, setLoaded] = useState<{ locale: Locale; t: Messages | null } | null>(null);
  useEffect(() => {
    if (wanted === locale) return;
    let live = true;
    // A language that cannot be fetched leaves the reader's own: a post in it still works, and the page says so.
    loadTexts(wanted).then((texts) => { if (live) setLoaded({ locale: wanted, t: texts }); }, () => { if (live) setLoaded({ locale: wanted, t: null }); });
    return () => { live = false; };
  }, [wanted, locale]);
  if (wanted === locale) return { t, locale, ready: true, failed: false, wanted };
  if (loaded?.locale !== wanted) return { t, locale, ready: false, failed: false, wanted };
  return loaded.t ? { t: loaded.t, locale: wanted, ready: true, failed: false, wanted } : { t, locale, ready: true, failed: true, wanted };
}

/**
 * The country of a twin card: the one on it, or the one of its place when the card names only the place. The cities a
 * place could be filed under load first, so a card opened straight from a link finds it too.
 */
export function useTwinCountry(claim: PosterClaim | null | undefined): string | null {
  const index = usePlaces();
  const label = claim?.place?.label ?? '';
  const needed = Boolean(claim && !claim.country && label);
  useEffect(() => { if (needed) void index.ensure(label); }, [needed, label, index]);
  return claim ? twinCountry(claim, index) : null;
}
