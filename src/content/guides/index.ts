// The guides as ready-made pages: HTML for the article, plus what search engines read about it.
// Runs at build time only (getStaticProps). The texts are our own static content, so they are trusted HTML.
import { AUTHOR_URL, SEARCH_GUIDE_SLUGS, homePath, isSearchGuideLocale, isSearchGuideSlug, pagePath } from '../../domain/locales.ts';
import type { GuideSlug, Locale, SearchGuideLocale, SearchGuideSlug } from '../../domain/locales.ts';
import { MESSAGES } from '../../i18n/index.ts';
import { HOME_EXTRAS } from './home-extras.ts';
import type { HomeExtras } from './home-extras.ts';
import { HOW_TO } from './how-to.ts';
import { assertMatchDemo } from './match-demo.ts';
import { MATCH, MATCH_SOURCE } from './match.ts';
import { NEWSROOM, NOT_SHOWING } from './not-showing.ts';
import { SEARCH_DE } from './search-de.ts';
import { SEARCH_EN } from './search-en.ts';
import type { SearchGuide } from './types.ts';

export interface GuidePage {
  title: string;
  description: string;
  /** Extra class names of the <article>. */
  className: string;
  /** Inner HTML of the <article>. */
  html: string;
  /** Structured data (schema.org) without URLs; the page adds those when it knows its public origin. */
  jsonLd: Record<string, unknown>;
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
const plain = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,:;?!])/g, '$1').trim();
/** `images`: paths of the article's own pictures. The page turns them into URLs, or names the site's picture. */
const article = (headline: string, description: string, locale: Locale, images?: string[]): Record<string, unknown> => ({
  '@context': 'https://schema.org', '@type': 'Article', headline, description, inLanguage: locale,
  author: { '@type': 'Organization', name: 'Wrapped Audio Twin' }, ...(images && { image: images }),
});

export const SEARCH_GUIDES: Record<SearchGuideLocale, Record<SearchGuideSlug, SearchGuide>> = { en: SEARCH_EN, de: SEARCH_DE };

/** The search guides of a language, as links: all of them, or all but the one being read. Empty where the language has none. */
const searchLinks = (locale: Locale, current?: string): { slug: SearchGuideSlug; text: string }[] =>
  (isSearchGuideLocale(locale) ? SEARCH_GUIDE_SLUGS.filter((slug) => slug !== current).map((slug) => ({ slug, text: SEARCH_GUIDES[locale][slug].link })) : []);
const searchResources = (locale: Locale, current: string): string => {
  const links = searchLinks(locale, current).map(({ slug, text }) => `<a class="textlink" href="${pagePath(locale, slug)}">${esc(text)}</a>`);
  return links.length ? `<p>${links.join(' · ')}</p>` : '';
};

function faqPage(locale: Locale, slug: Exclude<GuideSlug, 'audio-twin-match'> | SearchGuideSlug): GuidePage {
  const t = MESSAGES[locale], home = homePath(locale), notShowing = slug === 'audio-twin-not-showing';
  const search = isSearchGuideSlug(slug) ? SEARCH_GUIDES[isSearchGuideLocale(locale) ? locale : 'en'][slug] : null;
  const guide = search ?? (notShowing ? NOT_SHOWING[locale] : HOW_TO[locale]);
  // The "not showing" guide answers people who have no card yet: it points to the main guide instead of the form.
  const related = notShowing
    ? `<a class="textlink" href="${pagePath(locale, 'audio-twin')}">${esc(t.guide)}</a>`
    : `<a class="textlink" href="${pagePath(locale, 'audio-twin-not-showing')}">${esc(NOT_SHOWING[locale].link)}</a>`;
  const cta = notShowing ? '' : `<div class="row"><a class="btn" href="${home}#/add">${esc(t.start)}</a></div>`;
  const sections = guide.sections.map(([question, html], i) => `<h2>${esc(question)}</h2>${html.replaceAll('{home}', home)}${i === 3 ? cta : ''}`);
  return {
    title: guide.title, description: guide.desc, className: '',
    html: `<h1 class="title">${esc(guide.h1)}</h1><p class="quiet">${esc(guide.lede)}</p>${sections.join('')}`
      + searchResources(locale, slug)
      + `<div class="row">${related} · <a class="textlink" href="${pagePath(locale, 'audio-twin-match')}">${esc(MATCH[locale].link)}</a></div>${cta}`,
    jsonLd: slug === 'audio-twin'
      ? {
        '@context': 'https://schema.org', '@type': 'FAQPage', name: guide.h1, inLanguage: locale,
        mainEntity: guide.sections.map(([question, html]) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: plain(html) } })),
      }
      : article(guide.h1, guide.desc, locale, search?.images),
  };
}

function matchPage(locale: Locale): GuidePage {
  assertMatchDemo();
  const t = MESSAGES[locale], guide = MATCH[locale];
  const cases = guide.choices.map(([label, text], i) => `<details class="case"><summary>${esc(label)}</summary><p>${esc(text)}</p><p><strong>${esc(guide.results[i] ?? '')}</strong></p></details>`).join('');
  return {
    title: guide.title, description: guide.desc, className: 'match-demo',
    html: `<h1 class="title">${esc(guide.h1)}</h1><p class="quiet">${esc(guide.lede)} <a class="textlink" href="${NEWSROOM}">Spotify Newsroom</a>.</p>`
      + `<h2>${esc(guide.demoTitle)}</h2><p>${esc(guide.demoIntro)}</p>${cases}<p class="quiet">${esc(guide.caveat)}</p>`
      + `<p>${esc(t.builtBy)} <a class="textlink" href="${AUTHOR_URL}">Abuarchiv</a>. <a class="textlink" href="${MATCH_SOURCE}">${esc(guide.source)}</a></p>`
      + `<div class="row"><a class="btn" href="${homePath(locale)}#/add">${esc(t.start)}</a><a class="textlink" href="${pagePath(locale, 'audio-twin')}">${esc(guide.next)}</a></div>`,
    jsonLd: article(guide.h1, guide.desc, locale),
  };
}

export const guidePage = (locale: Locale, slug: GuideSlug | SearchGuideSlug): GuidePage => (slug === 'audio-twin-match' ? matchPage(locale) : faqPage(locale, slug));

export interface HomeLinks {
  /** Texts of the links to the two guides that have their own link text. */
  notShowing: string;
  match: string;
  /** Only in the languages that have search guides: what the home page adds, and links to those guides. */
  extras: HomeExtras | null;
  searchGuides: { slug: SearchGuideSlug; text: string }[];
}
export const homeLinks = (locale: Locale): HomeLinks => ({
  notShowing: NOT_SHOWING[locale].link,
  match: MATCH[locale].link,
  extras: isSearchGuideLocale(locale) ? HOME_EXTRAS[locale] : null,
  searchGuides: searchLinks(locale),
});
