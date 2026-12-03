// What the plain home page says on top of the translated texts, where a language has such an introduction.
import type { Locale } from '../../domain/locales.ts';

export interface HomeExtras {
  /** A sentence before the start button, another label for it, whether the card checklist is linked, a sentence after it. */
  lead: string | null;
  start: string | null;
  checklist: boolean;
  note: string | null;
}

export const HOME_EXTRAS: Partial<Record<Locale, HomeExtras>> = {
  en: { lead: null, start: null, checklist: true, note: 'Both people need to enter their own clues. Contact is only shared if both agree.' },
  de: {
    lead: 'Suche nach dem Musikzwilling aus deinem Spotify Wrapped 2026. Wenn ihr beide eure Karten eintragt, können wir eure Hinweise vergleichen.',
    start: 'Audio-Twin-Suche starten', checklist: false, note: null,
  },
};
