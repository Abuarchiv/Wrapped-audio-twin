import Link from 'next/link';
import { Fragment } from 'react';
import type { HomeLinks } from '../content/guides/index.ts';
import { AUTHOR_URL } from '../domain/locales.ts';
import { useSite } from './app-context.ts';

/**
 * The same content as the scrolling story, as a plain page: what search engines read and what stays when
 * JavaScript is unavailable. The stylesheet fades it in late, so it never flashes before the story replaces it.
 */
export function HomeStatic({ links }: { links: HomeLinks }) {
  const { t, locale } = useSite();
  return (
    <section className="static">
      <h1 className="say">{t.r1}</h1>
      <p className="sub">{t.r1s}</p>
      {links.english && (
        <>
          <p><a className="btn" href="#/add">{t.start}</a></p>
          <p><Link className="textlink" href={links.english.checklist.href} locale="en">{links.english.checklist.text}</Link></p>
          <p>{links.english.note}</p>
        </>
      )}
      <h2>{t.r2}</h2><p>{t.r2s}</p>
      <h2>{t.r4}</h2><p>{t.r4s}</p>
      <h2>{t.r5}</h2><p>{t.r5s}</p>
      <h2>{t.r6}</h2>
      <ul>
        <li>{t.v1k}: {t.v1}</li><li>{t.v2k}: {t.v2}</li><li>{t.v3k}: {t.v3}</li><li>{t.v4k}: {t.v4}</li>
      </ul>
      <p>
        <Link className="textlink" href="/audio-twin/" locale={locale}>{t.guide}</Link>
        {' · '}<Link className="textlink" href="/audio-twin-not-showing/" locale={locale}>{links.notShowing}</Link>
        {' · '}<Link className="textlink" href="/audio-twin-match/" locale={locale}>{links.match}</Link>
      </p>
      {links.english && (
        <p>{links.english.guides.map((guide, i) => <Fragment key={guide.href}>{i > 0 && ' · '}<Link className="textlink" href={guide.href} locale="en">{guide.text}</Link></Fragment>)}</p>
      )}
      <p>{t.noscript}</p>
      <p>{t.builtBy} <a className="textlink" href={AUTHOR_URL}>Abuarchiv</a>.</p>
    </section>
  );
}
