// What the home page says on top of the translated texts, in the languages that have guides for search queries.
// Kept apart from the guides themselves, so the browser bundle of the home page does not carry their full text.
import type { SearchGuideLocale } from '../../domain/locales.ts';

export interface HomeExtras {
  /** Text of the link to the card checklist, shown under the start button. */
  checklist: string;
  /** For the plain page: a sentence before the start button, another label for it, a sentence after it. */
  lead: string | null;
  start: string | null;
  note: string | null;
}

export const HOME_EXTRAS: Record<SearchGuideLocale, HomeExtras> = {
  en: { checklist: 'Which cards do I need?', lead: null, start: null, note: 'Both people need to enter their own clues. Contact is only shared if both agree.' },
  de: {
    checklist: 'Welche Karten brauche ich?',
    lead: 'Suche nach dem Musikzwilling aus deinem Spotify Wrapped 2026. Wenn ihr beide eure Karten eintragt, können wir eure Hinweise vergleichen.',
    start: 'Audio-Twin-Suche starten', note: null,
  },
};
