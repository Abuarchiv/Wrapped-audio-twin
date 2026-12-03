// Installing the site as an app. Chrome, Edge and Android offer a prompt we can trigger ("beforeinstallprompt");
// Safari on iPhone and iPad has none, so there the visitor is told where the menu entry is. The worker in
// public/sw.js makes the app usable offline and is registered in production builds only.
interface InstallPrompt extends Event { prompt(): Promise<void> }
export type InstallState = 'none' | 'prompt' | 'manual';

let deferred: InstallPrompt | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = (): void => listeners.forEach((listener) => listener());

const standalone = (): boolean => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
// iPadOS 13 and later reports itself as a Mac with a touch screen.
const appleTouch = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

if (typeof window !== 'undefined') {
  // The event can arrive before React has hydrated, so it is caught here, when this module loads.
  addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); deferred = event as InstallPrompt; emit(); });
  addEventListener('appinstalled', () => { installed = true; deferred = null; emit(); });
  if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
    addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* the site works without it */ }); });
  }
}

export const installStore = {
  subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
  state(): InstallState {
    if (installed || standalone()) return 'none';
    return deferred ? 'prompt' : appleTouch() ? 'manual' : 'none';
  },
  /** Opens the browser's own install dialog. */
  async prompt(): Promise<void> {
    const event = deferred;
    if (!event) return;
    deferred = null; // a prompt can be used once
    emit();
    await event.prompt();
  },
};
