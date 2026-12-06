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
  '': { published: '2026-12-03', modified: '2026-12-06', hash: 'b4d3d885aafb1ec7' },
  'audio-twin': { published: '2026-12-03', modified: '2026-12-05', hash: '8db33a58e1802d38' },
  'audio-twin-not-showing': { published: '2026-12-03', modified: '2026-12-05', hash: '9d51eac626b7fa01' },
  'audio-twin-match': { published: '2026-12-03', modified: '2026-12-05', hash: 'df76e59f18700a5d' },
  'what-is-audio-twin': { published: '2026-12-03', modified: '2026-12-05', hash: '74c6f71bcfc4adef' },
  'contact-audio-twin': { published: '2026-12-03', modified: '2026-12-05', hash: 'c18b7ef633bb2ae9' },
  'audio-twin-card-checklist': { published: '2026-12-03', modified: '2026-12-05', hash: 'a3899163c2b86248' },
  'spotify-wrapped-2026': { published: '2026-12-03', modified: '2026-12-05', hash: 'b3957aedf88550f0' },
  'audio-twin-faq': { published: '2026-12-05', modified: '2026-12-05', hash: 'd99cd5f0b5124745' },
  'is-audio-twin-finder-safe': { published: '2026-12-05', modified: '2026-12-05', hash: 'f930933c705071f8' },
  'audio-twin-finders-compared': { published: '2026-12-05', modified: '2026-12-05', hash: '231aa219c62e8561' },
  imprint: { published: '2026-12-03', modified: '2026-12-05', hash: '7f9e5d574afde33b' },
  privacy: { published: '2026-12-03', modified: '2026-12-05', hash: '242b15d87c57b70f' },
};
