import Head from 'next/head';
import { DEFAULT_LOCALE, LOCALES, OG_LOCALES, SITE_NAME, homePath, pagePath } from '../domain/locales.ts';
import type { Locale, PageSlug } from '../domain/locales.ts';

interface SeoProps {
  locale: Locale;
  slug: PageSlug;
  title: string;
  description: string;
  /** The public origin, or '' when the build does not know it. Then no canonical URL is claimed. */
  origin: string;
  /** The picture's alt text in this page's language. */
  ogAlt: string;
  type: 'website' | 'article';
  /**
   * A page that exists only so that a link to it has its own preview (the recognition link): it is the home page under another
   * address, so search engines are told to leave it out and to treat the home page as the one that counts. `path` is the
   * address the preview is for, `image` the picture of the preview.
   */
  preview?: { path: string; image: string };
  /** schema.org data without URLs. The first entry describes the page itself. */
  jsonLd: Record<string, unknown>[];
}

/** Adds the public address to structured data, once that address is known. */
function withUrls(jsonLd: Record<string, unknown>, origin: string, url: string, locale: Locale): Record<string, unknown> {
  if (!origin) return { ...jsonLd, image: undefined }; // picture paths alone say nothing: they need the origin
  if (jsonLd['@type'] === 'WebSite') return { ...jsonLd, url: `${origin}/` };
  // A breadcrumb trail lists the home page of the language, then this page.
  if (jsonLd['@type'] === 'BreadcrumbList') return { ...jsonLd, itemListElement: (jsonLd.itemListElement as Record<string, unknown>[]).map((crumb) => ({ ...crumb, item: crumb.position === 1 ? origin + homePath(locale) : url })) };
  if (jsonLd['@type'] !== 'Article') return { ...jsonLd, url };
  const author = jsonLd.author as Record<string, unknown> | undefined;
  const image = Array.isArray(jsonLd.image) ? jsonLd.image.map((path) => origin + String(path)) : `${origin}/og/${locale}.jpg`;
  // Google lists the publisher with a logo as recommended for an article.
  const publisher = jsonLd.publisher as Record<string, unknown> | undefined;
  return { ...jsonLd, author: { ...author, url: `${origin}/` }, publisher: { ...publisher, url: `${origin}/`, logo: { '@type': 'ImageObject', url: `${origin}/icon-512.png` } }, url, mainEntityOfPage: url, image };
}

/** Everything search engines and link previews read: title, description, language alternates and structured data. */
export function Seo({ locale, slug, title, description, origin, ogAlt, type, jsonLd, preview }: SeoProps) {
  const url = origin + pagePath(locale, slug), own = origin + (preview?.path ?? pagePath(locale, slug)), image = `${origin}${preview?.image ?? `/og/${locale}.jpg`}`;
  const alternates = LOCALES, fallback = DEFAULT_LOCALE;
  // next/head keeps one element per key, across all element types: every key here is unique.
  return (
    <Head>
      <title>{title}</title>
      <meta name="description" content={description} />
      {origin && <link rel="canonical" href={url} />}
      {preview ? <meta name="robots" content="noindex,follow" /> : origin && <meta name="robots" content="max-image-preview:large" />}
      {origin && !preview && alternates.map((l) => <link key={`alternate-${l}`} rel="alternate" hrefLang={l} href={origin + pagePath(l, slug)} />)}
      {origin && !preview && <link key="alternate-x-default" rel="alternate" hrefLang="x-default" href={origin + pagePath(fallback, slug)} />}
      {origin && <meta property="og:url" content={own} />}
      <meta property="og:type" content={type} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:locale" content={OG_LOCALES[locale]} />
      {alternates.filter((l) => l !== locale).map((l) => <meta key={`og-locale-${l}`} property="og:locale:alternate" content={OG_LOCALES[l]} />)}
      <meta property="og:image" content={image} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={ogAlt} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:image" content={image} />
      <meta name="twitter:image:alt" content={ogAlt} />
      {/* JSON-LD is data, not script: the Content Security Policy does not apply to it. "<" is escaped so the text
          can never close the element early. */}
      {jsonLd.map((data, i) => (
        <script key={`json-ld-${i}`} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(withUrls(data, origin, url, locale)).replace(/</g, '\\u003c') }} />
      ))}
    </Head>
  );
}
