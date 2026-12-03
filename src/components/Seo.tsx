import Head from 'next/head';
import { DEFAULT_LOCALE, LOCALES, OG_LOCALES, isEnglishGuideSlug, pagePath } from '../domain/locales.ts';
import type { Locale, PageSlug } from '../domain/locales.ts';
import { MESSAGES } from '../i18n/index.ts';

interface SeoProps {
  locale: Locale;
  slug: PageSlug;
  title: string;
  description: string;
  /** The public origin, or '' when the build does not know it. Then no canonical URL is claimed. */
  origin: string;
  type: 'website' | 'article';
  /** schema.org data without URLs. The first entry describes the page itself. */
  jsonLd: Record<string, unknown>[];
}

/** Adds the public address to structured data, once that address is known. */
function withUrls(jsonLd: Record<string, unknown>, origin: string, url: string): Record<string, unknown> {
  if (!origin) return { ...jsonLd, image: undefined }; // picture paths alone say nothing: they need the origin
  if (jsonLd['@type'] === 'WebSite') return { ...jsonLd, url: `${origin}/` };
  if (jsonLd['@type'] !== 'Article') return { ...jsonLd, url };
  const author = jsonLd.author as Record<string, unknown> | undefined;
  const image = Array.isArray(jsonLd.image) ? jsonLd.image.map((path) => origin + String(path)) : `${origin}/og.jpg`;
  return { ...jsonLd, author: { ...author, url: `${origin}/` }, url, mainEntityOfPage: url, image };
}

/** Everything search engines and link previews read: title, description, language alternates and structured data. */
export function Seo({ locale, slug, title, description, origin, type, jsonLd }: SeoProps) {
  const url = origin + pagePath(locale, slug);
  // Pages that exist in English only name no alternates: there is nothing to point to.
  const alternates = isEnglishGuideSlug(slug) ? [] : LOCALES;
  // next/head keeps one element per key, across all element types: every key here is unique.
  return (
    <Head>
      <title>{title}</title>
      <meta name="description" content={description} />
      {origin && <link rel="canonical" href={url} />}
      {origin && alternates.map((l) => <link key={`alternate-${l}`} rel="alternate" hrefLang={l} href={origin + pagePath(l, slug)} />)}
      {origin && alternates.length > 0 && <link key="alternate-x-default" rel="alternate" hrefLang="x-default" href={origin + pagePath(DEFAULT_LOCALE, slug)} />}
      {origin && <meta property="og:url" content={url} />}
      <meta property="og:type" content={type} />
      <meta property="og:site_name" content="Wrapped Audio Twin" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:locale" content={OG_LOCALES[locale]} />
      {alternates.filter((l) => l !== locale).map((l) => <meta key={`og-locale-${l}`} property="og:locale:alternate" content={OG_LOCALES[l]} />)}
      <meta property="og:image" content={`${origin}/og.jpg`} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={MESSAGES.en.r1} />
      <meta name="twitter:card" content="summary_large_image" />
      {/* JSON-LD is data, not script: the Content Security Policy does not apply to it. "<" is escaped so the text
          can never close the element early. */}
      {jsonLd.map((data, i) => (
        <script key={`json-ld-${i}`} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(withUrls(data, origin, url)).replace(/</g, '\\u003c') }} />
      ))}
    </Head>
  );
}
