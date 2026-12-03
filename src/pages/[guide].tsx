import type { GetStaticPaths, GetStaticProps } from 'next';
import { GuideArticle } from '../components/GuideArticle.tsx';
import { Seo } from '../components/Seo.tsx';
import { guidePage } from '../content/guides/index.ts';
import type { GuidePage } from '../content/guides/index.ts';
import { GUIDE_SLUGS, LOCALES, SEARCH_GUIDE_SLUGS, isGuideSlug, isLocale, isSearchGuideSlug, publicOrigin } from '../domain/locales.ts';
import type { GuideSlug, Locale, SearchGuideSlug } from '../domain/locales.ts';

interface GuideProps { locale: Locale; slug: GuideSlug | SearchGuideSlug; origin: string; page: GuidePage }

export const getStaticPaths: GetStaticPaths = () => ({
  paths: [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS].flatMap((guide) => LOCALES.map((locale) => ({ params: { guide }, locale }))),
  fallback: false,
});

export const getStaticProps: GetStaticProps<GuideProps> = ({ params, locale }) => {
  const slug = params?.guide;
  if (!isLocale(locale) || !(isGuideSlug(slug) || isSearchGuideSlug(slug))) return { notFound: true };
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
