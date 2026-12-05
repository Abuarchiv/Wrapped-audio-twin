import Head from 'next/head';
import Link from 'next/link';
import { useSite } from '../components/app-context.ts';
import { Emblem } from '../components/Emblem.tsx';

export default function NotFound() {
  const { t, locale } = useSite();
  return (
    <>
      <Head>
        <title>{`${t.notFound} · Wrapped Audio Twin`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <section className="flow solo">
        {/* Nothing here: the cells of the mark have flown apart. */}
        <Emblem shape="lost" />
        <h1 className="title">{t.notFound}</h1>
        <div className="row"><Link className="btn" href="/" locale={locale}>{t.notFoundHome}</Link></div>
      </section>
    </>
  );
}
