// Remove the explicit default-language prefix and choose a language for the bare home page.
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { DEFAULT_LOCALE, homePath } from './domain/locales.ts';
import { LOCALE_COOKIE, isCrawler, preferredLocale } from './domain/preferred-locale.ts';

// What the answer at "/" depends on. Search engines read this as: the address adapts to the visitor.
const VARY = 'Accept-Language, Cookie, User-Agent';

export function proxy(request: NextRequest): NextResponse {
  const url = new URL(request.url);
  if (/^\/en(?:\/|$)/i.test(url.pathname)) {
    url.pathname = url.pathname.slice(3) || '/';
    return NextResponse.redirect(url, 308);
  }
  if (request.nextUrl.locale !== DEFAULT_LOCALE || request.nextUrl.pathname !== '/') return NextResponse.next();
  const stay = (): NextResponse => {
    const response = NextResponse.next();
    response.headers.set('vary', VARY);
    return response;
  };
  // Someone already reading the site in English who goes to the home page stays in English: browsers mark
  // a navigation that starts on this site, and Next.js marks its own in-page navigation the same way.
  if (request.headers.get('sec-fetch-site') === 'same-origin') return stay();
  if (isCrawler(request.headers.get('user-agent'))) return stay();
  const locale = preferredLocale({
    chosen: request.cookies.get(LOCALE_COOKIE)?.value,
    // Set by Vercel from the visitor's IP address. Elsewhere the header is absent and the device decides.
    country: request.headers.get('x-vercel-ip-country'),
    accepted: request.headers.get('accept-language'),
  });
  if (locale === DEFAULT_LOCALE) return stay();
  // Temporary, and never cached: the same address answers differently for the next visitor.
  // Browsers carry the part after the "#" over, so "/#/add" arrives as "/de/#/add".
  const response = NextResponse.redirect(new URL(homePath(locale) + request.nextUrl.search, request.url), 307);
  response.headers.set('cache-control', 'private, no-store');
  response.headers.set('vary', VARY);
  return response;
}

export const config = { matcher: ['/', { source: '/:language([eE][nN])/:path*', locale: false }] };
