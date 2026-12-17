// A fingerprint of everything a visitor reads on a page, in all nine languages: the guard behind `src/content/updated.ts`.
import { createHash } from 'node:crypto';
import { guidePage } from '../../src/content/guides/index.ts';
import { PRESS_HEADLINES } from '../../src/content/guides/links.ts';
import { HOME_FAQ } from '../../src/content/home-faq.ts';
import { PRESS } from '../../src/content/press.ts';
import { LOCALES } from '../../src/domain/locales.ts';
import type { PageSlug } from '../../src/domain/locales.ts';
import { MESSAGES } from '../../src/i18n/index.ts';

/** The interface texts the prerendered home page shows (HomeStatic and HomeIntro), and the ones search engines read about it. */
const HOME_KEYS = [
  'metaTitle', 'metaDesc', 'ogAlt', 'homeH1', 'dropTitle', 'r1s', 'start', 'cardHelp', 'missingTwinHelp', 'haveKey', 'cmpNav', 'dropNoTwin',
  'r2', 'r2s', 'r4', 'r4s', 'r5', 'r5s', 'r6', 'v1k', 'v1', 'v2k', 'v2', 'v3k', 'v3', 'v4k', 'v4', 'guide', 'imprint', 'privacy', 'noscript', 'builtBy',
] as const;

export function pageHash(slug: PageSlug): string {
  const hash = createHash('sha256');
  for (const locale of LOCALES) {
    if (slug === '') {
      const t = MESSAGES[locale];
      hash.update(JSON.stringify([locale, HOME_FAQ[locale], PRESS[locale], PRESS_HEADLINES, HOME_KEYS.map((key) => t[key])]));
    } else {
      // The structured data is left out: it carries today's date in some builds and says nothing a reader sees.
      const { title, description, ogAlt, crumb, html } = guidePage(locale, slug);
      hash.update(JSON.stringify([locale, title, description, ogAlt, crumb, html]));
    }
  }
  return hash.digest('hex').slice(0, 16);
}
