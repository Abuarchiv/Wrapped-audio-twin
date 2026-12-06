// What people see, measured: nothing is wider than the screen, no word is cut in the middle, every page speaks the
// visitor's language. Each test makes its own cards, so the tests do not disturb each other or the other specs.
import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { tasteLink } from '../src/client/compare.ts';
import { MATCH } from '../src/content/guides/match.ts';
import { pairCells, shots } from '../src/client/scenes.ts';
import { GUIDE_SLUGS, LOCALES, SEARCH_GUIDE_SLUGS, homePath, pagePath } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';

/** The page's look at its card, with or without the revision it names (`?rev=`): a glob would stop matching the polls. */
const ME_LOOK = /\/api\/me\/(\?.*)?$/;

/**
 * Words that do not fit the element they stand in, so that the browser has to cut them in the middle. `texts` replaces
 * the element's text one by one, to try what other languages or other cards would put there.
 */
async function cutWords(page: Page, selector: string, texts: string[] = []): Promise<string[]> {
  return page.evaluate(({ selector, texts }) => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      const original = el.textContent ?? '', room = el.clientWidth; // the room as laid out: a probe must not stretch it
      for (const text of texts.length ? texts : [original]) {
        el.textContent = text;
        for (const word of text.split(/[\s/-]+/).filter(Boolean)) {
          el.textContent = '';
          const probe = document.createElement('span');
          probe.style.cssText = 'display:inline-block;white-space:nowrap;overflow-wrap:normal';
          probe.textContent = word;
          el.append(probe);
          if (probe.getBoundingClientRect().width > room + 0.5) out.push(`${word} (${Math.round(probe.getBoundingClientRect().width)} > ${room})`);
        }
      }
      el.textContent = original;
    }
    return out;
  }, { selector, texts });
}

const ONE_AT_A_TIME = { adult: true, store: true };

// Every card these tests save is deleted again: other specs count the people on the one server and must not meet them.
const made: string[] = [];
const keep = async (response: { json(): Promise<unknown> }): Promise<string> => { const key = ((await response.json()) as { token: string }).token; made.push(key); return key; };
test.afterEach(async ({ request }) => {
  for (const key of made.splice(0)) expect((await request.delete('/api/me/', { headers: { authorization: `Bearer ${key}` } })).status()).toBe(200);
});

/** Two cards that describe each other and that no other card of the run resembles (ages and join year differ per call). */
let serial = 0;
async function connectedPair(request: APIRequestContext, answered = true, names: [string, string] = ['Ana', 'Bea'], artists?: [string, string]): Promise<{ keyA: string; keyB: string }> {
  serial += 1;
  const tag = `Lay${serial}x${Date.now() % 100_000}`;
  const ageA = 18 + Math.floor(Math.random() * 40), ageB = 18 + Math.floor(Math.random() * 40), joined = { y: 2006 + Math.floor(Math.random() * 20), m: 1 + Math.floor(Math.random() * 12) };
  const card = (alias: string, own: object, twin: object, artists: string[]) => ({
    alias, lang: 'en', consent: ONE_AT_A_TIME, visible: true,
    self: { artists: artists.slice(0, 2), ...own }, claim: { ...twin, link: { artists, shared: 5, genre: 'latin r&b' } },
  });
  const a = await request.post('/api/entries/', { data: card(names[0], { country: 'DE', place: { label: 'Berlin, Germany', lat: 52.52, lon: 13.4 }, age: ageA, sign: 'pisces', listen: 'evening', joined }, { country: 'ES', place: { label: 'Barcelona, Spain', lat: 41.39, lon: 2.17 }, age: ageB, sign: 'virgo', listen: 'latenight', joined }, artists ?? [`${tag} One`, `${tag} Two`]) });
  const b = await request.post('/api/entries/', { data: card(names[1], { country: 'ES', place: { label: 'Barcelona, Spain', lat: 41.5, lon: 2.1 }, age: ageB, sign: 'virgo', listen: 'latenight', joined }, { country: 'DE', place: { label: 'Berlin, Germany', lat: 52.52, lon: 13.4 }, age: ageA, sign: 'pisces', listen: 'evening', joined }, [artists?.[0] ?? `${tag} One`]) });
  expect(a.status()).toBe(201);
  expect(b.status()).toBe(201);
  const keyA = await keep(a), keyB = await keep(b);
  const me = (await (await request.get('/api/me/', { headers: { authorization: `Bearer ${keyA}` } })).json()) as { status: { links: { pair: string }[] } };
  const pair = me.status.links[0]?.pair;
  expect(pair, 'the two cards found each other').toBeTruthy();
  if (answered) for (const key of [keyA, keyB]) expect((await request.post('/api/me/verdict', { data: { pair, confirm: true, share: true }, headers: { authorization: `Bearer ${key}` } })).status()).toBe(200);
  return { keyA, keyB };
}

/** The widest the page gets while `ms` pass, and the window's own width. */
async function widest(page: Page, ms: number): Promise<{ page: number; window: number }> {
  let max = 0, win = 0;
  for (let waited = 0; waited < ms; waited += 200) {
    const [scroll, inner] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    max = Math.max(max, scroll ?? 0);
    win = Math.max(win, inner ?? 0);
    await page.waitForTimeout(200);
  }
  return { page: max, window: win };
}

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`the connected story never makes the page wider than the phone (${motion} motion) @phone`, async ({ browser, request }) => {
    const { keyA } = await connectedPair(request);
    for (const [width, height] of [[320, 568], [390, 844], [1440, 900]] as const) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: motion });
      const page = await context.newPage();
      await page.goto(`/#/me?k=${keyA}`);
      await expect(page.locator('.story.kind-mutual')).toBeVisible();
      const size = await widest(page, 4000);
      expect(size.page, `${width} px wide, ${motion} motion: the page`).toBeLessThanOrEqual(width);
      expect(size.window, `${width} px wide: the window does not grow either`).toBe(width);
      await context.close();
    }
  });
}

for (const locale of LOCALES) {
  test(`a missing page under the ${locale} address speaks ${locale} and leads to that language's home page`, async ({ page }) => {
    const path = locale === 'en' ? '/no-such-page/' : `/${locale}/no-such-page/`;
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    const t = MESSAGES[locale];
    await expect(page.locator('h1')).toHaveText(t.notFound);
    await expect(page.locator('html'), 'screen readers and translation tools read the language from here').toHaveAttribute('lang', locale);
    await expect(page).toHaveTitle(`${t.notFound} · Wrapped Audio Twin`);
    // The only button names where it goes: it is not "Back", which would be the browser's back button.
    const button = page.locator('main .btn');
    await expect(button).toHaveText(t.notFoundHome);
    await expect(button).toHaveAttribute('href', homePath(locale));
    await expect(page.locator('footer #lang'), 'the footer is in the same language').toHaveValue(locale);
    await expect(page.locator('a.skip, a[href="#main"]').first()).toHaveText(t.skip);
  });
}

test('while the search loads or cannot be loaded, the tabs stay and say which view this is; the button says "try again"', async ({ page }) => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(ME_LOOK, async (route) => { await held; await route.abort(); });
  await page.addInitScript(() => localStorage.setItem('wat.key', 'A'.repeat(43)));
  await page.goto('/#/people');
  await expect(page.locator('main [role="status"]'), 'a line that moves while it waits').toBeVisible();
  await expect(page.locator('.tabs a'), 'the way to the other views is there from the first moment').toHaveCount(3);
  release();
  await expect(page.locator('main [role="alert"]')).toBeVisible();
  await expect(page.locator('main h1'), 'People, not "My search"').toHaveText(MESSAGES.en.tabPeople);
  await expect(page.locator('[data-refresh]')).toHaveText(MESSAGES.en.tryAgain);
  await page.locator('.tabs [data-tab="messages"]').click();
  await expect(page.locator('main h1')).toHaveText(MESSAGES.en.tabMessages);
  await expect(page.locator('.tabs [data-tab="messages"]')).toHaveAttribute('aria-current', 'page');
});

test('the pulse view says when the numbers cannot be loaded, and loads them on "try again"', async ({ page }) => {
  await page.route('**/api/pulse/', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' }));
  await page.goto('/#/pulse');
  await expect(page.locator('main [role="alert"]')).toHaveText(MESSAGES.en.errors.generic);
  await expect(page.locator('main [aria-busy="true"]'), 'not an empty page that is "busy" for ever').toHaveCount(0);
  await page.unroute('**/api/pulse/');
  await page.locator('[data-refresh]').click();
  await expect(page.locator('main [role="alert"]')).toHaveCount(0);
  await expect(page.locator('main h1')).toHaveText(MESSAGES.en.state.title);
});

for (const locale of LOCALES) {
  test(`the typical card on the home page never cuts a star sign or a time of day in the middle (${locale})`, async ({ browser }) => {
    const t = MESSAGES[locale];
    // The two signs and the two times of day with the longest words in this language, as the typical sign and time.
    const longest = (names: readonly string[]): number[] => names.map((name, i) => [Math.max(...name.split(' ').map((w) => w.length)), i] as const).sort((x, y) => y[0] - x[0]).slice(0, 2).map(([, i]) => i);
    const [signs, listens] = [longest(t.signs), longest(t.listens)];
    const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'], LISTENS = ['morning', 'afternoon', 'evening', 'latenight'];
    for (const [width, height] of [[320, 568], [1440, 900]] as const) {
      for (const turn of [0, 1]) {
        const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
        const page = await context.newPage();
        await page.route('**/api/pulse/', async (route) => {
          const real = (await (await route.fetch()).json()) as { entries: number; stand: Record<string, unknown> };
          await route.fulfill({ json: { ...real, entries: Math.max(real.entries, 5), stand: { ...real.stand, sign: SIGNS[signs[turn] ?? 0], listen: LISTENS[listens[turn] ?? 0], age: 27 } } });
        });
        await page.goto(locale === 'en' ? '/' : `/${locale}/`);
        await expect(page.locator('.tcard dd').first()).toBeAttached();
        expect(await cutWords(page, '.tcard dd'), `${locale} at ${width} px, sign ${t.signs[signs[turn] ?? 0]}`).toEqual([]);
        await context.close();
      }
    }
  });
}

for (const locale of LOCALES) {
  test(`on a 320 px phone the facts of a twin's card keep their words whole (${locale})`, async ({ browser, request }) => {
    const { keyA } = await connectedPair(request, false);
    const context = await browser.newContext({ viewport: { width: 320, height: 568 }, reducedMotion: 'reduce', locale });
    const page = await context.newPage();
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}/#/me?k=${keyA}`);
    await expect(page.locator('.story')).toBeVisible(); // the story of a new match comes first
    await page.keyboard.press('Escape');
    await expect(page.locator('.link-card .facts .v').first()).toBeVisible();
    expect(await cutWords(page, '.link-card .facts .v'), `${locale}: values`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await context.close();
  });
}

for (const [width, height] of [[320, 568], [1440, 900]] as const) {
  test(`a long name stays in whole words on the profile at ${width} px`, async ({ browser, request }) => {
    const tag = `Long${Date.now() % 100_000}`;
    const card = (alias: string, artists: string[]) => ({
      alias, lang: 'en', consent: ONE_AT_A_TIME, visible: true,
      self: { country: 'PT', place: { label: 'Porto', lat: 41.15, lon: -8.61 }, age: 25 + Math.floor(Math.random() * 20), artists },
      claim: { country: 'JP', age: 70, link: { artists: [`${tag} A`, `${tag} B`] } },
    });
    const viewer = await request.post('/api/entries/', { data: card('Viewer', [`${tag} Lantern`, `${tag} Harbour`]) });
    const named = await request.post('/api/entries/', { data: card('Maximiliane-Wilhelmine von Hohenzollern', [`${tag} Lantern`, `${tag} Harbour`]) });
    expect([viewer.status(), named.status()]).toEqual([201, 201]);
    await keep(named);
    const viewerKey = await keep(viewer);
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`/#/me?k=${viewerKey}`);
    await page.click('.tabs [data-tab="people"]');
    await page.locator('a[href^="#/p/"]', { hasText: 'Maximiliane' }).first().click();
    await expect(page.locator('.profile-name')).toHaveText('Maximiliane-Wilhelmine von Hohenzollern');
    expect(await cutWords(page, '.profile-name'), 'words, split at spaces and hyphens').toEqual([]);
    await context.close();
  });
}

test('in the match story the facts sheet is a whole card, and the note under the buttons is a note, not a third button @phone', async ({ browser, request }) => {
  const { keyA } = await connectedPair(request, false);
  for (const [width, height] of [[390, 844], [1440, 900]] as const) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`/#/me?k=${keyA}`);
    await expect(page.locator('.story')).toBeVisible();
    // Walk the slides: reduced motion does not advance them by itself.
    let sheet: string[] | null = null;
    for (let step = 0; step < 8 && !(await page.locator('.story-nav.connect').count()); step += 1) {
      if (!sheet && (await page.locator('.story-facts').count())) {
        sheet = await page.locator('.story-facts').evaluate((el) => { const s = getComputedStyle(el); return [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius]; });
      }
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(150);
    }
    expect(sheet, `${width} px: the sheet of facts was shown`).not.toBeNull();
    expect(new Set(sheet).size, `${width} px: the same corner on all four`).toBe(1);
    const hint = await page.locator('.story-nav.connect .hint').evaluate((el) => { const s = getComputedStyle(el); return { background: s.backgroundColor, radius: s.borderTopLeftRadius }; });
    expect(hint, `${width} px: the note has no box`).toEqual({ background: 'rgba(0, 0, 0, 0)', radius: '0px' });
    await context.close();
  }
});

test('the pair of avatars keeps one colour per role: you are lavender, your twin is coral, as everywhere else on the site', async ({ browser, request }) => {
  const { keyA } = await connectedPair(request, false);
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`/#/me?k=${keyA}`);
  await expect(page.locator('.story')).toBeVisible();
  for (let step = 0; step < 8 && !(await page.locator('.story .twin-pair').count()); step += 1) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150); }
  const colours = await page.evaluate(() => {
    const paint = (css: string): string => { const probe = document.createElement('i'); probe.style.background = css; document.body.append(probe); const value = getComputedStyle(probe).backgroundColor; probe.remove(); return value; };
    const face = (selector: string): string => getComputedStyle(document.querySelector(selector) as Element).backgroundColor;
    return { you: face('.twin-pair figure:first-child .face'), twin: face('.twin-pair figure:last-child .face'), lav: paint('var(--lav)'), coral: paint('var(--coral)') };
  });
  expect(colours.you, 'you').toBe(colours.lav);
  expect(colours.twin, 'your twin').toBe(colours.coral);
  await context.close();
});

test('a name of about twenty letters without a space stays inside the connected twin\'s card and ends before the close button in the chat header at 390 px @phone', async ({ browser, request }) => {
  const long = 'Wolfeschlegelsteinhausen';
  const { keyA } = await connectedPair(request, true, ['Ana', long]);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`/#/me?k=${keyA}`);
  await expect(page.locator('.story')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.story')).toHaveCount(0);
  const name = page.locator('.link-card.connected .twin-pair figcaption b', { hasText: long });
  await expect(name).toBeVisible();
  // The name is whole (it may break to a second line, never run out of its figure or the card, or under the other twin's name).
  const box = async (selector: string) => page.evaluate((sel) => { const r = (document.querySelector(sel) as HTMLElement).getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width, scroll: (document.querySelector(sel) as HTMLElement).scrollWidth, client: (document.querySelector(sel) as HTMLElement).clientWidth }; }, selector);
  const caption = await box('.link-card.connected .twin-pair figure:last-child figcaption'), card = await box('.link-card.connected'), shown = await box('.link-card.connected .twin-pair figure:last-child figcaption b');
  expect(shown.scroll, 'the name does not run over its own box').toBeLessThanOrEqual(shown.client + 1);
  expect(shown.right, 'inside the caption').toBeLessThanOrEqual(caption.right + 1);
  expect(shown.right, 'inside the card').toBeLessThanOrEqual(card.right + 1);
  expect(shown.left, 'inside the card on the left').toBeGreaterThanOrEqual(card.left - 1);
  const mine = await box('.link-card.connected .twin-pair figure:first-child figcaption');
  expect(mine.right, 'the two names do not run into each other').toBeLessThanOrEqual((await box('.link-card.connected .twin-pair figure:last-child figcaption')).left + 1);
  expect((await widest(page, 600)).page, 'the page is not wider than the phone').toBeLessThanOrEqual(390);
  // The chat header: the name wraps inside its column and ends before the close button.
  await page.locator('[data-chat]').click();
  const head = page.locator('.chat-head');
  await expect(head.locator('#chat-name')).toContainText(long);
  const title = await box('.chat-head #chat-name'), close = await box('.chat-head .chat-x');
  expect(title.scroll, 'the name does not run over its own box').toBeLessThanOrEqual(title.client + 1);
  expect(title.right, 'the name ends before the close button').toBeLessThanOrEqual(close.left);
  expect(close.right, 'and the close button is on the screen').toBeLessThanOrEqual(390);
  await context.close();
});

test('the way back to a card in the phone header breaks into two balanced lines, not a long one and a stray word @phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  // The link has the room the live fact beside it leaves: alone it fits on one line, so the fact has to be there, and long.
  // Which cards the server holds depends on the tests that ran before this one, so the numbers are given here.
  await page.route('**/api/pulse/', async (route) => {
    const real = (await (await route.fetch()).json()) as { entries: number; stand: Record<string, unknown> };
    await route.fulfill({ json: { ...real, entries: 1020, stand: { ...real.stand, day: 1020 } } });
  });
  await page.goto('/');
  const link = page.locator('.bar-link').first();
  await expect(link).toBeVisible();
  await expect(page.locator('.nowp')).toBeVisible();
  const lines = await link.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rows = new Map<number, number>();
    for (const rect of range.getClientRects()) rows.set(Math.round(rect.top), (rows.get(Math.round(rect.top)) ?? 0) + rect.width);
    return [...rows.values()];
  });
  expect(lines.length, 'it wraps at this width').toBeGreaterThan(1);
  expect(Math.min(...lines) / Math.max(...lines), `line widths ${lines.map(Math.round)}`).toBeGreaterThan(0.6);
  await context.close();
});


/** The six steps of a new card are reached from a card that is already started (typing is one screen now); see site.spec.ts. */
async function sixSteps(page: Page): Promise<void> {
  await page.evaluate(() => sessionStorage.setItem('wat.draft', JSON.stringify({ claim: { country: 'ES' }, guessed: { claim: true, self: false } })));
  await page.evaluate(() => { location.hash = '#/add'; });
  await page.click('[data-full]');
}

for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 900]] as const) {
  test(`Back and the main button of the add flow line up at ${width} px`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/');
    await sixSteps(page);
    await page.fill('#f-claim-age', '33');
    await page.selectOption('#f-claim-sign', 'virgo');
    await page.fill('#f-claim-country', 'ES').catch(() => undefined);
    await page.click('#next');
    await page.fill('#f-claim-a1', 'Sigur Rós');
    await page.click('#next');
    await expect(page.locator('#f-claim-giftT')).toBeVisible(); // after the twin's cards, saving is offered next to "skip"
    await expect(page.locator('[data-save-now]')).toBeVisible();
    const box = (selector: string) => page.locator(selector).evaluate((el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width }; });
    const [back, save] = [await box('[data-back]'), await box('[data-save-now]')];
    // Side by side where there is room; on a narrow phone one under the other, as wide as each other.
    if (width <= 416) expect([back.left, back.width], 'one column').toEqual([save.left, save.width]);
    else expect(Math.abs(back.top - save.top), `Back at ${back.top}, save at ${save.top}`).toBeLessThan(1);
    await context.close();
  });
}

for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 900]] as const) {
  test(`the typed card fits one screen: three fields, Back and the main button line up, nothing is wider than the screen at ${width} px`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/');
    await page.locator('.drop a[href="#/add?type"]').first().click();
    await expect(page.locator('[data-typed-save]')).toBeVisible();
    await expect(page.locator('[data-typed] input:not([type="hidden"])'), 'a place and two artists, nothing else').toHaveCount(3);
    await page.mouse.move(0, 0); // a button under the pointer grows by 4 %
    const box = (selector: string) => page.locator(selector).evaluate((el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width }; });
    const [back, save] = [await box('[data-back]'), await box('[data-typed-save]')];
    if (width <= 416) expect([back.left, back.width], 'one column').toEqual([save.left, save.width]);
    else expect(Math.abs(back.top - save.top), `Back at ${back.top}, save at ${save.top}`).toBeLessThan(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'nothing sticks out').toBeLessThanOrEqual(width);
    await context.close();
  });
}

test('with no messages yet, the Messages tab is centred and leads to the people', async ({ browser, request }) => {
  // A card whose twin nobody has typed in: nobody to talk to yet.
  const lonely = await request.post('/api/entries/', { data: { alias: 'Lonely', lang: 'en', consent: ONE_AT_A_TIME, self: { country: 'IS', age: 63 }, claim: { country: 'NZ', age: 77, link: { artists: [`Lone${Date.now()} One`, `Lone${Date.now()} Two`] } } } });
  expect(lonely.status()).toBe(201);
  const keyA = await keep(lonely);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), keyA);
  await page.goto('/#/messages');
  const empty = page.locator('[data-msg-empty]');
  await expect(empty).toHaveText(MESSAGES.en.msgEmpty);
  const box = await empty.boundingBox();
  expect(Math.abs((box?.x ?? 0) + (box?.width ?? 0) / 2 - 195), 'centred on the screen').toBeLessThan(4);
  expect(box?.y ?? 0, 'not stuck under the header').toBeGreaterThan(844 * 0.15);
  const find = page.locator('[data-msg-find]');
  await expect(find).toHaveText(MESSAGES.en.msgFindPeople);
  await find.click();
  await expect(page).toHaveURL(/#\/people$/);
  await context.close();
});

test('the mark answers the pointer', async ({ page }) => {
  await page.goto('/audio-twin/');
  const mark = page.locator('.mark span');
  const before = await mark.evaluate((el) => getComputedStyle(el).color);
  await page.locator('.mark').hover();
  await expect.poll(() => mark.evaluate((el) => getComputedStyle(el).color), 'the name takes the page colour').not.toBe(before);
});

/** A viewer and one person who listens to the same two artists, so that the person is in the viewer's People tab. */
async function viewerAndPerson(request: APIRequestContext): Promise<{ key: string }> {
  const tag = `Fold${Date.now() % 100_000}`;
  const card = (alias: string) => ({
    alias, lang: 'en', consent: ONE_AT_A_TIME, visible: true, bio: 'I keep a record shop and I listen to fado on Sundays.',
    self: { country: 'PT', place: { label: 'Porto', lat: 41.15, lon: -8.61 }, age: 25 + Math.floor(Math.random() * 20), artists: [`${tag} Lantern`, `${tag} Harbour`] },
    claim: { country: 'JP', age: 70, link: { artists: [`${tag} A`, `${tag} B`] } },
  });
  const viewer = await request.post('/api/entries/', { data: card('Viewer') });
  const other = await request.post('/api/entries/', { data: card('Maximiliane-Wilhelmine von Hohenzollern') });
  expect([viewer.status(), other.status()]).toEqual([201, 201]);
  await keep(other);
  return { key: await keep(viewer) };
}

test('on a phone the profile shows "Say hi" on its first screen, not below the twin\'s card @phone', async ({ browser, request }) => {
  const { key } = await viewerAndPerson(request);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`/#/me?k=${key}`);
  await page.click('.tabs [data-tab="people"]');
  await page.locator('a[href^="#/p/"]', { hasText: 'Maximiliane' }).first().click();
  const hi = page.locator('[data-profile] [data-hi]');
  await expect(hi).toBeVisible();
  const box = await hi.boundingBox();
  expect(box && box.y + box.height, 'the button ends above the bottom edge of the phone').toBeLessThanOrEqual(844);
  await context.close();
});

test('the end of the People feed has the legal notice and the privacy text, since the feed covers the footer', async ({ browser, request }) => {
  const { key } = await viewerAndPerson(request);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`/#/me?k=${key}`);
  await page.click('.tabs [data-tab="people"]');
  const end = page.locator('[data-feed-end]');
  await end.scrollIntoViewIfNeeded();
  await expect(end.locator('a[href$="/imprint/"]')).toBeVisible();
  await expect(end.locator('a[href$="/privacy/"]')).toBeVisible();
  await context.close();
});

test('in the match story the place the twin card points to is set larger than the line around it', async ({ browser, request }) => {
  const { keyA } = await connectedPair(request, false);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`/#/me?k=${keyA}`);
  await expect(page.locator('.story')).toBeVisible();
  for (let step = 0; step < 8 && !(await page.locator('.story.kind-place').count()); step += 1) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150); }
  const size = (selector: string) => page.locator(selector).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  await expect(page.locator('.story-text .lede')).toHaveText('Barcelona, Spain');
  expect(await size('.story-text .lede'), 'the place is no caption: at least as large as the sentence above it').toBeGreaterThanOrEqual(await size('.story-text h1'));
  await context.close();
});

test('an error on a twin step is a note, not more coral text that looks like the step\'s headline', async ({ page }) => {
  await page.goto('/');
  await sixSteps(page);
  await page.selectOption('#f-claim-country', ''); // the started card held a guessed country: none, and no clue
  await page.fill('#f-claim-age', '33');
  await page.click('#next');
  await page.click('[data-save-now]');
  const error = page.locator('.error');
  await expect(error).toHaveText(MESSAGES.en.errWhere);
  const colours = await page.evaluate(() => ({ title: getComputedStyle(document.querySelector('h1') as Element).color, error: getComputedStyle(document.querySelector('.error') as Element).color, ground: getComputedStyle(document.querySelector('.error') as Element).backgroundColor }));
  expect(colours.error, 'not the colour of the title').not.toBe(colours.title);
  expect(colours.ground, 'it has a ground of its own').not.toBe('rgba(0, 0, 0, 0)');
});

/**
 * The fields of the open view whose text is smaller than 16 px: iPhone Safari zooms into the page when such a field
 * is tapped, and does not zoom back. Boxes to tick and file pickers show no text. `seen` collects every field met.
 */
async function smallFields(page: Page, seen: Set<string>): Promise<string[]> {
  const fields = await page.evaluate(() => [...document.querySelectorAll<HTMLInputElement>('input, select, textarea')]
    .filter((el) => !['checkbox', 'radio', 'file', 'hidden'].includes(el.type))
    .map((el) => ({ name: el.id || ([...el.attributes].find((a) => a.name.startsWith('data-'))?.name ?? el.tagName.toLowerCase()), size: parseFloat(getComputedStyle(el).fontSize) })));
  for (const field of fields) seen.add(field.name);
  return fields.filter((field) => field.size < 16).map((field) => `${field.name} ${field.size}px`);
}

test('every field to type or pick in has text of at least 16 px, so an iPhone does not zoom into the page when it is tapped @phone', async ({ page, request }) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const seen = new Set<string>(), small: string[] = [];
  const check = async (where: string): Promise<void> => { for (const field of await smallFields(page, seen)) small.push(`${where}: ${field}`); };
  const open = async (hash: string): Promise<void> => { await page.evaluate((h) => { location.hash = h; }, hash); };

  // Home, with "Is a card already describing you?" and the language in the footer, and the same question on its own.
  await page.goto('/');
  await expect(page.locator('.drop')).toBeVisible();
  await check('home');
  await page.goto('/#/peek');
  await expect(page.locator('.peek-form')).toBeVisible();
  await check('peek');
  // The card typed in, and the one screen after screenshots were read, where one's own country and age are asked.
  await page.goto('/#/add?type');
  await expect(page.locator('#flow-title')).toBeVisible();
  await check('typed card');
  await page.addInitScript(() => {
    globalThis.Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: 'Your audio twin is close to\nBarcelona, Spain\nAge: Star sign:\n33 Virgo\nUsually listens: Joined Spotify:\nLate night June 2020\nHow you’re connected\nYou two hop from Zoom Free One to Zoom Free Two without missing a beat. 5 of your\ntop artists are the same.' } }) }) };
  });
  await page.goto('/');
  await page.locator('.drop input[type="file"]').setInputFiles({ name: 'card.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfYQAAAAASUVORK5CYII=', 'base64') });
  await expect(page.locator('[data-quick-you]')).toBeVisible({ timeout: 60_000 });
  await check('one screen');
  await page.goto('/#/key');
  await expect(page.locator('#key-in')).toBeVisible();
  await check('key');
  await page.goto('/#/compare');
  await expect(page.locator('#key-in, #cmp-in').first()).toBeAttached();
  await check('compare');

  // With a card: one's search, the card's own settings with its short text, the people and a chat.
  const { keyA } = await connectedPair(request);
  const me = (await (await request.get('/api/me/', { headers: { authorization: `Bearer ${keyA}` } })).json()) as { status: { links: { pair: string }[] } };
  await page.goto(`/#/me?k=${keyA}`);
  // The two are connected: their story opens first, and Escape leaves it for the search behind it.
  await expect(page.locator('.story')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.tabs')).toBeVisible();
  await check('my search');
  await open('#/card');
  await expect(page.locator('#card-bio')).toBeVisible();
  await check('card');
  await open('#/people');
  await page.click('[data-search-toggle]');
  await expect(page.locator('#ppl-q')).toBeVisible();
  await check('people');
  await open(`#/messages?c=${encodeURIComponent(me.status.links[0]?.pair ?? '')}`);
  await expect(page.locator('[data-chat-input]')).toBeVisible();
  await check('chat');

  for (const name of ['lang', 'f-self-country', 'f-self-age', 'key-in', 'card-bio', 'ppl-q', 'data-chat-input']) expect([...seen], `the walk met ${name}`).toContain(name);
  expect(small, 'fields with text under 16 px').toEqual([]);
});

test('a key link on a throttled network shows a loading mark while the app starts', async ({ browser, request }) => {
  const tag = `Wait${Date.now()}`;
  const saved = await request.post('/api/entries/', { data: { alias: 'Waiting', lang: 'en', consent: ONE_AT_A_TIME, self: { country: 'IS', age: 62 }, claim: { country: 'NZ', age: 76, link: { artists: [`${tag} One`, `${tag} Two`] } } } });
  expect(saved.status()).toBe(201);
  const key = await keep(saved);
  /** A page whose app scripts are held back (a slow phone, for as long as the test wants) or refused (`fail`). */
  const open = async (path: string, options: { reducedMotion?: 'reduce'; fail?: boolean } = {}) => {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: options.reducedMotion ?? 'no-preference' })).newPage();
    const held: (() => Promise<void>)[] = [];
    let go = false;
    await page.route(/\/_next\/static\/.*\.js/, (route) => { if (options.fail) void route.abort(); else if (go) void route.continue(); else held.push(() => route.continue()); });
    await page.goto(path, { waitUntil: 'commit' });
    await expect(page.locator('html')).toHaveAttribute('data-app', '');
    return { page, release: async () => { go = true; for (const next of held.splice(0)) await next(); } };
  };
  /** The mark as the stylesheet draws it: whether it is shown inside the viewport, its text, and whether it moves. */
  const mark = (page: Page) => page.evaluate(() => {
    const s = getComputedStyle(document.body, '::after');
    const x = parseFloat(s.left) + parseFloat(s.marginLeft), y = parseFloat(s.top) + parseFloat(s.marginTop), w = parseFloat(s.width), h = parseFloat(s.height);
    const inView = w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= innerWidth && y + h <= innerHeight;
    const shown = s.content !== 'none' && s.display !== 'none' && s.visibility === 'visible' && Number(s.opacity) > 0 && s.backgroundImage !== 'none' && inView;
    const moves = document.getAnimations().some((a) => a.effect instanceof KeyframeEffect && a.effect.pseudoElement === '::after' && a.effect.getKeyframes().some((k) => 'backgroundSize' in k));
    return { shown, text: s.content, moves };
  });

  // Every language path: the mark is there at the first paint, before any script of the app has run, and it says nothing.
  for (const locale of LOCALES) {
    const { page } = await open(`${homePath(locale)}#/me?k=${key}`);
    await expect.poll(() => mark(page), { message: locale }).toEqual({ shown: true, text: '""', moves: true });
    await page.context().close();
  }

  // The app takes over: the mark goes in the same step as the page's content comes back.
  const slow = await open(`/#/me?k=${key}`);
  await slow.release();
  await expect(slow.page.locator('html')).not.toHaveAttribute('data-app', '');
  expect((await mark(slow.page)).shown).toBe(false);
  await expect(slow.page.locator('.me')).toBeVisible();
  await slow.page.context().close();

  // Reduced motion: still there, but still.
  const calm = await open(`/#/me?k=${key}`, { reducedMotion: 'reduce' });
  await expect.poll(() => mark(calm.page)).toEqual({ shown: true, text: '""', moves: false });
  await calm.page.context().close();

  // The app never arrives: the content comes back by itself, and the mark goes with the hiding, not stays forever.
  const broken = await open(`/#/me?k=${key}`, { fail: true });
  await expect(broken.page.locator('main')).toBeVisible();
  expect((await mark(broken.page)).shown).toBe(false);
  await expect(broken.page.locator('html')).toHaveAttribute('data-app', '');
  await broken.page.context().close();
});

test('an empty field\'s line has at least 3:1', async ({ page }) => {
  await page.goto('/');
  await sixSteps(page);
  // The line against whatever lies behind the field, as rendered, by the WCAG formula.
  const lines = (): Promise<Record<string, number>> => page.evaluate(() => {
    const rgb = (colour: string): number[] => (colour.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r = 0, g = 0, b = 0]: number[]): number => [r, g, b].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
    const out: Record<string, number> = {};
    for (const id of ['f-claim-age', 'f-claim-sign']) {
      const field = document.getElementById(id)!;
      let ground: Element | null = field.parentElement, back = 'rgba(0, 0, 0, 0)';
      while (ground && (back = getComputedStyle(ground).backgroundColor) && rgb(back)[3] === 0) ground = ground.parentElement;
      if (!ground) back = getComputedStyle(document.documentElement).backgroundColor;
      const [a, b] = [lum(rgb(getComputedStyle(field).borderBottomColor)), lum(rgb(back))];
      out[id] = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }
    return out;
  });
  await expect(page.locator('#f-claim-age')).toHaveValue('');
  await expect(page.locator('#f-claim-sign')).toHaveValue('');
  const resting = await lines();
  for (const [id, ratio] of Object.entries(resting)) expect(ratio, `#${id} at rest: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
  // The focused line stays the clearer one.
  await page.locator('#f-claim-age').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(page.locator('#f-claim-age')).toBeFocused();
  await page.waitForTimeout(300); // the colour fades over 0.25 s
  expect((await lines())['f-claim-age'], 'focused').toBeGreaterThan(resting['f-claim-age']! + 1);
});

// ---------- Large text, landscape, touch ----------

/** The text size a person chose in their device settings, as far as the page can see it: rem follows it (the test's own stand-in for 200 %). */
const largeText = (page: Page): Promise<void> => page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });

/** Elements whose right edge is past the window's: what the person cannot read at all, since the page clips what sticks out instead of scrolling it. */
const pastRightEdge = (page: Page): Promise<string[]> => page.evaluate(() => {
  const out = new Set<string>();
  for (const el of document.querySelectorAll('main *, .bar *, .tabs *, .legal *')) {
    const box = el.getBoundingClientRect();
    // The aura is meant to bleed past the edges. A label kept for screen readers only is clipped to nothing: its words are read, never seen.
    const unseen = (node: Element | null): boolean => node !== null && (getComputedStyle(node).clipPath === 'inset(50%)' || unseen(node.parentElement));
    if (box.width && box.right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed' && !el.closest('.aura') && !unseen(el)) out.add(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ends at ${Math.round(box.right)}`);
  }
  if (document.documentElement.scrollWidth > innerWidth) out.add(`the page is ${document.documentElement.scrollWidth} wide`);
  return [...out].slice(0, 6);
});

/** What a sheet or a card clips instead of showing: an element that sticks out of the nearest ancestor that hides its overflow is cut off, and the page itself is not wider for it. */
const cutByParent = (page: Page): Promise<string[]> => page.evaluate(() => {
  const out = new Set<string>();
  for (const el of document.querySelectorAll('main *')) {
    const box = el.getBoundingClientRect();
    if (!box.width || el.closest('.aura, .sr, canvas') || getComputedStyle(el).position === 'fixed') continue;
    for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
      if (!/hidden|clip/.test(getComputedStyle(up).overflowX)) continue;
      const room = up.getBoundingClientRect();
      if (room.width > 2 && (box.right > room.right + 1 || box.left < room.left - 1)) out.add(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} (${Math.round(box.left)}-${Math.round(box.right)}) is cut by ${up.tagName.toLowerCase()}.${String(up.className).split(' ')[0]} (${Math.round(room.left)}-${Math.round(room.right)})`);
      break;
    }
  }
  return [...out].slice(0, 6);
});

/** Two controls that are both on the screen and lie on top of each other: the story's "Pause" and "Skip". */
const overlapping = (page: Page, a: string, b: string): Promise<boolean> => page.evaluate(([a, b]) => {
  const one = document.querySelector(a as string)?.getBoundingClientRect(), two = document.querySelector(b as string)?.getBoundingClientRect();
  return Boolean(one && two && one.left < two.right && two.left < one.right && one.top < two.bottom && two.top < one.bottom);
}, [a, b]);

/** A card nobody fits (countries and ages no other test uses): its owner's own search, with the tabs, and no story in front of it. */
async function lonelyCard(request: APIRequestContext): Promise<string> {
  const tag = `Lay${Date.now()}x${Math.floor(Math.random() * 1000)}`;
  const response = await request.post('/api/entries/', { data: { alias: 'Lonely', lang: 'en', consent: ONE_AT_A_TIME, self: { country: 'FJ', age: 80 + Math.floor(Math.random() * 25) }, claim: { country: 'SB', age: 70 + Math.floor(Math.random() * 25), link: { artists: [`${tag} One`, `${tag} Two`] } } } });
  expect(response.status()).toBe(201);
  return keep(response);
}

const RECOGNISE = '#/you?p=Barcelona%2C%20Spain&c=ES&a=33&s=virgo&l=latenight&j=2020-6&r=Trueno';

for (const locale of LOCALES) {
  test(`at 200 % text on a 360 px phone nothing of the add flow, the card, compare or "Is this you?" is wider than the screen (${locale}) `, async ({ browser, request }) => {
    const key = await lonelyCard(request);
    const context = await browser.newContext({ viewport: { width: 360, height: 640 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const home = homePath(locale);
    for (const hash of ['#/add', RECOGNISE]) {
      await page.goto(`${home}${hash}`);
      await expect(page.locator('main h1').first()).toBeVisible();
      await largeText(page);
      expect(await pastRightEdge(page), `${locale} ${hash.slice(0, 8)}`).toEqual([]);
    }
    // The owner's own views, one card kept in the browser.
    await page.evaluate((k) => localStorage.setItem('wat.key', k), key);
    await page.goto(`${home}#/me`);
    await expect(page.locator('.tabs')).toBeVisible();
    await largeText(page);
    for (const hash of ['#/me', '#/compare', '#/edit', '#/people', '#/messages']) {
      await page.evaluate((to) => { location.hash = to; }, hash);
      await expect(page).toHaveURL(new RegExp(`${hash}$`));
      await page.waitForTimeout(700); // the view's own load and its entrance
      expect(await pastRightEdge(page), `${locale} ${hash}`).toEqual([]);
    }
    // The three tabs stay three: no label runs into the next one or out of its own third.
    const crowded = await page.evaluate(() => [...document.querySelectorAll('.tabs a')].flatMap((tab) => {
      const range = document.createRange();
      range.selectNodeContents(tab.querySelector('.tab-label') ?? tab);
      const text = range.getBoundingClientRect(), own = tab.getBoundingClientRect();
      return text.left < own.left - 1 || text.right > own.right + 1 ? [`${tab.textContent} sticks out of its tab`] : [];
    }));
    expect(crowded, `${locale}: the tab labels`).toEqual([]);
    await context.close();
  });
}

/** A card whose two places are known and that has no address yet: the saved screen and "my search" then show where else to look, the distance picture and the weekly note. */
async function placedCard(request: APIRequestContext): Promise<string> {
  const tag = `Lay${Date.now()}x${Math.floor(Math.random() * 1000)}`;
  const response = await request.post('/api/entries/', { data: { alias: 'Placed', lang: 'en', consent: ONE_AT_A_TIME, self: { country: 'FJ', place: { label: 'Suva, Fiji', lat: -18.14, lon: 178.44 }, age: 80 + Math.floor(Math.random() * 25) }, claim: { country: 'SB', place: { label: 'Honiara, Solomon Islands', lat: -9.43, lon: 159.95 }, age: 70 + Math.floor(Math.random() * 25), link: { artists: [`${tag} One`, `${tag} Two`] } } } });
  expect(response.status()).toBe(201);
  return keep(response);
}

/** The button is on the screen after scrolling to it and nothing stands over its centre: a person can press it. */
async function reachable(page: Page, selector: string): Promise<string[]> {
  return page.evaluate((selector) => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return [`${selector} is not there`];
    el.scrollIntoView({ block: 'center' });
    const box = el.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const problems: string[] = [];
    if (box.left < 0 || box.right > innerWidth + 0.5 || box.top < -0.5 || box.bottom > innerHeight + 0.5) problems.push(`${selector} is at ${Math.round(box.left)}-${Math.round(box.right)} x ${Math.round(box.top)}-${Math.round(box.bottom)} of ${innerWidth} x ${innerHeight}`);
    if (!(hit === el || el.contains(hit))) problems.push(`${selector} is covered by ${hit?.tagName.toLowerCase()}.${String(hit?.className).split(' ')[0]}`);
    return problems;
  }, selector);
}

// The blocks of the first screen, the share block, the check with its widened answer, the comparison of tastes, the
// saved screen (where else to look, the distance picture, the weekly note) and the guides came after #153 and were never measured at large text.
test('changing a card on a 390 px phone: the card\'s own screen and the step "Now you" are one column and nothing runs past the screen @phone', async ({ browser, request }) => {
  const key = await lonelyCard(request);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const columns = (selector: string): Promise<number> => page.locator(selector).evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  await page.goto(`/#/me?k=${key}`);
  await expect(page.locator('.tabs')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/edit'; });
  await expect(page.locator('[data-quick-you]')).toBeVisible();
  await page.waitForTimeout(700); // the entrance of the view
  expect(await pastRightEdge(page), 'the card\'s own screen').toEqual([]);
  expect(await columns('[data-quick]'), 'its buttons one under the other').toBe(1);
  await page.click('[data-full]');
  for (let i = 0; i < 3; i++) await page.click('#next');
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.en.s4t);
  await page.waitForTimeout(700);
  expect(await pastRightEdge(page), 'the step about oneself, with its birthday field').toEqual([]);
  expect(await columns('[data-flow]'), 'one field under the other').toBe(1);
  await context.close();
});

const SCREENS: [string, number, number, boolean][] = [['a phone at 200 % text', 360, 640, true], ['a phone held sideways', 844, 390, false], ['the narrowest phone', 320, 568, false]];
for (const [label, width, height, large] of SCREENS) {
  for (const locale of ['en', 'de', 'tr'] as const) {
    test(`on ${label} the first screen, the share block, the check, the taste link, the saved screen and the guides stay inside the screen and keep their main button in reach (${locale})`, async ({ browser, request }) => {
      const key = await placedCard(request);
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const home = homePath(locale);
      const prefix = locale === 'en' ? '' : `/${locale}`;
      // The check "Is a card already describing you?" with the answer of a widened crowd (the answer's own count is no business of this test).
      await page.route('**/api/peek/', (route) => route.fulfill({ json: { count: 12, scope: 'country', ages: [25, 33] } }));
      const look = async (url: string, ready: string, name: string, mainButton?: string): Promise<void> => {
        await page.goto(url);
        await expect(page.locator(ready).first(), `${name} is there`).toBeVisible();
        if (large) await largeText(page);
        await page.waitForTimeout(700); // the entrance of the view
        expect(await pastRightEdge(page), `${label}, ${locale}: ${name}`).toEqual([]);
        expect(await cutByParent(page), `${label}, ${locale}: ${name}: nothing is clipped by its own sheet`).toEqual([]);
        expect(await overlapping(page, '.story-pause', '.story-skip'), `${label}, ${locale}: ${name}: Pause and Skip`).toBe(false);
        if (mainButton) expect(await reachable(page, mainButton), `${label}, ${locale}: ${name}: the main button`).toEqual([]);
      };
      // The home page: the first screen with its hook, the proof, the check and the share block.
      await look(home, '.home-action .btn', 'the home page', '.home-action .btn');
      await expect(page.locator('[data-home-share]')).toHaveCount(1);
      await look(`${home}#/peek`, '.peek-form', 'the check', '.peek-form button[type="submit"]');
      await page.locator('#f-self-country').selectOption('DE');
      await page.locator('#f-self-sign').selectOption('leo');
      await page.locator('#f-self-age').fill('26');
      await page.locator('.peek-form button[type="submit"]').click();
      await expect(page.locator('[data-peek-answer]')).toBeVisible();
      await page.waitForTimeout(700);
      expect(await pastRightEdge(page), `${label}, ${locale}: the widened answer`).toEqual([]);
      expect(await reachable(page, '[data-peek-answer] .btn'), `${label}, ${locale}: the widened answer: the main button`).toEqual([]);
      // The comparison of tastes: the sender's side, and a friend who opened the link.
      await look(`${home}#/compare/taste`, 'main h1', 'the taste link', 'main form button[type="submit"], main .btn');
      await look(`${home}${tasteLink('', ['Radiohead', 'Björk', 'Beach House', 'Mitski']).slice(1)}`, 'main h1', 'the taste comparison a friend opened');
      // The owner's own screens, one card kept in the browser.
      await page.evaluate((k) => localStorage.setItem('wat.key', k), key);
      await look(`${home}#/saved`, '[data-elsewhere]', 'the saved screen', '.invite .btn');
      await expect(page.locator('[data-weekly]'), 'the weekly note can be asked for').toHaveCount(1);
      await look(`${home}#/me`, '[data-elsewhere]', 'my search');
      await expect(page.locator('[data-far]'), 'the distance picture').toHaveCount(1);
      // The guides: the share block at their end and the comparison.
      await page.evaluate(() => localStorage.removeItem('wat.key'));
      for (const guide of ['audio-twin-finders-compared', 'audio-twin-faq']) await look(`${prefix}/${guide}/`, '[data-share-end]', `the guide ${guide}`);
      await context.close();
    });
  }
}

/** Every button of the match story, one picture after the other: is it on the screen without scrolling? */
async function storyButtonsOnScreen(page: Page): Promise<string[]> {
  const problems: string[] = [];
  for (let step = 0; step < 6 && (await page.locator('.story').count()); step += 1) {
    const seen = await page.evaluate(() => {
      const title = document.querySelector('.story h1')?.textContent ?? '';
      const buttons = [...document.querySelectorAll<HTMLElement>('.story [data-story="next"], .story [data-connect]')].map((el) => {
        const box = el.getBoundingClientRect();
        const centre = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return { name: el.textContent ?? '', top: box.top, bottom: box.bottom, hit: el === centre || el.contains(centre) };
      });
      const skip = document.querySelector<HTMLElement>('.story [data-story="skip"]')?.getBoundingClientRect();
      const skipHit = skip ? document.elementFromPoint(skip.left + skip.width / 2, skip.top + skip.height / 2)?.closest('[data-story="skip"]') !== null : true;
      return { title, buttons, skipHit, height: innerHeight, scrolled: scrollY };
    });
    for (const button of seen.buttons) {
      if (button.top < 0 || button.bottom > seen.height + 0.5) problems.push(`"${button.name}" on "${seen.title}" is at ${Math.round(button.top)}-${Math.round(button.bottom)} of ${seen.height}`);
      if (!button.hit) problems.push(`"${button.name}" on "${seen.title}" is covered`);
    }
    if (!seen.skipHit) problems.push(`"Skip" on "${seen.title}" is covered`);
    if (!seen.buttons.length) break;
    await page.locator('.story [data-story="next"]').click();
    await page.waitForTimeout(300);
  }
  return problems;
}

for (const [label, width, height, large] of [['a phone held sideways', 844, 390, false], ['a phone at 200 % text', 360, 640, true]] as const) {
  for (const locale of ['en', 'fr', 'pl'] as const) {
    test(`the match story keeps Next and "Say hi" on the screen on ${label} (${locale}) `, async ({ browser, request }) => {
      const { keyA } = await connectedPair(request);
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      await page.goto(`${homePath(locale)}#/me?k=${keyA}`);
      await expect(page.locator('.story.kind-mutual')).toBeVisible();
      if (large) await largeText(page);
      await page.waitForTimeout(400);
      expect(await storyButtonsOnScreen(page)).toEqual([]);
      await context.close();
    });
  }
}

test('the names on the artist tiles of the match story are never broken inside a word', async ({ browser, request }) => {
  const { keyA } = await connectedPair(request, true, ['Ana', 'Bea'], ['Tame Impala', 'Charli xcx']);
  for (const [width, height] of [[320, 568], [360, 640], [844, 390]] as const) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`/#/me?k=${keyA}`);
    await expect(page.locator('.story.kind-mutual')).toBeVisible();
    await page.locator('.story [data-story="next"]').click();
    await expect(page.locator('.story.kind-shared')).toBeVisible();
    await page.waitForTimeout(400);
    const broken = await page.evaluate(() => {
      const out: string[] = [];
      for (const name of document.querySelectorAll<HTMLElement>('.tile b')) {
        const tile = name.closest<HTMLElement>('.tile');
        if (tile) tile.style.transform = 'none'; // a tilted cover would put one line at two heights
        const text = name.firstChild;
        if (!text || !tile || getComputedStyle(tile.closest('.tiles') as Element).display === 'none') continue;
        const content = text.textContent ?? '';
        let top: number | null = null;
        for (let i = 0; i < content.length; i += 1) {
          const range = document.createRange();
          range.setStart(text, i);
          range.setEnd(text, i + 1);
          const box = range.getBoundingClientRect();
          if (!box.width) continue;
          if (top !== null && Math.abs(box.top - top) > 3 && content[i] !== ' ' && content[i - 1] !== ' ') out.push(`"${content}" breaks before "${content.slice(i)}"`);
          top = box.top;
        }
      }
      return out;
    });
    expect(broken, `${width}x${height}`).toEqual([]);
    await context.close();
  }
});

test('a deep link or a reload shows the title without a dark frame around it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const hash of ['#/add', '#/pulse']) {
    await page.goto(`/${hash}`);
    const title = page.locator('main h1').first();
    await expect(title).toBeFocused();
    expect(await title.evaluate((el) => el.matches(':focus-visible')), 'a load makes it focus-visible, which is how the frame came').toBe(true);
    expect(await title.evaluate((el) => getComputedStyle(el).boxShadow), hash).toBe('none');
  }
});

test('the forms of the add flow have a veil under the header, so scrolled text does not run under the mark', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/#/add');
  await expect(page.locator('.flow')).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.bar') as Element, '::before').content)).not.toBe('none');
});

test('the install pill does not cover "Back" on the check "Is a card already describing you?"', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/peek');
  await expect(page.locator('.peek-form')).toBeVisible();
  await page.evaluate(() => dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: () => Promise.resolve() })));
  const pill = page.locator('#install');
  await expect(pill).toBeAttached();
  const back = page.locator('main .btn-line', { hasText: MESSAGES.en.back });
  await back.scrollIntoViewIfNeeded();
  const [pillBox, backBox] = await Promise.all([pill.boundingBox(), back.boundingBox()]);
  expect(pillBox && backBox, 'both are laid out').toBeTruthy();
  const rows = (box: { y: number; height: number } | null): [number, number] => [box?.y ?? 0, (box?.y ?? 0) + (box?.height ?? 0)];
  const [pillTop, pillBottom] = rows(pillBox), [backTop, backBottom] = rows(backBox);
  expect(Math.min(pillBottom, backBottom) - Math.max(pillTop, backTop), 'the pill and Back share no rows of the screen').toBeLessThanOrEqual(0);
});

test('the footer is one line on a 390 and a 320 px phone in every language: home, a guide, the pulse, adding a card, the key form', async ({ browser }) => {
  for (const width of [390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 568 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    for (const locale of LOCALES) {
      for (const path of [homePath(locale), pagePath(locale, 'audio-twin'), `${homePath(locale)}#/pulse`, `${homePath(locale)}#/add`, `${homePath(locale)}#/key`]) {
        await page.goto(path);
        const view = path.split('#/')[1];
        if (view) {
          await page.reload(); // a change of the "#" alone loads nothing: the view starts fresh, as when it is opened from a link
          await expect(page.locator(`main[data-view="${view}"]`)).toBeAttached();
        }
        await page.evaluate(() => document.fonts.ready);
        // The links and the language name; "Install app" floats above the footer on its own and is no part of the line.
        const tops = await page.locator('footer.legal > :is(a, .lang)').evaluateAll((items) => items.map((el) => `${el.id || el.className || el.textContent}@${Math.round(el.getBoundingClientRect().top)}`));
        expect(tops.length, `${width} ${path}: the footer is there`).toBe(5);
        expect(new Set(tops.map((item) => item.split('@')[1])).size, `${width} ${path}: ${tops.join(', ')}`).toBe(1);
        expect((await page.locator('footer .source').boundingBox())?.width, `${width} ${path}: the GitHub mark is a 24 px target`).toBeGreaterThanOrEqual(24);
      }
    }
    // The select still names the language in full, for a screen reader, where the line shows only its code.
    if (width === 320) await expect(page.locator('footer #lang option:checked')).toHaveText('Türkçe');
    await context.close();
  }
});

test('on a touch screen the guides are a tap away from the home page: "How it works" opens the guide, whose text links them all', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('footer #guide').tap();
  await expect(page).toHaveURL(/\/audio-twin\/$/);
  const linked = await page.locator('main a[href^="/"]').evaluateAll((anchors) => [...new Set(anchors.map((a) => a.getAttribute('href')))]);
  for (const guide of [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS].filter((g) => g !== 'audio-twin')) expect(linked, `the guide links ${guide}`).toContain(`/${guide}/`);
  const faq = page.locator('main a[href="/audio-twin-faq/"]').first();
  await faq.scrollIntoViewIfNeeded();
  await faq.tap();
  await expect(page).toHaveURL(/\/audio-twin-faq\//);
  await context.close();
});

test('the artist\'s share links are text links under one main button, not a row of pills', async ({ browser, request }) => {
  const lone = await request.post('/api/entries/', { data: { alias: 'Lonely', lang: 'en', consent: ONE_AT_A_TIME, self: { country: 'IS', age: 64 }, claim: { country: 'NZ', age: 78, link: { artists: [`Lay${Date.now()} One`, `Lay${Date.now()} Two`] } } } });
  expect(lone.status()).toBe(201);
  const key = await keep(lone);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`/#/me?k=${key}`);
  const nets = page.locator('[data-net]');
  await expect(nets.first()).toBeAttached();
  for (const look of await nets.evaluateAll((all) => all.map((a) => { const s = getComputedStyle(a); return { shadow: s.boxShadow, underline: s.textDecorationLine }; }))) expect(look).toEqual({ shadow: 'none', underline: 'underline' });
  await context.close();
});

test('the switch for a yes in advance keeps its fine print behind a line of its own, as the first switch does', async ({ browser, request }) => {
  const key = await lonelyCard(request);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`/#/me?k=${key}`);
  await expect(page.locator('.tabs')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/card'; });
  await expect(page.locator('[data-advance]')).toBeVisible();
  const more = page.locator('[data-advance-hint]');
  await expect(more.locator('summary')).toHaveText(MESSAGES.en.advanceMore);
  await expect(more.locator('.hint'), 'folded: the page does not open with ten lines of fine print').toBeHidden();
  await more.locator('summary').click();
  await expect(more.locator('.hint')).toHaveText(MESSAGES.en.advanceHint);
  await context.close();
});

// ---------- Polish of release 4: what a reviewer saw on screenshots ----------

/** What the match story shows on this picture: the boxes of its text and of its buttons, as they stand on the screen (text scrolled out of its own row is cut off there, not shown). */
async function storyBoxes(page: Page): Promise<{ title: string; facts: boolean; text: Box[]; buttons: Box[]; h1: Box | null; list: Box | null; scrolls: boolean; height: number }> {
  return page.evaluate(() => {
    const row = document.querySelector('.story-text')!.getBoundingClientRect();
    const box = (el: Element): Box | null => {
      const r = el.getBoundingClientRect();
      const left = Math.max(r.left, row.left), right = Math.min(r.right, row.right), top = Math.max(r.top, row.top), bottom = Math.min(r.bottom, row.bottom);
      return right - left > 1 && bottom - top > 1 ? { left, right, top, bottom } : null;
    };
    const own = (el: Element | null): Box | null => (el ? (({ left, right, top, bottom }) => ({ left, right, top, bottom }))(el.getBoundingClientRect()) : null);
    const present = (list: (Box | null)[]): Box[] => list.filter((b): b is Box => b !== null);
    return {
      title: document.querySelector('.story h1')?.textContent ?? '',
      facts: Boolean(document.querySelector('.story.has-facts')),
      text: present([...document.querySelectorAll('.story-text h1, .story-text p, .story-text li, .story-text figcaption')].map(box)),
      buttons: present([...document.querySelectorAll('.story-nav button, .story-nav .hint')].map((el) => own(el))),
      h1: own(document.querySelector('.story h1')), list: own(document.querySelector('.story-facts')),
      scrolls: document.querySelector('.story-text')!.scrollHeight > document.querySelector('.story-text')!.clientHeight + 1,
      height: innerHeight,
    };
  });
}
interface Box { left: number; right: number; top: number; bottom: number }
const meets = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

for (const locale of ['en', 'de', 'tr'] as const) {
  test(`held sideways, the match story's text and its buttons have rows of their own, and the title stays clear of the two bodies (${locale})`, async ({ browser, request }) => {
    const { keyA } = await connectedPair(request, false);
    const context = await browser.newContext({ viewport: { width: 844, height: 390 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`${homePath(locale)}#/me?k=${keyA}`);
    await expect(page.locator('.story')).toBeVisible();
    const view = shots({ W: 844, H: 390 });
    const seen: string[] = [];
    for (let step = 0; step < 8; step += 1) {
      await page.waitForTimeout(250);
      const now = await storyBoxes(page);
      const connect = (await page.locator('.story-nav.connect').count()) > 0;
      seen.push(connect ? 'connect' : now.facts ? 'facts' : 'picture');
      const name = `"${now.title}" (${seen.at(-1)})`;
      for (const text of now.text) for (const button of now.buttons) expect(meets(text, button), `${name}: the text is not under a button`).toBe(false);
      for (const button of now.buttons) expect(button.top >= 0 && button.bottom <= now.height + 0.5, `${name}: the buttons are on the screen`).toBe(true);
      expect(now.scrolls, `${name}: it all fits its row, nothing to scroll to`).toBe(false);
      // The bodies of the picture: at the top of the middle of the screen, small; the avatars and the covers of the other pictures are part of the text.
      if (!connect) {
        const small = now.facts, cs = small ? view.hero.cs * 0.42 : view.hero.cs, cy = small ? 390 * 0.17 : view.hero.cy;
        const cells = pairCells(small ? 118 : 190);
        const bodies: Box = { left: view.hero.cx + Math.min(...cells.map((c) => c.x - c.r)) * cs, right: view.hero.cx + Math.max(...cells.map((c) => c.x + c.r)) * cs, top: cy + Math.min(...cells.map((c) => c.y - c.r)) * cs, bottom: cy + Math.max(...cells.map((c) => c.y + c.r)) * cs };
        for (const part of [now.h1, now.list]) if (part) expect(meets(part, bodies), `${name}: the title and the facts do not lie over the bodies (${JSON.stringify(bodies)})`).toBe(false);
      }
      if (connect) break;
      await page.keyboard.press('ArrowRight');
    }
    expect(seen, 'the walk reached the facts and the question').toEqual(expect.arrayContaining(['facts', 'connect']));
    await context.close();
  });
}

/** The lowest row of the drawn mark on the first screen: the coral stripes of its beads show on no ring of the aura. Null when no bead is drawn. */
async function markBottom(page: Page, helper: Page): Promise<number | null> {
  await page.evaluate(() => { for (const el of document.querySelectorAll<HTMLElement>('.scrolly > .frame:first-child > *, .bar, .legal')) el.style.visibility = 'hidden'; });
  const png = (await page.screenshot()).toString('base64');
  return helper.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let last: number | null = null;
    for (let y = 0; y < canvas.height; y += 1) {
      let coral = 0;
      for (let x = 0; x < canvas.width; x += 1) { const i = (y * canvas.width + x) * 4, r = pixels[i] ?? 0, g = pixels[i + 1] ?? 0, b = pixels[i + 2] ?? 0; if (r > 200 && g < 160 && b > 90 && b < 190 && r - g > 70) coral += 1; }
      if (coral >= 4) last = y;
    }
    return last;
  }, png);
}

for (const [width, height] of [[390, 844], [320, 568]] as const) {
  for (const locale of ['en', 'de', 'tr'] as const) {
    test(`on the first screen at ${width} x ${height} the label and the hook do not lie over the mark (${locale})`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const helper = await browser.newPage();
      await page.goto(homePath(locale));
      await expect(page.locator('.scrolly > .frame:first-child .kicker')).toBeVisible();
      await page.waitForTimeout(1500); // the mark takes its place when the font has loaded and the label has its height
      const label = await page.locator('.scrolly > .frame:first-child .kicker').boundingBox();
      // Where the browser has no graphics at all (the GPU and its software fallback switched off) the page gives up the picture, and there is nothing to lie under the words.
      test.skip(!(await page.evaluate(() => document.documentElement.classList.contains('has-field'))), 'this browser draws no picture');
      const bottom = await markBottom(page, helper);
      if (width === 390) expect(bottom, 'a phone with room draws the mark').not.toBeNull();
      expect(bottom === null || bottom <= (label?.y ?? 0), `the mark ends at ${bottom}, the label starts at ${label?.y}`).toBe(true);
      await helper.close();
      await context.close();
    });
  }
}

for (const locale of ['en', 'de', 'tr'] as const) {
  test(`"Is this you?" on a 390 x 844 phone has both answers whole above the fold (${locale})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`${homePath(locale)}${RECOGNISE}`);
    const answers = page.locator('.recognise .row button');
    await expect(answers).toHaveCount(2);
    await page.waitForTimeout(1200); // the clues are printed one after the other
    for (const answer of await answers.all()) {
      const box = await answer.boundingBox();
      expect(box && box.y >= 0 && box.y + box.height <= 844, `"${await answer.textContent()}" is at ${box?.y}-${box && box.y + box.height} of 844`).toBe(true);
    }
    await context.close();
  });
}

test('small things a reviewer saw: air above the comparison lines, a chat box with one ring, a taste link that wraps, a friend\'s form without a gap, a guide without an empty stretch', async ({ browser, request }) => {
  const key = await lonelyCard(request);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`/#/me?k=${key}`);
  await expect(page.locator('[data-compare-way]')).toBeVisible();
  const gap = await page.evaluate(() => { const way = document.querySelector('[data-compare-way]')!, before = way.previousElementSibling!; return way.getBoundingClientRect().top - before.getBoundingClientRect().bottom; });
  expect(gap, 'the line sits clear of what is above it').toBeGreaterThanOrEqual(20);
  // The taste link when it can only be shown as text: one long word.
  await page.goto('/#/compare/taste');
  await expect(page.locator('[data-taste-status]')).toBeAttached();
  expect(await page.locator('[data-taste-status]').evaluate((el) => getComputedStyle(el).overflowWrap)).toBe('anywhere');
  // A friend's side: no empty line and no extra margin between the heading and the field.
  await page.goto(`/${tasteLink('', ['Radiohead', 'Björk']).slice(1)}`);
  const sheet = page.locator('[data-taste-form]');
  await expect(sheet).toBeVisible();
  const lift = await page.evaluate(() => { const form = document.querySelector('[data-taste-form]')!, heading = form.previousElementSibling!, error = form.querySelector('.error'); return { gap: form.getBoundingClientRect().top - heading.getBoundingClientRect().bottom, error: error ? getComputedStyle(error).display : 'none' }; });
  expect(lift.gap, 'heading and form').toBeLessThan(24);
  expect(lift.error, 'the empty error line takes no room').toBe('none');
  // A guide: the room under the share links is the install pill and a little air.
  await page.goto('/audio-twin-faq/');
  expect(await page.locator('article.legal-page').evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom))).toBeLessThanOrEqual(120);
  await context.close();
});

test('the chat box has one ring: the typed text has no halo of its own and the send arrow has room', async ({ browser, request }) => {
  const { keyA } = await connectedPair(request);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`/#/me?k=${keyA}`);
  await page.locator('[data-story="skip"]').click();
  await page.locator('main .btn').first().click();
  const input = page.locator('[data-chat-input]');
  await input.fill('A long line of text that goes on and on and on and on, so that the box has to grow and wrap onto a second line.');
  const look = await input.evaluate((el) => { const send = document.querySelector('[data-chat-send]')!.getBoundingClientRect(), box = el.getBoundingClientRect(); return { shadow: getComputedStyle(el).boxShadow, room: send.left - box.right }; });
  expect(look.shadow, 'no halo inside the ring').toBe('none');
  expect(look.room, 'the arrow is beside the text, not on it').toBeGreaterThanOrEqual(4);
  await context.close();
});

test('a guide ends calmly: the other guides as one list without loose dots, one start button, the invitation flush left; the comparison is a few screens on a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  for (const path of ['/de/audio-twin/', '/audio-twin-match/', '/de/audio-twin-finders-compared/', '/contact-audio-twin/']) {
    await page.goto(path);
    const more = page.locator('article nav.more');
    await expect(more, path).toHaveCount(1);
    // Text between the links (a "·") would end or start a wrapped line on its own.
    const loose = await more.evaluate((nav) => {
      const walker = document.createTreeWalker(nav, NodeFilter.SHOW_TEXT), found: string[] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) if (!node.parentElement?.closest('a') && node.textContent?.trim()) found.push(node.textContent);
      return found;
    });
    expect(loose, `${path}: nothing but links in the list`).toEqual([]);
    await expect(more.locator('a[href$="/audio-twin/"]'), `${path}: "How it works" is in the footer, not here too`).toHaveCount(0);
    const apart = await more.evaluate((nav) => nav.getBoundingClientRect().top - (nav.previousElementSibling?.getBoundingClientRect().bottom ?? 0));
    expect(apart, `${path}: the list is set apart from the last answer`).toBeGreaterThanOrEqual(32);
    // After the list: one start button, then the invitation, whose links stand under its left-aligned words.
    await expect(page.locator('article nav.more ~ .row a.btn[href$="#/add"]'), path).toHaveCount(1);
    await expect(page.locator('article nav.more ~ [data-share-end]'), path).toHaveCount(1);
    const [say, net] = await Promise.all([page.locator('[data-share-end] .invite-say').boundingBox(), page.locator('[data-share-end] a[data-net]').first().boundingBox()]);
    expect(Math.abs(net!.x - say!.x), `${path}: the share links start where the words do`).toBeLessThanOrEqual(1);
  }
  // The comparison: one start button in all (none halfway right above it), and short enough to read on a phone.
  await page.goto('/de/audio-twin-finders-compared/');
  await expect(page.locator('article a.btn[href$="#/add"]')).toHaveCount(1);
  // With every site open it was 13,254 px. Now the 24 sites take about one screen and the page is its prose: some 4,200 px.
  expect((await page.locator('.finders-list').boundingBox())!.height, 'a line per site').toBeLessThan(1.5 * 844);
  expect(await page.evaluate(() => document.documentElement.scrollHeight), 'a few screens, not 13,000 px').toBeLessThan(6 * 844);
  // The match guide: "Which clues to enter" opens the checklist, and the lede ends in a sentence.
  await page.goto('/audio-twin-match/');
  await expect(page.locator('article a', { hasText: MATCH.en.next })).toHaveAttribute('href', '/audio-twin-card-checklist/');
  await expect(page.locator('article > p.quiet').first()).toContainText(MESSAGES.en.newsroomSays);
  await context.close();
});

// ---------- People: the feed, a profile, the chat header ----------

/** A viewer and four listed people who share their artists, the long name among them; Wanda shares least and said hi to the viewer. */
async function peopleAround(request: APIRequestContext): Promise<{ key: string }> {
  serial += 1;
  const tag = `Feed${serial}x${Date.now() % 100_000}`;
  const shared = [`${tag} Arcade`, `${tag} Radio`, `${tag} Garden`];
  const card = (alias: string, artists: string[]) => ({
    alias, lang: 'en', consent: ONE_AT_A_TIME, visible: true,
    self: { country: 'PT', place: { label: 'Porto', lat: 41.15, lon: -8.61 }, age: 25 + Math.floor(Math.random() * 20), artists, genres: [`${tag} dream pop`] },
    claim: { country: 'JP', age: 70, link: { artists: [`${alias} ${tag} One`, `${alias} ${tag} Two`] } },
  });
  const viewer = await keep(await request.post('/api/entries/', { data: card('Viewer', [...shared, `${tag} Own`]) }));
  const people: [string, string[]][] = [['Leonhard Maximilian', shared], ['Mira', shared], ['Noah', shared.slice(0, 2)], ['Wanda', shared.slice(0, 1)]];
  const keys: string[] = [];
  for (const [alias, artists] of people) keys.push(await keep(await request.post('/api/entries/', { data: card(alias, artists) })));
  const wanda = { authorization: `Bearer ${keys[3]}` };
  const seen = (await (await request.post('/api/me/people', { data: {}, headers: wanda })).json()) as { people: { alias: string; pair: string }[] };
  const pair = seen.people.find((p) => p.alias === 'Viewer')?.pair;
  expect(pair, 'Wanda sees the viewer').toBeTruthy();
  expect((await request.post('/api/me/hello', { data: { pair }, headers: wanda })).status()).toBe(200);
  return { key: viewer };
}

/** What lies on top of what on the person screens, and what sticks out of its column. */
const feedProblems = (page: Page): Promise<string[]> => page.evaluate(() => {
  const out: string[] = [];
  const meets = (a: DOMRect | null | undefined, b: DOMRect | null | undefined): boolean => Boolean(a && b && a.width && b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
  for (const screen of document.querySelectorAll('[data-person]')) {
    const name = screen.querySelector('.name a, .name span')?.textContent ?? '?';
    const box = (selector: string): DOMRect | undefined => screen.querySelector(selector)?.getBoundingClientRect();
    const person = box('.person'), rail = box('.rail'), cell = box('.hero .cell');
    // The lines themselves: the block about them keeps the rail's strip free as padding.
    const lines = [...screen.querySelectorAll('.who > *')].map((el) => el.getBoundingClientRect());
    // The ring of light is the hero's ::before, centred on the hero's content box (below the strip of the rank).
    const hero = screen.querySelector('.hero'), ringSize = hero && screen.classList.contains('waved') ? parseFloat(getComputedStyle(hero, '::before').width) : 0;
    const outer = hero?.getBoundingClientRect(), strip = hero ? parseFloat(getComputedStyle(hero).paddingTop) : 0;
    const centre = outer && new DOMRect(outer.left, outer.top + strip, outer.width, outer.height - strip);
    const ring = centre && ringSize ? new DOMRect(centre.left + centre.width / 2 - ringSize / 2, centre.top + centre.height / 2 - ringSize / 2, ringSize, ringSize) : undefined;
    if (person && person.width > innerWidth + 1) out.push(`${name}: the column is ${Math.round(person.width)} wide`);
    if (person && rail && (rail.left < person.left - 1 || rail.right > person.right + 1)) out.push(`${name}: the rail (${Math.round(rail.left)}-${Math.round(rail.right)}) is outside the column (${Math.round(person.left)}-${Math.round(person.right)})`);
    if (meets(cell, rail)) out.push(`${name}: the picture is under the rail`);
    if (meets(ring, rail)) out.push(`${name}: the ring is under the rail`);
    if (lines.some((line) => meets(ring, line) || meets(cell, line))) out.push(`${name}: the picture runs into the lines below it`);
    if (lines.some((line) => meets(line, rail))) out.push(`${name}: the lines run under the rail`);
    if (meets(box('[data-waved]'), box('[data-rank]'))) out.push(`${name}: "said hi" on the rank`);
    if (meets(box('[data-rank]'), cell) || meets(box('[data-rank]'), ring)) out.push(`${name}: the rank lies on the picture`);
    if (screen.querySelector('[data-shared]') && screen.querySelector('[data-reason]')) out.push(`${name}: a reason line above the shared names repeats them`);
  }
  return out;
});

for (const [width, height] of [[390, 844], [320, 568]] as const) {
test(`saying hi back in People keeps the person where they were: "You both said hi" is on the screen, between the header and the tabs, and has the keyboard (${width} px) @phone`, async ({ browser, request }) => {
  const { key } = await peopleAround(request);
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`/#/me?k=${key}`);
  await page.click('.tabs [data-tab="people"]');
  const first = page.locator('[data-person]').first();
  await expect(first.locator('[data-waved]'), 'who said hi comes first').toHaveText(MESSAGES.en.pplHiThem);
  await expect(first.locator('.name')).toContainText('Wanda');
  // The list loads again after the hi; Wanda shares least and would go to the end of it.
  const reloaded = page.waitForResponse((r) => r.url().includes('/api/me/people') && r.request().method() === 'POST');
  await first.locator('[data-hi]').click();
  await reloaded;
  await page.waitForTimeout(500); // the new list is drawn
  const moment = page.locator('[data-moment="mutual"]');
  await expect(moment).toBeInViewport();
  await expect(moment.locator('[data-moment-chat]'), 'the keyboard is on "Write", which is on the screen').toBeFocused();
  await expect(page.locator('[data-person]').first().locator('.name'), 'the same person, in the same place').toContainText('Wanda');
  const room = await page.evaluate(() => ({
    header: Math.max(...[...document.querySelectorAll('#mine, .feed-lens')].map((el) => el.getBoundingClientRect().bottom)),
    tabs: document.querySelector('.tabs')?.getBoundingClientRect().top ?? innerHeight,
    pair: document.querySelector('[data-moment] .pair')?.getBoundingClientRect().top ?? 0,
    buttons: Math.max(...[...document.querySelectorAll('[data-moment] .fpill')].map((el) => el.getBoundingClientRect().bottom)),
  }));
  expect(room.pair, 'the two pictures start below the header\'s search and mark').toBeGreaterThanOrEqual(room.header);
  expect(room.buttons, 'the buttons end above the tab bar').toBeLessThanOrEqual(room.tabs);
  await context.close();
});
}

test('on the narrowest phone the People feed stays inside the screen and nothing lies on anything: picture, ring, rail, lines', async ({ browser, request }) => {
  const { key } = await peopleAround(request);
  for (const locale of ['en', 'de', 'tr'] as const) {
    const context = await browser.newContext({ viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`${locale === 'en' ? '' : `/${locale}`}/#/me?k=${key}`);
    await page.click('.tabs [data-tab="people"]');
    await expect(page.locator('[data-person]').first().locator('[data-waved]')).toBeVisible();
    await expect(page.locator('main h1.sr'), 'a heading for screen readers').toHaveText(MESSAGES[locale].tabPeople);
    await expect(page.locator('[data-feed]'), 'the feed keeps the keyboard').toBeFocused();
    expect(await feedProblems(page), locale).toEqual([]);
    expect(await pastRightEdge(page), locale).toEqual([]);
    await context.close();
  }
});

test('on a wide screen the rail stands at the edge of the person\'s column, a profile keeps the tabs, and its shared artists are chips, not bars', async ({ browser, request }) => {
  const { key } = await peopleAround(request);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`/#/me?k=${key}`);
  await page.click('.tabs [data-tab="people"]');
  await expect(page.locator('[data-person]').first().locator('[data-waved]')).toBeVisible();
  expect(await feedProblems(page)).toEqual([]);
  // In the top list a row says how much is shared, not the same artist as every other row.
  await expect(page.locator('[data-top-row]').first()).toContainText(MESSAGES.en.pplWhy.artists(3));
  await page.locator('a[href^="#/p/"]', { hasText: 'Mira' }).first().click();
  await expect(page.locator('[data-profile]')).toBeVisible();
  await expect(page.locator('.tabs [data-tab="people"]'), 'the tab bar stays, People is where one is').toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.tabs [data-tab="people"] .dot'), 'with the dot that says someone said hi, as on the other tabs').toBeVisible();
  await expect(page.locator('#mine .dot'), 'the own mark does not say it a second time').toHaveCount(0);
  const chips = await page.locator('[data-artists]').evaluate((list) => ({ list: list.getBoundingClientRect().width, shared: [...list.querySelectorAll('li.chip-shared')].map((li) => li.getBoundingClientRect().width) }));
  expect(chips.shared).toHaveLength(3);
  for (const width of chips.shared) expect(width, 'a shared artist is a chip').toBeLessThan(chips.list / 2);
  const match = await page.locator('[data-match]').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(match, 'the sentence on why you fit is a sentence, not a headline').toBeLessThanOrEqual(30.5);
  await expect(page.locator('[data-back]')).toHaveText(MESSAGES.en.profBack);
  await context.close();
});

test('the chat header names the twin\'s place in the reader\'s language', async ({ browser, request }) => {
  const { keyA } = await connectedPair(request);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`/tr/#/me?k=${keyA}`);
  await page.locator('[data-story="skip"]').click();
  await page.locator('main .btn').first().click();
  // The card was typed in English ("Barcelona, Spain"); a Turkish reader reads the country in Turkish, once.
  await expect(page.locator('.chat-head')).toContainText(MESSAGES.tr.chat.sub(`Barcelona, ${new Intl.DisplayNames(['tr'], { type: 'region' }).of('ES')}`));
  await context.close();
});

test('a twin card that names only its place still gets the country in the chat header, trimmed and in the reader\'s language', async ({ browser, request }) => {
  const { keyA } = await connectedPair(request);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  // As a card saved without a country, its place typed with stray spaces: only the answer is changed, not the card.
  await page.route(ME_LOOK, async (route) => {
    const response = await route.fetch();
    const json = (await response.json()) as { entry?: { claim: { country?: string | null; place?: { label: string } | null } } };
    if (json.entry?.claim.place) { json.entry.claim.country = null; json.entry.claim.place.label = '  Barcelona ,  Spain '; }
    await route.fulfill({ response, json });
  });
  await page.goto(`/tr/#/me?k=${keyA}`);
  await page.locator('[data-story="skip"]').click();
  await page.locator('main .btn').first().click();
  await expect(page.locator('.chat-head')).toContainText(MESSAGES.tr.chat.sub(`Barcelona, ${new Intl.DisplayNames(['tr'], { type: 'region' }).of('ES')}`));
  await context.close();
});

test('the people shown right after saving a card have a heading for screen readers, as the People tab does', async ({ browser, request }) => {
  const { key } = await peopleAround(request);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.addInitScript((k) => localStorage.setItem('wat.key', k), key);
  await page.goto('/#/saved');
  await page.locator('[data-people-yes]').click();
  await expect(page.locator('[data-feed]')).toBeVisible();
  await expect(page.locator('main h1')).toHaveText(MESSAGES.en.tabPeople);
  await expect(page.locator('main h1')).toHaveCount(1);
  await context.close();
});
