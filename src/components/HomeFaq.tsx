import Link from 'next/link';
import { HOME_FAQ } from '../content/home-faq.ts';
import { useSite } from './app-context.ts';

/** How the finder works and what people ask before trusting it: the same text with and without JavaScript. */
export function HomeFaq() {
  const { locale } = useSite();
  const faq = HOME_FAQ[locale];
  return (
    <section className="home-faq" aria-labelledby="home-how">
      <h2 id="home-how">{faq.how}</h2>
      <ol>{faq.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      <h2>{faq.faqTitle}</h2>
      {faq.faq.map(({ q, a, more }) => (
        <div key={q}>
          <h3>{q}</h3>
          <p>{a}{more && <>{' '}<Link className="textlink" href={`/${more[0]}/`} locale={locale}>{more[1]}</Link></>}</p>
        </div>
      ))}
    </section>
  );
}
