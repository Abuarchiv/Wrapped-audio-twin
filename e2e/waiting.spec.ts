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
  // Only the first time: a reload is the same visit and must find what the page itself wrote.
  await page.addInitScript(([k, at]) => { if (!localStorage.getItem('wat.visit')) localStorage.setItem('wat.visit', JSON.stringify({ [String(k).slice(0, 8)]: { since: null, at } })); }, [key, Date.now() - 3 * DAY] as const);
}
const top = async (page: Page, selector: string): Promise<number> => (await page.locator(selector).first().boundingBox())?.y ?? Number.NaN;

test('waiting is worth coming back to: what is new, the honest odds, the next missing detail, and the way into the private comparison', async ({ page, request }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  // The twin lives in Finland. Four cards came after the last visit, three of them from Finland.
  const mine = await fastCard(request, 'Waiting', 'FI');
  await lookedBefore(page, mine);
  for (const [i, country] of ['FI', 'FI', 'FI', 'CL'].entries()) await crowdCard(request, `Wait${i}`, country, [`Wait Crowd ${i}`]);

  await page.goto(`/#/me?k=${mine}`);
  await expect(page.locator('.me h1')).toHaveText(en.openTitle);
  // What is new, from totals only. Other tests share the server: the number is at least the four cards made here.
  const news = page.locator('.me-head .lede');
  await expect(news).toContainText(/^[\d,]+ new since your last visit\./);
  expect(Number(/^([\d,]+) /.exec(await news.innerText())?.[1]?.replaceAll(',', ''))).toBeGreaterThanOrEqual(4);
  // Cards made today are not told by country (the answer for a country changes once a day, at midnight): no number, no place.
  await expect(news).not.toContainText('Finland');

  // The honest odds, and the way into the private comparison.
  const glance = page.locator('[data-pulse-glance]');
  await expect(glance.locator('[data-odds]')).toContainText(en.standOdds);
  // The guide that compares the finders is linked once on the page, under the card to post, not again beside the odds.
  await expect(page.locator(`main a[href="/audio-twin-finders-compared/"]`)).toHaveCount(1);
  await expect(page.locator('[data-finders-note] a')).toHaveText(en.standGuide);
  await expect(glance.locator('a[href="/audio-twin-finders-compared/"]')).toHaveCount(0);
  await expect(glance.locator('.k', { hasText: en.state.rowPairs })).toBeVisible();
  // The way into the private comparison is one sentence right below what waits, before the card to post.
  const way = page.locator('[data-compare-way]');
  await expect(way).toBeVisible();
  expect(await top(page, '[data-compare-way]'), 'before the card to post').toBeLessThan(await top(page, '.panel.share'));
  await way.locator('a').click();
  await expect(page.locator('main')).toHaveAttribute('data-view', 'compare');
  await page.goBack();

  // The card says nothing about the person: it asks for one detail, right here, in the order that adds the most certainty. The same
  // component asks after saving (`Surer`), so nobody is asked twice or in two wordings. The twin's star sign comes first (the card has
  // the twin's age): with it the link and the poster say enough for the twin to recognise themselves, and the page says that.
  const ask = page.locator('[data-surer]');
  await expect(ask).toHaveCount(1);
  await expect(ask).toHaveAttribute('data-surer', 'twinSign');
  await expect(ask).toContainText(en.sr.twinSign);
  await expect(ask.locator('[data-surer-why]')).toHaveText(en.sr.recognise);
  expect(await top(page, '[data-surer]'), 'the ask comes before the card to post').toBeLessThan(await top(page, '.panel.share'));
  await ask.locator('select').selectOption('leo');
  await ask.locator('button[type=submit]').click();
  await expect(ask).toHaveAttribute('data-surer', 'country');
  await expect(ask.locator('[data-surer-why]'), 'the reason is for the two the poster shows').toHaveCount(0);
  await ask.locator('select').selectOption('FI');
  await ask.locator('button[type=submit]').click();
  // The person's own city comes next: it is compared with the city on the twin's card.
  await expect(ask).toHaveAttribute('data-surer', 'place');
  await ask.locator('input').fill('Helsin');
  const city = page.locator('#surer-cities option[value^="Helsinki" i]').first();
  await city.waitFor({ state: 'attached' });
  await ask.locator('input').fill((await city.getAttribute('value')) ?? '');
  await ask.locator('button[type=submit]').click();
  await expect(ask).toHaveAttribute('data-surer', 'age');
  await ask.locator('input').fill('17');
  await ask.locator('button[type=submit]').click();
  await expect(ask.locator('.error')).toHaveText(en.errRange(en.myAge, 18, 110));
  await ask.locator('input').fill('34');
  await ask.locator('button[type=submit]').click();
  await expect(ask).toHaveAttribute('data-surer', 'sign');
  // What was saved is on the card, the rest of it untouched.
  const saved = (await (await request.get('/api/me/', { headers: { authorization: `Bearer ${mine}` } })).json()) as { entry: { self: { country: string; age: number }; claim: { country: string; sign: string; link: { artists: string[] } } } };
  expect([saved.entry.self.country, saved.entry.self.age, saved.entry.claim.country, saved.entry.claim.sign, saved.entry.claim.link.artists]).toEqual(['FI', 34, 'FI', 'leo', ['Waiting One', 'Waiting Two']]);

  // The same page a minute later is the same visit: the news does not vanish with a reload.
  await page.reload();
  await expect(news).toContainText(/new since your last visit\./);
  expect(problems).toEqual([]);
});

test('the twin\'s country is told as "several", in the reader\'s numbers, and a number never moves by one card', async ({ page, request }) => {
  const mine = await fastCard(request, 'Country', 'FI');
  await lookedBefore(page, mine);
  // The answer is the server's (see test/api.test.ts for what it may say and when); here is how the page shows it.
  await page.route('**/api/me/news/', (route) => route.fulfill({ json: { added: 1234, inCountry: true, country: 'FI' } }));
  await page.goto(`/#/me?k=${mine}`);
  await expect(page.locator('.me-head .lede')).toHaveText(`${en.newSince(1234)} ${en.newSinceIn('Finland')}`);
  await expect(page.locator('.me-head .lede')).toContainText('1,234 new');
});

test('what waits for an answer comes first: a hello before the card to post, and a person who said hi before the ranking', async ({ page, request }) => {
  const mine = await crowdCard(request, 'Hello Mine', 'DE', ['Hello Lantern', 'Hello Harbour']);
  // The friend shares no artist with the person: by the ranking alone this card would come last.
  const friend = await crowdCard(request, 'Hello Friend', 'DE', ['Hello Elsewhere']);
  for (const name of ['Other', 'Third', 'Fourth']) await crowdCard(request, `Hello ${name}`, 'DE', ['Hello Lantern', 'Hello Harbour']);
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
  await expect(page.locator('[data-feed] [data-top]'), 'the ranking is there, and it is not first').toBeAttached();
  const first = page.locator('[data-feed] .screen').first();
  await expect(first, 'the one who said hi, not the ranking').toHaveAttribute('data-person', /.+/);
  await expect(first.locator('[data-waved]')).toHaveText(en.pplHiThem);
  await expect(page.locator('[data-feed] .screen').nth(1)).toHaveAttribute('data-top', /.*/);
});

test.describe('a twin waits for the answer', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('the decision is on the first screen of a phone, the facts follow it, and nothing to post is left', async ({ page, request }) => {
    // Values no other test uses, so that no other card can be a possible twin here and push the answer down.
    const place = (label: string, lat: number, lon: number) => ({ label, lat, lon });
    const ana = await create(request, { alias: 'Wait Ana', self: { country: 'LU', place: place('Luxembourg', 49.61, 6.13), age: 52, sign: 'aries', listen: 'morning', joined: { y: 2011, m: 2 }, artists: ['Waitrue Trueno', 'Waitrue Kacey'], genres: ['waitrue folk'] }, claim: { country: 'MT', place: place('Valletta', 35.9, 14.51), age: 48, sign: 'libra', listen: 'afternoon', joined: { y: 2012, m: 3 }, link: { artists: ['Waitrue Trueno', 'Waitrue Kacey'], shared: 5, genre: 'Waitrue Folk' } } });
    await create(request, { alias: 'Wait Bea', self: { country: 'MT', place: place('Valletta', 35.9, 14.51), age: 48, sign: 'libra', listen: 'afternoon', joined: { y: 2012, m: 3 }, artists: ['Waitrue Trueno', 'Waitrue Kacey'] }, claim: { country: 'LU', place: place('Luxembourg', 49.61, 6.13), age: 52, sign: 'aries', listen: 'morning', joined: { y: 2011, m: 2 }, link: { artists: ['Waitrue Trueno', 'Waitrue Kacey'], shared: 5, genre: 'waitrue folk' } } });
    await page.goto(`/#/me?k=${ana}`);
    await expect(page.locator('.story')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.story')).toHaveCount(0);
    await expect(page.locator('[data-yes]')).toBeInViewport();
    expect(await top(page, '[data-yes]'), 'before the evidence').toBeLessThan(await top(page, '.link-card .facts'));
    // What a lonely search offers (a card to post, the odds, the distance) is gone: the twin is here.
    await expect(page.locator('.panel.share, [data-pulse-glance], [data-far]')).toHaveCount(0);
    await expect(page.locator('[data-surer]'), 'a twin waits for the answer: nothing else is asked').toHaveCount(0);
  });

  test('a possible twin comes first on a phone, also for somebody who comes back and has news: the answer sits where it sat on the first visit', async ({ page, browser, baseURL, request }) => {
    const tag = `Q${Date.now().toString(36)}`, one = `${tag} Paper Orbit`, two = `${tag} Neon Heron`;
    // The other card describes this person closely enough to offer it, too loosely to count as a match.
    await create(request, { self: { country: 'FR', age: 44 }, claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', link: { artists: [one, two] } } });
    const una = await create(request, { self: { country: 'DE', age: 29, sign: 'pisces' }, claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 50, link: { artists: [two, one] } } });
    const answerAt = async (p: Page): Promise<number> => {
      await p.goto(`/#/me?k=${una}`);
      const yes = p.locator('[data-cand-yes]').first();
      await expect(yes).toBeVisible();
      await p.waitForTimeout(1500); // the news arrives meanwhile: it must not push the question down once it does
      // Positions are compared to a fraction of a pixel: what is still rising into place (slow without a graphics card) is not where it will stand.
      await p.evaluate(() => Promise.race([Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)), new Promise((done) => setTimeout(done, 4000))]));
      return (await yes.boundingBox())?.y ?? Number.NaN;
    };
    // A first visit on another device: nothing to be new since.
    const other = await browser.newContext({ viewport: { width: 390, height: 844 }, ...(baseURL ? { baseURL } : {}) });
    const first = await answerAt(await other.newPage());
    await other.close();
    // The same person coming back after three days, with cards that came since: the news has something to say.
    await lookedBefore(page, una);
    const asked = page.waitForResponse((r) => r.url().includes('/api/me/news'));
    const returning = await answerAt(page);
    const news = (await (await asked).json()) as { added: number };
    expect(news.added, 'there is news to tell, and it is not told above the question').toBeGreaterThan(0);
    // The line is always in the page (a live region that is there before it says anything is what gets read out); here it stays empty.
    await expect(page.locator('.me-head .lede'), 'while a possible twin waits, the heading is the question and no news line sits above it').toHaveText('');
    expect(returning, 'the answer sits where it sat on the first visit').toBe(first);
  });
});

test('in "my search" the row of new cards is left out while every card is new: it would repeat the row of all cards', async ({ page, request }) => {
  const mine = await fastCard(request, 'AllNew', 'NZ');
  let day = 12;
  await page.route('**/api/pulse/', async (route) => {
    const real = (await (await route.fetch()).json()) as { stand: Record<string, unknown> };
    await route.fulfill({ json: { ...real, entries: 12, stand: { ...real.stand, day } } });
  });
  await page.goto(`/#/me?k=${mine}`);
  const glance = page.locator('[data-pulse-glance]');
  await expect(glance.locator('.k', { hasText: en.state.rowCards })).toBeVisible();
  await expect(glance.locator('.k', { hasText: en.state.rowNew })).toHaveCount(0);
  day = 5;
  await page.reload();
  await expect(glance.locator('.k', { hasText: en.state.rowNew })).toBeVisible();
});
