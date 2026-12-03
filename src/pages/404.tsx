import Head from 'next/head';
import Link from 'next/link';
import { useSite } from '../components/app-context.ts';

export default function NotFound() {
  const { t, locale } = useSite();
  return (
    <>
      <Head>
        <title>{`${t.notFound} · Wrapped Audio Twin`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <section className="flow solo">
        <h1 className="title">{t.notFound}</h1>
        <div className="row"><Link className="btn-line" href="/" locale={locale}>{t.back}</Link></div>
      </section>
    </>
  );
}
