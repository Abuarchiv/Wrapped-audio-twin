// The languages the site speaks. English is the default and lives at "/"; every other language has its own prefix.
// The same list drives Next.js i18n routing (next.config.ts), the UI texts, the legal texts and the emails.
export const LOCALES = ['en', 'de', 'es', 'pt', 'fr', 'it', 'nl', 'pl', 'tr'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';
export const SITE_NAME = 'WrappedAudioTwin';

export const isLocale = (value: unknown): value is Locale => typeof value === 'string' && (LOCALES as readonly string[]).includes(value);

/** Each language in its own spelling, for the language picker. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', de: 'Deutsch', es: 'Español', pt: 'Português', fr: 'Français', it: 'Italiano', nl: 'Nederlands', pl: 'Polski', tr: 'Türkçe' };
export const OG_LOCALES: Record<Locale, string> = { en: 'en_US', de: 'de_DE', es: 'es_ES', pt: 'pt_BR', fr: 'fr_FR', it: 'it_IT', nl: 'nl_NL', pl: 'pl_PL', tr: 'tr_TR' };

/** Root path of a language: "/" for the default, "/de/" and so on for the others. */
export const homePath = (locale: Locale): string => (locale === DEFAULT_LOCALE ? '/' : `/${locale}/`);

// Indexable pages below a language root.
/** Guides that exist in every language. */
export const GUIDE_SLUGS = ['audio-twin', 'audio-twin-not-showing', 'audio-twin-match'] as const;
export type GuideSlug = (typeof GUIDE_SLUGS)[number];
export const isGuideSlug = (value: unknown): value is GuideSlug => typeof value === 'string' && (GUIDE_SLUGS as readonly string[]).includes(value);

/** Guides that answer what people search for. */
export const SEARCH_GUIDE_SLUGS = ['what-is-audio-twin', 'contact-audio-twin', 'audio-twin-card-checklist', 'spotify-wrapped-2026', 'audio-twin-faq', 'is-audio-twin-finder-safe', 'audio-twin-finders-compared'] as const;
export type SearchGuideSlug = (typeof SEARCH_GUIDE_SLUGS)[number];
export const isSearchGuideSlug = (value: unknown): value is SearchGuideSlug => typeof value === 'string' && (SEARCH_GUIDE_SLUGS as readonly string[]).includes(value);

/** The legal notice and the privacy policy: pages of their own, so they can be linked and found. */
export const LEGAL_SLUGS = ['imprint', 'privacy'] as const;
export type LegalSlug = (typeof LEGAL_SLUGS)[number];
export const isLegalSlug = (value: unknown): value is LegalSlug => typeof value === 'string' && (LEGAL_SLUGS as readonly string[]).includes(value);

/** A page of the site: '' is the home page. Every page exists in every language. */
export type PageSlug = GuideSlug | SearchGuideSlug | LegalSlug | '';

/** Path of a page in a language. Addresses end in a slash, matching `trailingSlash: true`. */
export const pagePath = (locale: Locale, slug: PageSlug = ''): string => homePath(locale) + (slug ? `${slug}/` : '');

export interface PageAddress {
  locale: Locale;
  slug: PageSlug;
  path: string;
}
/** Every indexable page, in sitemap order. */
export const allPagePaths = (): PageAddress[] =>
  (['', ...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS, ...LEGAL_SLUGS] as const).flatMap((slug) => LOCALES.map((locale) => ({ locale, slug, path: pagePath(locale, slug) })));

/**
 * The page a recognition link opens: the home page again, under an address of its own so that a chat can show a preview that
 * invites ("Is this you?") instead of the home page's. The language is in the path because the part after the "#" never
 * reaches a server, which is where a bot that builds the preview stops. Not an indexable page, so it is in no sitemap.
 */
export const youPath = (locale: Locale): string => `${homePath(locale)}you/`;

/** Today's date (UTC, YYYY-MM-DD). Not a page's date: those are kept by hand in `src/content/updated.ts`. */
export const buildDate = (): string => new Date().toISOString().slice(0, 10);

/** Who built the site, linked from the home page and the match demo. */
export const AUTHOR_URL = 'https://github.com/Abuarchiv';
export const REPO_URL = 'https://github.com/Abuarchiv/Wrapped-audio-twin';

/**
 * The public origin (no trailing slash), or '' when unknown. Explicitly configured, or the production address of a
 * production build. Preview builds get none, so they never claim a canonical URL.
 */
export const publicOrigin = (env: Record<string, string | undefined> = process.env): string =>
  (env.PUBLIC_URL || (env.VERCEL_ENV === 'production' && env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/$/, '');
