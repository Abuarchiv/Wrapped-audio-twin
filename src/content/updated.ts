// When the text of each page last changed, kept by hand: it is the sitemap's `lastmod` and the `dateModified` in the structured data.
//
// The deploy date said nothing: every deploy made every page "new", so a crawler learned to ignore the date. Pages change on
// the days people change their text, and the git history cannot say when (a Vercel build clones shallow). Hand-kept dates only
// stay true if something notices when the text moves, so each page also holds a hash of the text a visitor reads in all nine
// languages (`test/helpers/page-hash.ts`). When the test names a page, its text changed: set `modified` to the day of the
// change and `hash` to the value the test prints. Change the date only for a change a reader would notice, not a typo.
import type { PageSlug } from '../domain/locales.ts';

export interface PageDates {
  /** The day the page first went live. */
  published: string;
  /** The day its text last changed. */
  modified: string;
  /** Hash of that text, see `pageHash`. */
  hash: string;
}

export const UPDATED: Record<PageSlug, PageDates> = {
  '': { published: '2026-12-03', modified: '2026-12-06', hash: '875513dc97c572a8' },
  'audio-twin': { published: '2026-12-03', modified: '2026-12-06', hash: '27ef21ff085e10d2' },
  'audio-twin-not-showing': { published: '2026-12-03', modified: '2026-12-06', hash: '8f910149a859f399' },
  'audio-twin-match': { published: '2026-12-03', modified: '2026-12-06', hash: 'f794f2db4e7a731c' },
  'what-is-audio-twin': { published: '2026-12-03', modified: '2026-12-06', hash: '50d06f8c023700ee' },
  'contact-audio-twin': { published: '2026-12-03', modified: '2026-12-06', hash: '7139e4385c90fb06' },
  'audio-twin-card-checklist': { published: '2026-12-03', modified: '2026-12-06', hash: 'f7c5e6a288306a9e' },
  'spotify-wrapped-2026': { published: '2026-12-03', modified: '2026-12-06', hash: '7c8187750d77be55' },
  'audio-twin-faq': { published: '2026-12-05', modified: '2026-12-06', hash: '94be8d22dcdb5a8e' },
  'is-audio-twin-finder-safe': { published: '2026-12-05', modified: '2026-12-06', hash: '540e1ea937d0a5ce' },
  'audio-twin-finders-compared': { published: '2026-12-05', modified: '2026-12-06', hash: 'c45455807793822a' },
  imprint: { published: '2026-12-03', modified: '2026-12-05', hash: '7f9e5d574afde33b' },
  privacy: { published: '2026-12-03', modified: '2026-12-06', hash: 'dd452e7d8e99ff1d' },
};
