import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { Shell } from '../components/Shell.tsx';
import { DEFAULT_LOCALE, isGuideSlug, isLegalSlug, isLocale, isSearchGuideSlug } from '../domain/locales.ts';
import '../styles/globals.css';

export default function App({ Component, pageProps }: AppProps<{ slug?: unknown }>) {
  const router = useRouter();
  const locale = isLocale(router.locale) ? router.locale : DEFAULT_LOCALE;
  const { slug } = pageProps;
  return (
    <Shell locale={locale} home={router.pathname === '/'} slug={isGuideSlug(slug) || isSearchGuideSlug(slug) || isLegalSlug(slug) ? slug : ''}>
      <Component {...pageProps} />
    </Shell>
  );
}
