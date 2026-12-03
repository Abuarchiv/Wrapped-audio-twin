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

/** Guides written for English search queries. They exist in English only: no invented translations. */
export const ENGLISH_GUIDE_SLUGS = ['contact-audio-twin', 'audio-twin-card-checklist'] as const;
export type EnglishGuideSlug = (typeof ENGLISH_GUIDE_SLUGS)[number];
export const isEnglishGuideSlug = (value: unknown): value is EnglishGuideSlug => typeof value === 'string' && (ENGLISH_GUIDE_SLUGS as readonly string[]).includes(value);

/** A page of the site: '' is the home page. */
export type PageSlug = GuideSlug | EnglishGuideSlug | '';

/** Path of a page in a language. Addresses end in a slash, matching `trailingSlash: true`. */
export const pagePath = (locale: Locale, slug: PageSlug = ''): string => homePath(locale) + (slug ? `${slug}/` : '');

/** Where switching the language leads: the same page, or the language's main guide where the page is English only. */
export const pathInLanguage = (to: Locale, slug: PageSlug): string =>
  pagePath(to, isEnglishGuideSlug(slug) && to !== DEFAULT_LOCALE ? 'audio-twin' : slug);

export interface PageAddress {
  locale: Locale;
  slug: PageSlug;
  path: string;
  /** Whether the page exists in every language, i.e. has language alternates. */
  translated: boolean;
}
/** Every indexable page, in sitemap order. */
export const allPagePaths = (): PageAddress[] => [
  ...(['', ...GUIDE_SLUGS] as const).flatMap((slug) => LOCALES.map((locale) => ({ locale, slug, path: pagePath(locale, slug), translated: true }))),
  ...ENGLISH_GUIDE_SLUGS.map((slug) => ({ locale: DEFAULT_LOCALE, slug, path: pagePath(DEFAULT_LOCALE, slug), translated: false })),
];

/** Who built the site, linked from the home page and the match demo. */
export const AUTHOR_URL = 'https://github.com/Abuarchiv';

/**
 * The public origin (no trailing slash), or '' when unknown. Explicitly configured, or the production address of a
 * production build. Preview builds get none, so they never claim a canonical URL.
 */
export const publicOrigin = (env: Record<string, string | undefined> = process.env): string =>
  (env.PUBLIC_URL || (env.VERCEL_ENV === 'production' && env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/$/, '');
