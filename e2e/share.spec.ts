import { expect, test } from '@playwright/test';
import type { APIRequestContext, Browser, Page } from '@playwright/test';
import { findersText } from '../src/client/share-kit.ts';
import type { PosterClaim } from '../src/client/poster-text.ts';
import { languageName } from '../src/client/places.ts';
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

/**
 * The six steps of a new card, reached from the draft that "That's me" started (it holds the reader's own details): typing
 * a card is one screen now, so the long form opens the way anybody gets it, from a card that is already started. The
 * started card adds only a guessed country, which a city typed afterwards replaces.
 */
async function sixSteps(page: Page): Promise<void> {
  await page.evaluate(() => {
    const draft = JSON.parse(sessionStorage.getItem('wat.draft') ?? '{}') as { claim?: object };
    sessionStorage.setItem('wat.draft', JSON.stringify({ ...draft, claim: { ...draft.claim, country: 'ES' }, guessed: { claim: true, self: false } }));
  });
  await page.reload();
  await page.click('[data-full]');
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
  expect(link.startsWith(`${PUBLIC}/de/you/#/you?`), 'the recognition link, on the public address, in the twin\'s language: the path is all a chat\'s bot reads').toBe(true);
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
  await expect(sender.page.locator('[data-share-lang]')).toHaveText(MESSAGES.en.shareLangNote(languageName('de', 'en')));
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

  // The twin opens the link on a German phone. The clues survive the page that carries the preview.
  const before = await pulse();
  const twin = await visit(browser, 'de-DE');
  problems.push(...watch(twin.page));
  await twin.page.goto(link.replace(PUBLIC, LOCAL));
  await expect(twin.page).toHaveURL(/\/de\/you\/#\/you\?/);
  await expect(twin.page.locator('[data-recognise="ask"] h1')).toHaveText(MESSAGES.de.recTitle);
  const facts = twin.page.locator('[data-recognise] .facts .v');
  await expect(facts).toHaveText(['Berlin, Deutschland', '28', MESSAGES.de.signs[4] ?? '', MESSAGES.de.listens[2] ?? '', 'Juni 2019']);
  await expect(twin.page.locator('[data-rec-hop]')).toContainText(MESSAGES.de.storyHop(`${tag} First`));
  await expect(twin.page.locator('main'), 'the second artist is the proof, it is not on the page').not.toContainText(`${tag} Secret`);
  expect(await twin.page.content(), 'nor anywhere in the document').not.toContain(`${tag} Secret`);
  expect(twin.toServer.filter((line) => line.includes('/api/') && /Berlin|First|Secret/.test(line)), 'nothing of the clues was sent to the server').toEqual([]);
  expect(await pulse(), 'and no row was stored for the question').toBe(before);

  // "That's me": the clues are the reader's own details, and the draft holds them. The note names what the link carried and nothing else.
  await twin.page.click('[data-rec-yes]');
  await expect(twin.page).toHaveURL(/#\/add\?from=you$/);
  await expect(twin.page.locator('[data-carried]')).toContainText('Berlin');
  await expect(twin.page.locator('[data-carried]')).toContainText('28');
  await expect(twin.page.locator('[data-carried]'), 'the join month is not carried: it is the reader\'s to type').not.toContainText('Juni');
  await sixSteps(twin.page);
  // The twin's own Wrapped cards: the card about the sender (who lives in Porto), as a real twin would have it.
  const place = async (id: string, typed: string): Promise<void> => {
    await twin.page.fill(id, typed);
    const option = twin.page.locator(`#cities option[value^="${typed}" i]`).first();
    await option.waitFor({ state: 'attached' });
    await twin.page.fill(id, (await option.getAttribute('value')) ?? '');
    await twin.page.locator(id).blur();
  };
  await place('#f-claim-place', 'Porto');
  await twin.page.fill('#f-claim-age', '31');
  await twin.page.selectOption('#f-claim-sign', 'taurus');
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
  await expect(twin.page.locator('#f-self-jy')).toHaveValue('2019');
  await expect(twin.page.locator('#f-self-jm'), 'the month is left for the reader').toHaveValue('');
  await twin.page.selectOption('#f-self-jm', '6');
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
  expect(saved.entry.claim, 'the card about the reader\'s own twin is what they typed').toMatchObject({ country: 'PT', age: 31 });
  expect(await pulse(), 'the card exists now, and only because the twin saved it').toBe(before + 1);
  // And the two cards find each other: the sender's search now shows this person, and this person's shows the sender.
  const search = async (token: string): Promise<{ links: { kind: string }[] }> =>
    ((await (await request.get('/api/me/', { headers: { authorization: `Bearer ${token}` } })).json()) as { status: { links: { kind: string }[] } }).status;
  expect((await search(key)).links.map((l) => l.kind)).toEqual(['mutual']);
  expect((await search(key2 ?? '')).links.map((l) => l.kind)).toEqual(['mutual']);
  await twin.context.close();
  expect(problems).toEqual([]);
});

/** What the apps that build a link preview send: they fetch the address without running a script and never see the part after the "#". */
const PREVIEW_BOTS = {
  WhatsApp: 'WhatsApp/2.23.20.0 A',
  Telegram: 'TelegramBot (like TwitterBot)',
  X: 'Twitterbot/1.0',
  Facebook: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  Slack: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
  Discord: 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
  LinkedIn: 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
  Apple: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1)',
};

test('the recognition link\'s preview invites in the twin\'s language, to every app that builds one, whatever language that app asks in', async ({ request }) => {
  const meta = (html: string, key: string): string | null => new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`).exec(html)?.[1]?.replaceAll('&amp;', '&').replaceAll('&#x27;', '\'') ?? null;
  for (const locale of Object.keys(MESSAGES) as (keyof typeof MESSAGES)[]) {
    const t = MESSAGES[locale], path = locale === 'en' ? '/you/' : `/${locale}/you/`;
    for (const [name, agent] of Object.entries(PREVIEW_BOTS)) {
      // Whatever the bot asks in (its servers sit in other countries): the language is the path's.
      const res = await request.get(path, { headers: { 'user-agent': agent, 'accept-language': locale === 'es' ? 'de' : 'es' }, maxRedirects: 0 });
      expect(res.status(), `${name} ${path}: the page itself, no redirect to a language chosen by the bot's address`).toBe(200);
      const html = await res.text();
      const line = `${t.recTitle} ${t.youLine}`;
      expect(meta(html, 'og:title'), `${name} ${locale}: title`).toBe(line.replace(/\.$/, ''));
      expect(meta(html, 'og:description'), `${name} ${locale}: description`).toBe(t.youLinkDesc);
      expect(meta(html, 'og:image'), `${name} ${locale}: its own picture`).toBe(`https://twin.example/og/you-${locale}.jpg`);
      expect(meta(html, 'twitter:image'), `${name} ${locale}: X reads this one`).toBe(`https://twin.example/og/you-${locale}.jpg`);
      expect(meta(html, 'og:image:alt'), `${name} ${locale}: alt text`).toBe(line);
      expect(meta(html, 'og:locale')).toMatch(new RegExp(`^${locale}_`));
      expect(meta(html, 'robots'), 'a page for previews is not for search').toBe('noindex,follow');
      expect(html, 'the home page is the one that counts').toContain(`<link rel="canonical" href="https://twin.example${locale === 'en' ? '/' : `/${locale}/`}"`);
      expect(html, 'no clue travels in the page: it is the same for every link').not.toMatch(/Berlin|Trueno|virgo/i);
    }
    // A person's browser is not sent elsewhere either: the address is the page, in the language it names.
    const person = await request.get(path, { headers: { 'accept-language': 'es', 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1' }, maxRedirects: 0 });
    expect(person.status(), `${path} for a person`).toBe(200);
    const picture = await request.get(`/og/you-${locale}.jpg`);
    expect(picture.status(), `the picture of ${locale}`).toBe(200);
    expect(picture.headers()['content-type']).toBe('image/jpeg');
    expect((await picture.body()).length, 'a real picture').toBeGreaterThan(20_000);
  }
  // The home page keeps its own preview, and nothing about the sender or the clues is asked of the server: the sitemap leaves the page out.
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).not.toContain('/you/');
  const home = await (await request.get('/de/', { headers: { 'user-agent': PREVIEW_BOTS.WhatsApp } })).text();
  expect(meta(home, 'og:title')).toBe(MESSAGES.de.metaTitle);
  expect(meta(home, 'robots')).toBe('max-image-preview:large');
});

test('"where else your twin may have posted" is on the saved screen and in "my search": plain searches on other sites, opened only by a tap and sent nowhere else', async ({ browser, request }) => {
  test.setTimeout(180_000);
  const tag = `W${Date.now().toString(36)}`;
  const key = await senderCard(request, tag, berlinTwin(tag));
  const query = `"${tag} First" "${tag} Secret" "audio twin"`;
  for (const [path, locale] of [['/#/saved', 'en-US'], ['/#/me', 'en-US'], ['/de/#/saved', 'de-DE']] as const) {
    const t = MESSAGES[locale === 'de-DE' ? 'de' : 'en'];
    const person = await visit(browser, locale, key);
    const problems = watch(person.page);
    await person.page.goto(path);
    const where = person.page.locator('[data-elsewhere]');
    await expect(where.getByRole('heading', { name: t.elsewhere.title }), `${path}: the question`).toBeVisible();
    await expect(where.locator('.hint'), 'it says plainly what these are').toHaveText(t.elsewhere.hint);
    const links = where.locator('a[data-search]');
    await expect(links).toHaveCount(5);
    expect(await links.evaluateAll((all) => all.map((a) => a.getAttribute('data-search')))).toEqual(['reddit', 'x', 'bluesky', 'threads', 'communities']);
    expect(await links.evaluateAll((all) => all.map((a) => [a.getAttribute('target'), a.getAttribute('rel')])), 'every link leaves in a new tab without the address or the page behind it').toEqual(Array(5).fill(['_blank', 'noreferrer noopener']));
    const hrefs = await links.evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href));
    expect(hrefs.map((h) => new URL(h).host)).toEqual(['www.reddit.com', 'x.com', 'bsky.app', 'www.threads.com', 'www.reddit.com']);
    for (const href of hrefs.slice(0, 4)) expect(new URL(href).searchParams.get('q'), 'the two artists and "audio twin"').toBe(query);
    expect(new URL(hrefs[4] ?? '').searchParams.get('q'), 'the twin\'s city').toBe('Berlin');
    await expect(links.nth(1)).toHaveAccessibleName(t.elsewhere.search('X'));
    await expect(links.nth(4)).toHaveText(t.elsewhere.communities('Berlin'));
    // Nothing is requested from those sites until a tap, and the tap sends nothing to us.
    await person.page.waitForTimeout(1500);
    expect(person.elsewhere, `${path}: no request to any other site before a tap`).toEqual([]);
    const before = person.toServer.length;
    await person.context.route('https://www.reddit.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }));
    const [popup] = await Promise.all([person.page.waitForEvent('popup'), links.first().click()]);
    expect(popup.url()).toBe(hrefs[0]);
    expect(await popup.evaluate(() => document.referrer), 'the other site is not told where the tap came from').toBe('');
    expect(await popup.evaluate(() => window.opener), 'and cannot reach back').toBeNull();
    expect(person.toServer.slice(before).filter((line) => line.includes(tag)), 'the tap sends nothing to our server').toEqual([]);
    await person.context.close();
    expect(problems).toEqual([]);
  }
});

test('someone who says "That\'s me" without being the twin saves a card that finds nobody: the proof is on the connection card, not in the link', async ({ browser, request }) => {
  test.setTimeout(180_000);
  const tag = `S${Date.now().toString(36)}`;
  const key = await senderCard(request, tag, berlinTwin(tag));
  const stranger = await visit(browser, 'en-US');
  const problems = watch(stranger.page);
  await stranger.page.goto('/#/you?p=Berlin&c=DE&a=28&s=leo&l=evening&j=2019-6');
  await stranger.page.click('[data-rec-yes]');
  await sixSteps(stranger.page);
  // Their own twin card is somebody else entirely, and they have never seen the sender's connection card.
  await stranger.page.fill('#f-claim-place', 'Tokyo');
  await stranger.page.fill('#f-claim-age', '40');
  await stranger.page.click('#next');
  await stranger.page.fill('#f-claim-a1', `${tag} Foo`);
  await stranger.page.fill('#f-claim-a2', `${tag} Bar`);
  await stranger.page.click('#next');
  await stranger.page.click('#next');
  await expect(stranger.page.locator('#f-self-jm')).toHaveValue('');
  await stranger.page.click('#next');
  await stranger.page.click('#next');
  await stranger.page.check('[data-k="consent"]');
  await stranger.page.click('#next');
  await expect(stranger.page).toHaveURL(/#\/saved$/);
  const key2 = await stranger.page.evaluate(() => localStorage.getItem('wat.key')) ?? '';
  const me = (await (await request.get('/api/me/', { headers: { authorization: `Bearer ${key2}` } })).json()) as { entry: { self: { joined: { y: number; m: number | null } } }; status: { links: unknown[] } };
  expect(me.entry.self.joined, 'the year came from the link, the month did not').toEqual({ y: 2019, m: null });
  expect(me.status.links, 'no card of anyone is shown to them').toEqual([]);
  expect(JSON.stringify(me.status), 'least of all the second artist').not.toContain(`${tag} Secret`);
  const sender = (await (await request.get('/api/me/', { headers: { authorization: `Bearer ${key}` } })).json()) as { status: { links: unknown[] } };
  expect(sender.status.links, 'and the sender sees nobody they could take for their twin').toEqual([]);
  await stranger.context.close();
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
  // A place that is not a city is not a place: a sentence there is dropped, and a link with nothing else is incomplete.
  await asked.page.goto('/#/you?p=Your%20Spotify%20account%20is%20locked%3A%20reply%20to%20support&a=28');
  await expect(asked.page.locator('[data-recognise="ask"] .facts .v')).toHaveText(['28']);
  await expect(asked.page.locator('main')).not.toContainText('locked');
  await asked.page.goto('/#/you?p=Nowhereville');
  await asked.page.reload();
  await expect(asked.page.locator('[data-recognise="bad"] h1')).toHaveText(MESSAGES.en.recBad);
  // A city in a country it is not in is not shown either, but a city the link gives no country for gets its own.
  await asked.page.goto('/#/you?p=Berlin&c=US&a=28');
  await expect(asked.page.locator('[data-recognise="ask"] .facts .v')).toHaveText(['United States', '28']);
  await asked.page.goto('/#/you?p=Berlin&a=28');
  await expect(asked.page.locator('[data-recognise="ask"] .facts .v')).toHaveText(['Berlin, Germany', '28']);
  // Nobody here has a card: no word about a second one.
  await expect(asked.page.locator('[data-rec-have]')).toHaveCount(0);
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
  // The links have no address until the twin's language has arrived (slow where there is no graphics card).
  await expect(sender.page.locator('[data-net="telegram"]')).toHaveAttribute('href', /^https:\/\/t\.me\//);
  const text = new URL(await sender.page.locator('[data-net="telegram"]').getAttribute('href') ?? '').searchParams.get('text') ?? '';
  expect(text).toContain(MESSAGES.en.shareWanted);
  expect(text).toContain('Tokyo');
  expect(text).not.toContain(`${tag} Secret`);
  await expect(sender.page.locator('[data-share-lang]')).toHaveText(MESSAGES.de.shareLangNote(languageName('en', 'de')));
  await expect(sender.page.locator('[data-poster]')).toBeEnabled();
  expect(await sender.drawn()).toContain(MESSAGES.en.storyCall);
  // The copy button takes the text and the link together.
  await sender.context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await sender.page.click('[data-nets] [data-copy]');
  expect(await sender.page.evaluate(() => navigator.clipboard.readText())).toBe(`${text} ${new URL(await sender.page.locator('[data-net="telegram"]').getAttribute('href') ?? '').searchParams.get('url')}`);
  await sender.context.close();
});

test('with the clue side turned off, nothing about the twin is posted: not in the text, the four links, the copy or the picture', async ({ browser, request }) => {
  test.setTimeout(180_000);
  const tag = `O${Date.now().toString(36)}`;
  const key = await senderCard(request, tag, berlinTwin(tag));
  const sender = await visit(browser, 'en-US', key);
  await sender.context.addInitScript(() => localStorage.setItem('wat.posterClues', 'off'));
  const problems = watch(sender.page);
  await sender.page.goto('/#/saved');
  await expect(sender.page.locator('[data-nets] [data-net="telegram"][href]')).toBeVisible();
  const everything = async (): Promise<string> => (await sender.page.locator('[data-net]').evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).href))).map((href) => decodeURIComponent(href)).join('\n');
  const off = await everything();
  for (const clue of ['Berlin', 'Germany', `${tag} First`, 'Leo', 'Evening', '2019', '28', '#/you', 'Deutsch']) expect(off, `"${clue}" stays off while the switch is off`).not.toContain(clue);
  expect(off).toContain(MESSAGES.en.inviteMsg);
  expect(off).toContain(`${PUBLIC}/#/add`);
  await expect(sender.page.locator('[data-share-off]')).toHaveText(MESSAGES.en.shareCluesOff);
  await expect(sender.page.locator('[data-share-lang]'), 'the words are the sender\'s own, so there is no language to explain').toHaveCount(0);
  await sender.context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await sender.page.click('[data-nets] [data-copy]');
  expect(await sender.page.evaluate(() => navigator.clipboard.readText())).toBe(`${MESSAGES.en.inviteMsg} ${PUBLIC}/#/add`);
  await expect(sender.page.locator('[data-poster]')).toBeEnabled();
  const poster = (await sender.drawn()).join(' ');
  expect(poster).not.toContain('Berlin');
  // Turning the clues on again (a tap on the poster) puts them back, with the twin's language, without a reload.
  await sender.page.locator('.pcard[data-flippable]').click();
  await expect.poll(everything).toContain('#/you');
  expect(await everything()).toContain(MESSAGES.de.shareWanted);
  await expect(sender.page.locator('[data-share-off]')).toHaveCount(0);
  await sender.context.close();
  expect(problems).toEqual([]);
});

test('while the twin\'s language is on its way the links wait, and when it cannot be fetched the page says which language the text is in', async ({ browser, request }) => {
  test.setTimeout(180_000);
  const tag = `D${Date.now().toString(36)}`;
  const key = await senderCard(request, tag, berlinTwin(tag));

  // Slow: five seconds. Until it has arrived no link has an address and nothing can be posted in the wrong language.
  const slow = await visit(browser, 'en-US', key);
  let release: () => void = () => undefined;
  const arrives = new Promise<void>((resolve) => { release = resolve; });
  await slow.context.route(/texts-de/, async (route) => { await arrives; await route.continue(); });
  await slow.page.goto('/#/saved');
  const links = slow.page.locator('[data-nets] [data-net]');
  await expect(links).toHaveCount(4);
  await slow.page.waitForTimeout(800);
  for (const link of await links.all()) {
    await expect(link).not.toHaveAttribute('href', /.+/);
    await expect(link).toHaveAttribute('aria-disabled', 'true');
  }
  await expect(slow.page.locator('[data-invite]')).toBeDisabled();
  await expect(slow.page.locator('[data-nets] [data-copy]')).toBeDisabled();
  release();
  await expect(slow.page.locator('[data-net="telegram"]')).toHaveAttribute('href', /text=Ich%20suche/);
  await expect(slow.page.locator('[data-invite]')).toBeEnabled();
  await slow.context.close();

  // Failed: the sender's own language, and a note that says so instead of the advice alone.
  const failed = await visit(browser, 'en-US', key);
  await failed.context.route(/texts-de/, (route) => route.abort());
  await failed.page.goto('/#/saved');
  await expect(failed.page.locator('[data-share-lang="failed"]')).toHaveText(MESSAGES.en.shareLangFailed(languageName('de', 'en'), languageName('en', 'en')));
  const text = new URL(await failed.page.locator('[data-net="telegram"]').getAttribute('href') ?? '').searchParams.get('text') ?? '';
  expect(text).toContain(MESSAGES.en.shareWanted);
  expect(text, 'the clues are still the twin\'s').toContain('Berlin');
  await failed.context.close();
});

test('someone who already has a card here is told that "That\'s me" starts a second one', async ({ browser, request }) => {
  const tag = `R${Date.now().toString(36)}`;
  const key = await senderCard(request, tag, berlinTwin(tag));
  const returning = await visit(browser, 'en-US', key);
  await returning.page.goto('/#/you?p=Berlin&c=DE&a=28');
  await expect(returning.page.locator('[data-rec-have]')).toHaveText(MESSAGES.en.recHaveCard(MESSAGES.en.mine));
  await returning.context.close();
});

test('copying for other finders sends no request', async ({ browser, request }) => {
  const tag = `F${Date.now().toString(36)}`;
  const claim = berlinTwin(tag);
  const key = await senderCard(request, tag, claim);
  const expected = findersText(MESSAGES.en, 'en', claim as unknown as PosterClaim) ?? '';
  expect(expected).toContain('Berlin');

  const sender = await visit(browser, 'en-US', key);
  const problems = watch(sender.page);
  await sender.context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await sender.page.goto('/#/me');
  const button = sender.page.locator('[data-nets] [data-finders-copy]');
  await expect(button).toHaveText(MESSAGES.en.findersCopy);
  await expect(sender.page.locator('[data-finders-note] a')).toHaveAttribute('href', '/audio-twin-finders-compared/');
  // With the keyboard: focus the button, as a person without a mouse would. Focus scrolls the page, and links that come
  // into view (the footer's guides) are prefetched by Next: that settles first, so any request after it is the copy's.
  await button.focus();
  let seen = -1;
  await expect.poll(() => { const now = sender.toServer.length + sender.elsewhere.length, quiet = now === seen; seen = now; return quiet; }, { intervals: [1500] }).toBe(true);
  const before = { toServer: sender.toServer.length, elsewhere: sender.elsewhere.length };
  await sender.page.keyboard.press('Enter');
  await expect(sender.page.locator('.invite .status-live')).toHaveText(MESSAGES.en.findersCopied);
  expect(await sender.page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
  expect(sender.toServer.slice(before.toServer), 'nothing goes to this site').toEqual([]);
  expect(sender.elsewhere.slice(before.elsewhere), 'nothing goes anywhere else').toEqual([]);
  expect(expected).not.toContain(`${tag} Secret`);
  expect(problems).toEqual([]);
  await sender.context.close();

  // Without the Clipboard API the text is shown to copy by hand, as with the other copy buttons.
  const bare = await visit(browser, 'en-US', key);
  await bare.context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => undefined }));
  await bare.page.goto('/#/me');
  await bare.page.locator('[data-finders-copy]').click();
  // Its lines stay lines, so what is copied by hand pastes as it was written, not as one run-on line.
  const shown = bare.page.locator('.invite .status-live');
  await expect(shown).toHaveText(expected.replace(/\s+/g, ' '));
  expect((await shown.innerText()).split('\n')).toEqual(expected.split('\n'));
  await bare.context.close();

  // With the clue side turned off, nothing about the twin is offered here either.
  const off = await visit(browser, 'en-US', key);
  await off.context.addInitScript(() => localStorage.setItem('wat.posterClues', 'off'));
  await off.page.goto('/#/me');
  await expect(off.page.locator('[data-nets] [data-copy]')).toBeVisible();
  await expect(off.page.locator('[data-finders-copy]')).toHaveCount(0);
  await off.context.close();
});
