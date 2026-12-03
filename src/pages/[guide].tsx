import type { GetStaticPaths, GetStaticProps } from 'next';
import { GuideArticle } from '../components/GuideArticle.tsx';
import { Seo } from '../components/Seo.tsx';
import { guidePage } from '../content/guides/index.ts';
import type { GuidePage } from '../content/guides/index.ts';
import { GUIDE_SLUGS, SEARCH_GUIDE_SLUGS, isGuideSlug, isLocale, isSearchGuideSlug, pageLocales, publicOrigin } from '../domain/locales.ts';
import type { GuideSlug, Locale, SearchGuideSlug } from '../domain/locales.ts';

interface GuideProps { locale: Locale; slug: GuideSlug | SearchGuideSlug; origin: string; page: GuidePage }

export const getStaticPaths: GetStaticPaths = () => ({
  // Every guide in every language it exists in. Anything else is a 404, not a page in the wrong language.
  paths: [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS].flatMap((guide) => pageLocales(guide).map((locale) => ({ params: { guide }, locale }))),
  fallback: false,
});

export const getStaticProps: GetStaticProps<GuideProps> = ({ params, locale }) => {
  const slug = params?.guide;
  if (!isLocale(locale) || !(isGuideSlug(slug) || isSearchGuideSlug(slug)) || !pageLocales(slug).includes(locale)) return { notFound: true };
  return { props: { locale, slug, origin: publicOrigin(), page: guidePage(locale, slug) } };
};

export default function Guide({ locale, slug, origin, page }: GuideProps) {
  return (
    <>
      <Seo locale={locale} slug={slug} origin={origin} type="article" title={page.title} description={page.description} jsonLd={[page.jsonLd]} />
      <GuideArticle html={page.html} className={page.className} />
    </>
  );
}
