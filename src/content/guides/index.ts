// The guides as ready-made pages: HTML for the article, plus what search engines read about it.
// Runs at build time only (getStaticProps). The texts are our own static content, so they are trusted HTML.
import { AUTHOR_URL, DEFAULT_LOCALE, SEARCH_GUIDE_SLUGS, homePath, isLegalSlug, isSearchGuideSlug, pagePath } from '../../domain/locales.ts';
import type { GuideSlug, LegalSlug, Locale, PageSlug, SearchGuideSlug } from '../../domain/locales.ts';
import { MESSAGES } from '../../i18n/index.ts';
import { LEGAL, LEGAL_DESCRIPTIONS, legalOperator } from '../legal.ts';
import { UPDATED } from '../updated.ts';
import { FAQ } from './faq.ts';
import { FINDERS_GUIDE } from './finders.ts';
import { HOW_TO } from './how-to.ts';
import { STRANGER_TRIES } from '../../domain/stress-figures.ts';
import { assertMatchDemo } from './match-demo.ts';
import { MATCH, MATCH_SOURCE } from './match.ts';
import { NEWSROOM, NOT_SHOWING } from './not-showing.ts';
import { SAFE } from './safe.ts';
import { shareEnd } from './share.ts';
import { SEARCH_DE } from './search-de.ts';
import { SEARCH_EN } from './search-en.ts';
import { SEARCH_INTERNATIONAL } from './search-international.ts';
import type { SearchGuide } from './types.ts';
import { WHAT_IS } from './what-is.ts';
import { WRAPPED_2026 } from './wrapped-2026.ts';

export interface GuidePage {
  title: string;
  description: string;
  /** Alt text of the social preview picture, in this language. */
  ogAlt: string;
  /** Extra class names of the <article>. */
  className: string;
  /** Inner HTML of the <article>. */
  html: string;
  /** Name of the page in the breadcrumb trail (home > this page). */
  crumb: string;
  /** Structured data (schema.org) without URLs; the page adds those when it knows its public origin. */
  jsonLd: Record<string, unknown>;
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
const plain = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,:;?!])/g, '$1').trim();
/** `images`: paths of the article's own pictures. The page turns them into URLs, or names the site's picture. */
const article = (headline: string, description: string, locale: Locale, slug: PageSlug, images?: string[]): Record<string, unknown> => ({
  '@context': 'https://schema.org', '@type': 'Article', headline, description, inLanguage: locale, datePublished: UPDATED[slug].published, dateModified: UPDATED[slug].modified,
  author: { '@type': 'Organization', name: 'Wrapped Audio Twin' }, publisher: { '@type': 'Organization', name: 'Wrapped Audio Twin' }, ...(images && { image: images }),
});

/** The guides with a file of their own: the Wrapped guide, the explainer, and the three that answer questions about finders. */
const own = (locale: Locale) => ({
  'spotify-wrapped-2026': WRAPPED_2026[locale], 'what-is-audio-twin': WHAT_IS[locale],
  'audio-twin-faq': FAQ[locale], 'is-audio-twin-finder-safe': SAFE[locale], 'audio-twin-finders-compared': FINDERS_GUIDE[locale],
});
const SEARCH_GUIDES: Record<Locale, Record<SearchGuideSlug, SearchGuide>> = {
  en: { ...SEARCH_EN, ...own('en') },
  de: { ...SEARCH_DE, ...own('de') },
  es: { ...SEARCH_INTERNATIONAL.es, ...own('es') },
  pt: { ...SEARCH_INTERNATIONAL.pt, ...own('pt') },
  fr: { ...SEARCH_INTERNATIONAL.fr, ...own('fr') },
  it: { ...SEARCH_INTERNATIONAL.it, ...own('it') },
  nl: { ...SEARCH_INTERNATIONAL.nl, ...own('nl') },
  pl: { ...SEARCH_INTERNATIONAL.pl, ...own('pl') },
  tr: { ...SEARCH_INTERNATIONAL.tr, ...own('tr') },
};
export const searchGuide = (locale: Locale, slug: SearchGuideSlug): SearchGuide => SEARCH_GUIDES[locale][slug];
/** The guides name the English illustrations. Every other language has its own copies with translated labels, in a
 * folder named after it (made by scripts/guide-art.ts), so the pictures say what the text around them says. */
const localArt = (locale: Locale, text: string): string => (locale === DEFAULT_LOCALE ? text : text.replaceAll('/guide-art/', `/guide-art/${locale}/`));

/** The search guides as links: all of them, or all but the one being read. */
const searchLinks = (locale: Locale, current?: string): { slug: SearchGuideSlug; text: string }[] =>
  SEARCH_GUIDE_SLUGS.filter((slug) => slug !== current).map((slug) => ({ slug, text: searchGuide(locale, slug).link }));
const searchResources = (locale: Locale, current: string): string =>
  `<p>${searchLinks(locale, current).map(({ slug, text }) => `<a class="textlink" href="${pagePath(locale, slug)}">${esc(text)}</a>`).join(' · ')}</p>`;

function faqPage(locale: Locale, slug: Exclude<GuideSlug, 'audio-twin-match'> | SearchGuideSlug): GuidePage {
  const t = MESSAGES[locale], home = homePath(locale), notShowing = slug === 'audio-twin-not-showing';
  const search = isSearchGuideSlug(slug) ? searchGuide(locale, slug) : null;
  const guide = search ?? (notShowing ? NOT_SHOWING[locale] : HOW_TO[locale]);
  // Every guide leads to the main guide and to the "not showing" guide (the "not showing" guide answers people who have
  // no card yet: it points to the main guide instead of the form).
  const related = [
    slug !== 'audio-twin' && `<a class="textlink" href="${pagePath(locale, 'audio-twin')}">${esc(t.guide)}</a>`,
    !notShowing && `<a class="textlink" href="${pagePath(locale, 'audio-twin-not-showing')}">${esc(NOT_SHOWING[locale].link)}</a>`,
  ].filter(Boolean).join(' · ');
  const start = `<a class="btn" href="${home}#/add">${esc(t.start)}</a>`;
  const cta = notShowing ? '' : `<div class="row">${start}</div>`;
  // Whoever reads about contacting a twin may already have someone in mind: the private comparison is one step away.
  const compare = slug === 'contact-audio-twin' ? `<a class="textlink" href="${home}#/compare">${esc(MATCH[locale].compareLink)}</a>` : '';
  const posterSection = slug === 'contact-audio-twin' ? `<h2>${esc(t.draftPoster)}</h2><p>${esc(t.draftPosterHint)}</p>` : '';
  const sections = guide.sections.map(([question, html], i) => `<h2>${esc(question)}</h2>${localArt(locale, html.replaceAll('{home}', home))}${i === 3 ? cta : ''}`);
  return {
    title: guide.title, description: guide.desc, ogAlt: t.ogAlt, className: slug === 'audio-twin-finders-compared' ? 'finders' : '', crumb: guide.h1,
    html: `<h1 class="title">${esc(guide.h1)}</h1><p class="quiet">${esc(guide.lede)}</p>${sections.join('')}`
      + posterSection + searchResources(locale, slug)
      + `<div class="row">${related} · <a class="textlink" href="${pagePath(locale, 'audio-twin-match')}">${esc(MATCH[locale].link)}</a></div>${notShowing ? '' : `<div class="row">${start}${compare}</div>`}${shareEnd(locale)}`,
    jsonLd: slug === 'audio-twin' || slug === 'audio-twin-faq'
      ? {
        '@context': 'https://schema.org', '@type': 'FAQPage', name: guide.h1, inLanguage: locale, dateModified: UPDATED[slug].modified,
        mainEntity: guide.sections.map(([question, html]) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: plain(html) } })),
      }
      : article(guide.h1, guide.desc, locale, slug, search?.images?.map((src) => localArt(locale, src))),
  };
}

function matchPage(locale: Locale): GuidePage {
  assertMatchDemo();
  const t = MESSAGES[locale], guide = MATCH[locale];
  const cases = guide.choices.map(([label, text], i) => `<details class="case"><summary>${esc(label)}</summary><p>${esc(text)}</p><p><strong>${esc(guide.results[i] ?? '')}</strong></p></details>`).join('');
  return {
    title: guide.title, description: guide.desc, ogAlt: t.ogAlt, className: 'match-demo', crumb: guide.h1,
    html: `<h1 class="title">${esc(guide.h1)}</h1><p class="quiet">${esc(guide.lede)} <a class="textlink" href="${NEWSROOM}">Spotify Newsroom</a>.</p>`
      + `<h2>${esc(guide.compareTitle)}</h2><p>${esc(guide.compareIntro)}</p><ol>${guide.compareSteps.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>`
      + `<p>${esc(guide.comparePrivacy)}</p><p><a class="btn" href="${homePath(locale)}#/compare">${esc(guide.compareLink)}</a></p>`
      + `<h2>${esc(guide.demoTitle)}</h2><p>${esc(guide.demoIntro)}</p>${cases}`
      // What the stress test measures, with the number of tries taken from the test's own population: see src/domain/stress-figures.ts.
      + `<h2>${esc(t.front.proof.say(new Intl.NumberFormat(locale).format(STRANGER_TRIES)))}</h2><p>${esc(t.front.proof.sub)}</p><p class="live" data-live-line></p>`
      + `<p class="quiet">${esc(guide.caveat)}</p>`
      + `<p>${esc(t.builtBy)} <a class="textlink" href="${AUTHOR_URL}">Abuarchiv</a>. <a class="textlink" href="${MATCH_SOURCE}">${esc(guide.source)}</a></p>`
      // Like every guide, it links the others in its text: the footer does not list them.
      + searchResources(locale, 'audio-twin-match')
      + `<div class="row"><a class="btn" href="${homePath(locale)}#/add">${esc(t.start)}</a><a class="textlink" href="${pagePath(locale, 'audio-twin')}">${esc(guide.next)}</a><a class="textlink" href="${pagePath(locale, 'audio-twin-not-showing')}">${esc(NOT_SHOWING[locale].link)}</a></div>${shareEnd(locale)}`,
    jsonLd: article(guide.h1, guide.desc, locale, 'audio-twin-match'),
  };
}

/** The legal notice or the privacy policy as a page of its own: the same text as the view behind the "#". */
function legalPage(locale: Locale, slug: LegalSlug): GuidePage {
  const [title, body] = LEGAL[locale][slug], other = slug === 'imprint' ? 'privacy' : 'imprint';
  const html = body(legalOperator(locale));
  return {
    title: `${title} | Wrapped Audio Twin`, description: LEGAL_DESCRIPTIONS[locale][slug], ogAlt: MESSAGES[locale].ogAlt, className: '', crumb: title,
    html: `<h1 class="title">${esc(title)}</h1>${html}<div class="row"><a class="textlink" href="${pagePath(locale, other)}">${esc(LEGAL[locale][other][0])}</a> · <a class="textlink" href="${homePath(locale)}">Wrapped Audio Twin</a></div>`,
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: title, inLanguage: locale, dateModified: UPDATED[slug].modified },
  };
}

export const guidePage = (locale: Locale, slug: GuideSlug | SearchGuideSlug | LegalSlug): GuidePage =>
  (isLegalSlug(slug) ? legalPage(locale, slug) : slug === 'audio-twin-match' ? matchPage(locale) : faqPage(locale, slug));

export interface HomeLinks {
  /** Link text for the matching guide. */
  match: string;
  /** Links to the additional guides. */
  searchGuides: { slug: SearchGuideSlug; text: string }[];
}
export const homeLinks = (locale: Locale): HomeLinks => ({
  match: MATCH[locale].link,
  searchGuides: searchLinks(locale),
});
