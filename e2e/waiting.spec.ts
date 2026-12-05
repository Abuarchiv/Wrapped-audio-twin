import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { MESSAGES } from '../src/i18n/index.ts';

const en = MESSAGES.en;
const DAY = 86_400_000;
const consent = { adult: true, store: true };

async function create(request: APIRequestContext, data: object): Promise<string> {
  const res = await request.post('/api/entries/', { data: { lang: 'en', consent, ...data } });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { token: string }).token;
}
/** A card whose twin lives in `claimCountry`, saved the short way: nothing about the person themselves. */
const fastCard = (request: APIRequestContext, tag: string, claimCountry: string) =>
  create(request, { self: {}, claim: { country: claimCountry, age: 40, link: { artists: [`${tag} One`, `${tag} Two`] } } });
/** A card from `country`, with its own music and details, listed for people like it. */
const crowdCard = (request: APIRequestContext, alias: string, country: string, artists: string[]) =>
  create(request, { alias, visible: true, self: { country, age: 30, sign: 'leo', listen: 'morning', joined: { y: 2020, m: 1 }, artists }, claim: { country: 'JP', age: 70, link: { artists: [`${alias} A`, `${alias} B`] } } });

/** This device last looked three days ago. */
async function lookedBefore(page: Page, key: string): Promise<void> {
  await page.addInitScript(([k, at]) => localStorage.setItem('wat.visit', JSON.stringify({ [String(k).slice(0, 8)]: { since: null, at } })), [key, Date.now() - 3 * DAY] as const);
}
const top = async (page: Page, selector: string): Promise<number> => (await page.locator(selector).first().boundingBox())?.y ?? Number.NaN;

test('waiting is worth coming back to: what is new, the honest odds, the next missing detail, and the way into the private comparison', async ({ page, request }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  // The twin lives in Finland. Three cards from Finland and one from Chile came after the last visit.
  const mine = await fastCard(request, 'Waiting', 'FI');
  await lookedBefore(page, mine);
  for (const [i, country] of ['FI', 'FI', 'FI', 'CL'].entries()) await crowdCard(request, `Wait${i}`, country, [`Wait Crowd ${i}`]);

  await page.goto(`/#/me?k=${mine}`);
  await expect(page.locator('.me h1')).toHaveText(en.openTitle);
  // What is new, from totals only; the country is named because three cards name it.
  const news = page.locator('.me-head .lede');
  await expect(news).toContainText(en.newSince(4));
  await expect(news).toContainText(en.newSinceIn(3, 'Finland'));

  // The honest odds, and the way into the private comparison.
  const glance = page.locator('[data-pulse-glance]');
  await expect(glance.locator('[data-odds]')).toHaveText(en.standOdds);
  await expect(glance.locator('.k', { hasText: en.state.rowPairs })).toBeVisible();
  await expect(glance.locator('[data-compare-way] a')).toHaveAttribute('href', '#/compare');
  await glance.locator('[data-compare-way] a').click();
  await expect(page.locator('main')).toHaveAttribute('data-view', 'compare');
  await page.goBack();

  // The card says nothing about the person: it asks for one detail, right here, in the order matching needs them.
  const ask = page.locator('[data-next-detail]');
  await expect(ask).toHaveAttribute('data-next-detail', 'country');
  await expect(ask).toContainText(en.nextWhy.country);
  expect(await top(page, '[data-next-detail]'), 'the ask comes before the card to post').toBeLessThan(await top(page, '.panel.share'));
  await ask.locator('select').selectOption('FI');
  await ask.locator('[data-next-save]').click();
  await expect(ask).toHaveAttribute('data-next-detail', 'age');
  await ask.locator('input').fill('17');
  await ask.locator('[data-next-save]').click();
  await expect(ask.locator('.error')).toHaveText(en.errAge);
  await ask.locator('input').fill('34');
  await ask.locator('[data-next-save]').click();
  await expect(ask).toHaveAttribute('data-next-detail', 'sign');
  // What was saved is on the card, the rest of it untouched.
  const saved = (await (await request.get('/api/me/', { headers: { authorization: `Bearer ${mine}` } })).json()) as { entry: { self: { country: string; age: number }; claim: { country: string; link: { artists: string[] } } } };
  expect([saved.entry.self.country, saved.entry.self.age, saved.entry.claim.country, saved.entry.claim.link.artists]).toEqual(['FI', 34, 'FI', ['Waiting One', 'Waiting Two']]);

  // The same page a minute later is the same visit: the news does not vanish with a reload.
  await page.reload();
  await expect(news).toContainText(en.newSince(4));
  expect(problems).toEqual([]);
});

test('what waits for an answer comes first: a hello before the card to post, and a person who said hi before the ranking', async ({ page, request }) => {
  const mine = await crowdCard(request, 'Hello Mine', 'DE', ['Hello Lantern', 'Hello Harbour']);
  const friend = await crowdCard(request, 'Hello Friend', 'DE', ['Hello Lantern', 'Hello Harbour']);
  await crowdCard(request, 'Hello Other', 'DE', ['Hello Lantern']);
  await crowdCard(request, 'Hello Third', 'DE', ['Hello Lantern']);
  const api = (key: string) => ({ authorization: `Bearer ${key}` });
  const list = (await (await request.post('/api/me/people/', { headers: api(friend), data: {} })).json()) as { people: { pair: string; alias: string }[] };
  const pair = list.people.find((p) => p.alias === 'Hello Mine')?.pair;
  expect(pair).toBeTruthy();
  expect((await request.post('/api/me/hello/', { headers: api(friend), data: { pair } })).status()).toBe(200);

  await page.goto(`/#/me?k=${mine}`);
  await expect(page.locator('.me h1')).toHaveText(en.openTitle);
  const hello = page.locator('[data-hello-waits]');
  await expect(hello).toContainText(en.pplHiCount(1));
  expect(await top(page, '[data-hello-waits]')).toBeLessThan(await top(page, '.panel.share'));
  await hello.locator('a').click();
  const first = page.locator('[data-feed] .screen').first();
  await expect(first, 'the one who said hi, not the ranking').toHaveAttribute('data-person', /.+/);
  await expect(first.locator('[data-waved]')).toHaveText(en.pplHiThem);
});

test.describe('a twin waits for the answer', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('the decision is on the first screen of a phone, the facts follow it, and nothing about posting the card is left', async ({ page, request }) => {
    const ana = await create(request, { alias: 'Wait Ana', self: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, artists: ['Waitrue Trueno', 'Waitrue Kacey'], genres: ['latin r&b'] }, claim: { country: 'ES', place: { label: 'Barcelona', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, link: { artists: ['Waitrue Trueno', 'Waitrue Kacey'], shared: 5, genre: 'Latin R&B' } } });
    await create(request, { alias: 'Wait Bea', self: { country: 'ES', place: { label: 'Barcelona', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, artists: ['Waitrue Trueno', 'Waitrue Kacey'] }, claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, link: { artists: ['Waitrue Trueno', 'Waitrue Kacey'], shared: 5, genre: 'latin r&b' } } });
    await page.goto(`/#/me?k=${ana}`);
    await expect(page.locator('.story')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.story')).toHaveCount(0);
    await expect(page.locator('[data-yes]')).toBeInViewport();
    expect(await top(page, '[data-yes]'), 'before the evidence').toBeLessThan(await top(page, '.link-card .facts'));
    await expect(page.locator('.panel.share, [data-pulse-glance], [data-next-detail]'), 'no search content while a twin waits for an answer').toHaveCount(0);
  });
});
