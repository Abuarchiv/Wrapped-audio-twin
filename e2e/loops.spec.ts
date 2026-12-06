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
/** Someone in Germany whose twin lives in Japan: two places on the card, so there is a distance to post. */
const farCard = (request: APIRequestContext, tag: string) =>
  create(request, { self: { country: 'DE', age: 31 }, claim: { country: 'JP', age: 40, link: { artists: [`${tag} One`, `${tag} Two`] } } });

/** Collects what leaves the page other than a GET, and what the page itself throws. */
function watch(page: Page): { posts: string[]; problems: string[] } {
  const posts: string[] = [], problems: string[] = [];
  page.on('request', (r) => { if (r.method() !== 'GET') posts.push(`${r.method()} ${new URL(r.url()).pathname} ${r.postData() ?? ''}`); });
  page.on('pageerror', (e) => problems.push(e.message));
  return { posts, problems };
}

test('"How alike do we listen?": the link holds only the sender\'s artists, the answer is made in the other browser, nothing is sent', async ({ browser }) => {
  const contextA = await browser.newContext({ reducedMotion: 'reduce' }), contextB = await browser.newContext({ reducedMotion: 'reduce' });
  const a = await contextA.newPage(), b = await contextB.newPage();
  const watched = [watch(a), watch(b)];

  await a.goto('/#/compare/taste');
  await expect(a.locator('#taste-title')).toHaveText(en.tasteTitle);
  await expect(a.locator('#taste-title')).toBeFocused();
  await expect(a.locator('[data-taste-copy]')).toBeDisabled();
  await a.click('[data-taste-share]');
  await expect(a.locator('[data-taste-status]')).toHaveText(en.tasteNone);
  // More than the link can carry: the sender is told, so the friend's list is not a surprise.
  await a.fill('[data-taste-in]', 'Alma\nBela\nCato\nDora\nElio\nFina\nGaia\nHugo\nIris\nJano\nKira');
  await expect(a.locator('[data-taste-cut]')).toHaveText(en.tasteCut);
  await a.fill('[data-taste-in]', 'Trueno\nKacey Musgraves\nKarol G\nBad Bunny');
  await expect(a.locator('[data-taste-cut]')).toHaveCount(0);
  await a.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
  await expect(a.locator('[data-taste-copy]')).toBeEnabled();

  // The link is built from the box: read it back from the clipboard the way a friend would get it.
  await a.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); });
  await a.click('[data-taste-share]');
  await expect(a.locator('[data-taste-status]')).toHaveText(en.copied);
  const sent = await a.evaluate(() => navigator.clipboard.readText());
  const link = /(http\S+)$/.exec(sent)?.[1] ?? '';
  expect(link).toMatch(/^http:\/\/localhost:\d+\/#\/compare\?a=[A-Za-z0-9_-]+$/);
  expect(Buffer.from(link.split('a=')[1] ?? '', 'base64url').toString()).toBe('{"v":1,"a":["Trueno","Kacey Musgraves","Karol G","Bad Bunny"]}');

  // The friend opens it: the list leaves the address bar, and their own artists give the answer at once.
  await b.goto(link);
  await expect(b).toHaveURL(/#\/compare$/);
  await expect(b.locator('#taste-title')).toHaveText(en.tasteTitle);
  await expect(b.locator('[data-taste-theirs]')).toHaveText('Trueno, Kacey Musgraves, Karol G, Bad Bunny');
  await expect(b.locator('[data-taste-result]')).toHaveCount(0);
  await b.fill('[data-taste-in]', 'karol g\nTaylor Swift\nTrueno\nSade');
  await b.click('[data-taste-form] button[type=submit]');
  await expect(b.locator('[data-taste-result]')).toContainText(en.tasteScore(50));
  await expect(b.locator('[data-taste-shared]'), 'the spelling of the person\'s own list, accents and case aside').toHaveText('karol g, Trueno');
  // The quiet line at the end, and it goes to the card form.
  await expect(b.locator('[data-taste-twin] a')).toHaveText(en.tasteTwin);
  await expect(b.locator('[data-taste-twin] a')).toHaveAttribute('href', '#/add');
  await b.reload();
  await expect(b.locator('[data-taste-theirs]'), 'their list survives a reload within the tab').toBeVisible();
  await b.click('[data-taste-clear]');
  await expect(b.locator('#cmp-in')).toBeVisible();

  // A link that cannot be read says so and opens the comparison of two cards.
  await b.goto('/#/compare?a=AAAAAAAAAAAAAAAAAAAA');
  await expect(b.locator('[data-cmpform] .error')).toHaveText(en.tasteBad);

  for (const { posts, problems } of watched) { expect(posts, 'nothing is sent to the server').toEqual([]); expect(problems).toEqual([]); }
  await contextA.close();
  await contextB.close();
});

test('my search: how long the card lives, a picture of the distance that names no place until asked, and a visit after days is counted by name only', async ({ page, request }) => {
  const { posts, problems } = watch(page);
  const mine = await farCard(request, 'Loops');
  // This device last looked three days ago.
  await page.addInitScript(([k, at]) => { if (!localStorage.getItem('wat.visit')) localStorage.setItem('wat.visit', JSON.stringify({ [String(k).slice(0, 8)]: { since: null, at } })); }, [mine, Date.now() - 3 * DAY] as const);
  await page.goto(`/#/me?k=${mine}`);
  await expect(page.locator('.me h1')).toHaveText(en.openTitle);
  await expect(page.locator('[data-keep]')).toHaveText(en.keepLine);

  const far = page.locator('[data-far]');
  await expect(far.locator('[data-far-text]')).toContainText(/about [\d,]+ km/);
  await expect(far.locator('[data-far-picture]')).toHaveCount(0);
  await far.locator('[data-far-make]').click();
  await expect(far.locator('[data-far-picture]')).toBeVisible();
  await expect(far.locator('[data-far-share]')).toBeEnabled();
  // The two places are the person's to add: off until ticked.
  await expect(far.locator('[data-far-places]')).not.toBeChecked();

  await expect.poll(() => posts.filter((p) => p.includes('/api/count'))).toEqual([expect.stringContaining('{"event":"back1"}'), expect.stringContaining('{"event":"far"}')]);
  expect(posts.filter((p) => /DE|JP|Germany|Japan/.test(p) && !p.includes('/api/me')), 'no place travels to the server').toEqual([]);
  expect(problems).toEqual([]);
});

test('the weekly note is its own tick next to the address, off until ticked, and it can be switched next to the address afterwards', async ({ page, request }) => {
  const { problems } = watch(page);
  const mine = await farCard(request, 'Weekly');
  await page.goto(`/#/me?k=${mine}`);
  await expect(page.locator('.me h1')).toHaveText(en.openTitle);
  const tick = page.locator('.panel[aria-labelledby=ntf] [data-weekly]');
  await expect(tick).not.toBeChecked();
  await expect(page.locator('[data-weekly-hint]')).toContainText('Numbers only, never a card');
  await tick.check();
  await page.fill('.panel[aria-labelledby=ntf] input[type=email]', `weekly${Date.now()}@example.org`);
  await page.click('.panel[aria-labelledby=ntf] button[type=submit]');
  await expect(page.locator('.panel[aria-labelledby=ntf]')).toContainText('@example.org first');

  // The server kept the yes next to the address; the switch beside the address shows it and takes it back.
  const me = await request.get('/api/me/', { headers: { authorization: `Bearer ${mine}` } });
  expect(((await me.json()) as { weekly: boolean }).weekly).toBe(true);
  const setting = page.locator('.me input[data-weekly]');
  await expect(setting).toHaveCount(1);
  await expect(setting).toBeChecked();
  await setting.uncheck();
  await expect.poll(async () => ((await (await request.get('/api/me/', { headers: { authorization: `Bearer ${mine}` } })).json()) as { weekly: boolean }).weekly).toBe(false);
  expect(problems).toEqual([]);
});

test('a changed address starts from the weekly yes it replaces, and the tick beside the address always shows what the server holds', async ({ page, request }) => {
  const { problems } = watch(page);
  const mine = await farCard(request, 'Stale');
  const held = async (): Promise<boolean> => ((await (await request.get('/api/me/', { headers: { authorization: `Bearer ${mine}` } })).json()) as { weekly: boolean }).weekly;
  const stamp = Date.now();
  await page.goto(`/#/me?k=${mine}`);
  const form = page.locator('.panel[aria-labelledby=ntf]');
  await form.locator('[data-weekly]').check();
  await form.locator('input[type=email]').fill(`stale${stamp}@example.org`);
  await form.locator('button[type=submit]').click();
  await expect(form).toContainText('@example.org first');
  expect(await held()).toBe(true);

  // "Wrong address?": the form comes back with the yes in it, so the new address is not silently without it.
  await form.locator('[data-mail-change]').click();
  await expect(form.locator('[data-weekly]')).toBeChecked();
  await form.locator('input[type=email]').fill(`stale2${stamp}@example.org`);
  await form.locator('button[type=submit]').click();
  await expect(form).toContainText(`stale2${stamp}@example.org`);
  expect(await held()).toBe(true);
  await expect(page.locator('.me input[data-weekly]')).toBeChecked();

  // Taking the yes back while changing the address again: the switch shows the no, not the tick it once had.
  await form.locator('[data-mail-change]').click();
  await form.locator('[data-weekly]').uncheck();
  await form.locator('input[type=email]').fill(`stale3${stamp}@example.org`);
  await form.locator('button[type=submit]').click();
  await expect(form).toContainText(`stale3${stamp}@example.org`);
  expect(await held()).toBe(false);
  await expect(page.locator('.me input[data-weekly]')).not.toBeChecked();
  await page.click('#mine');
  await expect(page.locator('.card-admin [data-weekly]'), 'the card tab has no second switch').toHaveCount(0);
  expect(problems).toEqual([]);
});
