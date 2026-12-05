// The key to a person's card. There is no account and no password: the 43-character key is the only credential.
// This device keeps every key it has made or opened in localStorage (the current one first) and never puts one in a
// request URL. The server also keeps the current key in a first-party cookie (see keyCookie in server/api.ts): Safari
// wipes script storage after seven days without a visit, and the cookie brings the card back.
import { homePath } from '../domain/locales.ts';
import type { Locale } from '../domain/locales.ts';
import { forgetVisit } from './visit.ts';

const STORAGE_KEY = 'wat.key';
const LIST_KEY = 'wat.keys';
/** The cookie the server sets. Same name in server/api.ts. */
export const KEY_COOKIE = 'wat_key';
const KEY_PATTERN = /[A-Za-z0-9_-]{43}/;
const WHOLE_KEY = new RegExp(`^${KEY_PATTERN.source}$`);
const listeners = new Set<() => void>();
/** Keys the server said open nothing, this page load. Kept so the address bar cannot sign the same dead key in again. */
const refused = new Set<string>();
/** A key that came with a link and waits for a yes, because this device already shows another card. */
let offered: string | null = null;
const notify = (): void => { for (const listener of listeners) listener(); };

const get = (name: string): string | null => { try { return localStorage.getItem(name); } catch { return null; } };
const fromCookie = (): string | null => {
  try { const v = new RegExp(`(?:^|;\\s*)${KEY_COOKIE}=([^;]*)`).exec(document.cookie)?.[1] ?? ''; return WHOLE_KEY.test(v) ? v : null; } catch { return null; }
};
const list = (): string[] => {
  let keys: unknown = [];
  try { keys = JSON.parse(get(LIST_KEY) ?? '[]'); } catch { /* a broken list starts over */ }
  const valid = Array.isArray(keys) ? keys.filter((k): k is string => typeof k === 'string' && WHOLE_KEY.test(k)) : [];
  const current = get(STORAGE_KEY);
  return current && !valid.includes(current) ? [current, ...valid] : valid;
};
const save = (keys: string[]): void => {
  // A full or blocked storage must not turn a card that was just created into an error: the server's cookie carries it.
  try {
    if (keys[0]) { localStorage.setItem(STORAGE_KEY, keys[0]); localStorage.setItem(LIST_KEY, JSON.stringify(keys)); }
    else { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(LIST_KEY); }
  } catch { /* storage refused */ }
  notify();
};

export const session = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    addEventListener('storage', listener); // signing out in another tab signs out here too
    return () => { listeners.delete(listener); removeEventListener('storage', listener); };
  },
  /** The card this device shows now. After the browser wiped its storage, the server's cookie fills it in again. */
  key(): string | null {
    const current = get(STORAGE_KEY);
    if (current) return current;
    const kept = fromCookie();
    if (kept) try { localStorage.setItem(STORAGE_KEY, kept); } catch { /* storage refused: the cookie still works */ }
    return kept;
  },
  /** Every card known on this device, the current one first. */
  keys(): string[] { this.key(); return list(); },
  /** A new or reopened card becomes the current one; the others stay. */
  set(key: string): void { save([key, ...this.keys().filter((k) => k !== key)]); },
  /** The server refused this key (the card is deleted or expired): sign it out, and do not take it from a link again. */
  refuse(key: string): void { refused.add(key); this.clear(); },
  /**
   * A key that arrived with a link. A device without a card, or one that knows this card already, takes it at once. A device
   * that shows another card is asked first: a link in a chat must not swap the card of someone who then fills in what they
   * take for their own (an address, a photo) in a stranger's.
   */
  arrive(key: string): void {
    if (refused.has(key)) return;
    const current = this.key();
    if (current && current !== key && !this.keys().includes(key)) { offered = key; notify(); } else this.set(key);
  },
  /** The key waiting for a yes, if any. */
  offered: (): string | null => offered,
  /** The yes: the offered card becomes the current one (the old one stays in the list). */
  accept(): void { const key = offered; offered = null; if (key) this.set(key); else notify(); },
  /** The no: nothing changes. */
  decline(): void { offered = null; notify(); },
  /** Whether the server already refused this key. */
  refused: (key: string): boolean => refused.has(key),
  /** Show another card of this device. */
  use(key: string): void { if (this.keys().includes(key)) this.set(key); },
  /** Sign the current card out of this device (its cookie too); the next card, if any, becomes current. */
  clear(): void {
    const current = this.key();
    if (current) forgetVisit(current);
    const rest = this.keys().slice(1);
    try { document.cookie = `${KEY_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`; } catch { /* no document: nothing to clear */ }
    save(rest);
  },
};

/** The key at the end of a pasted link (or the bare key), or null. */
export const keyFromLink = (text: string): string | null => new RegExp(`(${KEY_PATTERN.source})\\s*$`).exec(text.trim())?.[1] ?? null;
/** The key carried in a hash such as `#/me?k=…`, or null. */
export const keyFromHash = (hash: string): string | null => new RegExp(`[?&]k=(${KEY_PATTERN.source})`).exec(hash)?.[1] ?? null;
/** The link that brings a person back to their card. The key sits behind the `#`, so it is never sent to the server. */
export const keyLink = (origin: string, locale: Locale, key: string): string => `${origin}${homePath(locale)}#/me?k=${key}`;
