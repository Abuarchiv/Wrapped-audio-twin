// The key to a person's card. There is no account and no password: the 43-character key from the link is the
// only credential. It lives in localStorage on this device and never appears in a request URL.
import { homePath } from '../domain/locales.ts';
import type { Locale } from '../domain/locales.ts';

const STORAGE_KEY = 'wat.key';
const KEY_PATTERN = /[A-Za-z0-9_-]{43}/;
const listeners = new Set<() => void>();
const notify = (): void => { for (const listener of listeners) listener(); };

export const session = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    addEventListener('storage', listener); // signing out in another tab signs out here too
    return () => { listeners.delete(listener); removeEventListener('storage', listener); };
  },
  key(): string | null {
    try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
  },
  set(key: string): void { localStorage.setItem(STORAGE_KEY, key); notify(); },
  clear(): void { localStorage.removeItem(STORAGE_KEY); notify(); },
};

/** The key at the end of a pasted link (or the bare key), or null. */
export const keyFromLink = (text: string): string | null => new RegExp(`(${KEY_PATTERN.source})\\s*$`).exec(text.trim())?.[1] ?? null;
/** The key carried in a hash such as `#/me?k=…`, or null. */
export const keyFromHash = (hash: string): string | null => new RegExp(`[?&]k=(${KEY_PATTERN.source})`).exec(hash)?.[1] ?? null;
/** The link that brings a person back to their card. The key sits behind the `#`, so it is never sent to the server. */
export const keyLink = (origin: string, locale: Locale, key: string): string => `${origin}${homePath(locale)}#/me?k=${key}`;
