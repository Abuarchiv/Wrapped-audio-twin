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
  'audio-twin': { published: '2026-12-03', modified: '2026-12-06', hash: 'f4e384a76db25c7c' },
  'audio-twin-not-showing': { published: '2026-12-03', modified: '2026-12-06', hash: 'f232dae99b013637' },
  'audio-twin-match': { published: '2026-12-03', modified: '2026-12-06', hash: '8fcdcf47363fe813' },
  'what-is-audio-twin': { published: '2026-12-03', modified: '2026-12-06', hash: '3cf5e821da3cb072' },
  'contact-audio-twin': { published: '2026-12-03', modified: '2026-12-06', hash: '326a96cc8768cddb' },
  'audio-twin-card-checklist': { published: '2026-12-03', modified: '2026-12-06', hash: 'b3b24ba05d736624' },
  'spotify-wrapped-2026': { published: '2026-12-03', modified: '2026-12-06', hash: '4294582ab74f38d3' },
  'audio-twin-faq': { published: '2026-12-05', modified: '2026-12-06', hash: 'f16e0253cb543df1' },
  'is-audio-twin-finder-safe': { published: '2026-12-05', modified: '2026-12-06', hash: 'd781ce0f8440d41a' },
  'audio-twin-finders-compared': { published: '2026-12-05', modified: '2026-12-06', hash: 'b365700f33b0d088' },
  imprint: { published: '2026-12-03', modified: '2026-12-05', hash: '7f9e5d574afde33b' },
  privacy: { published: '2026-12-03', modified: '2026-12-06', hash: 'dd452e7d8e99ff1d' },
};
