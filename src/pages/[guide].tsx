import type { GetStaticPaths, GetStaticProps } from 'next';
import { GuideArticle } from '../components/GuideArticle.tsx';
import { Seo } from '../components/Seo.tsx';
import { guidePage } from '../content/guides/index.ts';
import type { GuidePage } from '../content/guides/index.ts';
import { GUIDE_SLUGS, LEGAL_SLUGS, LOCALES, SEARCH_GUIDE_SLUGS, isGuideSlug, isLegalSlug, isLocale, isSearchGuideSlug, publicOrigin } from '../domain/locales.ts';
import type { GuideSlug, LegalSlug, Locale, SearchGuideSlug } from '../domain/locales.ts';

/** Home > this guide. The addresses are added by <Seo>, which knows the public origin. */
const breadcrumbs = (name: string): Record<string, unknown> => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Wrapped Audio Twin' }, { '@type': 'ListItem', position: 2, name }],
});

interface GuideProps { locale: Locale; slug: GuideSlug | SearchGuideSlug | LegalSlug; origin: string; page: GuidePage }

export const getStaticPaths: GetStaticPaths = () => ({
  paths: [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS, ...LEGAL_SLUGS].flatMap((guide) => LOCALES.map((locale) => ({ params: { guide }, locale }))),
  fallback: false,
});

export const getStaticProps: GetStaticProps<GuideProps> = ({ params, locale }) => {
  const slug = params?.guide;
  if (!isLocale(locale) || !(isGuideSlug(slug) || isSearchGuideSlug(slug) || isLegalSlug(slug))) return { notFound: true };
  return { props: { locale, slug, origin: publicOrigin(), page: guidePage(locale, slug) } };
};

export default function Guide({ locale, slug, origin, page }: GuideProps) {
  return (
    <>
      <Seo locale={locale} slug={slug} origin={origin} type={isLegalSlug(slug) ? 'website' : 'article'} title={page.title} description={page.description} ogAlt={page.ogAlt} jsonLd={[page.jsonLd, breadcrumbs(page.crumb)]} />
      <GuideArticle html={page.html} className={page.className} />
    </>
  );
}
