import { expect, test } from '@playwright/test';
import { FINDERS } from '../src/content/guides/finders.ts';
import { LOCALES, pagePath } from '../src/domain/locales.ts';

const ORIGIN = 'https://twin.example'; // PUBLIC_URL of the test build, see playwright.config.ts
const NEW = ['audio-twin-faq', 'is-audio-twin-finder-safe', 'audio-twin-finders-compared'] as const;

// One test per language, from the narrowest phone to a desktop: together they would run past the time limit of one test.
// 900 px is the width where the nine-language header row did not fit once (German needed 950).
for (const lang of LOCALES) test(`the comparison of finders reads on a phone and on a desktop in ${lang}, with no sideways scroll and no third-party request`, async ({ page }) => {
  const hosts = new Set<string>();
  page.on('request', (request) => { if (/^https?:/.test(request.url())) hosts.add(new URL(request.url()).host); });
  {
    for (const [width, height] of [[320, 640], [390, 844], [900, 800], [1440, 900]] as const) {
      await page.setViewportSize({ width, height });
      await page.goto(pagePath(lang, 'audio-twin-finders-compared'));
      const wide = width >= 1088; // 68rem: where the eight columns fit (German needed 950 px of table)
      const rows = page.locator('table.finders-table tbody tr'), sites = page.locator('.finders-list details');
      await expect(rows, `${lang} ${width}: one row per finder`).toHaveCount(FINDERS.length);
      await expect(sites, `${lang} ${width}: one line per finder`).toHaveCount(FINDERS.length);
      await expect(rows.first(), 'this site is listed too, first').toHaveClass(/us/);
      await expect(sites.first(), 'in the list as well').toHaveClass(/us/);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${lang} ${width}: no sideways scroll`).toBeLessThanOrEqual(0);
      if (wide) {
        await expect(page.locator('.finders-list'), `${lang} ${width}: the table, not the list`).toBeHidden();
        await expect(page.locator('table.finders-table thead')).toBeVisible();
        await expect(rows.first().locator('td').first()).toBeVisible();
        const caption = await page.locator('table.finders-table caption').boundingBox();
        expect(caption!.width, `${lang} ${width}: the caption is as wide as the table, not squeezed to a corner`).toBeGreaterThan(900);
        const lines = await page.locator('table.finders-table tbody tr.us th a').evaluate((a) => a.getClientRects().length);
        expect(lines, `${lang}: our own host name stands on one line, not broken at the dot`).toBe(1);
        // The text keeps the reading column of every guide; only the table leaves it, centred on it.
        const [text, table] = await Promise.all([page.locator('article h1').boundingBox(), page.locator('.table-wrap').boundingBox()]);
        expect(Math.abs(text!.x - (width - 640) / 2 - 20), `${lang} ${width}: the text stands where every guide's does`).toBeLessThanOrEqual(2);
        expect(Math.abs(table!.x + table!.width / 2 - width / 2), `${lang} ${width}: the table is centred`).toBeLessThanOrEqual(2);
      } else {
        await expect(page.locator('.table-wrap'), `${lang} ${width}: the list, not the table`).toBeHidden();
        // Each site is a short line, its facts open on a tap.
        const first = sites.first();
        await expect(first.locator('dl')).toBeHidden();
        await first.locator('summary').click();
        await expect(first.locator('dl')).toBeVisible();
        await expect(first.locator('dt')).toHaveCount(7);
        await expect(first.locator('dt').first()).toHaveText((await page.locator('table.finders-table thead th').first().textContent()) ?? '');
        await expect(sites.nth(1).locator('dd a')).toHaveAttribute('href', `https://${FINDERS[1]!.host}/`);
      }
    }
  }
  expect([...hosts], 'every request goes to the site itself').toEqual([new URL(page.url()).host]);
});

test('the FAQ and the safety guide do not scroll sideways on the narrowest phone, in any language', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of LOCALES) for (const slug of ['audio-twin-faq', 'is-audio-twin-finder-safe'] as const) {
    await page.goto(pagePath(lang, slug));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${lang}/${slug}`).toBeLessThanOrEqual(0);
  }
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
