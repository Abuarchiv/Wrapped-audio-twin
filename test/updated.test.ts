// The dates a crawler reads: each page says when its text last changed, not when the site was last deployed.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { sitemapXml } from '../scripts/prebuild.ts';
import { guidePage } from '../src/content/guides/index.ts';
import { UPDATED } from '../src/content/updated.ts';
import { GUIDE_SLUGS, LEGAL_SLUGS, LOCALES, SEARCH_GUIDE_SLUGS, allPagePaths } from '../src/domain/locales.ts';
import type { PageSlug } from '../src/domain/locales.ts';
import { pageHash } from './helpers/page-hash.ts';

const SLUGS: PageSlug[] = ['', ...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS, ...LEGAL_SLUGS];
const today = new Date().toISOString().slice(0, 10);

test('every page has dates that make sense', () => {
  assert.deepEqual(Object.keys(UPDATED).sort(), [...SLUGS].sort(), 'one entry per page, no more');
  for (const slug of SLUGS) {
    const { published, modified } = UPDATED[slug];
    for (const day of [published, modified]) assert.match(day, /^\d{4}-\d{2}-\d{2}$/, `${slug || 'home'}: a day`);
    assert.ok(published <= modified, `${slug || 'home'}: modified is not before published`);
    assert.ok(modified <= today, `${slug || 'home'}: modified is not in the future`);
  }
});

test('a page whose text changed has its date moved: the hash of what a visitor reads is kept beside the date', () => {
  for (const slug of SLUGS) {
    const now = pageHash(slug);
    assert.equal(UPDATED[slug].hash, now, `The text of "${slug || 'home'}" changed. In src/content/updated.ts set its \`modified\` to the day of the change (today is ${today}) and its \`hash\` to '${now}'.`);
  }
  assert.equal(pageHash('audio-twin-faq'), pageHash('audio-twin-faq'), 'the same text, the same hash');
  assert.notEqual(pageHash('audio-twin-faq'), pageHash('is-audio-twin-finder-safe'));
});

test('the sitemap says when each page changed, whatever day the site is built on', (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2031-03-04T10:00:00Z') });
  const sitemap = sitemapXml('https://twin.example');
  assert.doesNotMatch(sitemap, /2031-03-04/, 'the deploy date is not the date of a page');
  for (const { slug, path } of allPagePaths()) {
    const block = sitemap.slice(sitemap.indexOf(`<loc>https://twin.example${path}</loc>`)).split('</url>')[0]!;
    assert.match(block, new RegExp(`<lastmod>${UPDATED[slug].modified}</lastmod>`), path);
  }
});

test('structured data: the article carries when it was published and by whom, the dates come from the same table', () => {
  for (const locale of LOCALES) {
    for (const slug of ['audio-twin-finders-compared', 'audio-twin-match', 'what-is-audio-twin'] as const) {
      const { jsonLd } = guidePage(locale, slug), at = `${locale}/${slug}`;
      assert.equal(jsonLd['@type'], 'Article', at);
      assert.equal(jsonLd.datePublished, UPDATED[slug].published, at);
      assert.equal(jsonLd.dateModified, UPDATED[slug].modified, at);
      assert.deepEqual(jsonLd.publisher, { '@type': 'Organization', name: 'Wrapped Audio Twin' }, `${at}: names a publisher (the page adds its address and logo)`);
    }
    for (const slug of ['audio-twin-faq', 'imprint'] as const) assert.equal(guidePage(locale, slug).jsonLd.dateModified, UPDATED[slug].modified, `${locale}/${slug}`);
  }
});
