// The languages the site speaks. English is the default and lives at "/"; every other language has its own prefix.
// The same list drives Next.js i18n routing (next.config.ts), the UI texts, the legal texts and the emails.
export const LOCALES = ['en', 'de', 'es', 'pt', 'fr'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

export const isLocale = (value: unknown): value is Locale => typeof value === 'string' && (LOCALES as readonly string[]).includes(value);

/** Each language in its own spelling, for the language picker. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', de: 'Deutsch', es: 'Español', pt: 'Português', fr: 'Français' };
export const OG_LOCALES: Record<Locale, string> = { en: 'en_US', de: 'de_DE', es: 'es_ES', pt: 'pt_BR', fr: 'fr_FR' };

/** Root path of a language: "/" for the default, "/de/" and so on for the others. */
export const homePath = (locale: Locale): string => (locale === DEFAULT_LOCALE ? '/' : `/${locale}/`);

// Indexable pages below a language root.
/** Guides that exist in every language. */
export const GUIDE_SLUGS = ['audio-twin', 'audio-twin-not-showing', 'audio-twin-match'] as const;
export type GuideSlug = (typeof GUIDE_SLUGS)[number];
export const isGuideSlug = (value: unknown): value is GuideSlug => typeof value === 'string' && (GUIDE_SLUGS as readonly string[]).includes(value);

/** Guides that answer what people search for. They exist only in the languages they were written in: no invented translations. */
export const SEARCH_GUIDE_SLUGS = ['contact-audio-twin', 'audio-twin-card-checklist'] as const;
export type SearchGuideSlug = (typeof SEARCH_GUIDE_SLUGS)[number];
export const isSearchGuideSlug = (value: unknown): value is SearchGuideSlug => typeof value === 'string' && (SEARCH_GUIDE_SLUGS as readonly string[]).includes(value);
export const SEARCH_GUIDE_LOCALES = ['en', 'de'] as const satisfies readonly Locale[];
export type SearchGuideLocale = (typeof SEARCH_GUIDE_LOCALES)[number];
export const isSearchGuideLocale = (value: unknown): value is SearchGuideLocale => typeof value === 'string' && (SEARCH_GUIDE_LOCALES as readonly string[]).includes(value);

/** A page of the site: '' is the home page. */
export type PageSlug = GuideSlug | SearchGuideSlug | '';

/** The languages a page exists in. The first one is where readers of any other language are sent. */
export const pageLocales = (slug: PageSlug): readonly Locale[] => (isSearchGuideSlug(slug) ? SEARCH_GUIDE_LOCALES : LOCALES);

/** Path of a page in a language. Addresses end in a slash, matching `trailingSlash: true`. */
export const pagePath = (locale: Locale, slug: PageSlug = ''): string => homePath(locale) + (slug ? `${slug}/` : '');

/** Where switching the language leads: the same page, or the language's main guide where the page has no version in it. */
export const pathInLanguage = (to: Locale, slug: PageSlug): string => pagePath(to, pageLocales(slug).includes(to) ? slug : 'audio-twin');

export interface PageAddress {
  locale: Locale;
  slug: PageSlug;
  path: string;
  /** Every language the page exists in, its own included: its language alternates. */
  locales: readonly Locale[];
}
/** Every indexable page, in sitemap order. */
export const allPagePaths = (): PageAddress[] =>
  (['', ...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS] as const).flatMap((slug) => pageLocales(slug).map((locale) => ({ locale, slug, path: pagePath(locale, slug), locales: pageLocales(slug) })));

/** Who built the site, linked from the home page and the match demo. */
export const AUTHOR_URL = 'https://github.com/Abuarchiv';

/**
 * The public origin (no trailing slash), or '' when unknown. Explicitly configured, or the production address of a
 * production build. Preview builds get none, so they never claim a canonical URL.
 */
export const publicOrigin = (env: Record<string, string | undefined> = process.env): string =>
  (env.PUBLIC_URL || (env.VERCEL_ENV === 'production' && env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/$/, '');
