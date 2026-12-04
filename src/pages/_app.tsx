import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { useEffect, useSyncExternalStore } from 'react';
import { Shell } from '../components/Shell.tsx';
import { DEFAULT_LOCALE, isGuideSlug, isLegalSlug, isLocale, isSearchGuideSlug } from '../domain/locales.ts';
import type { Locale } from '../domain/locales.ts';
import '../styles/globals.css';

/**
 * The language of a page that does not exist. The 404 page is built once and the server answers every missing address
 * with its English copy, so a visitor under "/de/..." would read English: the address says better, and is read here.
 */
const never = (): (() => void) => () => {};
const localeOfAddress = (): Locale | null => { const first = location.pathname.split('/')[1]; return isLocale(first) ? first : null; };
const noAddress = (): null => null;

function useMissingPageLocale(missing: boolean, fallback: Locale): Locale {
  // No address on the server and while hydrating, so the first browser render is the page the server sent.
  const fromAddress = useSyncExternalStore(never, missing ? localeOfAddress : noAddress, noAddress);
  useEffect(() => { if (fromAddress) document.documentElement.lang = fromAddress; }, [fromAddress]);
  return fromAddress ?? fallback;
}

export default function App({ Component, pageProps }: AppProps<{ slug?: unknown }>) {
  const router = useRouter();
  const locale = useMissingPageLocale(router.pathname === '/404', isLocale(router.locale) ? router.locale : DEFAULT_LOCALE);
  const { slug } = pageProps;
  return (
    <Shell locale={locale} home={router.pathname === '/'} slug={isGuideSlug(slug) || isSearchGuideSlug(slug) || isLegalSlug(slug) ? slug : ''}>
      <Component {...pageProps} />
    </Shell>
  );
}
