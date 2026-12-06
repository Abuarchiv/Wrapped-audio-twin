// "Where else your twin may have posted": the searches are built from the card in the browser and are plain addresses.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SEARCH_SITES, SITE_NAMES, searchesFor } from '../src/client/elsewhere.ts';
import type { PosterClaim } from '../src/client/poster-text.ts';

const claim = (patch: Partial<PosterClaim> = {}): PosterClaim => ({
  country: 'ES', place: { label: 'Barcelona, Spain', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 },
  link: { artists: ['Trueno', 'Kacey Musgraves'], shared: 5, genre: 'Latin R&B', song: null }, ...patch,
});

test('a card with two artists and a city gets one search per site and the city\'s communities, as plain addresses', () => {
  const { sites, city } = searchesFor(claim());
  assert.deepEqual(sites.map((s) => s.site), [...SEARCH_SITES], 'Reddit, X, Bluesky and Threads');
  const query = '"Trueno" "Kacey Musgraves" "audio twin"';
  const urls = Object.fromEntries(sites.map((s) => [s.site, new URL(s.url)])) as Record<string, URL>;
  const where = (u: URL | undefined): string => `${u?.origin}${u?.pathname}`;
  assert.equal(where(urls.reddit), 'https://www.reddit.com/search/');
  assert.equal(where(urls.x), 'https://x.com/search');
  assert.equal(where(urls.bluesky), 'https://bsky.app/search');
  assert.equal(where(urls.threads), 'https://www.threads.com/search');
  for (const [site, url] of Object.entries(urls)) assert.equal(url.searchParams.get('q'), query, `${site}: the two artists and "audio twin"`);
  assert.equal(urls.x?.searchParams.get('f'), 'live', 'the newest posts first on X');
  assert.deepEqual(city, { name: 'Barcelona', url: 'https://www.reddit.com/subreddits/search?q=Barcelona' }, 'the first part of the label is the city');
  assert.equal(SITE_NAMES.x, 'X');
});

test('what a card says cannot change what a search asks for: quotes go, the rest is encoded', () => {
  const { sites, city } = searchesFor(claim({ place: { label: 'A&B=C #1, X', lat: null, lon: null }, link: { artists: ['Evil" OR "x', '&q=injected#frag'], shared: null, genre: null, song: null } }));
  for (const { url } of sites) {
    const parsed = new URL(url);
    assert.equal(parsed.hash, '', 'no fragment');
    assert.equal(parsed.searchParams.getAll('q').length, 1, 'one query, whatever the names hold');
    assert.equal(parsed.searchParams.get('q'), '"Evil OR x" "&q=injected#frag" "audio twin"');
    assert.deepEqual([...parsed.searchParams.keys()].filter((k) => k !== 'q' && k !== 'f'), []);
  }
  assert.equal(new URL(city?.url ?? '').searchParams.get('q'), 'A&B=C #1');
});

test('with less on the card there is less to search for, and with nothing there is no search at all', () => {
  assert.deepEqual(searchesFor(claim({ place: null })).city, null);
  assert.equal(searchesFor(claim({ place: null })).sites.length, 4);
  const oneArtist = searchesFor(claim({ link: { artists: ['Trueno'], shared: null, genre: null, song: null } }));
  assert.equal(new URL(oneArtist.sites[0]?.url ?? '').searchParams.get('q'), '"Trueno" "audio twin"');
  const noArtists = searchesFor(claim({ link: { artists: [' ', ''], shared: null, genre: null, song: null } }));
  assert.deepEqual(noArtists.sites, [], 'a search for "audio twin" alone would find everybody');
  assert.equal(noArtists.city?.name, 'Barcelona', 'the city still has communities');
  assert.deepEqual(searchesFor(claim({ place: null, link: { artists: [], shared: null, genre: null, song: null } })), { sites: [], city: null });
});
