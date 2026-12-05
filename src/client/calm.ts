// "Calm background": the visitor holds the moving scene still on this device. Reduced motion in the system does the
// same without asking; this is for everybody who has not set it there (WCAG 2.2.2: moving content can be paused).
const KEY = 'wat.calm';
const listeners = new Set<() => void>();
let on: boolean | undefined;

export const calmStore = {
  subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
  get(): boolean {
    try { on ??= localStorage.getItem(KEY) === '1'; } catch { on ??= false; }
    return on;
  },
  set(value: boolean): void {
    on = value;
    // Private mode may refuse the write: the choice then holds until the page closes.
    try { if (value) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* kept in memory */ }
    listeners.forEach((listener) => listener());
  },
};
