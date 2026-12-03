import type { GetStaticPaths, GetStaticProps } from 'next';
import { GuideArticle } from '../components/GuideArticle.tsx';
import { Seo } from '../components/Seo.tsx';
import { guidePage } from '../content/guides/index.ts';
import type { GuidePage } from '../content/guides/index.ts';
import { DEFAULT_LOCALE, ENGLISH_GUIDE_SLUGS, GUIDE_SLUGS, LOCALES, isEnglishGuideSlug, isGuideSlug, isLocale, publicOrigin } from '../domain/locales.ts';
import type { EnglishGuideSlug, GuideSlug, Locale } from '../domain/locales.ts';

interface GuideProps { locale: Locale; slug: GuideSlug | EnglishGuideSlug; origin: string; page: GuidePage }

export const getStaticPaths: GetStaticPaths = () => ({
  paths: [
    ...GUIDE_SLUGS.flatMap((guide) => LOCALES.map((locale) => ({ params: { guide }, locale }))),
    ...ENGLISH_GUIDE_SLUGS.map((guide) => ({ params: { guide }, locale: DEFAULT_LOCALE })),
  ],
  fallback: false,
});

export const getStaticProps: GetStaticProps<GuideProps> = ({ params, locale }) => {
  const slug = params?.guide;
  if (!isLocale(locale) || !(isGuideSlug(slug) || (isEnglishGuideSlug(slug) && locale === DEFAULT_LOCALE))) return { notFound: true };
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
