// What people see, measured: nothing is wider than the screen, no word is cut in the middle, every page speaks the
// visitor's language. Each test makes its own cards, so the tests do not disturb each other or the other specs.
import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { LOCALES, homePath } from '../src/domain/locales.ts';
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
async function connectedPair(request: APIRequestContext, answered = true, names: [string, string] = ['Ana', 'Bea']): Promise<{ keyA: string; keyB: string }> {
  serial += 1;
  const tag = `Lay${serial}x${Date.now() % 100_000}`;
  const ageA = 18 + Math.floor(Math.random() * 40), ageB = 18 + Math.floor(Math.random() * 40), joined = { y: 2006 + Math.floor(Math.random() * 20), m: 1 + Math.floor(Math.random() * 12) };
  const card = (alias: string, own: object, twin: object, artists: string[]) => ({
    alias, lang: 'en', consent: ONE_AT_A_TIME, visible: true,
    self: { artists: artists.slice(0, 2), ...own }, claim: { ...twin, link: { artists, shared: 5, genre: 'latin r&b' } },
  });
  const a = await request.post('/api/entries/', { data: card(names[0], { country: 'DE', place: { label: 'Berlin, Germany', lat: 52.52, lon: 13.4 }, age: ageA, sign: 'pisces', listen: 'evening', joined }, { country: 'ES', place: { label: 'Barcelona, Spain', lat: 41.39, lon: 2.17 }, age: ageB, sign: 'virgo', listen: 'latenight', joined }, [`${tag} One`, `${tag} Two`]) });
  const b = await request.post('/api/entries/', { data: card(names[1], { country: 'ES', place: { label: 'Barcelona, Spain', lat: 41.5, lon: 2.1 }, age: ageB, sign: 'virgo', listen: 'latenight', joined }, { country: 'DE', place: { label: 'Berlin, Germany', lat: 52.52, lon: 13.4 }, age: ageA, sign: 'pisces', listen: 'evening', joined }, [`${tag} One`]) });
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
  await page.goto('/');
  const link = page.locator('.bar-link').first();
  await expect(link).toBeVisible();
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
