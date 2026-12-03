// The guides as ready-made pages: HTML for the article, plus what search engines read about it.
// Runs at build time only (getStaticProps). The texts are our own static content, so they are trusted HTML.
import { AUTHOR_URL, ENGLISH_GUIDE_SLUGS, homePath, isEnglishGuideSlug, pagePath } from '../../domain/locales.ts';
import type { EnglishGuideSlug, GuideSlug, Locale } from '../../domain/locales.ts';
import { MESSAGES } from '../../i18n/index.ts';
import { ENGLISH_HOME } from './english-home.ts';
import { ENGLISH_GUIDES } from './english.ts';
import { HOW_TO } from './how-to.ts';
import { assertMatchDemo } from './match-demo.ts';
import { MATCH, MATCH_SOURCE } from './match.ts';
import { NEWSROOM, NOT_SHOWING } from './not-showing.ts';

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

/** Links to the English-only guides, shown wherever the page itself is in English. */
const englishLinks = (): string => ENGLISH_GUIDE_SLUGS.map((slug) => `<a class="textlink" href="${pagePath('en', slug)}">${esc(ENGLISH_GUIDES[slug].link)}</a>`).join(' · ');

function faqPage(locale: Locale, slug: Exclude<GuideSlug, 'audio-twin-match'> | EnglishGuideSlug): GuidePage {
  const t = MESSAGES[locale], home = homePath(locale), notShowing = slug === 'audio-twin-not-showing';
  const guide = slug === 'audio-twin' ? HOW_TO[locale] : notShowing ? NOT_SHOWING[locale] : ENGLISH_GUIDES[slug];
  // The "not showing" guide answers people who have no card yet: it points to the main guide instead of the form.
  const related = notShowing
    ? `<a class="textlink" href="${pagePath(locale, 'audio-twin')}">${esc(t.guide)}</a>`
    : `<a class="textlink" href="${pagePath(locale, 'audio-twin-not-showing')}">${esc(NOT_SHOWING[locale].link)}</a>`;
  const cta = notShowing ? '' : `<div class="row"><a class="btn" href="${home}#/add">${esc(t.start)}</a></div>`;
  const sections = guide.sections.map(([question, html], i) => `<h2>${esc(question)}</h2>${html.replaceAll('{home}', home)}${i === 3 ? cta : ''}`);
  return {
    title: guide.title, description: guide.desc, className: '',
    html: `<h1 class="title">${esc(guide.h1)}</h1><p class="quiet">${esc(guide.lede)}</p>${sections.join('')}`
      + (locale === 'en' ? `<p>${englishLinks()}</p>` : '')
      + `<div class="row">${related} · <a class="textlink" href="${pagePath(locale, 'audio-twin-match')}">${esc(MATCH[locale].link)}</a></div>${cta}`,
    jsonLd: slug === 'audio-twin'
      ? {
        '@context': 'https://schema.org', '@type': 'FAQPage', name: guide.h1, inLanguage: locale,
        mainEntity: guide.sections.map(([question, html]) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: plain(html) } })),
      }
      : article(guide.h1, guide.desc, locale, isEnglishGuideSlug(slug) ? ENGLISH_GUIDES[slug].images : undefined),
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

export const guidePage = (locale: Locale, slug: GuideSlug | EnglishGuideSlug): GuidePage => (slug === 'audio-twin-match' ? matchPage(locale) : faqPage(locale, slug));

export interface HomeLinks {
  /** Texts of the links to the two guides that have their own link text. */
  notShowing: string;
  match: string;
  /** Only on the English home page: where to start, a note for search engines and the English-only guides. */
  english: { checklist: { href: string; text: string }; note: string; guides: { href: string; text: string }[] } | null;
}
export const homeLinks = (locale: Locale): HomeLinks => ({
  notShowing: NOT_SHOWING[locale].link,
  match: MATCH[locale].link,
  english: locale === 'en' ? { ...ENGLISH_HOME, guides: ENGLISH_GUIDE_SLUGS.map((slug) => ({ href: pagePath('en', slug), text: ENGLISH_GUIDES[slug].link })) } : null,
});
