// Links the new guides share: Spotify's own words, and the places in the open source code that back a statement about this site.
import { REPO_URL } from '../../domain/locales.ts';

/** TechCrunch, 2 December 2026: listed finder sites, including WrappedAudioTwin.com. */
export const FINDERS_PRESS = 'https://techcrunch.com/2026/12/02/someone-made-a-website-to-help-you-find-your-spotify-wrapped-audio-twin/';
/** TechCrunch, 3 December 2026: Spotify says Audio Twin matches are not necessarily mutual, and lists WrappedAudioTwin.com again. */
export const NOT_MUTUAL_PRESS = 'https://techcrunch.com/2026/12/03/sorry-folks-you-might-not-be-your-spotify-wrapped-audio-twins-twin/';
/** The headlines as TechCrunch published them, used as the link text. */
export const PRESS_HEADLINES = {
  finders: 'Someone made a website to help you find your Spotify Wrapped Audio Twin',
  notMutual: 'Sorry, folks, you might not be your Spotify Wrapped Audio Twin\'s twin',
} as const;

export const link = (url: string, label: string): string => `<a class="textlink" href="${url}">${label}</a>`;

/**
 * A statement about this site is only as good as the place where a reader can check it. `path` is a file of this repository;
 * a test opens every one of them, so a moved file cannot leave a dead link behind.
 */
export const code = (path: string): string => `<a class="textlink" href="${REPO_URL}/blob/main/${path}" rel="noopener">${path}</a>`;
