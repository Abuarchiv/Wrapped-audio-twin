// The texts of another language, fetched only when a post or a poster is written for a twin who reads it. A visit
// otherwise downloads its own language only (src/pages/_app.tsx), so these are separate chunks and nothing is loaded
// for a twin who reads the same language as the sender.
import type { Locale } from '../domain/locales.ts';
import type { Messages } from '../i18n/index.ts';

const LOADERS: Record<Locale, () => Promise<Messages>> = {
  en: () => import(/* webpackChunkName: "texts-en" */ '../i18n/en.ts').then((m) => m.en),
  de: () => import(/* webpackChunkName: "texts-de" */ '../i18n/de.ts').then((m) => m.de),
  es: () => import(/* webpackChunkName: "texts-es" */ '../i18n/es.ts').then((m) => m.es),
  pt: () => import(/* webpackChunkName: "texts-pt" */ '../i18n/pt.ts').then((m) => m.pt),
  fr: () => import(/* webpackChunkName: "texts-fr" */ '../i18n/fr.ts').then((m) => m.fr),
  it: () => import(/* webpackChunkName: "texts-it" */ '../i18n/it.ts').then((m) => m.it),
  nl: () => import(/* webpackChunkName: "texts-nl" */ '../i18n/nl.ts').then((m) => m.nl),
  pl: () => import(/* webpackChunkName: "texts-pl" */ '../i18n/pl.ts').then((m) => m.pl),
  tr: () => import(/* webpackChunkName: "texts-tr" */ '../i18n/tr.ts').then((m) => m.tr),
};

export const loadTexts = (locale: Locale): Promise<Messages> => LOADERS[locale]();
