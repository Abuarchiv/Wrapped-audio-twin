// The app's views live behind the "#": the server never sees which view is open, and the key in "#/me?k=…" never
// reaches it either. The page itself (home or a guide) shows when the hash names no view.

export const VIEWS = ['add', 'edit', 'me', 'people', 'messages', 'card', 'key', 'saved', 'mail', 'imprint', 'privacy', 'compare', 'compare/card', 'compare/taste', 'profile', 'pulse', 'peek', 'you'] as const;
export type View = (typeof VIEWS)[number];

/** The home of someone who has a card: Twin, People, Messages, and the card itself behind one's own mark. */
export const HOME_VIEWS = ['me', 'people', 'messages', 'card'] as const;
export type HomeView = (typeof HOME_VIEWS)[number];
export const isHomeView = (view: View | null): view is HomeView => (HOME_VIEWS as readonly (View | null)[]).includes(view);

// The site started out with German hashes. Emails that were already sent and links people saved keep working.
const LEGACY: Record<string, View> = {
  eintragen: 'add', bearbeiten: 'edit', ich: 'me', schluessel: 'key', gespeichert: 'saved', impressum: 'imprint', datenschutz: 'privacy',
  vergleichen: 'compare', 'vergleichen/karte': 'compare/card',
};

export interface HashRoute {
  /** The app view the hash names, or null for the page's own content. */
  view: View | null;
  /** Parameters after the "?" inside the hash. */
  params: URLSearchParams;
}

export function parseHash(hash: string): HashRoute {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  const name = path.replace(/\/$/, '');
  // A person's profile: "#/p/<pair>". The pair is the handle the people list gave out, nothing more.
  if (name.startsWith('p/')) return { view: 'profile', params: new URLSearchParams({ pair: decodeURIComponent(name.slice(2)) }) };
  const view = (VIEWS as readonly string[]).includes(name) ? (name as View) : LEGACY[name] ?? null;
  return { view, params: new URLSearchParams(query) };
}

const listeners = new Set<() => void>();
let current = '';
const notify = (): void => { for (const listener of listeners) listener(); };

export const hashStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    // Moving between pages with next/link needs no event: the page renders again and reads the hash anew.
    if (listeners.size === 1) addEventListener('hashchange', notify);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) removeEventListener('hashchange', notify);
    };
  },
  /** The current hash. "#main" is the skip link's target, not a view: whatever was showing stays. */
  get(): string {
    if (location.hash !== '#main') current = location.hash;
    return current;
  },
  /** Rewrites the hash without a history entry, e.g. to take the key out of the address bar. */
  replace(hash: string): void {
    history.replaceState(history.state, '', hash);
    notify();
  },
};

export const go = (hash: string): void => { location.hash = hash; };
