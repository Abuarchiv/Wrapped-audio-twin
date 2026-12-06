import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { STRANGER_TRIES } from '../src/domain/stress-figures.ts';
import { LOCALES } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';

const tries = (locale: 'en' | 'de'): string => new Intl.NumberFormat(locale).format(STRANGER_TRIES);

/** A search with something to tell on every screen: more cards than new ones today, pairs, countries and five artists. The server's own numbers depend on the tests before. */
async function busySearch(page: Page): Promise<void> {
  await page.route('**/api/pulse/', async (route) => {
    const real = (await (await route.fetch()).json()) as { stand: Record<string, unknown> };
    await route.fulfill({ json: { ...real, entries: 1776, stand: { ...real.stand, day: 262, twins: 2, countries: 4, places: [['DE', 9], ['ES', 6], ['FR', 4], ['IT', 2]],
      artists: [['Bad Bunny', 26], ['Taylor Swift', 25], ['Billie Eilish', 21], ['Kendrick Lamar', 19], ['Rosalía', 16]] } } });
  });
}

for (const [width = 390, height = 844] of [[390, 844], [320, 568]]) {
  test(`the first screen at ${width} x ${height} is the line and the buttons, with no drawn card, and both buttons stay in view`, async ({ browser }) => {
    // The positions are measured, not the entrance: the screen rises into place for about a second, and a measurement taken at the start sees it a hundred pixels low.
    const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const foreign: string[] = [];
    page.on('request', (request) => { if (!request.url().startsWith('http://localhost') && !/^(data|blob):/.test(request.url())) foreign.push(request.url()); });
    await page.goto('/');
    await expect(page.locator('.home-action .btn').first()).toBeVisible();
    // No boxed card with coral bars between the line and the buttons: the button and "stays on your device" say what to bring.
    await expect(page.locator('[data-bring], .bring')).toHaveCount(0);
    // The button that opens the gallery stands on the axis of the line above it; "Stays on your device" hangs beside it where there
    // is room (it used to push the button 57 px off the middle) and goes under it on the narrowest phone.
    const button = await page.locator('.home-action .btn').first().boundingBox();
    const stays = await page.locator('[data-stays]').first().boundingBox();
    expect(Math.abs((button?.x ?? 0) + (button?.width ?? 0) / 2 - width / 2), 'the button is centred').toBeLessThanOrEqual(2);
    if (width >= 360) expect(stays && button && Math.abs((stays.y + stays.height / 2) - (button.y + button.height / 2)) < button.height / 2 && stays.x >= button.x + button.width, 'beside the button').toBe(true);
    else expect(stays && button && stays.y >= button.y + button.height, 'under the button').toBe(true);
    expect(stays && stays.x + stays.width, 'and on the screen').toBeLessThanOrEqual(width);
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
  // A heading there, so without the sentence's period.
  await expect(page.locator('article h2').filter({ hasText: tries('en') })).toHaveText(MESSAGES.en.front.proof.say(tries('en')).replace(/\.$/, ''));
  await expect(page.locator('article [data-live-line]')).toContainText(/^(So far .*cards.*)?$/);
  await expect(page.locator('[data-share-end] a[data-net]')).toHaveCount(4);
  await page.goto('/de/audio-twin-faq/');
  await expect(page.locator('[data-share-end]')).toContainText(MESSAGES.de.front.share.say);
  await expect(page.locator('[data-share-end] a[data-net="whatsapp"]')).toHaveAttribute('href', /wa\.me/);
});

test('without scripts the first screen has no drawn card and still offers the invitation', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/de/');
  await expect(page.locator('.static h1')).toContainText(MESSAGES.de.dropTitle);
  await expect(page.locator('[data-bring], .bring')).toHaveCount(0);
  await expect(page.locator('.static a[data-net]')).toHaveCount(4);
  await context.close();
});

test('on a wide screen the gallery button stands on the middle axis too, with the note beside it', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/de/');
  const button = await page.locator('.home-action .btn').first().boundingBox();
  const stays = await page.locator('[data-stays]').first().boundingBox();
  expect(Math.abs((button?.x ?? 0) + (button?.width ?? 0) / 2 - 720), 'the button is centred').toBeLessThanOrEqual(2);
  expect(stays && button && stays.x >= button.x + button.width, 'the note is beside it').toBe(true);
  await context.close();
});

test('on a small phone the top row holds still: the live fact does not turn, and no pill changes its height @phone', async ({ browser }) => {
  for (const width of [390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE' });
    const page = await context.newPage();
    await busySearch(page);
    await page.clock.install();
    await page.goto('/de/');
    const fact = page.locator('.nowp-fact');
    await expect(fact).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const look = () => page.evaluate(() => ({ fact: document.querySelector('.nowp-fact')?.textContent, heights: ['.bar-link', '.nowp', '.mark'].map((part) => document.querySelector(part)?.getBoundingClientRect().height) }));
    const before = await look();
    for (let second = 0; second < 8; second++) {
      await page.clock.fastForward(1000);
      expect(await look(), `${width} px after ${second + 1} s`).toEqual(before);
    }
    await context.close();
  }
});

test('the German headline does not leave "Wrapped" alone on its first line on a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/de/');
  const words = page.locator('.frame .plate .say .w');
  await expect(words.first()).toContainText('Wrapped');
  const first = await words.evaluateAll((all) => {
    const top = Math.round(all[0]?.getBoundingClientRect().top ?? 0);
    return all.filter((word) => Math.round(word.getBoundingClientRect().top) === top).map((word) => word.textContent ?? '').join(' ');
  });
  expect(first.split(/\s+/).length, `the first line: "${first}"`).toBeGreaterThan(1);
  await context.close();
});

test('the screen of artists names each artist once, the proof does not repeat the numbers, and the folded questions number their steps and link each guide once', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await busySearch(page);
  await page.goto('/');
  const artists = page.locator('.m-artists');
  await artists.scrollIntoViewIfNeeded();
  await expect(artists.locator('.ranks li')).toHaveCount(5);
  for (const name of ['Bad Bunny', 'Taylor Swift', 'Billie Eilish']) expect((await artists.innerText()).split(name).length - 1, `${name} once`).toBe(1);
  // The count, the pairs and the countries are told on the screens above and in the top row: the proof keeps to its own number.
  await expect(page.locator('.m-proof')).toContainText(MESSAGES.en.front.proof.say(tries('en')));
  await expect(page.locator('.m-proof [data-live-line]')).toHaveCount(0);
  const faq = page.locator('[data-home-faq]');
  await faq.locator('summary').click();
  expect(await faq.locator('ol').evaluate((ol) => getComputedStyle(ol).listStyleType), 'the steps carry their numbers').toBe('decimal');
  const hrefs = await faq.locator('a').evaluateAll((all) => all.map((a) => a.getAttribute('href')));
  expect(hrefs.length, 'there are guide links').toBeGreaterThan(5);
  expect(new Set(hrefs).size, 'no guide is linked twice').toBe(hrefs.length);
  await context.close();
});

test('while every card is new, the count is not said twice: no "37 new cards" under "37 cards are looking"', async ({ page }) => {
  await page.route('**/api/pulse/', async (route) => {
    const real = (await (await route.fetch()).json()) as { stand: Record<string, unknown> };
    await route.fulfill({ json: { ...real, entries: 37, stand: { ...real.stand, day: 37, latest: Date.now() - 120_000 } } });
  });
  for (const path of ['/', '/#/pulse']) {
    await page.goto(path);
    const count = page.locator('.m-count');
    await expect(count.locator('h2'), path).toHaveText(MESSAGES.en.state.waiting(37));
    await expect(count, path).not.toContainText(MESSAGES.en.state.newDay(37));
    await expect(count.locator('.lede'), `${path}: the time of the newest card still stands there`).toBeVisible();
  }
});

test('on the narrowest phones no headline of the first or the last screen starts with a word alone on its line, in any language', async ({ browser }) => {
  for (const width of [320, 360]) {
    const context = await browser.newContext({ viewport: { width, height: 640 }, isMobile: true, reducedMotion: 'reduce' });
    const page = await context.newPage();
    for (const locale of LOCALES) {
      await page.goto(locale === 'en' ? '/' : `/${locale}/`);
      await expect(page.locator('.frame .plate .say').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const firsts = await page.locator('.frame .plate .say').evaluateAll((says) => says.map((say) => {
        const words = [...say.querySelectorAll('.w')];
        const top = Math.round(words[0]?.getBoundingClientRect().top ?? 0);
        return words.filter((word) => Math.round(word.getBoundingClientRect().top) === top).map((word) => word.textContent ?? '').join(' ');
      }));
      for (const first of firsts) expect(first.split(/\s+/).length, `${locale} at ${width} px: "${first}"`).toBeGreaterThan(1);
      const overflow = await page.locator('.frame .plate .say .w').evaluateAll((words) => words.filter((word) => word.scrollWidth > word.clientWidth + 1).map((word) => word.textContent));
      expect(overflow, `${locale} at ${width} px: no word is cut`).toEqual([]);
    }
    await context.close();
  }
});

test('the invitation on the home page: the four networks on one line, copying the text on a line of its own under them', async ({ browser }) => {
  for (const [width, height] of [[320, 568], [390, 844], [1440, 900]] as const) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/de/');
    const share = page.locator('[data-home-share]');
    await share.scrollIntoViewIfNeeded();
    const nets = await share.locator('a[data-net]').evaluateAll((all) => all.map((a) => a.getBoundingClientRect().toJSON() as DOMRect));
    const copy = await share.locator('[data-copy]').boundingBox();
    expect(new Set(nets.map((box) => Math.round(box.top))).size, `${width} px: the networks share a line`).toBe(1);
    expect(copy && copy.y >= Math.max(...nets.map((box) => box.bottom)), `${width} px: copying is under them`).toBe(true);
    expect(Math.abs((copy?.x ?? 0) + (copy?.width ?? 0) / 2 - width / 2), `${width} px: and in the middle`).toBeLessThanOrEqual(2);
    await context.close();
  }
});
