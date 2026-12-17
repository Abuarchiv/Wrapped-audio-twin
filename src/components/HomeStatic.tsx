import Link from 'next/link';
import { Fragment } from 'react';
import type { HomeLinks } from '../content/guides/index.ts';
import { AUTHOR_URL } from '../domain/locales.ts';
import { useSite } from './app-context.ts';
import { HomeFaq } from './HomeFaq.tsx';
import { PressMention } from './PressMention.tsx';
import { ShareLinks } from './ShareLinks.tsx';

/** The first screen without scripts: the same line, one way in, and the way back for people who have a key. */
export function HomeIntro() {
  const { t, locale } = useSite();
  return (
    <>
      <h1 className="drop-h1">
        <span className="kicker">{t.homeH1}</span>{' '}
        <span className="say">{t.dropTitle}</span>
      </h1>
      <p className="sub">{t.r1s}</p>
      <div className="go">
        <a className="btn" data-go href="#/add">{t.start}</a>
        <Link className="textlink" href="/audio-twin-card-checklist/" locale={locale}>{t.cardHelp}</Link>
        <Link className="textlink" href="/audio-twin-not-showing/" locale={locale}>{t.missingTwinHelp}</Link>
        <a className="textlink" href="#/key">{t.haveKey}</a>
        <a className="textlink" href="#/compare">{t.cmpNav}</a>
      </div>
      <p className="drop-twin">{t.dropNoTwin}</p>
    </>
  );
}

/** Readable home content for crawlers and visitors before JavaScript is available. */
export function HomeStatic({ links, tries }: { links: HomeLinks; tries: number }) {
  const { t, locale } = useSite();
  return (
    <section className="static">
      <div className="static-intro"><HomeIntro /></div>
      <div className="static-detail">
        <h2>{t.r2}</h2><p>{t.r2s}</p>
        <h2>{t.r4}</h2><p>{t.r4s}</p>
        <h2>{t.r5}</h2><p>{t.r5s}</p>
        <h2>{t.r6}</h2>
        <ul>
          <li>{t.v1k}: {t.v1}</li><li>{t.v2k}: {t.v2}</li><li>{t.v3k}: {t.v3}</li><li>{t.v4k}: {t.v4}</li>
        </ul>
        <h2>{t.front.proof.say(new Intl.NumberFormat(locale).format(tries))}</h2><p>{t.front.proof.sub}</p>
        <h2>{t.front.share.say}</h2><p>{t.front.share.sub}</p>
        <ShareLinks />
        <HomeFaq />
        <PressMention />
        <p>
          <Link className="textlink" href="/audio-twin/" locale={locale}>{t.guide}</Link>
          {'\u00a0· '}<Link className="textlink" href="/audio-twin-match/" locale={locale}>{links.match}</Link>
        </p>
        <p>{links.searchGuides.filter((guide) => guide.slug !== 'audio-twin-card-checklist').map((guide, i) => <Fragment key={guide.slug}>{i > 0 && '\u00a0· '}<Link className="textlink" href={`/${guide.slug}/`} locale={locale}>{guide.text}</Link></Fragment>)}</p>
        <p>
          <Link className="textlink" href="/imprint/" locale={locale}>{t.imprint}</Link>
          {'\u00a0· '}<Link className="textlink" href="/privacy/" locale={locale}>{t.privacy}</Link>
        </p>
        <p>{t.noscript}</p>
        <p>{t.builtBy} <a className="textlink" href={AUTHOR_URL}>Abuarchiv</a>.</p>
      </div>
    </section>
  );
}
