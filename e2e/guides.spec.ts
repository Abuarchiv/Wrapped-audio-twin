import { expect, test } from '@playwright/test';
import { LOCALES, pagePath } from '../src/domain/locales.ts';

const ORIGIN = 'https://twin.example'; // PUBLIC_URL of the test build, see playwright.config.ts
const NEW = ['audio-twin-faq', 'is-audio-twin-finder-safe', 'audio-twin-finders-compared'] as const;

test('the comparison of finders reads on a phone and on a desktop, with no sideways scroll and no third-party request', async ({ page }) => {
  const hosts = new Set<string>();
  page.on('request', (request) => { if (/^https?:/.test(request.url())) hosts.add(new URL(request.url()).host); });
  for (const lang of ['en', 'de', 'tr'] as const) {
    for (const [width, height] of [[390, 844], [1440, 900]] as const) {
      await page.setViewportSize({ width, height });
      await page.goto(pagePath(lang, 'audio-twin-finders-compared'));
      const rows = page.locator('table.finders-table tbody tr');
      await expect(rows, `${lang} ${width}: one row per finder`).toHaveCount(15);
      await expect(rows.first(), 'this site is listed too, first').toHaveClass(/us/);
      const first = rows.first().locator('td').first();
      await expect(first).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${lang} ${width}: no sideways scroll`).toBeLessThanOrEqual(0);
      const label = await first.evaluate((td) => getComputedStyle(td, '::before').content);
      const header = await page.locator('table.finders-table thead th').nth(1).textContent();
      const caption = await page.locator('table.finders-table caption').boundingBox();
      expect(caption!.width, `${lang} ${width}: the caption is as wide as the page text, not squeezed to a corner`).toBeGreaterThan(Math.min(width, 800) * 0.6);
      if (width < 600) {
        expect(label, `${lang}: on a phone each cell names its column`).toBe(`"${header}"`);
        await expect(page.locator('table.finders-table thead'), 'the header row is replaced by those names').not.toBeInViewport();
      } else {
        expect(label, `${lang}: on a desktop the header row names the columns`).toBe('none');
        await expect(page.locator('table.finders-table thead')).toBeVisible();
      }
    }
  }
  expect([...hosts], 'every request goes to the site itself').toEqual([new URL(page.url()).host]);
});

test('the FAQ, the safety guide and the comparison are in every language and in the sitemap, and /llms.txt leads to them', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const slug of NEW) {
    for (const locale of LOCALES) {
      const path = pagePath(locale, slug);
      expect(sitemap, `${path} is in the sitemap`).toContain(`<loc>${ORIGIN}${path}</loc>`);
      expect(sitemap).toContain(`hreflang="${locale}" href="${ORIGIN}${path}"`);
      const html = await (await request.get(path)).text();
      if (slug === 'audio-twin-faq') {
        const data = JSON.parse(/<script type="application\/ld\+json"[^>]*>(.+?)<\/script>/.exec(html)?.[1] ?? '') as { '@type': string; mainEntity: unknown[] };
        expect(data['@type'], path).toBe('FAQPage');
        expect(data.mainEntity, path).toHaveLength(8);
      }
    }
  }
  const llms = await request.get('/llms.txt');
  expect(llms.status()).toBe(200);
  expect(llms.headers()['content-type']).toMatch(/^text\/plain/);
  const text = await llms.text();
  for (const slug of NEW) expect(text, slug).toContain(`(${ORIGIN}${pagePath('en', slug)})`);
  expect(text).toMatch(/never uploaded/);
});
