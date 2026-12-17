// The TechCrunch mention as a plain text line: true, checkable, and useful to journalists who look for the source.
// The article headlines stay in English, as TechCrunch published them; only the sentence around them is translated.
import type { Locale } from '../domain/locales.ts';
import { FINDERS_PRESS, NOT_MUTUAL_PRESS, PRESS_HEADLINES } from './guides/links.ts';

export interface PressMention {
  lead: string;
  between: string;
  end: string;
}

export const PRESS: Record<Locale, PressMention> = {
  en: { lead: 'TechCrunch mentioned Wrapped Audio Twin: ', between: ' and ', end: '.' },
  de: { lead: 'TechCrunch hat Wrapped Audio Twin genannt: ', between: ' und ', end: '.' },
  es: { lead: 'TechCrunch mencionó Wrapped Audio Twin: ', between: ' y ', end: '.' },
  pt: { lead: 'O TechCrunch citou o Wrapped Audio Twin: ', between: ' e ', end: '.' },
  fr: { lead: 'TechCrunch a mentionné Wrapped Audio Twin\u00a0: ', between: ' et ', end: '.' },
  it: { lead: 'TechCrunch ha citato Wrapped Audio Twin: ', between: ' e ', end: '.' },
  nl: { lead: 'TechCrunch noemde Wrapped Audio Twin: ', between: ' en ', end: '.' },
  pl: { lead: 'TechCrunch wspomniał o Wrapped Audio Twin: ', between: ' i ', end: '.' },
  tr: { lead: 'TechCrunch’ın Wrapped Audio Twin hakkındaki iki yazısı: ', between: ' ve ', end: '.' },
};

const pressLink = (url: string, label: string): string => `<a class="textlink" href="${url}" rel="noopener">${label}</a>`;

/** The mention as HTML for the guide pages (the home component builds the same sentence with React). */
export const pressHtml = (locale: Locale): string => {
  const { lead, between, end } = PRESS[locale];
  return `${lead}${pressLink(FINDERS_PRESS, PRESS_HEADLINES.finders)}${between}${pressLink(NOT_MUTUAL_PRESS, PRESS_HEADLINES.notMutual)}${end}`;
};
