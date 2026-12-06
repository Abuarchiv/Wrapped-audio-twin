import { expect, test } from '@playwright/test';
import { STRANGER_TRIES } from '../src/domain/stress-figures.ts';
import { MESSAGES } from '../src/i18n/index.ts';

const tries = (locale: 'en' | 'de'): string => new Intl.NumberFormat(locale).format(STRANGER_TRIES);

for (const [width = 390, height = 844] of [[390, 844], [320, 568]]) {
  test(`the first screen at ${width} x ${height} draws what to bring and what comes out, and both buttons stay in view`, async ({ browser }) => {
    // The positions are measured, not the entrance: the screen rises into place for about a second, and a measurement taken at the start sees it a hundred pixels low.
    const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const foreign: string[] = [];
    page.on('request', (request) => { if (!request.url().startsWith('http://localhost') && !/^(data|blob):/.test(request.url())) foreign.push(request.url()); });
    await page.goto('/');
    const t = MESSAGES.en;
    await expect(page.locator('[data-bring]')).toBeVisible();
    await expect(page.locator('[data-bring]')).toContainText(t.front.out);
    for (const label of [t.twinPlace, t.age, t.sign, t.listen, t.joined]) await expect(page.locator('[data-bring] .bring-cell')).toContainText(label, { ignoreCase: true });
    // "Stays on your device" stands beside the button that opens the gallery, on one line with it.
    const button = await page.locator('.home-action .btn').first().boundingBox();
    const stays = await page.locator('[data-stays]').first().boundingBox();
    expect(stays && button && Math.abs((stays.y + stays.height / 2) - (button.y + button.height / 2)) < button.height / 2, 'beside the button').toBe(true);
    const type = await page.locator('.home-action .textlink').first().boundingBox();
    expect(button && button.y + button.height, 'the main button is on the first screen').toBeLessThanOrEqual(height);
    expect(type && type.y + type.height, 'so is the way to type it in').toBeLessThanOrEqual(height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBe(width);
    expect(foreign, 'nothing is asked of another site').toEqual([]);
    await context.close();
  });
}

test('below the first screen: the stress test number from the build, the invitation with four plain links, and a failing search count leaves the proof standing', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await context.newPage();
  await page.route('**/api/pulse/**', (route) => route.abort());
  await page.goto('/');
  await page.locator('.m-proof').scrollIntoViewIfNeeded();
  await expect(page.locator('.m-proof')).toContainText(MESSAGES.en.front.proof.say(tries('en')));
  await expect(page.locator('.m-proof [data-live-line]'), 'no count to show, so no line').toHaveCount(0);
  await page.locator('[data-home-share]').scrollIntoViewIfNeeded();
  const links = page.locator('[data-home-share] a[data-net]');
  await expect(links).toHaveCount(4);
  for (const href of await links.evaluateAll((all) => all.map((a) => a.getAttribute('href') ?? ''))) {
    expect(href).toMatch(/^https:\/\//);
    expect(href).not.toMatch(/#\/|utm_|k=/);
  }
  await context.close();
});

test('the match guide says how many pairs of strangers the test tried and the live count so far; every guide ends with the invitation, in its language', async ({ page }) => {
  await page.goto('/audio-twin-match/');
  await expect(page.locator('article')).toContainText(MESSAGES.en.front.proof.say(tries('en')));
  await expect(page.locator('article [data-live-line]')).toContainText(/^(So far .*cards.*)?$/);
  await expect(page.locator('[data-share-end] a[data-net]')).toHaveCount(4);
  await page.goto('/de/audio-twin-faq/');
  await expect(page.locator('[data-share-end]')).toContainText(MESSAGES.de.front.share.say);
  await expect(page.locator('[data-share-end] a[data-net="whatsapp"]')).toHaveAttribute('href', /wa\.me/);
});

test('without scripts the first screen still draws the card and offers the invitation', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/de/');
  await expect(page.locator('[data-bring]')).toContainText(MESSAGES.de.front.out);
  await expect(page.locator('.static a[data-net]')).toHaveCount(4);
  await context.close();
});
