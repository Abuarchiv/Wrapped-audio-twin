import type { NextConfig } from 'next';
import { DEFAULT_LOCALE, GUIDE_SLUGS, LOCALES, SEARCH_GUIDE_SLUGS } from './src/domain/locales.ts';
import { IMMUTABLE, ONE_WEEK, securityHeaders } from './src/server/headers.ts';

const dev = process.env.NODE_ENV !== 'production';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  trailingSlash: true,
  // English lives at "/", every other language under its prefix. An address with a prefix always shows that
  // language. Only the bare "/" follows the visitor (their country, then their device): that is src/proxy.ts,
  // so the detection built into Next.js, which knows the device only, stays off.
  i18n: { locales: [...LOCALES], defaultLocale: DEFAULT_LOCALE, localeDetection: false },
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
    ];
  },
  async redirects() {
    // Before the rebuild every page was a file, and some links to "…/index.html" are still around.
    const others = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE).join('|'), slugs = [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS].join('|');
    const moved = (source: string, destination: string) => ({ source: `${source}/index.html`, destination, permanent: true, locale: false as const });
    return [
      ...['www.wrappedaudiotwin.com', 'wrapped-audio-twin.vercel.app'].map((host) => ({
        source: '/:path*', has: [{ type: 'host' as const, value: host }],
        destination: 'https://wrappedaudiotwin.com/:path*', permanent: true as const, locale: false as const,
      })),
      moved(`/:locale(${DEFAULT_LOCALE})?`, '/'),
      moved(`/:locale(${DEFAULT_LOCALE})?/:slug(${slugs})`, '/:slug/'),
      moved(`/:locale(${others})`, '/:locale/'),
      moved(`/:locale(${others})/:slug(${slugs})`, '/:locale/:slug/'),
    ];
  },
};

export default config;
