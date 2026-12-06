// The three views of a signed-in person, as the audit of 6 December walked them: the Twin tab with a twin found, the card's
// settings and the link of a card that is gone. Every card made here is deleted again: the server is shared with the other specs.
import { expect, test } from '@playwright/test';
import type { APIRequestContext, Browser, Page } from '@playwright/test';
import { MESSAGES } from '../src/i18n/index.ts';
import { ANA, BEA } from '../test/helpers/cards.ts';

const de = MESSAGES.de, en = MESSAGES.en;
const made: string[] = [];
let serial = 0;

async function post(request: APIRequestContext, data: object): Promise<string> {
  const res = await request.post('/api/entries/', { data: { consent: { adult: true, store: true }, ...data } });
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

/** Ana and Bea with artists and ages of their own, so that no card of another test resembles them. */
async function twins(request: APIRequestContext): Promise<{ ana: string; bea: string; pair: string; tag: string; age: number }> {
  const tag = `Tab${serial}x${Date.now() % 1e6}`, [x, y] = [40 + serial, 60 + serial++];
  const named = <T,>(card: T): T => JSON.parse(JSON.stringify(card).replaceAll('Trueno', `${tag} Trueno`).replaceAll('Kacey Musgraves', `${tag} Kacey`).replaceAll('"age":29', `"age":${x}`).replaceAll('"age":33', `"age":${y}`)) as T;
  const ana = await post(request, { ...named(ANA), contact: '' }), bea = await post(request, { ...named(BEA), contact: '' });
  const me = await call(request, ana, '');
  return { ana, bea, pair: me.status.links[0].pair as string, tag, age: x };
}

test.afterAll(async ({ playwright }) => {
  const request = await playwright.request.newContext({ baseURL: `http://localhost:${Number(process.env.E2E_PORT) || 4391}` });
  for (const key of made.splice(0)) await request.delete('/api/me/', { headers: { authorization: `Bearer ${key}` } });
  await request.dispose();
});

const PHONES = [[390, 844], [320, 568]] as const;
const phone = (browser: Browser, width: number, height: number, locale = 'de-DE') => browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', locale });

/** How far the bottom of `selector` stands above the top of the tab bar, on the first screen (negative: under it). */
async function aboveBar(page: Page, selector: string): Promise<number> {
  await page.evaluate(() => Promise.race([Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)), new Promise((done) => setTimeout(done, 4000))]));
  return page.evaluate((s) => {
    const el = document.querySelector(s)?.getBoundingClientRect(), bar = document.querySelector('.tabs')?.getBoundingClientRect();
    return el && bar && scrollY === 0 ? bar.top - el.bottom : Number.NaN;
  }, selector);
}

async function openTwinTab(page: Page, key: string, prefix = '/de'): Promise<void> {
  await page.goto(`${prefix}/#/me?k=${key}`);
  await expect(page.locator('.story')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.story')).toHaveCount(0);
  await expect(page.locator('[data-yes]')).toBeVisible();
}

test('a twin found: "Yes, connect us" is on the first screen of a phone, also when the twin already said yes, and nothing of the lonely search is left', async ({ browser, request }) => {
  for (const twinSaidYes of [false, true]) {
    const { ana, bea, pair } = await twins(request);
    if (twinSaidYes) await call(request, bea, '/verdict', { pair, confirm: true, share: true });
    // German and English: the English heading takes a third line on the smallest phone.
    for (const [width, height, t] of [...PHONES.map(([w, h]) => [w, h, de] as const), [320, 568, en] as const]) {
      const context = await phone(browser, width, height, t === de ? 'de-DE' : 'en-US'), page = await context.newPage();
      await openTwinTab(page, ana, t === de ? '/de' : '');
      const where = `${width}x${height} ${t === de ? 'de' : 'en'}${twinSaidYes ? ', the twin said yes' : ''}`;
      await expect(page.locator('.link-card .quiet').first(), where).toHaveText(twinSaidYes ? t.cn.text : t.cn.first);
      expect(await aboveBar(page, '[data-yes]'), `${where}: the yes stands above the tab bar`).toBeGreaterThanOrEqual(0);
      expect(await aboveBar(page, '[data-no]'), `${where}: and the no beside or under it too`).toBeGreaterThanOrEqual(0);
      // What helps a person nobody found is gone once somebody is found.
      for (const gone of ['[data-pulse-glance]', '[data-elsewhere]', '[data-far]', '.panel.share', '[data-compare-way]', '[data-taste-way]', '[data-nets]']) await expect(page.locator(gone), `${where}: ${gone}`).toHaveCount(0);
      // The mail is about what the person waits for: the twin's answer, and nothing when the answer is theirs to give.
      if (twinSaidYes) await expect(page.locator('[data-notify]'), where).toHaveCount(0);
      else await expect(page.locator('[data-notify] h2'), where).toHaveText(t.notifyAnswerTitle);
      await expect(page.locator('[data-notify] [data-weekly]'), `${where}: the weekly note belongs to a search that is open`).toHaveCount(0);
      // "No for good?" fits one line on the smallest phone.
      await page.locator('[data-no]').click();
      await expect(page.locator('[data-no]')).toHaveText(t.noSure);
      const [no, yes] = await Promise.all([page.locator('[data-no]').boundingBox(), page.locator('[data-yes]').boundingBox()]);
      expect(no?.height, `${where}: one line, as tall as the yes`).toBeLessThanOrEqual((yes?.height ?? 0) + 4); // its border; a second line would add 20 px
      await context.close();
    }
  }
});

test('a twin found comes before a possible twin: its yes and no are not pushed down by a card that only might be the person', async ({ browser, request }) => {
  const { ana, tag, age } = await twins(request);
  // A card that describes Ana one way: its owner is nothing like the card Ana entered, so it is only a possible twin.
  await post(request, { lang: 'de', self: { country: 'FR', age: 61 }, claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age, sign: 'pisces', link: { artists: [`${tag} Trueno`, `${tag} Kacey`] } } });
  const context = await phone(browser, 390, 844), page = await context.newPage();
  await openTwinTab(page, ana);
  await expect(page.locator('[data-cand-yes]').first()).toBeVisible();
  const [yes, cand] = await Promise.all([page.locator('[data-yes]').boundingBox(), page.locator('[data-cand-yes]').first().boundingBox()]);
  expect(yes!.y, 'the found twin first').toBeLessThan(cand!.y);
  expect(await aboveBar(page, '[data-yes]')).toBeGreaterThanOrEqual(0);
  await context.close();
});

test('a possible twin that one tap claims: "That\'s me" is on the first screen of the smallest phone', async ({ browser, request }) => {
  const tag = `Cand${Date.now().toString(36)}`, one = `${tag} Paper Orbit`, two = `${tag} Neon Heron`;
  await post(request, { lang: 'de', self: { country: 'FR', age: 46 }, claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 27, sign: 'gemini', link: { artists: [one, two] } } });
  const una = await post(request, { lang: 'de', self: { country: 'DE', age: 27, sign: 'gemini' }, claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 52, link: { artists: [two, one] } } });
  for (const [width, height] of PHONES) {
    const context = await phone(browser, width, height), page = await context.newPage();
    await page.goto(`/de/#/me?k=${una}`);
    await expect(page.locator('[data-cand-yes]')).toBeVisible();
    expect(await aboveBar(page, '[data-cand-yes]'), `${width}x${height}`).toBeGreaterThanOrEqual(0);
    await context.close();
  }
});

test('the desktop card of a twin found reads in one line of alignment, like the card of a twin connected', async ({ browser, request }) => {
  const { ana } = await twins(request);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', locale: 'de-DE' }), page = await context.newPage();
  await openTwinTab(page, ana);
  const aligns = await page.locator('.link-card > :is(p, .row, .twin-pair)').evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().height > 0 && (el.textContent ?? '').trim()).map((el) => getComputedStyle(el).textAlign));
  expect(new Set(aligns.map((a) => (a === 'start' ? 'left' : a))), 'one alignment, not a centred intro over left-aligned buttons').toEqual(new Set(['left']));
  await context.close();
});

test('the card tab manages the card: no second mail form, no weekly tick, no compare button, and the profile fields only for a card that is shown', async ({ page, request }) => {
  const tag = `Adm${Date.now().toString(36)}`;
  const key = await post(request, { lang: 'en', alias: 'Ida', self: { country: 'PT', age: 37 }, claim: { country: 'JP', age: 71, link: { artists: [`${tag} One`, `${tag} Two`] } } });
  // An address that waits for its confirmation: the Twin tab has its form, the card tab only says where it is.
  expect((await request.put('/api/me/email/', { headers: { authorization: `Bearer ${key}` }, data: { email: `${tag.toLowerCase()}@e2e.example` } })).status()).toBe(200);
  await page.goto(`/#/me?k=${key}`);
  await expect(page.locator('.me .notify')).toContainText(en.mailWait(`${tag.toLowerCase()}@e2e.example`));
  await expect(page.locator('.me [data-mail-again]')).toBeVisible();
  await expect(page.locator('.me input[data-weekly]'), 'the weekly note is switched next to the address').toHaveCount(1);
  await page.evaluate(() => { location.hash = '#/card'; });
  const card = page.locator('.card-admin');
  await expect(card).toBeVisible();
  await expect(card.locator('.notify, [data-notify], [data-weekly], [data-mail-again]')).toHaveCount(0);
  await expect(card.locator('a[href="#/compare"]'), 'the comparison is offered on the Twin tab').toHaveCount(0);
  await expect(card.locator('[data-bio-input], [data-photo]'), 'not shown to people: nothing to fill in for them').toHaveCount(0);
  await expect(card.locator('.mail-line'), 'where the address stands, in one line').toHaveText(en.mailWait(`${tag.toLowerCase()}@e2e.example`));
  // Shown to people: the profile is introduced as what they see, and it can be filled in.
  await card.locator('[data-visible]').check();
  await expect(card.getByRole('heading', { name: en.profYour })).toBeVisible();
  await expect(card).toContainText(en.profYourHint);
  await expect(card.locator('[data-bio-input]')).toBeVisible();
  // Signing out: while it asks, the delete button steps aside and the warning stands right under "Sign out now".
  await card.locator('[data-logout]').click();
  await expect(card.locator('[data-delete]')).toHaveCount(0);
  const [button, warning] = await Promise.all([card.locator('[data-logout]').boundingBox(), card.locator('[data-logout-warning]').boundingBox()]);
  expect((warning?.y ?? 0) - ((button?.y ?? 0) + (button?.height ?? 0)), 'the warning follows the button').toBeLessThan(40);
});

test('without an address the card tab says where to leave one', async ({ page, request }) => {
  const key = await post(request, { lang: 'de', self: { country: 'PT', age: 39 }, claim: { country: 'JP', age: 73, link: { artists: [`Off${Date.now()} One`, 'Off Two'] } } });
  await page.goto(`/de/#/me?k=${key}`);
  await expect(page.locator('.me [data-notify]')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/card'; });
  await expect(page.locator('.card-admin .mail-line')).toHaveText(de.mailOff);
});

test('the private link stays on the card tab, and the Twin tab points there in one line', async ({ page, request }) => {
  const key = await post(request, { lang: 'en', self: { country: 'PT', age: 38 }, claim: { country: 'JP', age: 72, link: { artists: [`Lnk${Date.now()} One`, 'Lnk Two'] } } });
  await page.goto(`/#/me?k=${key}`);
  await expect(page.locator('.me h1')).toHaveText(en.openTitle);
  await expect(page.locator('.me [data-keylink]')).toHaveCount(0);
  await page.locator('.me [data-key-where] a').click();
  await expect(page.locator('.card-admin [data-other-device]')).toBeVisible();
});

test('a link to a card that is gone says so and offers one way on, without a field to paste into', async ({ page }) => {
  await page.goto(`/de/#/me?k=${'Q'.repeat(43)}`);
  await expect(page.locator('main h1')).toHaveText(de.keyGone);
  await expect(page.locator('#key-in, [data-keyform], .error')).toHaveCount(0);
  const go = page.locator('main a.btn');
  await expect(go).toHaveCount(1);
  await expect(go).toHaveText(de.scanBtn);
  await expect(go).toHaveAttribute('href', '#/add');
  await expect(page.locator('main a[href="#/add"]'), 'one way to a new card').toHaveCount(1);
  await expect(page.locator('main').getByRole('link', { name: de.back, exact: true })).toBeVisible();
});

test('the key form: an empty field asks for the link, the field comes right after the first line', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/#/key');
  await page.click('[data-keyform] button[type=submit]');
  await expect(page.locator('[data-keyform] .error')).toHaveText(en.keyEmpty);
  await page.fill('#key-in', 'nonsense');
  await page.click('[data-keyform] button[type=submit]');
  await expect(page.locator('[data-keyform] .error')).toHaveText(en.keyBad);
  expect(await page.locator('[data-key-mail]').evaluate((el) => Boolean(el.compareDocumentPosition(document.querySelector('[data-keyform]')!) & Node.DOCUMENT_POSITION_PRECEDING)), 'the mail note comes after the form').toBe(true);
  await expect(page.locator('#key-in')).toBeInViewport();
});

test('on the smallest phone the switch that shows a person to others stands above the tab bar', async ({ browser, request }) => {
  const key = await post(request, { lang: 'de', self: { country: 'PT', age: 44 }, claim: { country: 'NO', age: 39, link: { artists: [`Gate${Date.now().toString(36)} One`, 'Two'] } } });
  const context = await phone(browser, 320, 568), page = await context.newPage();
  await page.goto(`/de/#/me?k=${key}`);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { location.hash = '#/people'; });
  const button = page.locator('[data-show-me]').first();
  await expect(button).toBeVisible();
  await page.evaluate(() => Promise.race([Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)), new Promise((done) => setTimeout(done, 4000))]));
  const [box, bar] = await Promise.all([button.boundingBox(), page.locator('.tabs').boundingBox()]);
  expect(box!.y + box!.height, 'the switch ends above the tab bar').toBeLessThanOrEqual(bar!.y);
  await context.close();
});
