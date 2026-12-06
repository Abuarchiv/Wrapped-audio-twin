import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { MESSAGES } from '../src/i18n/index.ts';
import { ANA, BEA } from '../test/helpers/cards.ts';

// The holes a person falls into on the way: Back after saving, a "both confirmed" that is not true, the cursor that is lost,
// a city that is checked without a word. Every card these tests make is the test's own (a tag in its artists).

const en = MESSAGES.en;
const consent = { adult: true, store: true };
const DAY = 86_400_000;
const tagged = (): string => `J${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  return problems;
}

async function create(request: APIRequestContext, data: object): Promise<string> {
  const res = await request.post('/api/entries/', { data: { lang: 'en', consent, ...data } });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { token: string }).token;
}
/** A card that needs nothing but its twin, as the typed screen makes one: no name, no artists of its own. */
const bareCard = (request: APIRequestContext, tag: string): Promise<string> =>
  create(request, { self: {}, claim: { country: 'JP', place: { label: 'Tokyo', lat: 35.68, lon: 139.69 }, link: { artists: [`${tag} One`, `${tag} Two`] } } });

/** Opens the typed screen from the home page and fills it. A city is taken from the list the field suggests, as a person does. */
async function typeCard(page: Page, tag: string, city: string | null = 'Oslo', fromHome = true): Promise<void> {
  // A browser that already has a card is taken from the home page to its search: a second card starts from the address.
  if (fromHome) { await page.goto('/'); await page.locator('.drop a[href="#/add?type"]').first().click(); } else { await page.goto('/#/add?type'); await page.reload(); }
  if (city) {
    await page.fill('#f-claim-place', city);
    const option = page.locator(`#cities option[value^="${city}" i]`).first();
    await option.waitFor({ state: 'attached' });
    await page.fill('#f-claim-place', (await option.getAttribute('value')) ?? city);
    await page.locator('#f-claim-place').blur();
  }
  await page.fill('#f-claim-a1', `${tag} Paper Orbit`);
  await page.fill('#f-claim-a2', `${tag} Neon Heron`);
}

test('Back from the saved screen does not open the empty form of a card that exists, and a second card stays one tap away', async ({ page }) => {
  const problems = watch(page);
  await typeCard(page, tagged());
  await page.click('[data-typed-save]');
  await expect(page).toHaveURL(/#\/saved/);
  await expect(page.locator('[data-twin-none], .story')).toBeVisible();
  await page.goBack();
  await expect(page, 'Back leaves the card behind').not.toHaveURL(/#\/add/);
  // It lands on the home address, which sends someone who has a card to it.
  await expect(page).toHaveURL(/#\/me/);
  await expect(page.locator('[data-typed]')).toHaveCount(0);
  // Someone who wants a second card still gets the form, by the way they got it the first time.
  await page.evaluate(() => { location.hash = '#/add?type'; });
  await expect(page.locator('[data-typed-save]')).toBeVisible();
  expect(problems).toEqual([]);
});

test('the private comparison takes the saved card after a look at the empty form, which only guessed the country', async ({ page, request }) => {
  const token = await bareCard(request, tagged());
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), token);
  // What opening the form leaves in the tab: the country the connection came from, marked as a guess.
  await page.addInitScript(() => sessionStorage.setItem('wat.draft', JSON.stringify({ self: { country: 'GB' }, guessed: { claim: false, self: true } })));
  await page.goto('/#/compare');
  await expect(page.locator('main')).toContainText(en.cmpFromSaved);
  await expect(page.locator('main')).not.toContainText(en.cmpFromDraft);
});

let pairs = 0;
test('"You have both confirmed" is said only when the twin has said yes; before that the page says what is true', async ({ page, request }) => {
  // Own artists and own ages: a card that fits two others is no twin, so nothing may look like the cards other runs left.
  const tag = `${tagged()}`, [x, y] = [20 + pairs, 36 + pairs++];
  const named = <T,>(card: T): T => JSON.parse(JSON.stringify(card).replaceAll('Trueno', `${tag} Trueno`).replaceAll('Kacey Musgraves', `${tag} Kacey`).replaceAll('"age":29', `"age":${x}`).replaceAll('"age":33', `"age":${y}`)) as T;
  const post = async (data: object): Promise<string> => {
    const res = await request.post('/api/entries/', { data });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { token: string }).token;
  };
  const ana = await post({ ...named(ANA), contact: '' }), bea = await post({ ...named(BEA), contact: '' });
  const looked = await request.get('/api/me/', { headers: { authorization: `Bearer ${ana}` } });
  const pair = ((await looked.json()) as { status: { links: { pair: string }[] } }).status.links[0]?.pair;
  expect(pair, 'the two cards describe each other').toBeTruthy();
  // Ana says yes but is not open to be contacted yet: Bea has said nothing.
  expect((await request.post('/api/me/verdict/', { headers: { authorization: `Bearer ${ana}` }, data: { pair, confirm: true, share: false } })).status()).toBe(200);
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), ana);
  await page.goto('/#/me');
  await page.keyboard.press('Escape'); // the story of the new match
  const card1 = page.locator('.link-card', { hasText: en.shareNow });
  await expect(card1).toBeVisible();
  // The chat needs Bea's yes and Ana's own opening: both are named, and neither "both confirmed" nor "as soon as your twin says yes".
  await expect(card1).toContainText(en.waitYesFirst);
  await expect(card1).not.toContainText(en.waitShare);
  await expect(card1).not.toContainText(en.cn.sent);
  // Once Bea has said yes too, it is true.
  expect((await request.post('/api/me/verdict/', { headers: { authorization: `Bearer ${bea}` }, data: { pair, confirm: true, share: false } })).status()).toBe(200);
  await page.reload();
  await expect(page.locator('.link-card', { hasText: en.shareNow })).toContainText(en.waitShare);
  for (const key of [ana, bea]) await request.delete('/api/me/', { headers: { authorization: `Bearer ${key}` } });
});

/** Xavi's card describes Una closely enough to offer it, too loosely to count as a match: Una is offered "Could this be your twin?". */
async function offered(request: APIRequestContext, tag: string): Promise<{ una: string; one: string; two: string }> {
  const one = `${tag} Paper Orbit`, two = `${tag} Neon Heron`;
  await create(request, { self: { country: 'FR', age: 44 }, claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', link: { artists: [one, two] } } });
  const una = await create(request, { self: { country: 'DE', age: 29, sign: 'pisces' }, claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 50, link: { artists: [two, one] } } });
  return { una, one, two };
}

test('a possible twin asks its question before the evidence, and once the tries are used up says how long to wait and stops asking', async ({ browser, request }) => {
  const { una } = await offered(request, tagged());
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), page = await context.newPage();
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), una);
  await page.goto('/#/saved');
  const card = page.locator('[data-twin-none] .link-card').first();
  await expect(card.locator('[data-cand-yes]')).toBeVisible();
  const [yes, facts] = [await card.locator('[data-cand-yes]').boundingBox(), await card.locator('.facts').boundingBox()];
  expect(yes?.y, 'the button is above the facts').toBeLessThan(facts?.y ?? 0);
  expect((yes?.y ?? 9999) + (yes?.height ?? 0), 'and on the first screen').toBeLessThan(844);
  await page.route('**/api/me/candidate/', (route) => route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'Too many tries. Try again later.', code: 'rate_limited' }) }));
  await card.locator('[data-cand-yes]').click();
  await expect(card.locator('.status-live')).toHaveText(en.candLimit);
  expect(en.candLimit, 'names a time').toMatch(/hour/);
  await expect(card.locator('[data-cand-yes]'), 'another tap would be refused too').toBeDisabled();
  await expect(card.locator('[data-cand-no]'), 'saying it is not me is no try').toBeEnabled();
  await context.close();
});

test('a refused "That\'s not me" does not shut "That\'s me" for the rest of the visit', async ({ browser, request }) => {
  const { una } = await offered(request, tagged());
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), page = await context.newPage();
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), una);
  await page.goto('/#/saved');
  const card = page.locator('[data-twin-none] .link-card').first();
  await expect(card.locator('[data-cand-yes]')).toBeVisible();
  await page.route('**/api/me/candidate/', (route) => route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'Too many requests.', code: 'rate_limited' }) }));
  await card.locator('[data-cand-no]').click();
  await expect(card.locator('[data-cand-no]')).toHaveText(en.noSure);
  await card.locator('[data-cand-no]').click();
  await expect(card.locator('.status-live')).toHaveText(en.candLimit);
  await expect(card.locator('[data-cand-yes]'), 'the refusal was about another request').toBeEnabled();
  await context.close();
});

test('right after saving, the private link is on the first screen of a phone, and its copy button works', async ({ browser, request }) => {
  const token = await bareCard(request, tagged());
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await context.newPage();
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), token);
  await page.goto('/#/saved');
  const button = page.locator('[data-twin-none] [data-keylink] [data-copy-link]');
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  expect((box?.y ?? 9999) + (box?.height ?? 0), 'the copy button is on the first screen').toBeLessThan(844);
  await button.click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/#/me?k=${token}`);
  await context.close();
});

test('a card with no name and no own artists shows a person in the header, not a question mark', async ({ page, request }) => {
  const token = await bareCard(request, tagged());
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), token);
  await page.goto('/#/me');
  await expect(page.locator('#mine svg.own-person')).toBeVisible();
  // The picture keeps its size: unsized, it once stretched the header over the whole first screen.
  const sizes = await page.evaluate(() => ({ bar: document.querySelector('.bar')?.getBoundingClientRect().height ?? 0, mark: document.querySelector('#mine svg')?.getBoundingClientRect().height ?? 0 }));
  expect(sizes.mark).toBeLessThanOrEqual(24);
  expect(sizes.bar).toBeLessThan(100);
  await expect(page.locator('#mine')).not.toContainText('?');
});

test('the second artist field has a name a screen reader can use', async ({ page }) => {
  await page.goto('/#/add?type');
  await expect(page.getByLabel(/hop from.*first artist/)).toBeVisible();
  await expect(page.getByLabel(/^to.*second artist/)).toBeVisible();
});

test('a card that is being saved says so on the button, and the pulse says it is loading', async ({ page }) => {
  await page.route('**/api/entries/', async (route) => { await new Promise((resolve) => setTimeout(resolve, 2500)); await route.continue(); });
  await typeCard(page, tagged());
  await page.click('[data-typed-save]');
  await expect(page.locator('[data-typed-save]')).toHaveText(en.saving);
  await expect(page.locator('[data-typed-save]')).toBeDisabled();
  await expect(page).toHaveURL(/#\/saved/);
  const other = await page.context().newPage();
  // The answer is held until the loading line has been looked at: a timer would race the page's own start on a slow machine.
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await other.route('**/api/pulse/', async (route) => { await held; await route.continue().catch(() => undefined); });
  await other.goto('/#/pulse');
  await expect(other.locator('main [aria-busy="true"]')).toHaveText(en.loading);
  release();
  await other.close();
});

test('the cursor is never dropped on the page: after saving, after "Add it" and after "Not now"', async ({ page }) => {
  await typeCard(page, tagged());
  await page.click('[data-typed-save]');
  // The count before the answer runs by itself and ends; the screen that follows takes the cursor.
  const title = page.locator('[data-twin-none] h1');
  await expect(title).toBeFocused();
  const status = page.locator('[data-surer] [role="status"]');
  await expect(status, 'the live region is there before anything is said in it').toHaveCount(1);
  await expect(status).toHaveText('');
  // A card that only names the twin is asked for the twin's age first (#140's order, kept by #159): that is the piece answered here.
  await page.fill('#f-claim-age', '31');
  await page.click('[data-surer] button[type="submit"]');
  await expect(page.locator('[data-surer="twinSign"]')).toBeVisible();
  await expect(page.locator('#surer-q'), 'the next question has the cursor').toBeFocused();
  await expect(status, 'the same element now says what happened').toHaveText(en.sr.done);
  await page.click('[data-surer-skip]');
  await expect(page.locator('[data-surer]')).toHaveCount(0);
  await expect(title, 'a block that goes away hands the cursor back to the page').toBeFocused();
});

test('the city of the typed screen is checked out loud, and a city that was not placed is not saved without a word', async ({ page }) => {
  const problems = watch(page);
  const tag = tagged();
  await typeCard(page, tag, null);
  // "Barcelona" is in Spain and in Venezuela: the biggest is offered after the field is left, and said.
  await page.fill('#f-claim-place', 'Barcelona');
  await page.locator('#f-claim-place').blur();
  await expect(page.locator('[data-place-mean]')).toBeVisible();
  const said = await page.locator('[data-place-mean]').textContent();
  await expect(page.locator('[data-place-note]'), 'the same words reach a screen reader').toHaveText(said ?? '');
  await expect(page.locator('[data-place-note]')).toHaveAttribute('role', 'status');
  // Saving without the tap holds the save once, says why, and puts the cursor on the tap.
  await page.fill('#f-claim-place', 'Barcelona');
  await page.fill('#f-claim-a1', `${tag} Paper Orbit`);
  await page.click('[data-typed-save]');
  await expect(page.locator('.typed [role="alert"]'), 'the hold says that it is one, and what the button does next').toHaveText(en.placeHeld);
  await expect(page.locator('[data-place-mean]')).toBeFocused();
  await expect(page).not.toHaveURL(/#\/saved/);
  await page.click('[data-place-mean]');
  await page.click('[data-typed-save]');
  await expect(page).toHaveURL(/#\/saved/);

  // A name nobody knows: said once, then saved as typed (the artists still count).
  await typeCard(page, `${tag}x`, null, false);
  await page.fill('#f-claim-place', 'Zzzville');
  await page.click('[data-typed-save]');
  await expect(page.locator('.typed [role="alert"]')).toHaveText(en.placeHeld);
  await expect(page.locator('#f-claim-place-h'), 'the reason stays under the field').toHaveText(en.placeUnknownTyped);
  await expect(page.locator('#f-claim-place')).toBeFocused();
  await page.click('[data-typed-save]');
  await expect(page).toHaveURL(/#\/saved/);
  expect(problems).toEqual([]);
});

/** A draft that comes back with its city typed in full and the file of that city not yet loaded: the typed screen after a reload. */
async function reloadedDraft(page: Page, tag: string, place: string): Promise<void> {
  await page.goto('/#/add?type');
  await page.fill('#f-claim-place', place);
  await page.fill('#f-claim-a1', `${tag} Paper Orbit`);
  await page.fill('#f-claim-a2', `${tag} Neon Heron`);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('wat.draft'))).toContain(tag);
}

test('the save is taken once while the city is still being checked: a second tap on a slow connection makes no second card', async ({ page }) => {
  const problems = watch(page);
  const tag = tagged();
  await reloadedDraft(page, tag, 'Oslo, Norway');
  // The file of the city is held back until the taps are done, so that the check is still waiting for it.
  let release = (): void => undefined;
  const held = new Promise<void>((done) => { release = done; });
  await page.route('**/cities/**', async (route) => { await held; await route.continue().catch(() => undefined); });
  let posts = 0;
  page.on('request', (request) => { if (request.method() === 'POST' && request.url().includes('/api/entries')) posts++; });
  await page.reload();
  const save = page.locator('[data-typed-save]');
  await expect(page.locator('#f-claim-a2')).toHaveValue(`${tag} Neon Heron`);
  await save.click();
  await expect(save, 'busy from the first tap, not from the request').toBeDisabled();
  await expect(save).toHaveText(en.saving);
  await page.locator('#f-claim-a2').press('Enter'); // the other way to send the same form
  await save.click({ force: true, timeout: 2000 }).catch(() => undefined);
  release();
  await expect(page).toHaveURL(/#\/saved/);
  expect(posts, 'one card').toBe(1);
  expect(problems).toEqual([]);
});

test('a city file that does not come is no proof that the place is unknown: the save goes through at the first tap', async ({ page }) => {
  const problems = watch(page);
  const tag = tagged();
  // Lahr is not one of the cities the page ships: it is only known once its file is in.
  await reloadedDraft(page, tag, 'Lahr, Germany');
  await page.route('**/cities/**', (route) => route.abort());
  await page.reload();
  await expect(page.locator('#f-claim-a2')).toHaveValue(`${tag} Neon Heron`);
  await page.click('[data-typed-save]');
  await expect(page).toHaveURL(/#\/saved/);
  expect(problems.filter((p) => !/cities|Failed to load resource|ERR_FAILED/.test(p))).toEqual([]);
});

test('what is new since the last visit is a change of a live region, so it is read out', async ({ page, request }) => {
  const tag = tagged();
  const token = await create(request, { self: {}, claim: { country: 'JP', age: 40, link: { artists: [`${tag} One`, `${tag} Two`] } } });
  await page.addInitScript(([k, at]) => { if (!localStorage.getItem('wat.visit')) localStorage.setItem('wat.visit', JSON.stringify({ [String(k).slice(0, 8)]: { since: null, at } })); }, [token, Date.now() - 3 * DAY] as const);
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), token);
  // Someone who arrived after the last visit.
  await create(request, { self: { country: 'PT', age: 31 }, claim: { country: 'JP', age: 70, link: { artists: [`${tag} Three`, `${tag} Four`] } } });
  await page.goto('/#/me');
  const lede = page.locator('.me-head [data-lede]');
  await expect(lede).toHaveAttribute('role', 'status');
  await expect(lede).toHaveText(/new since your last visit/i);
});
