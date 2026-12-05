// Links the new guides share: Spotify's own words, and the places in the open source code that back a statement about this site.
import { REPO_URL } from '../../domain/locales.ts';

/** TechCrunch, 3 December 2026: Spotify says Audio Twin matches are not necessarily mutual. */
export const NOT_MUTUAL_PRESS = 'https://techcrunch.com/2026/12/03/sorry-folks-you-might-not-be-your-spotify-wrapped-audio-twins-twin/';

export const link = (url: string, label: string): string => `<a class="textlink" href="${url}">${label}</a>`;

/**
 * A statement about this site is only as good as the place where a reader can check it. `path` is a file of this repository;
 * a test opens every one of them, so a moved file cannot leave a dead link behind.
 */
export const code = (path: string): string => `<a class="textlink" href="${REPO_URL}/blob/main/${path}" rel="noopener">${path}</a>`;
