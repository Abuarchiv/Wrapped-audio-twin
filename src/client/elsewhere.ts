// Where else a twin may have posted: searches on other sites, prepared from the card. Everything is built in the browser from
// what the card already holds and handed to the person as plain links: nothing is sent to us, and nothing is requested from
// any of these sites before a tap. What a site hears is an ordinary search, the words in the address, only once it is opened.
import type { PosterClaim } from './poster-text.ts';

export const SEARCH_SITES = ['reddit', 'x', 'bluesky', 'threads'] as const;
export type SearchSite = (typeof SEARCH_SITES)[number];
export const SITE_NAMES: Record<SearchSite, string> = { reddit: 'Reddit', x: 'X', bluesky: 'Bluesky', threads: 'Threads' };

export interface Searches {
  /** One address per site, for the two connection artists and "audio twin", or none when the card names no artist. */
  sites: { site: SearchSite; url: string }[];
  /** The twin's city, and the search for its communities on Reddit, or null when the card names no place. */
  city: { name: string; url: string } | null;
}

/** The searches for a twin card. Empty when the card says too little to search for. */
export function searchesFor(claim: PosterClaim): Searches {
  const artists = (claim.link?.artists ?? []).map((a) => a.replace(/["“”„]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 2);
  // The place label reads "Berlin" or "Barcelona, Spain": the first part is the city.
  const name = claim.place?.label?.split(',')[0]?.trim() ?? '';
  const q = encodeURIComponent([...artists.map((a) => `"${a}"`), '"audio twin"'].join(' '));
  return {
    sites: artists.length === 0 ? [] : [
      { site: 'reddit', url: `https://www.reddit.com/search/?q=${q}` },
      { site: 'x', url: `https://x.com/search?q=${q}&f=live` },
      { site: 'bluesky', url: `https://bsky.app/search?q=${q}` },
      { site: 'threads', url: `https://www.threads.com/search?q=${q}` },
    ],
    city: name ? { name, url: `https://www.reddit.com/subreddits/search?q=${encodeURIComponent(name)}` } : null,
  };
}
