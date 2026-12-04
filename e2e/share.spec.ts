import { expect, test } from '@playwright/test';
import type { APIRequestContext, Browser, Page } from '@playwright/test';
import { MESSAGES } from '../src/i18n/index.ts';

const PORT = process.env.E2E_PORT ?? 4391;
const LOCAL = `http://localhost:${PORT}`;
const PUBLIC = 'https://wrappedaudiotwin.com';

function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  return problems;
}

/** A card whose twin is where `claim` says, made through the API: `tag` keeps its artists apart from every other test's. */
async function senderCard(request: APIRequestContext, tag: string, claim: Record<string, unknown>): Promise<string> {
  const res = await request.post('/api/entries/', {
    data: {
      lang: 'en', consent: { adult: true, store: true }, alias: `Sender ${tag}`,
      self: { country: 'PT', place: { label: 'Porto', lat: 41.15, lon: -8.61 }, age: 31, sign: 'taurus', artists: [`${tag} Own`] },
      claim,
    },
  });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { token: string }).token;
}
const berlinTwin = (tag: string): Record<string, unknown> => ({
  country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 28, sign: 'leo', listen: 'evening', joined: { y: 2019, m: 6 },
  link: { artists: [`${tag} First`, `${tag} Secret`], shared: 4, genre: 'indie' },
});

/** A browser of its own that records what the canvas is asked to write (the poster's words) and every request that leaves the site. */
async function visit(browser: Browser, locale: string, key?: string) {
  const context = await browser.newContext({ locale, reducedMotion: 'reduce' });
  await context.addInitScript(() => {
    const drawn: string[] = [];
    (window as unknown as { __drawn: string[] }).__drawn = drawn;
    const write = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text: string, ...rest: [number, number, number?]) { drawn.push(String(text)); return write.call(this, text, ...rest); };
  });
  if (key) await context.addInitScript((k) => localStorage.setItem('wat.key', k), key);
  const page = await context.newPage();
  const elsewhere: string[] = [], toServer: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (/^(blob|data):/.test(url)) return;
    if (url.startsWith(LOCAL)) toServer.push(`${req.method()} ${url} ${req.postData() ?? ''}`); else elsewhere.push(url);
  });
  return { context, page, elsewhere, toServer, drawn: () => page.evaluate(() => (window as unknown as { __drawn: string[] }).__drawn) };
}

test('the share kit writes for where the twin lives, and the link it carries opens on "Is this you?" and ends in a prefilled card', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const tag = `K${Date.now().toString(36)}`;
  const key = await senderCard(request, tag, berlinTwin(tag));
  const pulse = async (): Promise<number> => ((await (await request.get('/api/pulse/')).json()) as { entries: number }).entries;

  // The sender reads English; the twin lives in Germany.
  const sender = await visit(browser, 'en-US', key);
  const problems = watch(sender.page);
  await sender.page.goto('/#/saved');
  await expect(sender.page.locator('[data-twin-none] [data-nets]')).toBeVisible();
  const nets = sender.page.locator('[data-nets] [data-net]');
  await expect(nets).toHaveCount(4);
  const hrefs = Object.fromEntries(await nets.evaluateAll((links) => links.map((a) => [a.getAttribute('data-net'), (a as HTMLAnchorElement).href]))) as Record<string, string>;
  expect(Object.keys(hrefs)).toEqual(['whatsapp', 'telegram', 'reddit', 'x']);
  const telegram = new URL(hrefs.telegram ?? ''), whatsapp = new URL(hrefs.whatsapp ?? ''), reddit = new URL(hrefs.reddit ?? ''), x = new URL(hrefs.x ?? '');
  expect([whatsapp.host, telegram.host, reddit.host, x.host]).toEqual(['wa.me', 't.me', 'www.reddit.com', 'x.com']);
  const link = telegram.searchParams.get('url') ?? '';
  const text = telegram.searchParams.get('text') ?? '';
  expect(link.startsWith(`${PUBLIC}/#/you?`), 'the recognition link, on the public address').toBe(true);
  expect(text, 'written in the language of the twin\'s country').toContain(MESSAGES.de.shareWanted);
  expect(text).toContain(MESSAGES.de.shareAsk);
  expect(text, 'the clues Wrapped gave').toContain('Berlin');
  expect(text).toContain(MESSAGES.de.signs[4] ?? '');
  expect(text).toContain(`${tag} First`);
  for (const net of [whatsapp.searchParams.get('text'), reddit.searchParams.get('title'), x.searchParams.get('text')]) expect(net).toContain(MESSAGES.de.shareWanted);
  expect(reddit.searchParams.get('url')).toBe(link);
  expect(x.searchParams.get('url')).toBe(link);
  for (const secret of [`${tag} Secret`, `${tag} Own`, 'Porto', `Sender ${tag}`, key]) expect(`${link} ${text} ${Object.values(hrefs).join(' ')}`, `${secret} stays off`).not.toContain(secret);
  // What the sender sees in their own language: why the words are German, and the advice on posting safely.
  await expect(sender.page.locator('[data-share-lang]')).toHaveText(MESSAGES.en.shareLangNote('Deutsch'));
  await expect(sender.page.locator('[data-share-note]')).toContainText(MESSAGES.en.shareAdvice);
  // The poster's words follow: the twin's language, not the sender's.
  await expect(sender.page.locator('[data-poster]')).toBeEnabled();
  const drawn = await sender.drawn();
  expect(drawn).toContain(MESSAGES.de.storyCall);
  expect(drawn).toContain(MESSAGES.de.storyWanted.toLocaleUpperCase('de'));
  expect(drawn).not.toContain(MESSAGES.en.storyCall);
  // Plain links: nothing was requested from any other site, and a post carries no script of theirs.
  await sender.page.waitForTimeout(1500);
  expect(sender.elsewhere, 'no request to another site until someone taps').toEqual([]);
  expect(await sender.page.locator('script[src]').evaluateAll((s) => s.map((e) => (e as HTMLScriptElement).src).filter((src) => !src.startsWith(location.origin)))).toEqual([]);
  await sender.context.close();

  // The twin opens the link on a German phone. The address names no language: the device decides, and the clues survive that.
  const before = await pulse();
  const twin = await visit(browser, 'de-DE');
  problems.push(...watch(twin.page));
  await twin.page.goto(link.replace(PUBLIC, LOCAL));
  await expect(twin.page).toHaveURL(/\/de\/#\/you\?/);
  await expect(twin.page.locator('[data-recognise="ask"] h1')).toHaveText(MESSAGES.de.recTitle);
  const facts = twin.page.locator('[data-recognise] .facts .v');
  await expect(facts).toHaveText(['Berlin, Deutschland', '28', MESSAGES.de.signs[4] ?? '', MESSAGES.de.listens[2] ?? '', 'Juni 2019']);
  await expect(twin.page.locator('[data-rec-hop]')).toContainText(MESSAGES.de.storyHop(`${tag} First`));
  await expect(twin.page.locator('main'), 'the second artist is the proof, it is not on the page').not.toContainText(`${tag} Secret`);
  expect(await twin.page.content(), 'nor anywhere in the document').not.toContain(`${tag} Secret`);
  expect(twin.toServer.filter((line) => line.includes('/api/') && /Berlin|First|Secret/.test(line)), 'nothing of the clues was sent to the server').toEqual([]);
  expect(await pulse(), 'and no row was stored for the question').toBe(before);

  // "That's me": the clues are the reader's own details, and the draft holds them.
  await twin.page.click('[data-rec-yes]');
  await expect(twin.page).toHaveURL(/#\/add\?from=you$/);
  await expect(twin.page.locator('[data-carried]')).toContainText('Berlin');
  await expect(twin.page.locator('[data-carried]')).toContainText('28');
  await twin.page.click('[data-full]');
  // The twin's own Wrapped cards: someone else entirely (a twin in Tokyo). The details from the link fill the "you" part.
  const place = async (id: string, typed: string): Promise<void> => {
    await twin.page.fill(id, typed);
    const option = twin.page.locator(`#cities option[value^="${typed}" i]`).first();
    await option.waitFor({ state: 'attached' });
    await twin.page.fill(id, (await option.getAttribute('value')) ?? '');
    await twin.page.locator(id).blur();
  };
  await place('#f-claim-place', 'Tokyo');
  await twin.page.fill('#f-claim-age', '40');
  await twin.page.click('#next');
  await twin.page.fill('#f-claim-a1', `${tag} First`);
  await twin.page.fill('#f-claim-a2', `${tag} Secret`);
  await twin.page.click('#next');
  await twin.page.click('#next');
  await expect(twin.page.locator('#f-self-country')).toHaveValue('DE');
  await expect(twin.page.locator('#f-self-place')).toHaveValue(/Berlin/);
  await expect(twin.page.locator('#f-self-age')).toHaveValue('28');
  await expect(twin.page.locator('#f-self-sign')).toHaveValue('leo');
  await expect(twin.page.locator('#f-self-listen')).toHaveValue('evening');
  await expect(twin.page.locator('#f-self-jm')).toHaveValue('6');
  await expect(twin.page.locator('#f-self-jy')).toHaveValue('2019');
  await twin.page.click('#next');
  await twin.page.click('#next');
  await twin.page.check('[data-k="consent"]');
  await twin.page.click('#next');
  await expect(twin.page).toHaveURL(/#\/saved$/);
  const key2 = await twin.page.evaluate(() => localStorage.getItem('wat.key'));
  expect(key2).toBeTruthy();
  const saved = (await (await request.get('/api/me/', { headers: { authorization: `Bearer ${key2}` } })).json()) as { entry: { self: Record<string, unknown>; claim: Record<string, unknown> } };
  expect(saved.entry.self).toMatchObject({ country: 'DE', age: 28, sign: 'leo', listen: 'evening', joined: { y: 2019, m: 6 } });
  expect((saved.entry.self.place as { label: string }).label).toMatch(/Berlin/);
  expect(saved.entry.claim, 'the card about the reader\'s own twin is what they typed').toMatchObject({ country: 'JP', age: 40 });
  expect(await pulse(), 'the card exists now, and only because the twin saved it').toBe(before + 1);
  await twin.context.close();
  expect(problems).toEqual([]);
});

test('"Not me" says thanks and offers the normal way in, and a hostile or empty link shows nothing of itself', async ({ browser }) => {
  const asked = await visit(browser, 'en-US');
  const problems = watch(asked.page);
  const dialogs: string[] = [];
  asked.page.on('dialog', (dialog) => { dialogs.push(dialog.message()); void dialog.dismiss(); });
  await asked.page.goto('/#/you?p=Berlin&c=DE&a=28&s=leo&r=Trueno');
  await expect(asked.page.locator('[data-recognise="ask"] h1')).toHaveText(MESSAGES.en.recTitle);
  await asked.page.click('[data-rec-no]');
  await expect(asked.page.locator('[data-recognise="no"] h1')).toHaveText(MESSAGES.en.recThanks);
  await expect(asked.page.locator('main'), 'the clues are gone from the page once they were refused').not.toContainText('Berlin');
  expect(await asked.page.evaluate(() => sessionStorage.getItem('wat.draft')), 'nothing was carried into a card').toBeNull();
  await asked.page.click('[data-recognise] a.btn');
  await expect(asked.page).toHaveURL(/#\/add$/);
  await expect(asked.page.locator('[data-carried]')).toHaveCount(0);

  // Markup, links and a refused age in a link: none of it reaches the page, and nothing runs.
  for (const hash of ['a=17&r=%3Cb%3Ebold%3C%2Fb%3E', 'r=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E&p=https%3A%2F%2Fevil.example%2Flogin', '']) {
    await asked.page.goto(`/#/you?${hash}`);
    await asked.page.reload();
    await expect(asked.page.locator('[data-recognise="bad"] h1')).toHaveText(MESSAGES.en.recBad);
    await expect(asked.page.locator('main img[src="x"], main b')).toHaveCount(0);
    await expect(asked.page.locator('main')).not.toContainText('evil.example');
    await expect(asked.page.locator('[data-recognise] a.btn')).toHaveAttribute('href', '#/add');
  }
  // One bad fact among good ones: the rest still asks the question.
  await asked.page.goto('/#/you?a=28&r=%3Cb%3E&s=leo');
  await expect(asked.page.locator('[data-recognise="ask"] .facts .v')).toHaveText(['28', MESSAGES.en.signs[4] ?? '']);
  await expect(asked.page.locator('[data-rec-hop]')).toHaveCount(0);
  expect(dialogs).toEqual([]);
  expect(asked.elsewhere).toEqual([]);
  expect(problems).toEqual([]);
  await asked.context.close();
});

test('a twin in a country with none of our languages gets English, whatever the sender reads', async ({ browser, request }) => {
  const tag = `J${Date.now().toString(36)}`;
  const key = await senderCard(request, tag, { country: 'JP', place: { label: 'Tokyo', lat: 35.7, lon: 139.7 }, age: 40, sign: 'virgo', link: { artists: [`${tag} First`, `${tag} Secret`] } });
  const sender = await visit(browser, 'de-DE', key);
  await sender.page.goto('/de/#/me');
  await expect(sender.page.locator('[data-nets]')).toBeVisible();
  const text = new URL(await sender.page.locator('[data-net="telegram"]').getAttribute('href') ?? '').searchParams.get('text') ?? '';
  expect(text).toContain(MESSAGES.en.shareWanted);
  expect(text).toContain('Tokyo');
  expect(text).not.toContain(`${tag} Secret`);
  await expect(sender.page.locator('[data-share-lang]')).toHaveText(MESSAGES.de.shareLangNote('English'));
  await expect(sender.page.locator('[data-poster]')).toBeEnabled();
  expect(await sender.drawn()).toContain(MESSAGES.en.storyCall);
  // The copy button takes the text and the link together.
  await sender.context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await sender.page.click('[data-nets] [data-copy]');
  expect(await sender.page.evaluate(() => navigator.clipboard.readText())).toBe(`${text} ${new URL(await sender.page.locator('[data-net="telegram"]').getAttribute('href') ?? '').searchParams.get('url')}`);
  await sender.context.close();
});
