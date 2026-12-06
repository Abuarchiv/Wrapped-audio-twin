import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { LOCALES, pagePath } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';
import { ANA, BEA } from '../test/helpers/cards.ts';

// Keyboard and screen reader behaviour of the views. Every card these tests make is deleted again at the end: the
// server is shared with the other end-to-end tests, and a card left behind would turn up in their lists.

const en = MESSAGES.en;
const made: string[] = [];
let pairs = 0;

/** Makes the card and returns its key. */
async function post(request: APIRequestContext, data: object): Promise<string> {
  const res = await request.post('/api/entries/', { data });
  expect(res.status()).toBe(201);
  const key = ((await res.json()) as { token: string }).token;
  made.push(key);
  return key;
}

const call = async (request: APIRequestContext, key: string, path: string, body?: object): Promise<any> => { // eslint-disable-line @typescript-eslint/no-explicit-any -- test helper over the JSON API
  const res = await request.fetch(`/api/me${path}/`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${key}` }, ...(body ? { data: body } : {}) });
  expect(res.status(), path).toBe(200);
  return res.json();
};

/** Two cards that describe each other: their owners are each other's twin. */
async function twins(request: APIRequestContext): Promise<{ ana: string; bea: string; pair: string }> {
  // Own artists and own ages: a card that fits two others is no twin, so nothing may look like the cards other runs left.
  const tag = `A11y${Math.floor(Math.random() * 1e6)}`, [x, y] = [20 + pairs, 36 + pairs++];
  const named = <T,>(card: T): T => JSON.parse(JSON.stringify(card).replaceAll('Trueno', `${tag} Trueno`).replaceAll('Kacey Musgraves', `${tag} Kacey`).replaceAll('"age":29', `"age":${x}`).replaceAll('"age":33', `"age":${y}`)) as T;
  const ana = await post(request, { ...named(ANA), contact: '' }), bea = await post(request, { ...named(BEA), contact: '' });
  const me = await call(request, ana, '');
  return { ana, bea, pair: me.status.links[0].pair as string };
}

/** Both say yes: the chat opens, and the twin writes first. */
async function connected(request: APIRequestContext): Promise<{ ana: string; bea: string; pair: string }> {
  const t = await twins(request);
  for (const key of [t.ana, t.bea]) await call(request, key, '/verdict', { pair: t.pair, confirm: true, share: true });
  await call(request, t.bea, '/chat', { pair: t.pair, body: 'Hello from the other side' });
  return t;
}

test.afterAll(async ({ playwright }) => {
  const request = await playwright.request.newContext({ baseURL: `http://localhost:${Number(process.env.E2E_PORT) || 4391}` });
  for (const key of made.splice(0)) await request.delete('/api/me/', { headers: { authorization: `Bearer ${key}` } });
  await request.dispose();
});

const focusIn = (page: Page, selector: string): Promise<boolean> => page.evaluate((s) => document.activeElement?.closest(s) != null, selector);

test('a story keeps the keyboard on its main button when the button changes, so a second Enter never skips the decision', async ({ browser, request }) => {
  const { ana } = await twins(request);
  const context = await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce' }), page = await context.newPage();
  await page.goto(`/#/me?k=${ana}`);
  await expect(page.locator('.story')).toBeVisible();
  // Enter on "Next" all the way to the question that needs an answer.
  for (let i = 0; i < 8 && !(await page.locator('[data-connect]').isVisible()); i++) {
    await expect.poll(() => focusIn(page, '.story'), { message: 'the keyboard is inside the story on every slide' }).toBe(true);
    await page.keyboard.press('Enter');
  }
  await expect(page.locator('[data-connect]')).toBeVisible();
  await expect(page.locator('[data-connect]'), 'the question has the keyboard, not the page').toBeFocused();
  // Answering swaps the buttons again; the story is still there and so is the keyboard.
  await page.keyboard.press('Enter');
  await expect(page.locator('.story .hint')).toBeVisible();
  await expect.poll(() => focusIn(page, '.story')).toBe(true);
  await expect(page.locator('.story')).toBeVisible();
  await context.close();
});

test('a story that moves on by itself can be held, and goes on when asked', async ({ browser, request }) => {
  const { ana } = await twins(request);
  const context = await browser.newContext({ locale: 'en-US' }), page = await context.newPage();
  // The timers of a slide run in real time, and a slow machine can take longer to reach a button than a slide lasts.
  await page.clock.install();
  await page.goto(`/#/me?k=${ana}`);
  const slide = page.locator('.story');
  await expect(slide).toHaveAttribute('aria-label', en.yOf(1, 5));
  await page.clock.pauseAt(new Date(Date.now() + 1000)); // from here on only the test moves time
  const pause = page.locator('[data-story="pause"]');
  await expect(pause).toHaveText(en.yPause);
  await pause.click();
  await expect(pause).toHaveText(en.yPlay);
  await page.clock.fastForward(10_000); // a slide takes 4.8 s
  await expect(slide, 'held: still the first slide').toHaveAttribute('aria-label', en.yOf(1, 5));
  await pause.click();
  await page.clock.fastForward(5000);
  await expect(slide, 'it goes on by itself again').toHaveAttribute('aria-label', en.yOf(2, 5));
  await context.close();
});

test('the clues told back after the screenshots and the count before the answer can be held too', async ({ browser, request }) => {
  const { ana } = await twins(request);
  const context = await browser.newContext({ locale: 'en-US' }), page = await context.newPage();
  // The timers of a slide run in real time, and a slow machine can take longer to reach a button than a slide lasts.
  await page.clock.install();
  await page.goto(`/#/me?k=${ana}`);
  await expect(page.locator('.story')).toBeVisible();
  await page.clock.pauseAt(new Date(Date.now() + 1000)); // from here on only the test moves time
  await page.evaluate(() => { location.hash = '#/saved'; });
  const reveal = page.locator('.reveal'), pause = page.locator('[data-reveal="pause"]');
  await expect(reveal).toBeVisible();
  await expect(pause).toHaveText(en.yPause);
  await pause.click();
  await expect(pause).toHaveText(en.yPlay);
  await page.clock.fastForward(10_000); // the count takes 3.3 s
  await expect(reveal, 'held: the count is still there').toBeVisible();
  await pause.click();
  await page.clock.fastForward(3400);
  await expect(reveal, 'it hands over when asked to go on').toHaveCount(0);
  await context.close();
});

test('people who said hi are told in a dialog the keyboard is in, and Escape leaves it', async ({ browser, request }) => {
  test.setTimeout(120_000);
  const artists = [`A11y Shared ${Math.floor(Math.random() * 1e6)}`, 'A11y Shared Two'];
  const card = (alias: string): object => ({
    alias, lang: 'en', consent: { adult: true, store: true }, visible: true,
    self: { country: 'PT', place: { label: 'Porto', lat: 41.15, lon: -8.61 }, age: 31, artists: [...artists, `${alias} Own`], genres: ['a11y folk'] },
    claim: { country: 'JP', age: 70, link: { artists: [`${alias} Twin One`, `${alias} Twin Two`] } },
  });
  const [veda, pia, paz] = [await post(request, card('Veda')), await post(request, card('Pia')), await post(request, card('Paz'))];
  // Pia said hi to Veda before: Veda's hi is mutual.
  const seen = await call(request, pia, '/people', {});
  await call(request, pia, '/hello', { pair: seen.people.find((p: { alias: string }) => p.alias === 'Veda').pair });
  const context = await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce' }), page = await context.newPage();
  await page.goto(`/#/me?k=${veda}`);
  await page.evaluate(() => { location.hash = '#/people'; });
  const person = (name: string) => page.locator('[data-person]').filter({ has: page.locator('.name', { hasText: name }) });

  await person('Pia').locator('[data-hi]').focus();
  await page.keyboard.press('Enter');
  const mutual = page.locator('[data-moment="mutual"]');
  await expect(mutual).toBeVisible();
  await expect(mutual.locator('[data-moment-chat]'), 'the way on is the first thing the keyboard can press').toBeFocused();
  await page.keyboard.press('Escape');
  await expect(mutual).toHaveCount(0);
  await expect(page.locator('[data-feed]'), 'back in the feed, where the arrow keys go on').toBeFocused();

  await person('Paz').locator('[data-hi]').focus();
  await page.keyboard.press('Enter');
  const said = page.locator('[data-moment="said"]');
  await expect(said).toBeVisible();
  await expect(said.locator('[data-moment-next]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(said).toHaveCount(0);
  void paz;
  await context.close();
});

test('a chat says who wrote each line, and the cursor is in the message field when it opens', async ({ browser, request }) => {
  const { ana, pair } = await connected(request);
  const context = await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce' }), page = await context.newPage();
  await page.goto(`/#/me?k=${ana}`);
  // Escape only closes a story that is there: before its key handler exists the press would go nowhere.
  await expect(page.locator('.story')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.story')).toHaveCount(0);
  await page.evaluate((p) => { location.hash = `#/messages?c=${encodeURIComponent(p)}`; }, pair);
  const chat = page.locator('dialog.chat');
  await expect(chat).toBeVisible();
  await expect(chat.locator('.msg')).toHaveCount(1);
  await expect(chat.locator('[data-chat-input]'), 'typing at once writes, it does not press Close').toBeFocused();
  await expect(chat.locator('.msg').first()).toContainText(en.chat.wroteThem('Bea'));
  await page.keyboard.type('Hi Bea, nice!');
  await page.keyboard.press('Enter');
  await expect(chat.locator('.msg.mine')).toHaveCount(1);
  await expect(chat.locator('.msg.mine')).toContainText(en.chat.wroteYou);
  await expect(chat.locator('.msg.mine')).toContainText('Hi Bea, nice!');
  await context.close();
});

test('every view has a title of its own, and something that waits is said aloud while another view is open', async ({ browser, request }) => {
  const { ana, bea, pair } = await connected(request);
  const context = await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce' }), page = await context.newPage();
  await page.goto(`/#/me?k=${ana}`);
  // Escape only closes a story that is there: before its key handler exists the press would go nowhere.
  await expect(page.locator('.story')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.story')).toHaveCount(0);
  // The search a card belongs to shows what waits (Bea's line) in front of the title of whichever of its views is open.
  const open = async (hash: string, title: string, waits = false): Promise<void> => {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await expect(page, hash).toHaveTitle(`${waits ? '(1) ' : ''}${title} · Wrapped Audio Twin`);
  };
  await open('#/people', `${en.tabPeople} · ${en.mine}`, true);
  await open('#/messages', `${en.tabMessages} · ${en.mine}`, true);
  await open('#/card', en.manage, true);
  await open('#/people', `${en.tabPeople} · ${en.mine}`, true); // switching back and forth does not lose the count
  await open('#/add', en.qPick);
  await open('#/key', en.keyTitle);
  await open('#/compare', en.cmpTitle);
  await open('#/imprint', en.imprint);
  await open('#/privacy', en.privacy);
  await open('#/pulse', en.state.title);

  // On the pulse view the header's dot cannot be heard: the count is in a status region and in the link's name.
  const live = page.locator('[data-waiting-live]');
  await expect(live).toHaveText(en.chat.unread(1)); // the line Bea wrote before
  await call(request, bea, '/chat', { pair, body: 'Are you there?' });
  await page.evaluate(() => { location.hash = '#/imprint'; }); // looks again, as it does when the view changes
  await expect(live).toHaveText(en.chat.unread(2));
  await expect(page.locator('#mine')).toHaveAttribute('aria-label', `${en.manage}, ${en.chat.unread(2)}`);
  await context.close();
});

test('the link to the source has a name in the language of the page', async ({ page }) => {
  for (const locale of LOCALES) {
    await page.goto(pagePath(locale));
    const label = MESSAGES[locale].sourceLabel;
    await expect(page.locator('a.source'), locale).toHaveAttribute('aria-label', label);
    if (locale !== 'en') expect(label, locale).not.toBe(en.sourceLabel);
    expect(label, `${locale}: still names what the link shows`).toContain('Open Source');
  }
});

/** The real numbers, with enough facts that the pill in the top row has several to tell and the places have a screen of their own. */
async function busyPulse(page: Page): Promise<void> {
  await page.route('**/api/pulse/', async (route) => {
    const real = (await (await route.fetch()).json()) as { entries: number; stand: Record<string, unknown> };
    const places = [['DE', 9], ['ES', 6], ['FR', 4], ['IT', 2]];
    await route.fulfill({ json: { ...real, entries: Math.max(real.entries, 40), stand: { ...real.stand, day: 3, twins: 2, countries: places.length, places } } });
  });
}

for (const how of ['calm', 'reduced motion'] as const) {
  test(`calm background stops the pill and the equalizer (${how})`, async ({ browser }) => {
    const context = await browser.newContext({ locale: 'en-US', reducedMotion: how === 'calm' ? 'no-preference' : 'reduce' }), page = await context.newPage();
    await busyPulse(page);
    await page.clock.install();
    await page.goto('/');
    const fact = page.locator('.nowp-fact');
    await expect(fact).toBeVisible();
    await page.clock.pauseAt(new Date(Date.now() + 1000)); // from here on only the test moves time
    if (how === 'calm') {
      await page.getByRole('button', { name: en.calm }).click();
      await expect(page.getByRole('button', { name: en.calm })).toHaveAttribute('aria-pressed', 'true');
    }
    const before = await fact.textContent();
    await page.clock.fastForward(10_000); // the pill turns every 3.6 s
    await expect(fact, 'the pill holds its fact').toHaveText(before ?? '');
    const endless = await page.evaluate(() => document.getAnimations()
      .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity)
      .map((a) => `${(a as CSSAnimation).animationName} on ${((a.effect as KeyframeEffect).target as Element | null)?.parentElement?.className}`));
    expect(endless, 'nothing moves without end').toEqual([]);
    await context.close();
  });
}

test('the places region is named with its number', async ({ page }) => {
  await busyPulse(page);
  for (const path of ['/', '/#/pulse']) {
    await page.goto(path);
    await expect(page.locator('.m-places'), path).toHaveAccessibleName(`4 ${en.state.inPlaces}`);
    await expect(page.getByRole('region', { name: `4 ${en.state.inPlaces}` }), path).toHaveCount(1);
  }
});

test('every navigation landmark in #/me holds a link', async ({ browser, request }) => {
  const { ana } = await twins(request);
  const context = await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce' }), page = await context.newPage();
  await page.goto(`/#/me?k=${ana}`);
  await expect(page).toHaveURL(/#\/me$/);
  await expect(page.locator('main h1').first()).toBeAttached();
  const navs = await page.getByRole('navigation').all();
  for (const nav of navs) expect(await nav.getByRole('link', { includeHidden: true }).count(), `${await nav.getAttribute('aria-label')} is no empty landmark`).toBeGreaterThan(0);
  await context.close();
});

test('going back home puts focus on the heading', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeAttached();
  await expect(page.locator('main h1'), 'opening the home page leaves focus where the browser puts it').not.toBeFocused();
  await page.evaluate(() => { location.hash = '#/key'; });
  await expect(page.locator('main h1')).toHaveText(en.keyTitle);
  await page.locator('main').getByRole('link', { name: en.back, exact: true }).click();
  await expect(page.locator('main h1'), 'Back says where it led').toBeFocused();
  // The browser's own back button does the same.
  await page.evaluate(() => { location.hash = '#/key'; });
  await expect(page.locator('main h1')).toHaveText(en.keyTitle);
  await page.goBack();
  await expect(page.locator('main h1')).toBeFocused();
  expect(await page.evaluate(() => scrollY), 'the heading takes focus without a jump').toBe(0);
});

test('a key press never takes the focus under the tab bar of a phone: the end of "My search" is reached with every control in view', async ({ browser, request }) => {
  test.slow();
  const tag = `Fo${Date.now() % 1e6}`;
  const key = await post(request, { alias: 'Lonely', lang: 'en', consent: { adult: true, store: true }, self: { country: 'TV', age: 82 + (pairs++ % 9) }, claim: { country: 'NR', age: 71, link: { artists: [`${tag} One`, `${tag} Two`] } } });
  for (const [width, height] of [[390, 800], [360, 640]] as const) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`/#/me?k=${key}`);
    await expect(page.locator('.tabs')).toBeVisible();
    await page.waitForTimeout(800);
    const covered: string[] = [];
    // From the top to the last control of the footer. A control that is scrolled to still has to show above the bar.
    for (let press = 0; press < 90; press += 1) {
      await page.keyboard.press('Tab');
      const hidden = await page.evaluate(() => {
        const el = document.activeElement, bar = document.querySelector('.tabs')?.getBoundingClientRect();
        if (!el || el === document.body || !bar || el.closest('.tabs')) return null;
        const box = el.getBoundingClientRect();
        return box.height > 0 && box.bottom > bar.top + 1 && box.top < bar.bottom ? `${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 24)}" at ${Math.round(box.top)}-${Math.round(box.bottom)}, the bar from ${Math.round(bar.top)}` : null;
      });
      if (hidden) covered.push(hidden);
    }
    expect(covered, `${width}x${height}`).toEqual([]);
    await context.close();
  }
});

test('the date of our own row in the comparison of finders is readable: 4.5 to 1 at least', async ({ page }) => {
  for (const path of ['/audio-twin-finders-compared/', '/de/audio-twin-finders-compared/']) {
    await page.goto(path);
    const ratio = await page.locator('.finders-table tr.us .seen').first().evaluate((el) => {
      const channels = (css: string): number[] => (css.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      const light = (css: string): number => { const [r = 0, g = 0, b = 0] = channels(css).map((c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      let ground: Element | null = el, back = 'rgba(0, 0, 0, 0)';
      while (ground && /rgba\(.*, 0\)$/.test(back)) { back = getComputedStyle(ground).backgroundColor; ground = ground.parentElement; }
      const [a, b] = [light(getComputedStyle(el).color), light(back)].sort((x, y) => y - x);
      return ((a ?? 0) + 0.05) / ((b ?? 0) + 0.05);
    });
    expect(ratio, path).toBeGreaterThanOrEqual(4.5);
  }
});

test('the language list changes the page when a language is chosen, not at every arrow key on the way to it', async ({ page }) => {
  await page.goto('/');
  const list = page.locator('footer #lang');
  await list.focus();
  // A browser that changes a closed list at every arrow key: the change arrives while the key is down.
  await page.keyboard.down('ArrowDown');
  await list.evaluate((select: HTMLSelectElement) => { select.value = 'it'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.keyboard.up('ArrowDown');
  await page.waitForTimeout(800);
  await expect(page, 'still the same page').toHaveURL(/localhost:\d+\/$/);
  await expect(list, 'the list shows the language that was picked').toHaveValue('it');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/it\/$/);
  // A pick with the pointer (or a touch) has no key to wait for.
  await page.locator('footer #lang').selectOption('nl');
  await expect(page).toHaveURL(/\/nl\/$/);
});
