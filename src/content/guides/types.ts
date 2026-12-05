import type { SearchGuideSlug } from '../../domain/locales.ts';

/** A guide made of questions and answers. Answers are ready-made HTML written by us. */
export interface FaqGuide {
  /** Page title and meta description, written for search results. */
  title: string;
  desc: string;
  h1: string;
  lede: string;
  sections: [question: string, html: string][];
}

/** The search guides about the twin cards. The Wrapped guide, the "what is it" guide, the FAQ, the safety guide and the comparison have their own files. */
export type CardGuideSlug = Exclude<SearchGuideSlug, 'spotify-wrapped-2026' | 'what-is-audio-twin' | 'audio-twin-faq' | 'is-audio-twin-finder-safe' | 'audio-twin-finders-compared'>;

/** A guide that answers a search query. */
export interface SearchGuide extends FaqGuide {
  /** Text of links that lead to this guide. */
  link: string;
  /** Paths of the pictures the guide shows, for search engines. */
  images?: string[];
}

/** The match demo: four invented cases, each with the result the matcher computes for it. */
export interface MatchGuide {
  title: string;
  desc: string;
  h1: string;
  /** Text of links pointing to this guide. */
  link: string;
  lede: string;
  /** The private comparison: a heading, what it is, the steps, and who can read a comparison link. */
  compareTitle: string;
  compareIntro: string;
  compareSteps: string[];
  comparePrivacy: string;
  /** Text of the button that opens the comparison. */
  compareLink: string;
  demoTitle: string;
  demoIntro: string;
  choices: [label: string, text: string][];
  results: string[];
  caveat: string;
  source: string;
  next: string;
}
