import type { AppProps } from 'next/app';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { useEffect, useSyncExternalStore } from 'react';
import { ErrorBoundary } from '../components/ErrorBoundary.tsx';
import type { ShellProps } from '../components/Shell.tsx';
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

// One wrapper per language: a visit downloads the dictionary of its own language only.
const SHELLS = {
  en: dynamic(() => import(/* webpackChunkName: "shell-en" */ '../components/ShellEn.tsx')),
  de: dynamic(() => import(/* webpackChunkName: "shell-de" */ '../components/ShellDe.tsx')),
  es: dynamic(() => import(/* webpackChunkName: "shell-es" */ '../components/ShellEs.tsx')),
  pt: dynamic(() => import(/* webpackChunkName: "shell-pt" */ '../components/ShellPt.tsx')),
  fr: dynamic(() => import(/* webpackChunkName: "shell-fr" */ '../components/ShellFr.tsx')),
  it: dynamic(() => import(/* webpackChunkName: "shell-it" */ '../components/ShellIt.tsx')),
  nl: dynamic(() => import(/* webpackChunkName: "shell-nl" */ '../components/ShellNl.tsx')),
  pl: dynamic(() => import(/* webpackChunkName: "shell-pl" */ '../components/ShellPl.tsx')),
  tr: dynamic(() => import(/* webpackChunkName: "shell-tr" */ '../components/ShellTr.tsx')),
} satisfies Record<Locale, React.ComponentType<Omit<ShellProps, 't'>>>;

export default function App({ Component, pageProps }: AppProps<{ slug?: unknown }>) {
  const router = useRouter();
  const locale = useMissingPageLocale(router.pathname === '/404', isLocale(router.locale) ? router.locale : DEFAULT_LOCALE);
  const Shell = SHELLS[locale];
  const { slug } = pageProps;
  return (
    <ErrorBoundary>
      <Shell locale={locale} home={router.pathname === '/' || router.pathname === '/you'} slug={isGuideSlug(slug) || isSearchGuideSlug(slug) || isLegalSlug(slug) ? slug : ''}>
        <Component {...pageProps} />
      </Shell>
    </ErrorBoundary>
  );
}
