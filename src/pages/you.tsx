import type { GetStaticProps } from 'next';
import { useOptionalApp, useSite } from '../components/app-context.ts';
import { HomeDrop } from '../components/HomeDrop.tsx';
import { HomeStatic } from '../components/HomeStatic.tsx';
import { Seo } from '../components/Seo.tsx';
import { homeLinks } from '../content/guides/index.ts';
import type { HomeLinks } from '../content/guides/index.ts';
import { DEFAULT_LOCALE, isLocale, publicOrigin, youPath } from '../domain/locales.ts';
import { STRANGER_TRIES } from '../domain/stress-figures.ts';

interface YouProps { origin: string; links: HomeLinks; tries: number }

export const getStaticProps: GetStaticProps<YouProps> = ({ locale }) => ({
  props: { origin: publicOrigin(), links: homeLinks(isLocale(locale) ? locale : DEFAULT_LOCALE), tries: STRANGER_TRIES },
});

/**
 * Where a recognition link lands (`recognitionLink`): the home page, whose app then reads the clues after the "#" and shows
 * "Is this you?". It exists apart from the home page only for what a chat reads without running a script, the title, text
 * and picture of the link preview. They invite one person to look, in the language of the post the link came with, where
 * the home page's preview is a finder's advertisement in English.
 */
export default function You({ origin, links, tries }: YouProps) {
  const { t, locale } = useSite();
  const interactive = useOptionalApp() !== null;
  const line = `${t.recTitle} ${t.youLine}`;
  return (
    <>
      <Seo locale={locale} slug="" origin={origin} type="website" title={line.replace(/\.$/, '')} description={t.youLinkDesc} ogAlt={line} jsonLd={[]} preview={{ path: youPath(locale), image: `/og/you-${locale}.jpg` }} />
      {interactive ? <HomeDrop tries={tries} /> : <HomeStatic links={links} tries={tries} />}
    </>
  );
}
