// Runs in front of the bare address "/" only: sends a visitor to the home page in their language.
// Every other address states its language itself and is served as it is.
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { DEFAULT_LOCALE, homePath } from './domain/locales.ts';
import { LOCALE_COOKIE, isCrawler, preferredLocale } from './domain/preferred-locale.ts';

export function proxy(request: NextRequest): NextResponse {
  if (request.nextUrl.locale !== DEFAULT_LOCALE || request.nextUrl.pathname !== '/') return NextResponse.next();
  // Someone already reading the site in English who goes to the home page stays in English: browsers mark
  // a navigation that starts on this site, and Next.js marks its own in-page navigation the same way.
  if (request.headers.get('sec-fetch-site') === 'same-origin') return NextResponse.next();
  if (isCrawler(request.headers.get('user-agent'))) return NextResponse.next();
  const locale = preferredLocale({
    chosen: request.cookies.get(LOCALE_COOKIE)?.value,
    // Set by Vercel from the visitor's IP address. Elsewhere the header is absent and the device decides.
    country: request.headers.get('x-vercel-ip-country'),
    accepted: request.headers.get('accept-language'),
  });
  if (locale === DEFAULT_LOCALE) return NextResponse.next();
  // Temporary, and never cached: the same address answers differently for the next visitor.
  // Browsers carry the part after the "#" over, so "/#/add" arrives as "/de/#/add".
  const response = NextResponse.redirect(new URL(homePath(locale) + request.nextUrl.search, request.url), 307);
  response.headers.set('cache-control', 'private, no-store');
  return response;
}

// Next.js adds the language prefixes to this pattern itself, so it also sees "/de/": those pass through above.
export const config = { matcher: '/' };
