import Link from 'next/link';
import { HOME_FAQ } from '../content/home-faq.ts';
import { useSite } from './app-context.ts';
import { GUIDE_LINKS } from './Shell.tsx';

/**
 * How the finder works and what people ask before trusting it: the same text with and without JavaScript. Under the home page's
 * story it is folded to one line, so the page ends with the invitation; search engines read folded text as well. Folded, it also
 * holds the guides, which the home page's footer does not list.
 */
export function HomeFaq({ folded = false }: { folded?: boolean }) {
  const { locale, t } = useSite();
  const faq = HOME_FAQ[locale];
  const body = (
    <>
      <h2 id="home-how">{faq.how}</h2>
      <ol>{faq.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      {!folded && <h2>{faq.faqTitle}</h2>}
      {faq.faq.map(({ q, a, more }) => (
        <div key={q}>
          <h3>{q}</h3>
          {/* Folded, the guide list at the end links every guide: a link after the answer would be the same one twice. */}
          <p>{a}{more && !folded && <>{' '}<Link className="textlink" href={`/${more[0]}/`} locale={locale}>{more[1]}</Link></>}</p>
        </div>
      ))}
      {folded && <p className="home-guides">{GUIDE_LINKS.map((guide) => <Link key={guide} className="textlink" href={`/${guide}/`} locale={locale}>{t.guideNav[guide]}</Link>)}</p>}
    </>
  );
  return folded
    ? <details className="home-faq" data-home-faq><summary>{faq.faqTitle}</summary>{body}</details>
    : <section className="home-faq" aria-labelledby="home-how">{body}</section>;
}
