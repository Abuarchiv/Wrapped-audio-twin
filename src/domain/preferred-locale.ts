// Which language the bare address "/" opens in. An address with a language prefix is never touched.
// The order: a choice the person made in the footer, then the country they are in, then the language of
// their device, then English.
import { DEFAULT_LOCALE, isLocale } from './locales.ts';
import type { Locale } from './locales.ts';

/** The cookie that remembers a language picked in the footer. It holds nothing but the language. */
export const LOCALE_COOKIE = 'NEXT_LOCALE';

// Only countries where one of our languages is clearly the one people read every day. Countries with
// several (Switzerland, Belgium, Luxembourg, Canada) and every country not listed leave it to the device.
const COUNTRIES: Record<Locale, string> = {
  en: 'US GB IE AU NZ',
  de: 'DE AT LI',
  es: 'ES MX AR CO CL PE VE EC GT CU BO DO HN PY SV NI CR PA UY PR',
  pt: 'BR PT AO MZ CV GW ST',
  fr: 'FR MC RE GP MQ GF YT NC PF SN CI ML BF NE TG BJ GA CG CD GN',
  it: 'IT SM VA',
  nl: 'NL SR',
  pl: 'PL',
  tr: 'TR',
};
/** ISO 3166-1 alpha-2 country code -> the language of that country. */
export const COUNTRY_LOCALE: ReadonlyMap<string, Locale> = new Map(
  (Object.entries(COUNTRIES) as [Locale, string][]).flatMap(([locale, codes]) => codes.split(' ').map((code) => [code, locale] as const)),
);

/**
 * The language a post for a twin in `country` is written in: that country's everyday language where it is one of ours,
 * otherwise English. Unlike the visitor's language this never falls back to the device: the writer's device says
 * nothing about what the twin reads.
 */
export const twinLocale = (country: string | null | undefined): Locale => COUNTRY_LOCALE.get((country ?? '').toUpperCase()) ?? DEFAULT_LOCALE;

/** The first of our languages in an Accept-Language header, in the order of preference the browser states. */
export function acceptedLocale(header: string | null | undefined): Locale | null {
  const ranked = (header ?? '').split(',').map((part, position) => {
    const [tag = '', ...params] = part.trim().split(';');
    const weight = params.map((param) => /^\s*q=([0-9.]+)\s*$/.exec(param)?.[1]).find((q) => q !== undefined);
    return { language: tag.trim().toLowerCase().split('-')[0] ?? '', q: weight === undefined ? 1 : Number(weight), position };
  }).filter((entry) => entry.q > 0).sort((a, b) => b.q - a.q || a.position - b.position);
  return ranked.map((entry) => entry.language).find(isLocale) ?? null;
}

export interface Visitor {
  /** The value of the language cookie, if the browser sent one. */
  chosen?: string | null | undefined;
  /** The country the request comes from (ISO 3166-1 alpha-2), as the host reports it. */
  country?: string | null | undefined;
  /** The Accept-Language header. */
  accepted?: string | null | undefined;
}

export function preferredLocale({ chosen, country, accepted }: Visitor): Locale {
  if (chosen && isLocale(chosen)) return chosen;
  return COUNTRY_LOCALE.get((country ?? '').toUpperCase()) ?? acceptedLocale(accepted) ?? DEFAULT_LOCALE;
}

/** Search engines crawl from the US and must always find the English home page at "/", not a redirect
 *  chosen by the crawler's IP address. Not every crawler says "bot": Google's URL inspection is "Google-InspectionTool".
 *  The same goes for the bots that build a link preview: the invitation link people share is the bare address, and
 *  WhatsApp's fetch ("WhatsApp/2.23…") must see the one English page, not the language of wherever it runs. */
export function isCrawler(userAgent: string | null | undefined): boolean {
  return /bot|crawler|spider|slurp|facebookexternalhit|embedly|preview|google|inspection|lighthouse|yandex|whatsapp|skype|pinterest|vkshare|mastodon/i.test(userAgent ?? '');
}
