import type { NextConfig } from 'next';
import { DEFAULT_LOCALE, GUIDE_SLUGS, LEGAL_SLUGS, LOCALES, SEARCH_GUIDE_SLUGS } from './src/domain/locales.ts';
import { IMMUTABLE, NO_CACHE, ONE_WEEK, securityHeaders } from './src/server/headers.ts';
import { ROUTE_SCRIPT } from './src/server/route-script.ts';

const dev = process.env.NODE_ENV !== 'production';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  trailingSlash: true,
  // English lives at "/", every other language under its prefix. An address with a prefix always shows that
  // language. Only the bare "/" follows the visitor (their country, then their device): that is src/proxy.ts,
  // so the detection built into Next.js, which knows the device only, stays off.
  i18n: { locales: [...LOCALES], defaultLocale: DEFAULT_LOCALE, localeDetection: false },
  skipProxyUrlNormalize: true, // The proxy needs the original path to distinguish /en/ from /.
  // The build fails on type errors anyway; linting is its own CI step.
  typescript: { ignoreBuildErrors: false },
  async headers() {
    // `locale: false`: the rules are matched as written. Next.js resolves a path without a language prefix under
    // the default language internally ("/fonts/x" as "/en/fonts/x"), hence the optional prefix for files in public/.
    const file = (path: string): string => `/:locale(${DEFAULT_LOCALE})?${path}`;
    return [
      { source: '/:path*', locale: false, headers: securityHeaders(dev) },
      { source: file('/vendor/:path*'), locale: false, headers: [IMMUTABLE] },
      { source: file('/fonts/:path*'), locale: false, headers: [IMMUTABLE] },
      { source: file('/cities/:path*'), locale: false, headers: [ONE_WEEK] },
      { source: file('/cities.txt'), locale: false, headers: [ONE_WEEK] },
      { source: file('/land.webp'), locale: false, headers: [ONE_WEEK] },
      // Render-blocking: the pages name the copy whose name carries the hash of its content (scripts/prebuild.ts), so it is kept
      // for a year and a changed rule still reaches returning visitors at once. The plain name is for pages cached before that.
      { source: file(ROUTE_SCRIPT), locale: false, headers: [IMMUTABLE] },
      { source: file('/route.js'), locale: false, headers: [NO_CACHE] },
      // Pictures with fixed names that change rarely: the logo is on every page and was asked for again at every visit.
      ...['/brand/:path*', '/guide-art/:path*', '/og/:path*', '/og.jpg', '/icon-:size.png', '/apple-touch-icon.png', '/favicon.png'].map((path) => ({ source: file(path), locale: false as const, headers: [ONE_WEEK] })),
      { source: file('/sw.js'), locale: false, headers: [NO_CACHE] },
      { source: file('/manifest.webmanifest'), locale: false, headers: [NO_CACHE] },
    ];
  },
  async redirects() {
    // Before the rebuild every page was a file, and some links to "…/index.html" are still around.
    const others = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE).join('|'), slugs = [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS, ...LEGAL_SLUGS].join('|');
    const pages = [
      { source: `/:locale(${DEFAULT_LOCALE})?`, destination: '/' },
      { source: `/:locale(${DEFAULT_LOCALE})?/:slug(${slugs})`, destination: '/:slug/' },
      { source: `/:locale(${others})`, destination: '/:locale/' },
      { source: `/:locale(${others})/:slug(${slugs})`, destination: '/:locale/:slug/' },
    ];
    const toPrimary = (source: string, destination: string) => ({
      source,
      has: [{ type: 'host' as const, value: '(?:www\\.wrappedaudiotwin\\.com|wrapped-audio-twin\\.vercel\\.app)' }],
      destination: 'https://wrappedaudiotwin.com' + destination,
      permanent: true as const, locale: false as const,
    });
    return [
      ...pages.map(({ source, destination }) => toPrimary(source, destination)),
      ...pages.map(({ source, destination }) => ({
        source: `${source}/index.html`, destination, permanent: true, locale: false as const,
      })),
      // Next may resolve a public file under "/en/" internally. English has no public prefix.
      toPrimary(`/${DEFAULT_LOCALE}/:path*`, '/:path*'),
      toPrimary('/:path*', '/:path*'),
    ];
  },
};

export default config;
