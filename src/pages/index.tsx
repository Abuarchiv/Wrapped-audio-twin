import type { GetStaticProps } from 'next';
import Head from 'next/head';
import { useOptionalApp, useSite } from '../components/app-context.ts';
import { HomeDrop } from '../components/HomeDrop.tsx';
import { HomeStatic } from '../components/HomeStatic.tsx';
import { Seo } from '../components/Seo.tsx';
import { homeLinks } from '../content/guides/index.ts';
import type { HomeLinks } from '../content/guides/index.ts';
import { UPDATED } from '../content/updated.ts';
import { DEFAULT_LOCALE, isLocale, publicOrigin } from '../domain/locales.ts';
import { STRANGER_TRIES } from '../domain/stress-figures.ts';

interface HomeProps { origin: string; links: HomeLinks; tries: number }

export const getStaticProps: GetStaticProps<HomeProps> = ({ locale }) => ({
  props: { origin: publicOrigin(), links: homeLinks(isLocale(locale) ? locale : DEFAULT_LOCALE), tries: STRANGER_TRIES },
});

// Proves to Bing Webmaster Tools that the site is ours. Public by nature, and only valid on the real address.
const BING_VERIFICATION = { origin: 'https://wrappedaudiotwin.com', content: 'C8B021B8FABF8A235B1BCDDBACD5B39B' };

export default function Home({ origin, links, tries }: HomeProps) {
  const { t, locale } = useSite();
  const interactive = useOptionalApp() !== null;
  const app = {
    '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Wrapped Audio Twin', description: t.metaDesc,
    applicationCategory: 'SocialNetworkingApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript',
    inLanguage: locale, dateModified: UPDATED[''].modified, isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
  };
  // The site as a whole is described once, on the page search engines treat as its front door.
  // The names and profiles let search engines tie the brand to this address, so a search for the name finds it.
  const site = origin && locale === DEFAULT_LOCALE ? [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Wrapped Audio Twin', alternateName: ['WrappedAudioTwin', 'wrappedaudiotwin.com', 'Wrapped Audio Twin Finder'] },
    { '@context': 'https://schema.org', '@type': 'Organization', name: 'Wrapped Audio Twin', url: `${origin}/`, logo: `${origin}/icon-512.png`,
      sameAs: ['https://github.com/Abuarchiv/Wrapped-audio-twin', 'https://x.com/Abuarchiv'] },
  ] : [];
  return (
    <>
      <Seo locale={locale} slug="" origin={origin} type="website" title={t.metaTitle} description={t.metaDesc} ogAlt={t.ogAlt} jsonLd={[app, ...site]} />
      {origin === BING_VERIFICATION.origin && locale === DEFAULT_LOCALE && <Head><meta name="msvalidate.01" content={BING_VERIFICATION.content} /></Head>}
      {/* The server sends the plain page; the drop zone takes over once the scene behind it exists. */}
      {interactive ? <HomeDrop tries={tries} /> : <HomeStatic links={links} tries={tries} />}
    </>
  );
}
