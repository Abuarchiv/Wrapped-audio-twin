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
  '': { published: '2026-12-03', modified: '2026-12-06', hash: 'f86cdfe1d95cd14c' },
  'audio-twin': { published: '2026-12-03', modified: '2026-12-06', hash: 'b905e4febbb9a489' },
  'audio-twin-not-showing': { published: '2026-12-03', modified: '2026-12-06', hash: 'f232dae99b013637' },
  'audio-twin-match': { published: '2026-12-03', modified: '2026-12-06', hash: '8c5b18c86a0655cd' },
  'what-is-audio-twin': { published: '2026-12-03', modified: '2026-12-06', hash: 'f389762809932a38' },
  'contact-audio-twin': { published: '2026-12-03', modified: '2026-12-06', hash: 'ee18836d9b20bfde' },
  'audio-twin-card-checklist': { published: '2026-12-03', modified: '2026-12-06', hash: '9c8273610eb8cfa0' },
  'spotify-wrapped-2026': { published: '2026-12-03', modified: '2026-12-06', hash: 'f12511d0ab9e4c93' },
  'audio-twin-faq': { published: '2026-12-05', modified: '2026-12-06', hash: 'e0df781d44e6f028' },
  'is-audio-twin-finder-safe': { published: '2026-12-05', modified: '2026-12-06', hash: '6ca06d7db978ca3b' },
  'audio-twin-finders-compared': { published: '2026-12-05', modified: '2026-12-06', hash: 'b365700f33b0d088' },
  imprint: { published: '2026-12-03', modified: '2026-12-06', hash: 'c1cf4e8dcc3d5545' },
  privacy: { published: '2026-12-03', modified: '2026-12-06', hash: '4b4a891d78bac677' },
};
