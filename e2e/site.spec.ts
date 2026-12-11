import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page, Route } from '@playwright/test';
import { GUIDE_SLUGS, LEGAL_SLUGS, LOCALES, SEARCH_GUIDE_SLUGS, SITE_NAME, allPagePaths, pagePath } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';
import { ROUTE_SCRIPT } from '../src/server/route-script.ts';

const ORIGIN = 'https://twin.example'; // PUBLIC_URL of the test build, see playwright.config.ts
/** The page's look at its card, with or without the revision it names (`?rev=`): a glob would stop matching the polls. */
const ME_LOOK = /\/api\/me\/(\?.*)?$/;

/** Collects everything the browser complains about: script errors, console errors, Content Security Policy violations. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  return problems;
}

test('every page is complete HTML for search engines, in its own language', async ({ request }) => {
  expect(allPagePaths()).toHaveLength(117);
  for (const { locale, slug, path } of allPagePaths()) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const html = await response.text();
    expect(html, path).toContain(`<html lang="${locale}">`);
    expect(html.match(/<h1[ >]/g), `${path}: exactly one main heading`).toHaveLength(1);
    expect(html, path).toContain(`<link rel="canonical" href="${ORIGIN}${path}"`);
    expect(html, path).toContain(`<meta property="og:site_name" content="${SITE_NAME}"`);
    for (const other of LOCALES) expect(html, `${path}: names its ${other} version`).toContain(`hrefLang="${other}" href="${ORIGIN}${pagePath(other, slug)}"`);
    expect(html, path).toContain(`hrefLang="x-default" href="${ORIGIN}${pagePath('en', slug)}"`);
    expect(html.match(/og:locale:alternate/g) ?? [], path).toHaveLength(LOCALES.length - 1);
    expect(html, `${path}: indexable`).not.toContain('noindex');
    expect(html, `${path}: search may show a large image preview`).toContain('<meta name="robots" content="max-image-preview:large"');
    expect(html, `${path}: no trademark boilerplate in the visible text`).not.toMatch(/independent fan project|trademarks of Spotify/);
    expect(html, path).toContain(`content="${ORIGIN}/og/`);
    expect(html, `${path}: the preview picture for X too`).toContain(`<meta name="twitter:image" content="${ORIGIN}/og/${locale}.jpg"`);
    expect(html, path).toContain('<meta name="twitter:card" content="summary_large_image"');
    const description = /name="description" content="([^"]+)"/.exec(html)?.[1] ?? '';
    expect(description.length, `${path}: description length`).toBeGreaterThanOrEqual(120);
    expect(description.length, `${path}: description length`).toBeLessThanOrEqual(185);
    const data = JSON.parse(/<script type="application\/ld\+json"[^>]*>(.+?)<\/script>/.exec(html)?.[1] ?? '') as Record<string, unknown>;
    expect(data.inLanguage, path).toBe(locale);
    expect(data.url, path).toBe(ORIGIN + path);

    // The Content Security Policy allows no inline code: scripts are files, data blocks are not scripts.
    const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].map((m) => m[1] ?? '');
    for (const attributes of inlineScripts) expect(attributes, `${path}: inline script`).toMatch(/type="application\/(ld\+)?json"/);
    expect(html, `${path}: inline style`).not.toMatch(/<style|\sstyle="/);

    // No language button in the header; the language is chosen in the footer.
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>')), footer = html.slice(html.indexOf('<footer'));
    expect(header, `${path}: header`).not.toMatch(/<button|<select/);
    expect(footer, path).toMatch(/<select id="lang" aria-label="[^"]+">/);
    expect(footer.match(/<option /g), `${path}: every language can be chosen`).toHaveLength(LOCALES.length);
    expect(footer, path).toContain(`<a id="guide" href="${pagePath(locale, 'audio-twin')}">`);
    // The home page and every guide lead to every guide of their language: plain links, so search engines find them. The footer stays one line;
    // the legal texts lead to the guides through "How it works" above.
    if (!(LEGAL_SLUGS as readonly string[]).includes(slug)) for (const guide of [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS]) if (guide !== slug && guide !== 'audio-twin') expect(html, `${path}: links to ${guide}`).toContain(`href="${pagePath(locale, guide)}"`);
    const structured = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.+?)<\/script>/g)].map((m) => JSON.parse(m[1] ?? '') as Record<string, unknown>);
    expect(structured.every((d) => d['@context'] === 'https://schema.org' && typeof d['@type'] === 'string'), `${path}: valid structured data`).toBe(true);
    const crumbs = structured.find((d) => d['@type'] === 'BreadcrumbList');
    if (slug) expect((crumbs?.itemListElement as { item: string }[]).map((c) => c.item), `${path}: breadcrumb trail`).toEqual([ORIGIN + pagePath(locale), ORIGIN + path]);
    else expect(crumbs, `${path}: the home page needs no trail`).toBeUndefined();
    expect(String(structured[0]?.dateModified), `${path}: dateModified`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    if (!slug) {
      expect(html, `${path}: the initial HTML describes the finder`).toContain(MESSAGES[locale].r1s);
      expect(html, `${path}: the initial HTML includes the start action`).toContain(`href="#/add">${MESSAGES[locale].start}</a>`);
      for (const guide of GUIDE_SLUGS) expect(html, `${path}: links to ${guide}`).toContain(`href="${pagePath(locale, guide)}"`);
      expect(html, `${path}: names who built it`).toContain('href="https://github.com/Abuarchiv"');
      for (const guide of SEARCH_GUIDE_SLUGS) expect(html, `${path}: links to ${guide}`).toContain(`href="${pagePath(locale, guide)}"`);
      const website = structured.find((d) => d['@type'] === 'WebSite');
      expect(website, `${path}: site name is declared at the root`).toEqual(locale === 'en' ? expect.objectContaining({ name: SITE_NAME, url: `${ORIGIN}/` }) : undefined);
      expect(data.name, `${path}: same name for the finder`).toBe(SITE_NAME);
    }
    else expect(html, `${path}: the mark leads home`).toContain(`<a class="mark" aria-label="${SITE_NAME}" href="${pagePath(locale)}"`);
  }
});

test('a page ships the dictionary of its own language only', async ({ request }) => {
  // One hint per language, all free of umlauts or accents so the minifier cannot escape them out of reach.
  const hints: Record<(typeof LOCALES)[number], string> = {
    en: 'Type it in instead', de: 'Lieber abtippen', es: 'Prefiero escribirlo', pt: 'Prefiro digitar', fr: 'Choisir des captures',
    it: 'Scrivilo a mano', nl: 'Liever zelf intypen', pl: 'Wpisz r', tr: 'Onun yerine yaz',
  };
  for (const locale of LOCALES) {
    const path = pagePath(locale);
    const html = await (await request.get(path)).text();
    const sources = [...new Set([...html.matchAll(/<script[^>]+src="(\/_next\/[^"]+\.js)"/g)].map((m) => m[1] ?? ''))];
    let own = false;
    for (const src of sources) {
      const code = await (await request.get(src)).text();
      if (code.includes(hints[locale])) own = true;
      for (const [other, hint] of Object.entries(hints) as [(typeof LOCALES)[number], string][]) {
        if (other !== locale) expect(code.includes(hint), `${path} ships ${other} text via ${src}`).toBe(false);
      }
    }
    expect(own, `${path} ships its own dictionary`).toBe(true);
  }
});

test('security and cache headers, redirects, and what must not exist', async ({ request }) => {
  const home = await request.get('/');
  const csp = home.headers()['content-security-policy'] ?? '';
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
  expect(csp).not.toMatch(/'unsafe-inline'|'unsafe-eval'/);
  expect(csp).toContain("manifest-src 'self'");
  expect(csp).toContain("worker-src 'self'");
  expect(csp).toContain("connect-src 'self'");
  expect(home.headers()['referrer-policy']).toBe('no-referrer');
  expect(home.headers()['x-content-type-options']).toBe('nosniff');
  expect(home.headers()['x-powered-by']).toBeUndefined();
  for (const file of ['/fonts/anybody.woff2', '/vendor/tesseract/tesseract.min.js']) expect((await request.get(file)).headers()['cache-control'], file).toContain('immutable');
  for (const file of ['/cities/l.txt', '/cities.txt', '/land.webp', '/brand/mark.png', '/guide-art/audio-twin-profile.svg', '/guide-art/de/audio-twin-profile.svg', '/og/de.jpg', '/icon-192.png']) expect((await request.get(file)).headers()['cache-control'], file).toBe('public, max-age=604800');
  expect((await request.get('/api/pulse/')).headers()['content-security-policy'], 'the API carries the policy too').toContain("default-src 'self'");

  expect(await (await request.get('/robots.txt')).text()).toMatch(/Disallow: \/api\/[\s\S]*Sitemap: https:\/\/twin\.example\/sitemap\.xml/);
  // One address per page: counted from the page list, so adding a guide never needs this number edited by hand.
  expect((await (await request.get('/sitemap.xml')).text()).match(/<loc>/g)).toHaveLength(allPagePaths().length);
  for (const path of ['/og.jpg', '/og/en.jpg', '/og/de.jpg', '/og/es.jpg', '/og/pt.jpg', '/og/fr.jpg', '/og/it.jpg', '/og/nl.jpg', '/og/pl.jpg', '/og/tr.jpg']) expect((await request.get(path)).headers()['content-type'], path).toBe('image/jpeg');
  const slashless = await request.get('/de', { maxRedirects: 0 });
  expect(slashless.status()).toBe(308);
  expect(slashless.headers().location).toBe('/de/');
  for (const [alias, canonical] of [['/en/', '/'], ['/en/audio-twin/?ref=old', '/audio-twin/?ref=old'], ['/EN/audio-twin/', '/audio-twin/'], ['/en/sitemap.xml', '/sitemap.xml']] as const) {
    const moved = await request.get(alias, { maxRedirects: 0 });
    expect(moved.status(), alias).toBe(308);
    expect(new URL(moved.headers().location ?? '', moved.url()).href, alias).toBe(new URL(canonical, moved.url()).href);
  }
  // Addresses from before the rebuild, when every page was a file.
  for (const [old, now] of [['/index.html', '/'], ['/de/index.html', '/de/'], ['/audio-twin/index.html', '/audio-twin/'], ['/fr/contact-audio-twin/index.html', '/fr/contact-audio-twin/']] as const) {
    const moved = await request.get(old, { maxRedirects: 0 });
    expect(moved.status(), old).toBe(308);
    expect(moved.headers().location, old).toBe(now);
  }
  const hostingAlias = await request.get('/de/audio-twin-not-showing/?via=alias', {
    headers: { host: 'wrapped-audio-twin.vercel.app' }, maxRedirects: 0,
  });
  expect(hostingAlias.status()).toBe(308);
  const hostingLocation = new URL(hostingAlias.headers().location ?? '');
  expect(hostingLocation.origin).toBe('https://wrappedaudiotwin.com');
  expect(hostingLocation.pathname).toBe('/de/audio-twin-not-showing/');
  for (const [path, destination] of [['/en/', '/'], ['/en/audio-twin/', '/audio-twin/'], ['/en/sitemap.xml', '/sitemap.xml']] as const) {
    const moved = await request.get(path, { headers: { host: 'wrapped-audio-twin.vercel.app' }, maxRedirects: 0 });
    expect(moved.status(), path).toBe(308);
    expect(moved.headers().location, path).toBe(`https://wrappedaudiotwin.com${destination}`);
  }
  expect(hostingLocation.search).toBe('?via=alias');

  const missing = await request.get('/no-such-page/');
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain(MESSAGES.en.notFound);
  expect((await request.get('/api/no-such-thing/')).status()).toBe(404);

  // The licences: one English page, linked from every legal notice, kept out of search results.
  const credits = await request.get('/credits/');
  expect(credits.status()).toBe(200);
  const creditsHtml = await credits.text();
  for (const part of ['GeoNames', 'creativecommons.org/licenses/by/4.0/', 'Natural Earth', '/fonts/OFL.txt', 'LICENSE-tesseract.js.md', 'noindex,follow']) expect(creditsHtml).toContain(part);
  for (const file of ['/fonts/OFL.txt', '/fonts/OFL-Figtree.txt', '/vendor/tesseract/LICENSE-tesseract.js.md']) expect((await request.get(file)).status(), file).toBe(200);
  expect((await request.get('/de/credits/')).status()).toBe(404);
  const favicon = await request.get('/favicon.ico');
  expect(favicon.status()).toBe(200);
  expect(favicon.headers()['content-type']).toMatch(/icon/);
  expect((await favicon.body()).subarray(0, 4).toString('hex'), 'an icon file').toBe('00000100');
  expect((await request.post('/api/entries/', { data: 'x'.repeat(40_000), headers: { 'content-type': 'application/json' } })).status()).toBe(413);
});

test('the site can be installed: manifest, icons and worker are served from its own origin', async ({ request }) => {
  const home = await (await request.get('/')).text();
  for (const tag of ['<link rel="manifest" href="/manifest.webmanifest"', '<link rel="apple-touch-icon" href="/apple-touch-icon.png"', '<meta name="apple-mobile-web-app-capable" content="yes"', '<meta name="mobile-web-app-capable" content="yes"', '<meta name="theme-color" content="#0e0e0e"']) expect(home).toContain(tag);

  const response = await request.get('/manifest.webmanifest');
  expect(response.headers()['content-type']).toContain('application/manifest+json');
  const manifest = await response.json() as Record<string, unknown> & { icons: { src: string; sizes: string; type: string; purpose: string }[] };
  expect(manifest).toMatchObject({ name: 'Wrapped Audio Twin', start_url: '/', scope: '/', display: 'standalone', background_color: '#0e0e0e', theme_color: '#0e0e0e' });
  expect(String(manifest.short_name).length).toBeGreaterThan(0);
  expect(manifest.icons.map((icon) => `${icon.sizes} ${icon.purpose}`).sort()).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
  const pngSize = (png: Buffer): string => `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
  for (const icon of manifest.icons) {
    const file = await request.get(icon.src);
    expect(file.status(), icon.src).toBe(200);
    expect(file.headers()['content-type'], icon.src).toBe(icon.type);
    expect(pngSize(await file.body()), icon.src).toBe(icon.sizes);
  }
  const apple = await request.get('/apple-touch-icon.png');
  expect(pngSize(await apple.body())).toBe('180x180');

  const worker = await request.get('/sw.js');
  expect(worker.status()).toBe(200);
  expect(worker.headers()['content-type']).toMatch(/javascript/);
  expect(worker.headers()['cache-control'], 'a new worker must reach installed apps').toBe('no-cache');
  const source = await worker.text();
  expect(source.split('\n').length).toBeLessThan(120);
  expect(source, 'the API is never handled').toContain("url.pathname.startsWith('/api/')");

  // Launching the installed app opens "/" without a referring page: the language rules still apply.
  const launched = await request.get('/', { maxRedirects: 0, headers: { 'sec-fetch-site': 'none', 'x-vercel-ip-country': 'DE', 'accept-language': 'en' } });
  expect(launched.status()).toBe(307);
  expect(launched.headers().location).toBe('/de/');
});

test('the service worker keeps the shell available offline and never handles /api/', async ({ page, context }) => {
  const problems = watch(page);
  await page.goto('/audio-twin/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.scope))).toBe(new URL('/', page.url()).href);
  // A page that is controlled by the worker: pages come through it, the API does not.
  expect((await page.reload())?.fromServiceWorker()).toBe(true);
  const answered = page.waitForResponse((r) => new URL(r.url()).pathname.startsWith('/api/me'));
  await page.evaluate(() => fetch('/api/me/', { headers: { authorization: 'Bearer test-key' } }).then((r) => r.status));
  expect((await answered).fromServiceWorker(), '/api/me/ with a key').toBe(false);
  const pulse = page.waitForResponse((r) => new URL(r.url()).pathname.startsWith('/api/pulse'));
  await page.evaluate(() => fetch('/api/pulse/'));
  expect((await pulse).fromServiceWorker(), '/api/pulse/').toBe(false);
  const stored = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) urls.push(new URL(request.url).pathname);
    return urls;
  });
  expect(stored).toContain('/audio-twin/');
  expect(stored.filter((url) => url.startsWith('/api/')), 'nothing from the API is cached').toEqual([]);

  // The installed app opens "/": once the worker has seen the home page, offline that opens too.
  await page.goto('/');
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('wat-v3')).keys()).map((r) => new URL(r.url).pathname)), 'the worker keeps the home page on the side').toContain('/');

  // Offline: a page seen before opens from the copy, a page never seen gets the offline page.
  await context.setOffline(true);
  await page.goto('/audio-twin/');
  await expect(page.locator('article h1')).toBeVisible();
  await page.goto('/');
  await expect(page.locator('main h1, main .say, main [data-view]').first(), 'the cached home, not the offline notice').toBeVisible();
  await expect(page.locator('main p:not([hidden])').filter({ hasText: /You are offline/ })).toHaveCount(0);
  await page.goto('/credits/');
  await expect(page.locator('main p:not([hidden])'), '/credits/ was never opened').toHaveText(/offline/i);
  await context.setOffline(false);

  // A fresh install of the worker removes the caches of an older version, and keeps the files of the builds.
  await page.evaluate(async () => {
    await caches.open('wat-from-an-older-version');
    await (await navigator.serviceWorker.getRegistration())?.unregister();
  });
  await page.close();
  const next = await context.newPage();
  await next.goto('/credits/');
  await next.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => next.evaluate(() => caches.keys())).not.toContain('wat-from-an-older-version');
  expect(await next.evaluate(() => caches.keys())).toContain('wat-v3');
  expect((await next.evaluate(() => caches.keys())).filter((name) => name.startsWith('wat-static-')).length, 'at most the two newest builds').toBeLessThanOrEqual(2);
  // Expected noise: the offline visits, and the 401 the fake key above earns.
  expect(problems.filter((message) => !/ERR_INTERNET_DISCONNECTED|status of 401/.test(message))).toEqual([]);
});

test('the notice and the policy are pages of their own, in every language, and the footer links to them off the home page', async ({ request }) => {
  for (const locale of LOCALES) {
    for (const slug of ['imprint', 'privacy'] as const) {
      const path = pagePath(locale, slug), response = await request.get(path);
      expect(response.status(), path).toBe(200);
      const html = await response.text();
      expect(html, path).toContain(`<link rel="canonical" href="${ORIGIN}${path}"`);
      expect(html, path).toContain('hallo@wrappedaudiotwin.com');
      expect(html, `${path}: indexable`).not.toContain('noindex');
      expect(html.match(/<h1[ >]/g), path).toHaveLength(1);
    }
    const guide = await (await request.get(pagePath(locale, 'audio-twin'))).text();
    for (const slug of ['imprint', 'privacy'] as const) expect(guide, `${locale}: the footer links to the ${slug}`).toContain(`href="${pagePath(locale, slug)}"`);
  }
});

test('"Install app" appears only where it can work, and says so in every language', async ({ browser }) => {
  // Six page loads with the WebGL stage on a CI runner without a GPU: more time than one load needs.
  test.slow();
  // Chrome, Edge and Android: the browser's own prompt, opened by the button.
  const chrome = await (await browser.newContext()).newPage();
  await chrome.goto('/');
  await expect(chrome.locator('#install')).toHaveCount(0);
  await chrome.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: () => { (window as unknown as { prompted: boolean }).prompted = true; return Promise.resolve(); } });
    dispatchEvent(event);
  });
  await chrome.locator('#install').click();
  expect(await chrome.evaluate(() => (window as unknown as { prompted?: boolean }).prompted)).toBe(true);
  await expect(chrome.locator('#install')).toHaveCount(0);
  await chrome.context().close();

  // iPhone and iPad: no prompt exists, so the button names the menu entry. Once opened from the home screen it is gone.
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  for (const locale of LOCALES) {
    const context = await browser.newContext({ userAgent: iphone });
    const page = await context.newPage();
    await page.goto(pagePath(locale), { waitUntil: 'load' });
    const hint = page.locator('#install-hint');
    // The footer sits at the end of the page, and the hint with it: bring it into view first, then ask whether it is seen.
    // Tried again as a whole: on a slow machine the page can still be settling when the button is pressed.
    await expect(async () => {
      if (!(await hint.isVisible())) await page.locator('#install').click();
      await expect(hint).toHaveText(MESSAGES[locale].installHint, { timeout: 3000 });
      await hint.scrollIntoViewIfNeeded({ timeout: 3000 });
      await expect(hint).toBeInViewport({ timeout: 3000 });
    }).toPass({ timeout: 45_000 });
    await context.close();
  }
  const home = await (await browser.newContext({ userAgent: iphone })).newPage();
  await home.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await home.goto('/');
  await expect(home.locator('footer #lang')).toBeVisible();
  await expect(home.locator('#install')).toHaveCount(0);
});

test('the bare address follows the visitor (country, then device); a prefix or a choice in the footer outranks it', async ({ browser, request }) => {
  // What the server answers at "/": the visitor's country first (the host reports it), then the device's language.
  const ask = (path: string, visitor: { country?: string; language?: string; cookie?: string }) => request.get(path, {
    maxRedirects: 0,
    headers: { 'accept-language': visitor.language ?? '', ...(visitor.country ? { 'x-vercel-ip-country': visitor.country } : {}), ...(visitor.cookie ? { cookie: visitor.cookie } : {}) },
  });
  for (const [visitor, to] of [
    [{ country: 'DE', language: 'en-US,en;q=0.9' }, '/de/'], [{ country: 'BR', language: 'en' }, '/pt/'], [{ country: 'MX' }, '/es/'], [{ country: 'FR', language: 'de' }, '/fr/'], [{ country: 'IT', language: 'en' }, '/it/'], [{ country: 'NL' }, '/nl/'], [{ country: 'PL', language: 'de' }, '/pl/'], [{ country: 'TR' }, '/tr/'],
    [{ country: 'CH', language: 'de-CH,de;q=0.9,fr;q=0.8' }, '/de/'], [{ language: 'pt-BR,pt;q=0.9' }, '/pt/'], [{ country: 'JP', language: 'ja,es;q=0.5' }, '/es/'],
    [{ country: 'US', language: 'en-US', cookie: 'NEXT_LOCALE=fr' }, '/fr/'],
  ] as const) {
    const moved = await ask('/', visitor);
    expect(moved.status(), JSON.stringify(visitor)).toBe(307);
    expect(moved.headers().location, JSON.stringify(visitor)).toBe(to);
    expect(moved.headers()['cache-control']).toBe('private, no-store');
  }
  for (const visitor of [{ country: 'US', language: 'de-DE,de;q=0.9' }, { country: 'JP', language: 'ja' }, {}, { country: 'DE', language: 'de-DE', cookie: 'NEXT_LOCALE=en' }]) {
    expect((await ask('/', visitor)).status(), `${JSON.stringify(visitor)} gets English`).toBe(200);
  }
  // Crawlers, including Google's URL inspection, get the English page at "/" whatever country they come from.
  for (const agent of ['Mozilla/5.0 (compatible; Googlebot/2.1)', 'Mozilla/5.0 (compatible; Google-InspectionTool/1.0)']) {
    const crawled = await request.get('/', { maxRedirects: 0, headers: { 'user-agent': agent, 'x-vercel-ip-country': 'DE', 'accept-language': 'de' } });
    expect(crawled.status(), agent).toBe(200);
    expect(crawled.headers().vary, 'the answer at "/" depends on the visitor, and says so').toMatch(/Accept-Language[\s\S]*Cookie/);
  }
  expect((await ask('/', { country: 'DE' })).headers().vary).toMatch(/Accept-Language/);
  expect((await ask('/?utm=x', { country: 'DE' })).headers().location, 'a query string survives').toBe('/de/?utm=x');
  expect((await request.get('/', { maxRedirects: 0, headers: { 'x-vercel-ip-country': 'DE', 'sec-fetch-site': 'same-origin' } })).status(), 'a click inside the site keeps the language being read').toBe(200);
  for (const path of ['/audio-twin/', '/fr/', '/es/contact-audio-twin/', '/credits/', '/api/pulse/']) expect((await ask(path, { country: 'DE', language: 'de-DE' })).status(), `${path} states its language`).toBe(200);

  const context = await browser.newContext({ locale: 'fr-FR' });
  const page = await context.newPage();
  const problems = watch(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/fr\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('#drop-title')).toHaveText(`${MESSAGES.fr.homeH1}: ${MESSAGES.fr.dropTitle}`);
  // A shared link names no language: it opens in the receiver's, with the view behind the "#" intact.
  await page.goto('/#/key');
  await expect(page).toHaveURL(/\/fr\/#\/key$/);
  await expect(page.locator('#key-title')).toHaveText(MESSAGES.fr.keyTitle);
  await expect(page.locator('[data-key-new]'), 'without a card: the way in is offered too').toHaveAttribute('href', '#/add');
  await page.goto('/de/#/key');
  await expect(page.locator('#key-title')).toHaveText(MESSAGES.de.keyTitle);
  await page.selectOption('#lang', 'es');
  await expect(page).toHaveURL(/\/es\/#\/key$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('#key-title'), 'the view stays open across languages').toHaveText(MESSAGES.es.keyTitle);
  await page.selectOption('#lang', 'en');
  await expect(page).toHaveURL(/localhost:\d+\/#\/key$/);
  await page.reload();
  await expect(page, 'English was chosen: the French device no longer moves the bare address').toHaveURL(/localhost:\d+\/#\/key$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  // Switching the language on a guide stays on that guide.
  await page.goto('/contact-audio-twin/');
  await expect(page.locator('article.guide h1')).toBeVisible();
  await page.selectOption('#lang', 'fr');
  await expect(page).toHaveURL(/\/fr\/contact-audio-twin\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  expect(problems).toEqual([]);
  await context.close();
});

test('a story poster can be downloaded before sending a search @phone', async ({ page }) => {
  const submitted: string[] = [];
  page.on('request', (request) => { if (request.method() === 'POST' && new URL(request.url()).pathname.startsWith('/api/')) submitted.push(request.url()); });
  await page.goto('/de/');
  await sixSteps(page);
  await page.locator('#next').click();
  await page.fill('#f-claim-a1', 'Neon Heron');
  await page.fill('#f-claim-a2', 'Paper Orbit');
  await page.getByText(MESSAGES.de.draftPoster, { exact: true }).click();
  const draftPoster = page.locator('.draft-poster');
  const poster = draftPoster.locator('#poster');
  await expect(poster).toBeVisible();
  // The card is made to be posted: the side with the twin's clues is up, and one tap turns it down.
  await expect(draftPoster.locator('[data-poster-clues]')).toBeChecked();
  await expect(poster).toHaveAttribute('alt', MESSAGES.de.storyAlt);
  await draftPoster.locator('[data-poster-clues]').uncheck();
  await expect(poster).toHaveAttribute('alt', MESSAGES.de.posterAlt);
  await draftPoster.locator('[data-poster-clues]').check();
  const [download] = await Promise.all([page.waitForEvent('download'), draftPoster.locator('[data-poster]').click()]);
  expect(download.suggestedFilename()).toMatch(/\.jpe?g$/);
  expect(await download.failure()).toBeNull();
  expect(submitted).toEqual([]);
});

test('without JavaScript the page stays readable', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('.static h1')).toHaveText(`${MESSAGES.en.homeH1} ${MESSAGES.en.dropTitle}`);
  await expect(page.locator('.static')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.static-intro h1')).toBeInViewport();
  await expect(page.locator('.static-intro [data-go]')).toBeInViewport();
  await page.goto('/pt/audio-twin/');
  await expect(page.locator('article h1')).toBeVisible();
  await context.close();
});


/**
 * The six steps of a new card. Typing a card is one screen now (place and two artists), so the long form is reached the way
 * anybody reaches it: from a card that is already started, through "Edit the card". The started card holds only a country
 * that is a guess, so a city typed afterwards brings its own, as it always did.
 */
async function sixSteps(page: Page, claim: object = { country: 'ES' }): Promise<void> {
  await page.evaluate((started) => sessionStorage.setItem('wat.draft', JSON.stringify({ claim: started, guessed: { claim: true, self: false } })), claim);
  if (page.url().includes('#/add')) await page.reload();
  else await page.evaluate(() => { location.hash = '#/add'; });
  await page.click('[data-full]');
}

interface Person { city: string; cc: string; age: number; sign: string }

async function skipStory(page: Page): Promise<void> {
  await expect(page.locator('.story')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.story')).toHaveCount(0);
}

/** Types in a card the way a person would, through all six steps. Returns the key the browser keeps. */
async function addCard(page: Page, me: Person, twin: Person): Promise<string> {
  await sixSteps(page);
  const place = async (id: string, typed: string): Promise<void> => {
    await page.fill(id, typed);
    const option = page.locator(`#cities option[value^="${typed}" i]`).first();
    await option.waitFor({ state: 'attached' });
    await page.fill(id, (await option.getAttribute('value')) ?? '');
    await page.locator(id).blur();
  };
  await place('#f-claim-place', twin.city);
  await expect(page.locator('#f-claim-country'), 'a known city brings its country along').toHaveValue(twin.cc);
  await page.fill('#f-claim-age', String(twin.age));
  await page.selectOption('#f-claim-sign', twin.sign);
  await page.click('#next');
  await page.fill('#f-claim-a1', 'Sigur Rós');
  await page.fill('#f-claim-genre', 'post-rock');
  await page.click('#next');
  await expect(page.locator('#f-claim-giftT')).toBeVisible();
  await page.click('#next');
  const lang = (await page.locator('html').getAttribute('lang')) as 'en' | 'de';
  await expect(page.locator('#next'), 'nothing about yourself is required: the step can be skipped').toHaveText(MESSAGES[lang].skipStep);
  await page.selectOption('#f-self-country', me.cc);
  await place('#f-self-place', me.city);
  await page.fill('#f-self-age', String(me.age));
  await page.selectOption('#f-self-sign', me.sign);
  await page.click('#next');
  await page.fill('#f-self-artists', 'Sigur Rós\nFat Freddy’s Drop');
  await page.fill('#f-self-genres', 'post-rock');
  await page.click('#next');
  await page.check('[data-k="consent"]');
  await page.click('#next');
  await expect(page).toHaveURL(/#\/saved$/);
  // What the saving earned is told as story panels: the twin (found or not yet), then the way back. Escape goes there.
  await expect(page.locator('.story, [data-feed], [data-twin-none]').first()).toBeVisible();
  // First the cards the search went through are counted (once there are any to count). Skip goes on to the answer.
  await page.locator('[data-searching] [data-reveal="skip"]').click({ timeout: 1500 }).catch(() => { /* nothing to count, or already over */ });
  await expect(page.locator('.story:not([data-searching]), [data-feed], [data-twin-none]').first()).toBeVisible();
  // No twin yet: the card to post and one question. Yes leads on to the people and the way back.
  const key = await page.evaluate(() => localStorage.getItem('wat.key'));
  expect(key).toBeTruthy();
  if (await page.locator('[data-twin-none]').isVisible()) {
    await expect(page.locator('[data-twin-none] #poster'), 'the card to post is drawn').toBeVisible();
    // Nobody listens alike yet: the page offers a note instead, and the way on. Otherwise yes leads to the people.
    if (!(await page.locator('[data-people-yes]').isVisible())) return key ?? '';
    await page.click('[data-people-yes]');
  }
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-story="done"]'), 'the last panel is the way back').toBeVisible({ timeout: 500 });
  }).toPass();
  await expect(page.locator('.keybox code')).toContainText(`/#/me?k=${key}`);
  return key ?? '';
}

test('two people type in their cards, find each other, and talk in a private chat only after two yeses', async ({ browser }) => {
  test.setTimeout(480_000);
  const reykjavik: Person = { city: 'Reykjav', cc: 'IS', age: 47, sign: 'virgo' }, wellington: Person = { city: 'Wellington', cc: 'NZ', age: 52, sign: 'pisces' };
  // Reduced motion: stories do not advance by themselves, so every step below happens when the test says so.
  const calm = { reducedMotion: 'reduce' } as const;
  const contextA = await browser.newContext({ locale: 'en-US', ...calm }), contextB = await browser.newContext({ locale: 'de-DE', ...calm });
  const a = await contextA.newPage(), b = await contextB.newPage();
  const problems = [...[a, b].map(watch)];
  await a.goto('/');
  await b.goto('/de/');

  const keyA = await addCard(a, wellington, reykjavik);
  // No address was typed into the form: it can still be left afterwards, and only a real one is taken.
  await a.fill('#notify-in', 'not an address');
  await a.click('[data-notify] button');
  await expect(a.locator('[data-notify] .status-live')).toHaveText(MESSAGES.en.errEmail);
  await a.fill('#notify-in', 'a@e2e.example');
  await a.click('[data-notify] button');
  await expect(a.locator('.notify')).toContainText(MESSAGES.en.mailWait('a@e2e.example'));
  await expect(a.locator('#notify-in')).toHaveCount(0);
  await a.click('[data-story="done"]');
  await expect(a.locator('.me h1'), 'alone so far: the search is open').toHaveText(MESSAGES.en.openTitle);
  // The invitation next to the poster is public: it carries neither the key nor anything from the card.
  // The card to post comes right after the headline. It is public: it carries neither the key nor anything about its owner.
  const invitation = a.locator('.panel.share');
  await expect(invitation.locator('[data-invite]')).toHaveText(MESSAGES.en.postCard);
  expect(await invitation.innerHTML()).not.toContain(keyA);
  await expect(a.locator('#poster'), 'the card is drawn, clue side up: that is what a twin recognises').toHaveAttribute('alt', MESSAGES.en.storyAlt);
  await expect(a.locator('[data-poster]')).toBeEnabled();
  await expect(a.locator('[data-refresh]'), 'nothing to press: the page looks by itself').toHaveCount(0);
  await expect(a.locator('[data-need-link]'), 'the card names one connection artist only, and the page asks for the card').toBeVisible();
  await expect(a.locator('[data-notify]'), 'so it is not asked for again').toHaveCount(0);
  await expect(a.locator('.tabs a'), 'Twin, People, Messages').toHaveCount(3);
  await expect(a.locator('.me .notify'), 'the address is stored and waits for its confirmation, with the way to send it again or correct it').toContainText(MESSAGES.en.mailWait('a@e2e.example'));
  await expect(a.locator('.me [data-mail-again], .me [data-mail-change]')).toHaveCount(2);
  await a.click('#mine');
  await expect(a.locator('.card-admin .mail-line'), 'the card says where the address stands; it is managed on the Twin tab only').toHaveText(MESSAGES.en.mailWait('a@e2e.example'));
  await expect(a.locator('.card-admin .notify')).toHaveCount(0);
  await a.click('.tabs [data-tab="me"]');

  await addCard(b, reykjavik, wellington);
  await expect(b.locator('.keybox code'), 'the private link keeps the language').toContainText('/de/#/me?k=');
  await expect(b.locator('[data-notify] h2')).toHaveText(MESSAGES.de.notifyTitle);
  // B's match was told right after saving, so the home shows it at once, and does not tell it again.
  await b.click('[data-story="done"]');
  await expect(b.locator('[data-yes]')).toBeVisible();
  await expect(b.locator('main')).toHaveAttribute('data-view', 'me');
  await expect(b.locator('.me h1')).toHaveText(MESSAGES.de.mutualTitle);
  await expect(b.locator('[data-notify] h2'), 'with a twin found, the mail is about the answer').toHaveText(MESSAGES.de.notifyAnswerTitle);
  await expect(b.locator('.facts li').first()).toBeVisible();
  await expect(b.locator('[data-summary]'), 'one line before the clues says how many fit and which card describes whom').toContainText(MESSAGES.de.clues.mutual);
  // A never left the page. It looks by itself once a minute; a reload stands in for the wait here.
  await a.reload();
  await expect(a.locator('.story')).toBeVisible();
  await a.keyboard.press('ArrowRight');
  await a.keyboard.press('Escape');
  await expect(a.locator('[data-yes]')).toBeVisible();
  await a.reload();
  await expect(a.locator('[data-yes]'), 'the story plays only once').toBeVisible();

  // One tap connects, as in the story: the button says that it opens a chat. Nothing opens until the twin says yes too.
  await expect(a.locator('[data-yes]')).toHaveText(MESSAGES.en.cn.yes);
  await a.click('[data-yes]');
  await expect(a.locator('[data-waiting]')).toHaveText(MESSAGES.en.cn.sent);
  await expect(a.locator('[data-chat]'), 'no chat until the twin says yes too').toHaveCount(0);
  await b.reload();
  await expect(b.locator('.link-card .quiet').first(), 'B sees first that A is open to a chat').toHaveText(MESSAGES.de.cn.text);
  await expect(b.locator('[data-notify]'), 'the answer is B\'s to give now: no mail is offered for it').toHaveCount(0);
  await b.click('[data-yes]');
  // Connecting is told as a story again.
  await skipStory(b);
  await expect(b.locator('[data-notify] h2'), 'without an address, the page offers to tell about new messages').toHaveText(MESSAGES.de.notifyChatTitle);
  await expect(b.locator('[data-chat]')).toBeVisible();
  await a.reload();
  await skipStory(a);
  await expect(a.locator('[data-chat]')).toBeVisible();

  // Coming back with the link on a fresh device, using the German hash from links already sent.
  const contextC = await browser.newContext(calm);
  const c = await contextC.newPage();
  await c.goto(`/#/ich?k=${keyA}`);
  await skipStory(c);
  await expect(c.locator('[data-chat]')).toBeVisible();
  await expect(c, 'the key leaves the address bar').toHaveURL(/#\/me$/);

  // The moment can be shared as a picture: drawn in the browser, nothing about either person but the music.
  await expect(a.locator('[data-share-found]')).toBeVisible();

  // The chat: a first line built from the shared music, read on the other side, then ended by "Block & report".
  await a.click('[data-chat]');
  await a.locator('[data-ice]').first().click();
  await a.click('[data-chat-send]');
  await expect(a.locator('.msg.mine')).toHaveCount(1);
  await expect(a.locator('.msg.mine [data-state]')).toHaveText(MESSAGES.en.chat.delivered);
  // Away from "my search", its link carries a dot for the message waiting there.
  await b.goto('/de/audio-twin/');
  await expect(b.locator('#mine .dot'), 'the header says that something waits').toBeVisible();
  await expect(b.locator('#mine'), 'and the count is in the name of the link').toHaveAttribute('aria-label', `${MESSAGES.de.manage}, ${MESSAGES.de.chat.unread(1)}`);
  await b.click('#mine');
  await expect(b.locator('.tabs [data-tab="messages"] .dot'), 'and the messages tab says where').toBeVisible();
  await expect(b.locator('[data-chat] .badge'), 'an unread message shows on the way in').toBeVisible();
  await b.click('[data-chat]');
  await expect(b.locator('.msg')).toHaveCount(1);
  await expect(b.locator('.msg.mine')).toHaveCount(0);
  await expect(a.locator('.msg.mine [data-state]'), 'the sender sees that it was read').toHaveText(MESSAGES.en.chat.seen, { timeout: 15_000 });
  await b.fill('[data-chat-input]', 'insta @e2e_b');
  await b.click('[data-chat-send]');
  await expect(b.locator('.chat .status-live')).toHaveText(MESSAGES.de.chat.refused);
  await b.click('[data-safety]');
  await b.click('[data-report]');
  await b.click('[data-block-sure]');
  await expect(b.locator('.chat')).toHaveCount(0);
  await expect(a.locator('.chat-ended'), 'the other side learns that it ended').toBeVisible({ timeout: 15_000 });

  // Editing keeps the card; deleting takes two clicks and removes it for good.
  await c.click('#mine');
  await expect(c.locator('.card-admin')).toBeVisible();
  await c.click('a[href="#/edit"]');
  // Changing a card starts with the card and more screenshots; this one has no connection card yet, and says so.
  await expect(c.locator('.quick #poster')).toBeVisible();
  await expect(c.locator('[data-need-link]')).toHaveText(MESSAGES.en.qNeedLink);
  await expect(c.locator('[data-quick-save]')).toHaveText(MESSAGES.en.saveChanges);
  await c.click('[data-full]');
  await expect(c.locator('#f-claim-place')).toHaveValue(/Reykjav/);
  await c.click('[data-back]');
  await expect(c.locator('.quick #poster')).toBeVisible();
  // The card's own screen has its way back too, to the search it came from.
  await c.click('.quick [data-back]');
  await expect(c).toHaveURL(/#\/me$/);
  await c.click('#mine');
  await c.click('[data-delete]');
  await expect(c.locator('[data-delete]')).toHaveText(MESSAGES.en.delSure);
  await expect(c.locator('[data-delete-warning]')).toHaveText(MESSAGES.en.delWarn);
  await c.click('[data-delete]');
  await expect(c.locator('h1')).toHaveText(MESSAGES.en.deleted);
  // With a twin on the page there is no "look again" button: the page looks by itself, here sped up by a reload.
  await b.reload();
  await expect(b.locator('.me h1'), 'the other person is searching again').toHaveText(MESSAGES.de.openTitle);
  await expect(b.locator('#refresh-status')).toHaveText('');

  expect(problems.flat()).toEqual([]);
  await Promise.all([contextA, contextB, contextC].map((context) => context.close()));
});

/** Fills in the card for the private comparison: the same form, five steps, nothing about contact. */
/** A card typed in through the API: its twin search finds nobody, its owner likes two shared artists. Returns the key. */
async function listedCard(request: APIRequestContext, alias: string, extra: object = {}): Promise<string> {
  const res = await request.post('/api/entries/', { data: {
    alias, lang: 'en', consent: { adult: true, store: true },
    self: { country: 'PT', place: { label: 'Porto', lat: 41.15, lon: -8.61 }, age: 31, artists: ['E2E Lantern', 'E2E Harbour', `${alias} Own`], genres: ['e2e folk'] },
    claim: { country: 'JP', age: 70, link: { artists: [`${alias} Twin One`, `${alias} Twin Two`] } },
    ...extra,
  } });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { token: string }).token;
}

const listOf = (items: string[]): string => new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(items);

test('no twin: two people who share artists find each other in the People feed, say hi, and talk in the same chat as twins', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const en = MESSAGES.en;
  const keyA = await listedCard(request, 'Elif'), keyB = await listedCard(request, 'Noor');
  const calm = { locale: 'en-US', reducedMotion: 'reduce' } as const;
  const contextA = await browser.newContext(calm), contextB = await browser.newContext(calm);
  const a = await contextA.newPage(), b = await contextB.newPage();
  const problems = [a, b].map(watch);

  // 1. Elif is alone so far: nobody to show, and no number that says how few there are.
  await a.goto(`/#/me?k=${keyA}`);
  await expect(a.locator('.me h1')).toHaveText(en.openTitle);
  await a.click('.tabs [data-tab="people"]');
  // Not shown yet and nobody to look at: no dead end, the switch to show herself is right there.
  await expect(a.locator('[data-ask-title]')).toHaveText(en.gateEmptyTitle);
  await expect(a.locator('[data-person]')).toHaveCount(0);
  // She shows herself from her card (the switch lives there).
  await a.click('#mine');
  await a.locator('[data-visible]').check();

  // 2. Noor first sees Elif and what they share, nothing else of her. Hi is behind the gate: "show me too".
  await b.goto(`/#/me?k=${keyB}`);
  await b.click('.tabs [data-tab="people"]');
  const first = b.locator('[data-person]');
  await expect(first).toHaveCount(1);
  await expect(first.locator('.name')).toContainText('Elif');
  await expect(first.locator('[data-shared] span:not(.with)')).toHaveText(['E2E Lantern', 'E2E Harbour']);
  await expect(first.locator('[data-reason]'), 'the shared names are listed: no line above them repeats the first').toHaveCount(0);
  await expect(first.locator('[data-open]'), 'no profile before showing oneself').toHaveCount(0);
  const gate = b.locator('[data-ask]');
  await expect(gate.locator('[data-ask-title]')).toHaveText(en.gateTitle);
  await gate.locator('[data-show-me]').click();
  await expect(gate.locator('[data-ask-title]')).toHaveText(en.gateOn);
  await expect(b.locator('[data-feed-end]'), 'the end has no counts').toContainText(en.feedEnd);

  // 3. Noor says hi: a tap is enough. Elif has not said hi yet, so it only says so.
  await b.locator('[data-person] [data-hi]').click();
  await expect(b.locator('[data-moment="said"]')).toContainText(en.feedSaidText('Elif'));
  await b.locator('[data-moment-next]').click();
  await expect(b.locator('[data-person] [data-hi-sent]')).toHaveText(en.feedHiDone);

  // 4. Elif finds Noor first in her People tab, with the ring of light, and says hi back: "You both said hi", then the chat.
  await a.reload();
  await expect(a.locator('.tabs [data-tab="people"] .dot'), 'the tab says that someone said hi').toBeVisible();
  await a.click('.tabs [data-tab="people"]');
  await expect(a.locator('[data-person]').first().locator('[data-waved]')).toHaveText(en.pplHiThem);
  await a.locator('[data-person]').first().locator('[data-hi]').click();
  await expect(a.locator('[data-moment="mutual"]')).toContainText(en.feedMutual);
  await a.locator('[data-moment-chat]').click();
  await expect(a.locator('.chat')).toBeVisible();
  await expect(a.locator('.chat')).not.toContainText('@');
  await a.locator('[data-chat-input]').fill('Hello Noor');
  await a.click('[data-chat-send]');
  await expect(a.locator('.msg.mine')).toHaveCount(1);

  // 5. The same chat as with a twin: it is in Noor's messages with an unread mark, and the dot is on the tab.
  await b.reload();
  await skipStory(b); // the mutual yes is told as a story to whoever was not there when it happened
  await expect(b.locator('.tabs [data-tab="messages"] .dot')).toBeVisible();
  await b.click('.tabs [data-tab="messages"]');
  await expect(b.locator('[data-chat-row][data-kind="person"] [data-unread]')).toBeVisible();
  await b.locator('[data-chat-row]').click();
  await expect(b.locator('.msg')).toHaveCount(1);
  await expect(b.locator('.chat')).not.toContainText('@');
  await b.keyboard.press('Escape');

  // 6. Searching sits behind the magnifier.
  await b.click('.tabs [data-tab="people"]');
  await b.locator('[data-search-toggle]').click();
  await b.locator('#ppl-q').fill('zzzz');
  await b.locator('#ppl-q').press('Enter');
  await expect(b.locator('[data-ppl-empty]')).toHaveText(en.pplNoHit);
  await b.locator('[data-search-toggle]').click();

  // 7. Hiding lives behind "...", takes two clicks and works both ways.
  await b.locator('[data-person] [data-more] summary').click();
  const hide = b.locator('[data-person] [data-hide]');
  await hide.click();
  await expect(hide).toHaveText(en.pplHideSure);
  await hide.click();
  await expect(b.locator('[data-person]')).toHaveCount(0);
  await a.reload();
  await a.click('.tabs [data-tab="people"]');
  await expect(a.locator('[data-person]')).toHaveCount(0);
  expect(problems.flat()).toEqual([]);
  await contextA.close(); await contextB.close();
});

test('the feed: a person\'s profile opens from the name, the card flips to what they look for, keys work', async ({ browser, request }) => {
  test.setTimeout(180_000);
  const en = MESSAGES.en;
  const keyR = await listedCard(request, 'Rui', { visible: true, bio: 'Fado at midnight', self: { country: 'PT', place: { label: 'Lisbon', lat: 38.72, lon: -9.14 }, age: 34, artists: ['E2E Lantern', 'E2E Harbour', 'Rui Own'], genres: ['e2e folk', 'fado'], joined: { y: 2016, m: 9 } } });
  const keyS = await listedCard(request, 'Sana', { visible: true });
  // Three people or more make a ranking.
  await listedCard(request, 'Tomé', { visible: true });
  await listedCard(request, 'Ula', { visible: true });
  const context = await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce' });
  const page = await context.newPage();
  const problems = watch(page);
  await page.goto(`/#/me?k=${keyS}`);
  await page.click('.tabs [data-tab="people"]');
  const rui = page.locator('[data-person]').filter({ hasText: 'Rui' });
  await expect(rui.locator('.cell b')).toHaveText('R');
  await expect(rui.locator('.name small')).toHaveText('34');
  await expect(rui.locator('[data-hide]'), 'hiding is behind the dots, not in the list').toBeHidden();
  // Keys: the feed has focus, arrow down moves one screen.
  await expect(page.locator('[data-feed]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-feed-end], [data-ask]').first()).toBeAttached();

  // The ranking comes first: who shares most. A row leads to that person's screen, which carries the place.
  await expect(page.locator('[data-top] h2')).toHaveText(/^Your top [3-5]$/);
  const firstRow = page.locator('[data-top-row]').first(), firstPair = await firstRow.getAttribute('data-top-row');
  await firstRow.click();
  await expect(page.locator(`[data-person="${firstPair}"]`)).toBeInViewport();
  await expect(page.locator(`[data-person="${firstPair}"] [data-rank]`)).toHaveText('#1');
  // Searching without typing: the artists most of them share are one tap away, and a search has no ranking.
  await page.click('[data-search-toggle]');
  await page.locator('[data-search-picks] .pick').first().click();
  await expect(page.locator('#ppl-q')).toHaveValue(/^E2E (Lantern|Harbour)$/);
  await expect(page.locator('[data-top]')).toHaveCount(0);
  await expect(rui).toBeAttached();
  await page.click('[data-search-toggle]');
  await expect(page.locator('[data-top]')).toBeAttached();

  // The card turns around: what Rui looks for, and whether Sana could be it.
  await rui.locator('[data-flip]').click();
  await expect(rui.locator('.flipcard.on')).toContainText('Rui Twin One');
  await expect(rui.locator('.flipcard.on'), 'never the second connection artist').not.toContainText('Rui Twin Two');
  await rui.locator('.flipcard .fpill').click();

  await rui.locator('[data-open]').click();
  await expect(page).toHaveURL(/#\/p\/[^/]+:[^/]+$/);
  const profile = page.locator('.profile-page [data-profile]');
  await expect(profile.locator('.profile-name')).toHaveText('Rui');
  await expect(profile.locator('[data-bio]')).toHaveText('Fado at midnight');
  await expect(profile.locator('[data-match]'), 'one sentence on why you fit').toHaveText(en.profMatchArtists(listOf(['E2E Lantern', 'E2E Harbour'])));
  await expect(profile.locator('[data-stats]')).toContainText(en.profSince('Sep 2016'));
  await expect(profile.locator('[data-stats]'), 'Lisbon to Porto, about 274 km, in steps of 50').toContainText(en.profDistance(300));
  const twin = profile.locator('[data-twin]');
  await expect(twin.locator('h2')).toHaveText(en.profLooking);
  await expect(twin, 'of the twin card only the first connection artist').toContainText('Rui Twin One');
  await expect(twin, 'never the twin\'s facts beside Rui\'s own').not.toContainText('Japan');
  await expect(profile.locator('[data-artists] li.chip-shared')).toHaveCount(2);
  await expect(profile.locator('[data-genres] li')).toHaveCount(2);
  await expect(profile).not.toContainText('@e2e-rui');
  await expect(profile.locator('[data-hi]'), 'one button').toHaveCount(1);
  await profile.locator('[data-hi]').click();
  await expect(profile.locator('[data-hi-sent]')).toHaveText(en.pplHiSent);
  await page.locator('[data-back]').click();
  await expect(page).toHaveURL(/#\/people$/);
  // One's own profile, exactly as others see it, behind one's own mark.
  await page.click('#mine');
  await expect(page.locator('.card-admin .profile-name')).toHaveText('Sana');
  await page.locator('[data-bio-input]').fill('Hello from Porto');
  await page.locator('[data-bio-save]').click();
  await expect(page.locator('.card-admin [data-bio]')).toHaveText('Hello from Porto');

  // A photo: drawn here as a 400×300 PNG, cropped and re-encoded in the browser, shown to Rui as well.
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 400; canvas.height = 300;
    const ctx = canvas.getContext('2d');
    if (ctx) { ctx.fillStyle = '#cded74'; ctx.fillRect(0, 0, 400, 300); ctx.fillStyle = '#f7948b'; ctx.fillRect(100, 50, 200, 200); }
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  });
  await page.locator('.card-admin [data-photo]').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.locator('.card-admin [data-avatar] img')).toHaveAttribute('src', /^data:image\/(webp|jpeg);base64,/);
  const ruiPage = await context.newPage();
  problems.push(...watch(ruiPage));
  // Same browser, so Sana's card is the one on this device: Rui's link asks before it replaces it.
  await ruiPage.goto(`/#/me?k=${keyR}`);
  await ruiPage.click('[data-switch-yes]');
  await ruiPage.click('.tabs [data-tab="people"]');
  const sana = ruiPage.locator('[data-person]').filter({ hasText: 'Sana' });
  await expect(sana.locator('.cell img'), 'the photo in the cell').toHaveAttribute('src', /^data:image\/(webp|jpeg);base64,/);
  await expect(sana.locator('[data-waved]'), 'Sana said hi first, so she comes first with the ring').toHaveText(en.pplHiThem);
  // Reporting the photo takes two clicks and hides Sana for good.
  await sana.locator('[data-open]').click();
  await expect(ruiPage.locator('.profile-page [data-avatar] img'), 'the full image on the profile').toBeVisible();
  await ruiPage.locator('.profile-page [data-more] summary').click();
  const report = ruiPage.locator('[data-report-photo]');
  await report.click();
  await expect(report).toHaveText(en.pplReportSure);
  await report.click();
  await expect(ruiPage).toHaveURL(/#\/people$/);
  await expect(ruiPage.locator('[data-person]').filter({ hasText: 'Sana' })).toHaveCount(0);
  expect(problems).toEqual([]);
  await context.close();
});

async function fillCompareCard(page: Page, me: Person, twin: Person): Promise<void> {
  const place = async (id: string, typed: string): Promise<void> => {
    await page.fill(id, typed);
    const option = page.locator(`#cities option[value^="${typed}" i]`).first();
    await option.waitFor({ state: 'attached' });
    await page.fill(id, (await option.getAttribute('value')) ?? '');
    await page.locator(id).blur();
  };
  await expect(page.locator('.flow .count')).toContainText(MESSAGES.en.stepOf(1, 5));
  await expect(page.locator('#f-claim-age-h'), 'the twin card’s age is not the listening age').toHaveText(MESSAGES.en.claimAgeHint);
  await place('#f-claim-place', twin.city);
  await page.fill('#f-claim-age', String(twin.age));
  await page.selectOption('#f-claim-sign', twin.sign);
  await page.selectOption('#f-claim-jm', '6');
  await page.selectOption('#f-claim-jy', '2019');
  await page.click('#next');
  await page.fill('#f-claim-a1', 'Sigur Rós');
  await page.fill('#f-claim-a2', 'Fat Freddy’s Drop');
  await page.click('#next');
  await page.click('#next');
  await page.selectOption('#f-self-country', me.cc);
  await place('#f-self-place', me.city);
  await page.fill('#f-self-age', String(me.age));
  await page.selectOption('#f-self-sign', me.sign);
  await page.selectOption('#f-self-jm', '6');
  await page.selectOption('#f-self-jy', '2019');
  await page.click('#next');
  await expect(page.locator('[data-scan="self"]'), 'the own Wrapped summary can be imported here').toBeAttached();
  await page.fill('#f-self-artists', 'Sigur Rós\nFat Freddy’s Drop');
  await expect(page.locator('#next')).toHaveText(MESSAGES.en.cmpUse);
  await page.click('#next');
  await expect(page).toHaveURL(/#\/compare$/);
}

test('two people compare their cards privately: the card travels in the link, nothing is sent to the server', async ({ browser }) => {
  const t = MESSAGES.en;
  const reykjavik: Person = { city: 'Reykjav', cc: 'IS', age: 47, sign: 'virgo' }, wellington: Person = { city: 'Wellington', cc: 'NZ', age: 52, sign: 'pisces' };
  const contextA = await browser.newContext({ reducedMotion: 'reduce' }), contextB = await browser.newContext({ reducedMotion: 'reduce' });
  const a = await contextA.newPage(), b = await contextB.newPage();
  const problems = [a, b].map(watch), sent: string[] = [];
  for (const page of [a, b]) page.on('request', (request) => { if (request.method() !== 'GET') sent.push(`${request.method()} ${request.url()}`); });

  await a.goto('/#/compare');
  await expect(a.locator('#cmp-title')).toHaveText(t.cmpTitle);
  await expect(a.locator('#cmp-title')).toBeFocused();
  await expect(a.locator('.compare')).toContainText(t.cmpNoMine);
  await a.fill('#cmp-in', 'https://example.org/not-a-comparison');
  await a.click('[data-cmpform] button[type=submit]');
  await expect(a.locator('[data-cmpform] .error')).toHaveText(t.cmpBad);
  await a.locator('a[href="#/compare/card"]').click();
  await fillCompareCard(a, wellington, reykjavik);
  const link = (await a.locator('.compare [data-copy]').getAttribute('data-copy')) ?? '';
  expect(link).toMatch(/^http:\/\/localhost:\d+\/#\/compare\?c=[A-Za-z0-9_-]+$/);

  // The other person opens the link: the card stays in the tab, the code leaves the address bar.
  await b.goto(link);
  await expect(b).toHaveURL(/#\/compare$/);
  await expect(b.locator('.compare')).toContainText(t.cmpHaveTheirs);
  await b.locator('a[href="#/compare/card"]').click();
  await fillCompareCard(b, reykjavik, wellington);
  await expect(b.locator('.cmp-verdict')).toContainText(t.cmpBoth);
  await expect(b.locator('.compare .link-card')).toHaveCount(2);
  await expect(b.locator('.compare .link-card .facts .s.disagree')).toHaveCount(0);
  await b.reload();
  await expect(b.locator('.cmp-verdict'), 'the comparison survives a reload within the tab').toContainText(t.cmpBoth);
  await b.click('[data-cmpclear]');
  await expect(b.locator('.cmp-verdict')).toHaveCount(0);
  await expect(b.locator('#cmp-in')).toBeVisible();

  // A link saved before the views got English names opens the same comparison.
  await b.goto(link.replace('#/compare', '#/vergleichen'));
  await expect(b.locator('.cmp-verdict')).toContainText(t.cmpBoth);
  expect(sent, 'no card ever leaves the browser').toEqual([]);
  expect(problems.flat()).toEqual([]);
  await contextA.close();
  await contextB.close();
});

test('the short way in: twin card, connection card, one box, saved; the star sign comes from a birthday that is never sent', async ({ page }) => {
  const problems = watch(page);
  const sent: string[] = [];
  page.on('request', (request) => { if (request.method() === 'POST') sent.push(request.postData() ?? ''); });
  await page.goto('/');
  await sixSteps(page);
  await page.fill('#f-claim-place', 'Reykjav');
  const option = page.locator('#cities option[value^="Reykjav" i]').first();
  await option.waitFor({ state: 'attached' });
  await page.fill('#f-claim-place', (await option.getAttribute('value')) ?? '');
  await page.locator('#f-claim-place').blur();
  await expect(page.locator('[data-save-now]'), 'saving is not offered on the first card').toHaveCount(0);
  await page.click('#next');
  await page.fill('#f-claim-a1', 'Sigur Rós');
  await page.click('[data-save-now]');
  // Only one box. Nothing about the person is asked.
  await expect(page.locator('[data-k="consent"]')).toBeVisible();
  await page.click('#next');
  await expect(page.locator('.error'), 'the box has to be ticked').toHaveText(MESSAGES.en.errConsentOne);
  // Going back leads to where the shortcut was taken, and the self steps are still there.
  await page.click('[data-back]');
  await expect(page.locator('#f-claim-a1')).toHaveValue('Sigur Rós');
  await page.click('#next');
  await page.click('#next');
  await expect(page.locator('#next')).toHaveText(MESSAGES.en.skipStep);
  await page.selectOption('#f-self-country', 'IS');
  await expect(page.locator('.warn'), 'same country as the twin').toHaveText(MESSAGES.en.sameCountry);
  await page.selectOption('#f-self-country', 'NZ');
  await expect(page.locator('.warn')).toHaveCount(0);
  await page.fill('#f-birthday', '1990-03-20');
  await expect(page.locator('#f-self-sign')).toHaveValue('pisces');
  await expect(page.locator('#f-self-age')).not.toHaveValue('');
  await page.fill('#f-birthday', '1990-03-21');
  await expect(page.locator('#f-self-sign')).toHaveValue('aries');
  await page.click('#next');
  await page.click('#next');
  await page.check('[data-k="consent"]');
  await page.click('#next');
  await expect(page).toHaveURL(/#\/saved$/);
  await expect(page.locator('[data-twin-none] #poster'), 'no twin yet: the card to post comes first').toBeVisible();
  await expect(page.locator('[data-twin-none] [data-invite]')).toHaveText(MESSAGES.en.postCard);
  expect(sent.join('\n'), 'the birthday itself is never sent').not.toContain('1990');
  expect(problems).toEqual([]);
});

test('the country guessed from the connection gives way to the city one types, while a chosen country holds', async ({ page }) => {
  await page.route(/\/api\/where\/?$/, (route) => route.fulfill({ json: { country: 'DE' } }));
  await page.goto('/');
  await sixSteps(page);
  await page.fill('#f-claim-place', 'Reykjavik');
  await page.click('#next');
  await page.fill('#f-claim-a1', 'Sigur Rós');
  await page.click('[data-save-now]');
  await page.click('[data-back]');
  await page.click('#next');
  await page.click('#next');
  await expect(page.locator('#f-self-country'), 'the connection says Germany').toHaveValue('DE');
  await page.fill('#f-self-place', 'Zürich');
  await page.locator('#f-self-place').blur();
  await expect(page.locator('#f-self-country'), 'a city of Switzerland corrects the guess').toHaveValue('CH');
  // Now the person chooses a country themselves: a city of another country does not override it.
  await page.selectOption('#f-self-country', 'DE');
  await page.fill('#f-self-place', 'Wien');
  await page.locator('#f-self-place').blur();
  await page.waitForTimeout(500);
  await expect(page.locator('#f-self-country')).toHaveValue('DE');
});

test('"my search" says when it cannot be loaded, lets you try again, and forgets a key the server does not know', async ({ page }) => {
  // A stored key takes the home page to "my search" by itself, so the key is there from the first moment and the
  // request is held back from the first moment too.
  await page.route(ME_LOOK, (route) => route.abort());
  await page.addInitScript(() => localStorage.setItem('wat.key', 'A'.repeat(43)));
  await page.goto('/#/me');
  await expect(page.locator('main [role="alert"]')).toBeVisible();
  await expect(page.locator('main h1'), 'named as its tab').toHaveText(MESSAGES.en.tabTwin);
  await page.unroute(ME_LOOK);
  await page.click('[data-refresh]');
  await expect(page.locator('[data-key-gone]')).toBeVisible();
  await expect(page.locator('main h1')).toHaveText(MESSAGES.en.keyGone);
  await expect(page.locator('[data-new-card]'), 'a card that is gone offers a new one').toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('wat.key'))).toBeNull();
});

test('a link whose key is unknown says the card is gone, asks once, and a cut-off link says what is wrong with it', async ({ page }) => {
  const looks: string[] = [];
  page.on('request', (req) => { if (req.url().includes('/api/me/')) looks.push(req.method()); });
  await page.goto(`/#/me?k=${'Q'.repeat(43)}`);
  await expect(page.locator('[data-key-gone]')).toBeVisible();
  await expect(page.locator('main h1')).toHaveText(MESSAGES.en.keyGone);
  await page.waitForTimeout(1500); // Next.js puts the opened address back into the bar: that must not ask again
  expect(looks, 'one request, not four').toHaveLength(1);
  await expect(page).toHaveURL(/#\/me$/);

  await page.goto('/#/me?k=wrongkey123');
  await page.reload();
  await expect(page.locator('.error')).toHaveText(MESSAGES.en.keyBad);
});

test('switching between the search tabs asks /api/me no extra time: "my search" has read the card, and the header takes its initials from there', async ({ page, request }) => {
  const tag = `T${Date.now().toString(36)}`;
  const token = await soloCard(request, tag);
  const looks: string[] = [];
  page.on('request', (req) => { if (req.method() === 'GET' && new URL(req.url()).pathname === '/api/me/') looks.push(req.url()); });
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), token);
  await page.goto('/#/me');
  await expect(page.locator('[data-tab="me"]')).toHaveAttribute('aria-current', 'page');
  // No name on the card: its first artist gives the letter.
  await expect(page.locator('#mine > span[aria-hidden]')).toHaveText(tag[0]!);
  for (const tab of ['messages', 'me'] as const) {
    await page.locator(`[data-tab="${tab}"]`).click();
    await expect(page.locator(`[data-tab="${tab}"]`)).toHaveAttribute('aria-current', 'page');
  }
  await page.locator('#mine').click();
  await expect(page).toHaveURL(/#\/card$/);
  // People asks for its list after the switch: a look the switch had started would have gone out before that answer.
  const listed = page.waitForResponse((res) => new URL(res.url()).pathname === '/api/me/people/');
  await page.locator('[data-tab="people"]').click();
  await listed;
  expect(looks, 'only the first look of "my search"').toHaveLength(1);
  // Away from the search the header looks itself once, for the dot on its mark.
  await page.goto('/#/pulse');
  await expect.poll(() => looks.length).toBe(2);
});

test('views behind the "#": legal texts, mail links, the old German addresses', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/#/privacy');
  await expect(page.locator('.legal-page h1')).toHaveText(/Privacy/);
  await page.goto('/de/#/datenschutz');
  await page.reload();
  await expect(page.locator('.legal-page h1')).toHaveText(/Datenschutz/);
  await page.locator('.legal a[href="#/imprint"]').click();
  await expect(page.locator('.legal-page')).toContainText('hallo@wrappedaudiotwin.com');
  await page.locator('.legal-page a[href="#/"]').click();
  await expect(page.locator('.drop')).toBeVisible();

  // An old or used mail link says so, and leads on instead of offering the same button again.
  await page.goto('/#/mail?c=not-a-real-code&do=stop');
  await page.reload();
  await expect(page.locator('h1')).toHaveText(MESSAGES.en.mailStopTitle);
  await page.click('[data-mailgo]');
  await expect(page.locator('h1')).toHaveText(MESSAGES.en.mailGoneTitle);
  await expect(page.locator('[data-mail-gone] .quiet')).toHaveText(MESSAGES.en.mailGoneStop);
  await expect(page.locator('[data-mailgo]')).toHaveCount(0);
  await expect(page.locator('[data-mail-gone] a.btn')).toHaveAttribute('href', '#/');
  await page.goto('/#/mail?c=not-a-real-code');
  await page.reload();
  await expect(page.locator('h1')).toHaveText(MESSAGES.en.mailOkTitle);
  await page.click('[data-mailgo]');
  await expect(page.locator('h1')).toHaveText(MESSAGES.en.mailGoneTitle);
  await expect(page.locator('[data-mail-gone] .quiet')).toHaveText(MESSAGES.en.mailGoneOk);
  await expect(page.locator('[data-mailgo]')).toHaveCount(0);
  await expect(page.locator('[data-mail-gone] a.btn'), 'without a card in this browser, the way back is the private link').toHaveAttribute('href', '#/key');
  await expect(page.locator('[data-mail-gone] a.btn'), 'and the button says what it does, not the title of that page').toHaveText(MESSAGES.en.keyOpen);
  // A link that works looks as before.
  await page.route('**/api/mail/', (route) => route.fulfill({ json: { state: 'ok' } }));
  await page.goto('/#/mail?c=a-real-code');
  await page.reload();
  await page.click('[data-mailgo]');
  await expect(page.locator('h1')).toHaveText(MESSAGES.en.mailConfirmed);
  await expect(page.locator('[data-mail-gone]')).toHaveCount(0);
  await page.unroute('**/api/mail/');

  // The state of the whole search: totals only, with the way into the form.
  await page.goto('/#/pulse');
  await page.reload();
  await expect(page.locator('.pulse .moment').first(), 'the state of the search has a view of its own').toBeVisible();
  await expect(page.locator('.pulse a.btn')).toHaveAttribute('href', '#/add');

  await page.goto('/#/me');
  await page.reload();
  await expect(page.locator('#key-title'), 'without a key, "my search" asks for the link').toBeVisible();
  await page.fill('#key-in', 'nonsense');
  await page.click('[data-keyform] button[type=submit]');
  await expect(page.locator('.error')).toHaveText(MESSAGES.en.keyBad);
  // Expected noise: the offline visits, and the 401 the fake key above earns.
  expect(problems.filter((p) => !/400|404/.test(p)), 'nothing but the expected failed request').toEqual([]);
});

test('guides open from the home page and lead back into the app', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/fr/');
  await page.locator('#guide').click();
  await expect(page).toHaveURL(/\/fr\/audio-twin\/$/);
  await expect(page.locator('main')).toHaveAttribute('data-view', 'guide');
  await expect(page.locator('article.guide h1')).toBeVisible();
  await page.locator('article a[href="/fr/audio-twin-match/"]').first().click();
  await expect(page.locator('article.match-demo details.case')).toHaveCount(4);
  await page.locator('article a[href="/fr/#/add"]').first().click();
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.fr.qPick);
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('[data-quick-save]'), 'nothing to send before a card was read').toHaveCount(0);
  await expect(page.locator('[data-open-wrapped]'), 'without screenshots: the way to Wrapped').toHaveAttribute('href', 'https://www.spotify.com/wrapped/');
  // Typing stays one link away, on one screen of its own; Back leads to the screenshots again.
  await page.click('[data-full]');
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.fr.tTitle);
  await page.click('[data-back]');
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.fr.qPick);

  // The home page is one task: the only guide link under the drop zone is the one under the stress test's number, to how the match works.
  await page.goto('/fr/');
  await expect(page.locator('.drop a[href^="/fr/"]')).toHaveAttribute('href', pagePath('fr', 'audio-twin-match'));
  await expect(page.locator('.drop a[href^="/fr/"]')).toHaveCount(1);
  await expect(page.locator('footer a.source')).toHaveAttribute('href', 'https://github.com/Abuarchiv/Wrapped-audio-twin');
  // The card checklist guide shows which cards to save, with our own pictures.
  await page.goto('/audio-twin-card-checklist/');
  await expect(page).toHaveURL(/\/audio-twin-card-checklist\/$/);
  const pictures = page.locator('article.guide img.clue-art');
  await expect(pictures).toHaveCount(3);
  for (const picture of await pictures.all()) {
    await picture.scrollIntoViewIfNeeded();
    await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth), 'the picture loads under the content policy').toBeGreaterThan(0);
  }
  expect(problems).toEqual([]);
});

test('home supports the screenshot picker and the manual form @phone', async ({ page }, testInfo) => {
  // Slow runners need more than the default, and a retry must not meet the card its first attempt saved (that one is
  // then a possible twin): every attempt has artists of its own.
  test.setTimeout(240_000);
  const run = testInfo.retry ? ` R${testInfo.retry}` : '';
  const problems = watch(page);
  const uploads: string[] = [];
  page.on('request', (request) => { if (request.method() === 'POST') uploads.push(request.url()); });
  // Stub text recognition so the test exercises the picker-to-form handoff without downloading an OCR model.
  await page.addInitScript((run) => {
    globalThis.Tesseract = {
      createWorker: async () => ({
        // The twin card and the connection card. The artists differ per screen size, so the runs of this test on a
        // desktop and on a phone never look like each other's twin.
        recognize: async () => ({ data: { text: `Your audio twin is close to\nBarcelona, Spain\nAge: Star sign:\n33 Virgo\nUsually listens: Joined Spotify:\nLate night June 2020\nHow you’re connected\nYou two hop from Quick ${innerWidth < 600 ? 'Phone' : 'Desk'}${run} One to Quick ${innerWidth < 600 ? 'Phone' : 'Desk'}${run} Two without missing a beat. 5 of your\ntop artists are the same.` } }),
      }),
    };
  }, run);
  // Someone who listens alike is already listed.
  const tag = `${(page.viewportSize()?.width ?? 1280) < 600 ? 'Phone' : 'Desk'}${run}`;
  const listed = await page.request.post('/api/entries/', { data: {
    alias: 'Quick Listener', contact: '', lang: 'en', consent: { adult: true, store: true }, visible: true,
    self: { country: 'PT', age: 31, artists: [`Quick ${tag} One`] }, claim: { country: 'JP', age: 70 },
  } });
  expect(listed.status()).toBe(201);
  await page.context().clearCookies();
  await page.goto('/');
  const home = page.locator('.drop');
  await expect(home.locator('h1')).toHaveText(`${MESSAGES.en.homeH1}: ${MESSAGES.en.dropTitle}`);
  // The first screen is the task. The page goes on below it, and its last screen offers the task again.
  const first = home.locator('.moment').first();
  await expect(first.getByRole('button', { name: MESSAGES.en.dropPick })).toBeInViewport();
  // Beside the button that opens the gallery the first screen says that the pictures stay on the device; screen readers also hear which pictures to choose.
  await expect(first.locator('[data-stays]')).toHaveText(MESSAGES.en.front.stays);
  await expect(first.locator('#drop-promise')).toHaveText(MESSAGES.en.dropPromise);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await first.locator('[data-next]').click();
  await expect(home.locator('.moment').nth(1), 'the way down leads to the next moment, which arrives').toHaveClass(/\bin\b/);
  await expect(home.locator('.moment').nth(1)).toBeInViewport();
  await expect(home.locator('.finale').getByRole('button', { name: MESSAGES.en.dropPick })).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no moment is wider than the screen').toBe(true);
  await page.evaluate(() => scrollTo(0, 0));

  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    first.getByRole('button', { name: MESSAGES.en.dropPick }).click(),
  ]);
  await chooser.setFiles({ name: 'not-an-image.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') });
  await expect(home.getByRole('status')).toHaveText(MESSAGES.en.dropNoImage);
  await expect(home).toBeVisible();
  await first.getByRole('link', { name: MESSAGES.en.dropType }).click();
  await expect(page.locator('#flow-title')).toBeFocused();
  await page.click('[data-back]');
  await expect(home).toBeVisible();

  const input = home.locator('input[type="file"]');
  await input.setInputFiles({
    name: 'test.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfYQAAAAASUVORK5CYII=', 'base64'),
  });
  await expect(page).toHaveURL(/#\/add$/);
  // What the screenshots said is told back as a short story first; it then hands over to the form by itself. Where the browser
  // can only draw the scene in software (a CI runner) the page keeps it dark and tells no story: the one screen comes at once.
  await expect(page.locator('.reveal .say, .quick').first()).toBeVisible({ timeout: 30_000 });
  if (await page.locator('.reveal .say').count()) await expect(page.locator('.reveal .say')).toContainText('Barcelona');
  // Then one screen: the card as it will be posted, and one button. The form is only for corrections.
  // (The story has a panel per clue; without a graphics card each one takes its time.)
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.en.qTitle, { timeout: 60_000 });
  await expect(page.locator('.quick #poster')).toBeVisible();
  // The key at the card's corner gives it another look: another picture, the same side up.
  const firstLook = await page.locator('.quick #poster').getAttribute('src');
  const cardBox = await page.locator('.quick .pcard-in').boundingBox(), keyBox = await page.locator('[data-poster-look]').boundingBox();
  expect(keyBox?.x ?? 0, 'the key stands beside the card, never on what is printed there').toBeGreaterThanOrEqual((cardBox?.x ?? 0) + (cardBox?.width ?? Infinity) - 1);
  await page.click('[data-poster-look]');
  await expect(page.locator('.quick #poster'), 'another look is another picture').not.toHaveAttribute('src', firstLook ?? '');
  await expect(page.locator('.quick #poster')).toHaveAttribute('alt', MESSAGES.en.storyAlt);
  await page.click('[data-full]');
  await expect(page.locator('#f-claim-country')).toHaveValue('ES');
  await expect(page.locator('#f-claim-age')).toHaveValue('33');
  await page.click('[data-back]');
  expect(uploads.filter((url) => !new URL(url).pathname.startsWith('/api/')), 'the picked pictures stay on the device').toEqual([]);
  await page.click('[data-quick-save]');
  await expect(page).toHaveURL(/#\/saved$/);
  expect(uploads.filter((url) => !new URL(url).pathname.startsWith('/api/')), 'only the card that was read is sent, never a picture').toEqual([]);
  // No twin yet: the card to post, and the question about people who listen alike.
  await expect(page.locator('[data-twin-none] h1')).toHaveText(MESSAGES.en.revTwinNone);
  await expect(page.locator('[data-twin-none] #poster')).toBeVisible();
  await expect(page.locator('[data-twin-none] [data-invite]')).toHaveText(MESSAGES.en.postCard);
  await expect(page.locator('[data-twin-none] [data-poster-clues]'), 'only the card, no switch').toHaveCount(0);
  await page.click('[data-people-yes]');
  await expect(page.locator('[data-feed] .screen').first(), 'the first person shares the artist of the connection card').toContainText(`Quick ${tag} One`);
  await expect(page.locator('[data-feed] [data-ask]'), 'yes already listed this card: no second question').toHaveCount(0);
  expect(problems).toEqual([]);
});

test('this device keeps every card it made, and a wiped browser storage gets the card back from the cookie', async ({ page }) => {
  const card = (alias: string, artist: string) => ({
    alias, contact: '', lang: 'en', consent: { adult: true, store: true },
    self: { country: 'PT', place: { label: 'Porto', lat: 41.15, lon: -8.61 }, age: 31, artists: [`${artist} Own`], genres: ['e2e folk'] },
    claim: { country: 'JP', age: 70, link: { artists: [`${artist} Twin One`, `${artist} Twin Two`] } },
  });
  // page.request shares the browser's cookies, like the form does.
  const make = async (alias: string): Promise<string> => {
    const res = await page.request.post('/api/entries/', { data: card(alias, `E2E Device ${alias}`) });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { token: string }).token;
  };
  const first = await make('Elif'), second = await make('Noor');
  const stored = (): Promise<string | null> => page.evaluate(() => localStorage.getItem('wat.key'));
  // The cookie of the card made last is on this device already, so the link to the first card asks too.
  await page.goto(`/#/me?k=${first}`);
  await page.click('[data-switch-yes]');
  await expect.poll(stored).toBe(first);
  await expect(page.locator('.me')).toBeVisible();
  await page.goto(`/#/me?k=${second}`); // this device knows it: no question
  await expect.poll(stored).toBe(second);
  await page.goto('/#/card');

  // The first card is still here: one row switches to it.
  const other = page.locator('[data-other-card]');
  await expect(other).toHaveText(MESSAGES.en.otherCard('Elif'));
  await other.click();
  await expect.poll(stored).toBe(first);

  // The browser forgets everything a page stored (Safari does after seven days): the server's cookie brings the card back.
  await page.evaluate(() => localStorage.clear());
  await page.reload(); // a later visit: nothing of the page's own memory is left
  await expect(page.locator('[data-logout]')).toBeVisible();
  await expect.poll(stored).toBe(first);

  // Signing out of one card shows the other one that this device still knows.
  await page.evaluate((keys) => localStorage.setItem('wat.keys', JSON.stringify(keys)), [first, second]);
  // The first click only warns, with the copy button right there; the key stays until the second one.
  await page.locator('[data-logout]').click();
  await expect(page.locator('[data-logout-warning]')).toContainText(MESSAGES.en.logoutWarn);
  await expect(page.locator('[data-copy-armed]')).toBeVisible();
  expect(await stored()).toBe(first);
  await page.locator('[data-logout]').click();
  await expect.poll(stored).toBe(second);
  await expect(page).toHaveURL(/#\/card$/);
});

test('right after saving, a card that might be the twin comes first, and claiming it takes one tap: the answer is already on one\'s own connection card', async ({ page, request }) => {
  const problems = watch(page);
  const tag = `C${Date.now().toString(36)}`, one = `${tag} Paper Orbit`, two = `${tag} Neon Heron`;
  const post = async (data: object): Promise<string> => {
    const res = await request.post('/api/entries/', { data: { lang: 'en', consent: { adult: true, store: true }, ...data } });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { token: string }).token;
  };
  // Xavi's card describes Una closely enough to offer it, too loosely to count as a match.
  await post({ self: { country: 'FR', age: 44 }, claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', link: { artists: [one, two] } } });
  const una = await post({ self: { country: 'DE', age: 29, sign: 'pisces' }, claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 50, link: { artists: [two, one] } } });
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), una);
  await page.goto('/#/saved');
  await expect(page.locator('[data-searching] .numeral'), 'before the answer: the cards the search went through, counted').toBeVisible();
  await expect(page.locator('[data-searching] .lede')).toHaveText(MESSAGES.en.searchAmong);
  await expect(page.locator('[data-twin-none] h1')).toHaveText(MESSAGES.en.candTitle);
  // His card typed Paper Orbit first, hers Neon Heron: the offer shows the one she typed first, and her other one answers.
  const card = page.locator('[data-twin-none] .link-card', { hasText: two });
  await expect(card, 'the other artist of her own connection card is the answer').toContainText(MESSAGES.en.candOwnAsk(two, one));
  // Of what his card says about her, only what she typed herself: her country, age and sign, not the Berlin she left out.
  await expect(card).toContainText(MESSAGES.en.candEcho);
  await expect(card.locator('.facts li')).toHaveCount(3);
  await expect(card, 'a place she did not type').not.toContainText('Berlin');
  await expect(card.locator('input'), 'nothing to type').toHaveCount(0);
  await card.locator('[data-cand-yes]').click();
  await expect(page.locator('.story'), 'claimed: the match story begins').toBeVisible();
  expect(problems).toEqual([]);
});

// Facts of their own for each test below: the site is shared, and cards that say the same about the same person make each
// other weaker evidence.
const offeredTo = async (request: APIRequestContext, tag: string, xavi: string[], una: string[], facts: { country: string; place: { label: string; lat: number; lon: number }; age: number; sign: string }): Promise<string> => {
  const post = async (data: object): Promise<string> => {
    const res = await request.post('/api/entries/', { data: { lang: 'en', consent: { adult: true, store: true }, ...data } });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { token: string }).token;
  };
  await post({ self: { country: 'FR', age: 44 }, claim: { ...facts, link: { artists: xavi } } });
  return post({ self: { country: facts.country, age: facts.age, sign: facts.sign }, claim: { country: 'FR', age: 50, ...(una.length ? { link: { artists: una } } : {}) } });
};

test('the check question shows the artist one\'s own card names and asks for the other, whichever way round either card typed the pair', async ({ page, request }) => {
  const problems = watch(page);
  const tag = `Q${Date.now().toString(36)}`, one = `${tag} Paper Orbit`, two = `${tag} Neon Heron`;
  // Xavi typed Neon Heron first. Una typed only Paper Orbit of her connection card, so nothing is filled in: she is shown
  // Paper Orbit, which she typed, and types the other one.
  const una = await offeredTo(request, tag, [two, one], [one], { country: 'IT', place: { label: 'Turin', lat: 45.07, lon: 7.69 }, age: 37, sign: 'aries' });
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), una);
  await page.goto('/#/saved');
  const card = page.locator('.link-card', { has: page.locator('[data-cand-yes]') });
  await expect(card).toContainText(MESSAGES.en.candAsk(one));
  await expect(card, 'the answer is never shown').not.toContainText(two);
  const input = card.locator('input');
  await input.fill(`${tag} Lone Star`);
  await card.locator('[data-cand-yes]').click();
  await expect(card).toContainText(MESSAGES.en.candWrong);
  await input.fill(two);
  await card.locator('[data-cand-yes]').click();
  await expect(page.locator('.story'), 'claimed: the match story begins').toBeVisible();
  expect(problems).toEqual([]);
});

test('a twin who typed no connection card is shown no artist and asked for both, in any order', async ({ page, request }) => {
  const problems = watch(page);
  const tag = `P${Date.now().toString(36)}`, one = `${tag} Paper Orbit`, two = `${tag} Neon Heron`;
  const una = await offeredTo(request, tag, [one, two], [], { country: 'NO', place: { label: 'Bergen', lat: 60.39, lon: 5.32 }, age: 41, sign: 'libra' });
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), una);
  await page.goto('/#/saved');
  const card = page.locator('.link-card', { has: page.locator('[data-cand-yes]') });
  await expect(card).toContainText(MESSAGES.en.candPairAsk);
  await expect(card, 'neither artist is shown').not.toContainText(one);
  await expect(card).not.toContainText(two);
  const [first, second] = [card.locator('input').first(), card.locator('input').nth(1)];
  // One artist alone is not enough: the button waits for both.
  await first.fill(two);
  await expect(card.locator('[data-cand-yes]')).toBeDisabled();
  await second.fill(`${tag} Lone Star`);
  await card.locator('[data-cand-yes]').click();
  await expect(card).toContainText(MESSAGES.en.candPairWrong);
  await second.fill(one);
  await card.locator('[data-cand-yes]').click();
  await expect(page.locator('.story'), 'claimed: the match story begins').toBeVisible();
  expect(problems).toEqual([]);
});

test('one-way twin: a card that describes someone else\'s own details is offered as "a card describes you", the song check opens it, the card\'s owner hears nothing before and still has to say yes', async ({ browser, request }) => {
  const tag = `W${Date.now().toString(36)}`, song = `${tag} Afterlight`;
  const post = async (data: object): Promise<string> => {
    const res = await request.post('/api/entries/', { data: { lang: 'en', consent: { adult: true, store: true }, ...data } });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { token: string }).token;
  };
  // Gus's Wrapped describes Olga. Olga's own Wrapped describes somebody else, so her connection card is another one.
  const gus = await post({
    self: { country: 'IS', age: 41 },
    claim: { country: 'NZ', place: { label: 'Wellington', lat: -41.29, lon: 174.78 }, age: 37, sign: 'aquarius', listen: 'morning', joined: { y: 2011, m: 3 }, link: { artists: [`${tag} Neon Heron`, `${tag} Paper Orbit`], shared: 7, genre: 'Indie' }, gift: { title: song, artist: `${tag} Neon Heron`, plays: 40 } },
  });
  const olga = await post({
    alias: 'Olga',
    self: { country: 'NZ', place: { label: 'Wellington', lat: -41.3, lon: 174.8 }, age: 37, sign: 'aquarius', listen: 'morning', joined: { y: 2011, m: 3 } },
    claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 31, link: { artists: [`${tag} Trueno`, `${tag} Kacey`], shared: 5, genre: 'Latin R&B' } },
  });
  const open = async (key: string, view: string) => {
    const context = await browser.newContext({ baseURL: `http://localhost:${Number(process.env.E2E_PORT) || 4391}` });
    const page = await context.newPage();
    const problems = watch(page);
    await page.addInitScript((k) => localStorage.setItem('wat.key', k), key);
    await page.goto(view);
    return { page, problems };
  };

  // Gus is told nothing: nobody has said that the card is theirs.
  const a = await open(gus, '/#/me');
  await expect(a.page.locator('.me h1')).toHaveText(MESSAGES.en.openTitle);
  await expect(a.page.locator('.link-card')).toHaveCount(0);

  // Olga is told that a card describes someone like her, not that her twin is here, and is asked for the gifted song.
  const b = await open(olga, '/#/saved');
  await expect(b.page.locator('[data-twin-none] h1')).toHaveText(MESSAGES.en.candOneTitle);
  const card = b.page.locator('[data-twin-none] .link-card');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(MESSAGES.en.candSongAsk);
  await expect(card, 'nothing of the card\'s music is shown').not.toContainText(tag);
  await card.locator('input').fill(`${tag} Neon Heron`);
  await card.locator('[data-cand-yes]').click();
  await expect(card.locator('.status-live'), 'an artist is not the song').toHaveText(MESSAGES.en.candSongWrong);
  await card.locator('input').fill(song.toLowerCase());
  await card.locator('[data-cand-yes]').click();
  await expect(b.page.locator('.story'), 'claimed: the story of the pair begins').toBeVisible();
  await b.page.keyboard.press('Escape');

  // Now Gus sees her, as he would see anyone who says "that is me", and the chat still waits for both.
  await a.page.reload();
  await skipStory(a.page);
  await expect(a.page.locator('.me h1')).toHaveText(MESSAGES.en.outboundTitle);
  await expect(a.page.locator('[data-chat]')).toHaveCount(0);
  await a.page.click('[data-yes]');
  await expect(a.page.locator('[data-waiting]')).toHaveText(MESSAGES.en.cn.sent);
  await expect(a.page.locator('[data-chat]'), 'no chat until she says yes to being contacted').toHaveCount(0);
  await b.page.goto('/#/me');
  await b.page.reload();
  await expect(b.page.locator('[data-chat]'), 'her answer is a yes to the pair, not yet to being contacted').toHaveCount(0);
  await b.page.click('[data-sharenow]');
  await skipStory(b.page); // both are in: connecting is told as a story
  await expect(b.page.locator('[data-chat]')).toBeVisible();
  expect([...a.problems, ...b.problems]).toEqual([]);
});

test('one-way twin: one page with a card of the twin\'s own connection card and a card that only describes her keeps the two apart, and never says "your twin" over the second', async ({ page, request }) => {
  const problems = watch(page);
  const tag = `M${Date.now().toString(36)}`, one = `${tag} Paper Orbit`, two = `${tag} Neon Heron`, song = `${tag} Afterlight`;
  const post = async (data: object): Promise<string> => {
    const res = await request.post('/api/entries/', { data: { lang: 'en', consent: { adult: true, store: true }, ...data } });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { token: string }).token;
  };
  const where = { country: 'IS', place: { label: 'Reykjavik', lat: 64.15, lon: -21.94 }, age: 33, sign: 'leo', listen: 'latenight', joined: { y: 2014, m: 8 } };
  // Xavi's card is her own connection card (loose: only what the page shows, so the artist question), Gus's is another one.
  await post({ self: { country: 'FR', age: 44 }, claim: { country: 'IS', age: 33, sign: 'leo', link: { artists: [one, two] } } });
  await post({ self: { country: 'ES', age: 40 }, claim: { ...where, link: { artists: [`${tag} Zeta Moon`, `${tag} Yarrow Hill`], shared: 7, genre: 'Indie' }, gift: { title: song, artist: `${tag} Zeta Moon`, plays: 40 } } });
  const mia = await post({
    self: { ...where, place: { label: 'Reykjavik', lat: 64.2, lon: -21.9 } },
    claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 50, link: { artists: [two, one] } },
  });
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), mia);
  for (const [view, heading] of [['/#/saved', '[data-twin-none] h1'], ['/#/me', '.me h1']] as const) {
    await page.goto(view);
    await expect(page.locator(heading), 'one offer of the second kind: the page does not claim a twin').toHaveText(MESSAGES.en.candOneTitle);
    const panels = page.locator('section.panel', { has: page.locator('.link-card') });
    await expect(panels).toHaveCount(2);
    // The offer shows the artist she typed first, Neon Heron, and her other one answers.
    await expect(panels.nth(0)).toContainText(MESSAGES.en.candOwnAsk(two, one));
    await expect(panels.nth(0)).not.toContainText(MESSAGES.en.candSongAsk);
    await expect(panels.nth(1)).toContainText(MESSAGES.en.candOneText);
    await expect(panels.nth(1)).toContainText(MESSAGES.en.candSongAsk);
    await expect(panels.nth(1), 'nothing of the card\'s music is shown').not.toContainText(tag);
    await expect(page.getByText(MESSAGES.en.candTitle), 'no "twin" question anywhere above a card that only describes her').toHaveCount(0);
  }
  expect(problems).toEqual([]);
});

test('pictures that show no twin card say so above the card, and never leave an old card behind @phone', async ({ page }) => {
  const problems = watch(page);
  const BARCELONA = 'Your audio twin is close to\nBarcelona, Spain\nAge: Star sign:\n33 Virgo\nUsually listens: Joined Spotify:\nLate night June 2020';
  const OTHER = 'Your audio twin is close to\nLisbon, Portugal\nAge: Star sign:\n41 Leo\nUsually listens: Joined Spotify:\nMorning May 2019';
  const SUMMARY = 'a iE 2\nTop Artists Top Songs\n1 Lana Del Rey 1 Loser\n2 Tame Impala 2 Fameisa Gun\n3 A$AP Rocky 3 Rendezvous\n4 Tyler,The Creator 4 E85\n5 Don Toliver 5 Brooklyn Baby\nMinutes Listened Top Genre\n46,187 Pop Rap';
  await page.addInitScript(() => {
    (globalThis as unknown as { shot: string }).shot = '';
    globalThis.Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: (globalThis as unknown as { shot: string }).shot } }) }) };
  });
  const png = { name: 'card.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfYQAAAAASUVORK5CYII=', 'base64') };
  const read = async (text: string, via: string): Promise<void> => {
    await page.evaluate((shot) => { (globalThis as unknown as { shot: string }).shot = shot; }, text);
    await page.setInputFiles(via, png);
  };
  const place = (): Promise<string> => page.evaluate(() => (JSON.parse(sessionStorage.getItem('wat.draft') ?? '{"claim":{}}') as { claim: { place?: string } }).claim.place ?? '');
  await page.goto('/#/add');
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.en.qPick);
  await read(BARCELONA, '[data-scan=claim]');
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.en.qTitle, { timeout: 60_000 });
  await expect(page.locator('[data-quick-save]')).toBeVisible();

  // Another kind of Wrapped card: the message stands above the card, not as a line under the buttons.
  await read(SUMMARY, '[data-scan=claim]');
  await expect(page.locator('[data-scan-problem]')).toHaveText(MESSAGES.en.scanNone);
  // Another twin card replaces the old twin instead of leaving it in place, and clears the message.
  await read(OTHER, '[data-scan=claim]');
  await expect.poll(place).toContain('Lisbon');
  await expect(page.locator('[data-scan-problem]')).toHaveCount(0);

  // Pictures dropped on the home page are a new card: unreadable ones leave no old card, also after a reload.
  await page.goto('/');
  await read(SUMMARY, '.drop input[type="file"]');
  await expect(page.locator('[data-scan-problem]')).toHaveText(MESSAGES.en.scanNone, { timeout: 60_000 });
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.en.qPick);
  await expect(page.locator('[data-quick-save]'), 'no card, no button').toHaveCount(0);
  await expect(page.locator('[data-full]')).toHaveText(MESSAGES.en.qType);
  expect(await place()).toBe('');
  await page.reload();
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.en.qPick);
  await expect(page.locator('[data-quick-save]')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('a link with the key of a card this device does not know asks before it swaps the card, and "keep" changes nothing', async ({ page, request }) => {
  const card = (alias: string) => ({
    alias, contact: '', lang: 'en', consent: { adult: true, store: true },
    self: { country: 'PT', place: { label: 'Porto', lat: 41.15, lon: -8.61 }, age: 31, artists: [`E2E Swap ${alias} Own`], genres: ['e2e folk'] },
    claim: { country: 'JP', age: 70, link: { artists: [`E2E Swap ${alias} One`, `E2E Swap ${alias} Two`] } },
  });
  // The page's own request context shares its cookies, like the form does; the other one is somebody else's browser.
  const make = async (who: typeof request, alias: string): Promise<string> => ((await (await who.post('/api/entries/', { data: card(alias) })).json()) as { token: string }).token;
  const mine = await make(page.request, 'Mine'), theirs = await make(request, 'Theirs');
  const stored = (): Promise<string | null> => page.evaluate(() => localStorage.getItem('wat.key'));
  await page.goto(`/#/me?k=${mine}`);
  await expect.poll(stored).toBe(mine);
  await page.goto(`/#/me?k=${theirs}`);
  await expect(page.locator('[data-switch]')).toContainText(MESSAGES.en.switchTitle);
  await expect(page.locator('[data-switch-no]'), 'a dialog takes the focus, on the answer that changes nothing').toBeFocused();
  await expect(page.locator('main'), 'and the page behind it waits').toHaveAttribute('inert', '');
  await expect(page).toHaveURL(/#\/me$/);
  await page.click('[data-switch-no]');
  await expect(page.locator('[data-switch]')).toHaveCount(0);
  expect(await stored()).toBe(mine);
  await page.goto('/#/card');
  await page.goto(`/#/me?k=${theirs}`);
  await page.click('[data-switch-yes]');
  await expect.poll(stored).toBe(theirs);
});

test('an address that has used up its mail limit says so on the first screen of a new card, and the form stays', async ({ browser, request }) => {
  test.setTimeout(240_000);
  // One address gets three confirmation mails a day, however many cards name it: this test spends those three, and the form's fourth is refused.
  const address = `limited-${Date.now()}@e2e.example`;
  for (let i = 0; i < 3; i++) {
    const made = await request.post('/api/entries/', { data: {
      alias: `E2E Limit ${i}`, contact: '', lang: 'en', consent: { adult: true, store: true }, email: address,
      self: { country: 'PT', place: { label: 'Porto', lat: 41.15, lon: -8.61 }, age: 31, artists: [`E2E Limit ${i} Own`], genres: ['e2e folk'] },
      claim: { country: 'JP', age: 70, link: { artists: [`E2E Limit ${i} One`, `E2E Limit ${i} Two`] } },
    } });
    expect(((await made.json()) as { mail: string }).mail).toBe('asked');
  }
  const context = await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/');
  await addCard(page, { city: 'Wellington', cc: 'NZ', age: 52, sign: 'pisces' }, { city: 'Reykjav', cc: 'IS', age: 47, sign: 'virgo' });
  await page.fill('#notify-in', address);
  await page.click('[data-notify] button');
  await expect(page.locator('[data-notify] .status-live'), 'the limit is named, not "try again in a moment"').toHaveText(MESSAGES.en.mailLimit);
  await expect(page.locator('#notify-in'), 'and the form is still there, so another address can be tried').toBeVisible();
  await context.close();
});

test('the one screen says which fields to check, names the pictures it could not open, and says what is still missing', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); // no story: the card is the result
  const SHOTS: Record<string, string> = {
    // The city is on no map: it reads as a city, but must not look certain.
    'unknown-city.png': 'Your audio twin is close to\nHinterwald am\nKleinbach, Germany\nAge Star sign\n29 Pisces\nUsually listens Joined Spotify\nAfternoon May 2021',
    'barcelona.png': 'Your audio twin is close to\nBarcelona, Spain\nAge Star sign\n33 Virgo\nUsually listens Joined Spotify\nLate night June 2020',
    // The row with the age and the sign alone: no city, so no twin to search for yet.
    'cropped.png': 'Age Star sign\n29 Pisces\nUsually listens Joined Spotify\nAfternoon May 2021',
  };
  await page.addInitScript((shots) => {
    globalThis.Tesseract = {
      createWorker: async () => ({
        recognize: async (image: Blob) => {
          const name = (image as File).name;
          if (name === 'broken.heic') throw new Error('Error attempting to read image');
          return { data: { text: shots[name] ?? '' } };
        },
      }),
    };
  }, SHOTS);
  const file = (name: string) => ({ name, mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfYQAAAAASUVORK5CYII=', 'base64') });
  await page.goto('/#/add');
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.en.qPick);

  // A cropped picture: what was read is named, and what is missing is said above where the card will be.
  await page.setInputFiles('[data-scan=claim]', file('cropped.png'));
  await expect(page.locator('[data-scan-problem]')).toHaveText(MESSAGES.en.scanPartial('Age, Star sign, Listening time, Joined'));
  await expect(page.locator('[data-quick-save]')).toHaveCount(0);

  // A city that is on no map is read, and the screen says to check it.
  await page.setInputFiles('[data-scan=claim]', file('unknown-city.png'));
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.en.qTitle);
  await expect(page.locator('[data-scan-problem]')).toHaveCount(0);
  await expect(page.locator('[data-scan-check]')).toContainText(MESSAGES.en.scanUnclear('Place'));
  await expect(page.locator('[data-full]'), 'the line above the card offers to edit it, once').toHaveCount(0);
  await page.click('[data-scan-check-open]');
  await expect(page.locator('#f-claim-place')).toHaveClass(/scan-check/);
  await expect(page.locator('#f-claim-age')).not.toHaveClass(/scan-check/);
  await page.click('[data-back]');

  // Another card replaces the twin, and the hint goes with the city it was about.
  await page.setInputFiles('[data-scan=claim]', [file('barcelona.png'), file('broken.heic')]);
  await expect(page.locator('[data-scan-note]')).toHaveText(MESSAGES.en.scanSkipped(1, 2));
  await expect(page.locator('[data-scan-check]')).toHaveCount(0);
  await expect(page.locator('[data-quick-save]')).toBeVisible();

  // Pictures only that cannot be opened say so, and do not claim the recognition failed to start.
  await page.setInputFiles('[data-scan=claim]', file('broken.heic'));
  await expect(page.locator('[data-scan-problem]')).toHaveText(MESSAGES.en.scanSkipped(1, 1));

  // More pictures than are read: the rest is named.
  await page.setInputFiles('[data-scan=claim]', Array.from({ length: 14 }, (_, i) => file(i === 0 ? 'barcelona.png' : `other-${i}.png`)));
  await expect(page.locator('[data-scan-note]')).toHaveText(MESSAGES.en.scanLimit(12));
  expect(problems).toEqual([]);
});

const PICTURE = { mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfYQAAAAASUVORK5CYII=', 'base64') };

test('the full form marks a field that two pictures fill differently, and cannot be told the first picture was right', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // no story: each picture goes straight into the form
  const SHOTS: Record<string, string> = {
    'one.png': 'Your audio twin is close to\nBarcelona, Spain\nAge Star sign\n33 Virgo\nUsually listens Joined Spotify\nLate night June 2020',
    'two.png': 'Your audio twin is close to\nBarcelona, Spain\nAge Star sign\n41 Leo\nUsually listens Joined Spotify\nMorning May 2019',
  };
  await page.addInitScript((shots) => {
    globalThis.Tesseract = { createWorker: async () => ({ recognize: async (image: Blob) => ({ data: { text: shots[(image as File).name] ?? '' } }) }) };
  }, SHOTS);
  await page.goto('/#/add');
  await sixSteps(page, { songT: 'Seed', songA: 'Seed' });
  await page.setInputFiles('[data-scan=claim]', [{ name: 'one.png', ...PICTURE }, { name: 'two.png', ...PICTURE }]);
  await expect(page.locator('#scan-status')).toContainText(MESSAGES.en.scanUnclear('Age, Star sign, Listening time, Joined'));
  // Same city on both cards: sure. What the two cards say differently: not.
  await expect(page.locator('#f-claim-place')).not.toHaveClass(/scan-check/);
  for (const id of ['age', 'sign', 'listen']) await expect(page.locator(`#f-claim-${id}`)).toHaveClass(/scan-check/);
});

test('Cancel stops the reading in both forms: no further picture is read', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const calls: string[] = [];
    (globalThis as unknown as { calls: string[] }).calls = calls;
    globalThis.Tesseract = { createWorker: async () => ({ recognize: async (image: Blob) => { calls.push((image as File).name); await new Promise((resolve) => setTimeout(resolve, 400)); return { data: { text: '' } }; } }) };
  });
  const eight = Array.from({ length: 8 }, (_, i) => ({ name: `p${i}.png`, ...PICTURE }));
  const readCalls = (): Promise<number> => page.evaluate(() => (globalThis as unknown as { calls: string[] }).calls.length);
  await page.goto('/#/add');
  for (const full of [false, true]) {
    if (full) await sixSteps(page, { songT: 'Seed', songA: 'Seed' });
    const before = await readCalls();
    await page.setInputFiles('[data-scan=claim]', eight);
    await page.locator('[data-scan-cancel]').click(); // the full form has the button too
    await expect(page.locator('[data-scan-cancel]')).toHaveCount(0);
    const atCancel = await readCalls();
    await page.waitForTimeout(2000); // five pictures' worth
    expect(await readCalls(), `${full ? 'full form' : 'one screen'}: nothing is read after Cancel`).toBeLessThanOrEqual(atCancel + 1 /* the picture under way */);
    expect(await readCalls() - before).toBeLessThan(8);
  }
});

test('Cancel stops the download of the reading tool, and the engine does not start', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requested: string[] = [];
  page.on('request', (request) => requested.push(new URL(request.url()).pathname));
  // The downloads the page starts itself hang until they are aborted, so the test sees whether Cancel aborts them.
  await page.addInitScript(() => {
    const state = { started: 0, aborted: 0 };
    (globalThis as unknown as { fetches: typeof state }).fetches = state;
    const real = globalThis.fetch.bind(globalThis);
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      if (!String(input instanceof Request ? input.url : input).includes('/vendor/tesseract/')) return real(input, init);
      state.started++;
      return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => { state.aborted++; reject(new DOMException('aborted', 'AbortError')); }));
    }) as typeof fetch;
  });
  await page.goto('/#/add');
  await page.setInputFiles('[data-scan=claim]', { name: 'a.png', ...PICTURE });
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { fetches: { started: number } }).fetches.started)).toBeGreaterThanOrEqual(3);
  await page.locator('[data-scan-cancel]').click();
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { fetches: { started: number; aborted: number } }).fetches.aborted)).toBe(await page.evaluate(() => (globalThis as unknown as { fetches: { started: number } }).fetches.started));
  await page.waitForTimeout(1500);
  expect(requested.filter((path) => /worker\.min\.js|traineddata|wasm\.js/.test(path)), 'the engine and the models are not fetched after Cancel').toEqual([]);
});

/** A card that finds nobody, made through the API: `tag` keeps its artists apart from every other test's. */
async function soloCard(request: APIRequestContext, tag: string): Promise<string> {
  const res = await request.post('/api/entries/', {
    data: {
      lang: 'en', consent: { adult: true, store: true },
      self: { country: 'PT', place: { label: 'Porto', lat: 41.15, lon: -8.61 }, age: 31, artists: [`${tag} Own`] },
      claim: { country: 'JP', age: 70, link: { artists: [`${tag} One`, `${tag} Two`] } },
    },
  });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { token: string }).token;
}

test('the private link is in plain sight where a card is saved, "my search" points to it on the card, and the paste screen is honest', async ({ page, context, request, browser }) => {
  const problems = watch(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const token = await soloCard(request, `W${Date.now().toString(36)}`);
  const asked: string[] = [];
  page.on('request', (req) => asked.push(`${req.method()} ${req.url()}`));
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), token);
  await page.goto('/#/saved');
  // The screen of a card without a twin yet: the link is here, not after a screen of people, and not behind a menu.
  const box = page.locator('[data-twin-none] [data-keylink]');
  await expect(box).toBeVisible();
  await expect(box.locator('h2')).toHaveText(MESSAGES.en.linkTitle);
  await expect(box.locator('[data-link]')).toHaveText(`http://localhost:${process.env.E2E_PORT ?? 4391}/#/me?k=${token}`);
  await expect(box.locator('[data-copy-link]')).toHaveText(MESSAGES.en.copyKey);
  await expect(box, 'one word for it').not.toContainText(/\bkey\b/i);
  await box.locator('[data-copy-link]').click();
  await expect(box.locator('.status-live')).toHaveText(MESSAGES.en.copied);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/#/me?k=${token}`);
  // The key travels after the "#" and in the Authorization header of the card's own requests, never in an address or a mail.
  expect(asked.filter((line) => line.includes(token)), 'no request carries the key in its address').toEqual([]);

  // "Not now" and every later visit lead to "my search": one line there leads to the link on the card.
  await page.goto('/#/me');
  await expect(page.locator('.me [data-keylink]')).toHaveCount(0);
  await page.locator('.me [data-key-where] a').click();
  await page.locator('.card-admin [data-other-device] summary').click();
  await page.locator('.card-admin [data-copy]').click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/#/me?k=${token}`);

  // A mail opened in another browser: no card, nothing pasted yet. The screen says where the link is, and that no mail carries it.
  const stranger = await browser.newContext();
  const other = await stranger.newPage();
  await other.goto('/#/me');
  await expect(other.locator('[data-keyform]')).toBeVisible();
  await expect(other.locator('main')).toContainText(MESSAGES.en.keyText);
  await expect(other.locator('[data-key-mail]')).toHaveText(MESSAGES.en.keyMail);
  // Pasting the copied link signs this browser in.
  await other.fill('#key-in', await page.evaluate(() => navigator.clipboard.readText()));
  await other.click('[data-keyform] button[type=submit]');
  await expect(other.locator('.me')).toBeVisible();
  await stranger.close();
  expect(problems).toEqual([]);
});

test('an address that has not answered can be sent its mail again or corrected on the same screen, and the card says where it stands', async ({ page, request }) => {
  const problems = watch(page);
  const token = await soloCard(request, `M${Date.now().toString(36)}`);
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), token);
  await page.goto('/#/me');
  await expect(page.locator('#notify-in'), 'the placeholder is short: it is all that is seen of the label').toHaveAttribute('placeholder', MESSAGES.en.emailShort);
  const puts: string[] = [];
  await page.route('**/api/me/email/', async (route) => {
    const body = route.request().postDataJSON() as { email: string };
    puts.push(body.email);
    // The first one goes through to the server (the address is stored there); later ones only count.
    if (puts.length === 1) await route.continue(); else await route.fulfill({ json: { mail: 'asked' } });
  });
  await page.fill('#notify-in', 'typo@e2e.example');
  await page.click('[data-notify] button');
  const panel = page.locator('.me .notify');
  await expect(panel).toContainText(MESSAGES.en.mailWait('typo@e2e.example'));
  // After a reload the server still knows the address as unconfirmed, and the same two actions are there.
  await page.reload();
  await expect(panel).toContainText(MESSAGES.en.mailWait('typo@e2e.example'));
  await page.click('[data-mail-again]');
  await expect(panel.locator('.status-live')).toHaveText(MESSAGES.en.mailSent);
  expect(puts).toEqual(['typo@e2e.example', 'typo@e2e.example']);
  await page.click('[data-mail-change]');
  await expect(page.locator('#notify-in'), 'the typo is in the field to be corrected').toHaveValue('typo@e2e.example');
  await page.fill('#notify-in', 'right@e2e.example');
  await page.click('[data-notify] button');
  await expect(panel).toContainText(MESSAGES.en.mailWait('right@e2e.example'));
  expect(puts.at(-1)).toBe('right@e2e.example');
  // The card says where the address stands, in one line: the actions are on the Twin tab only, so nothing is offered twice.
  await page.goto('/#/card');
  await expect(page.locator('.card-admin .mail-line')).toHaveText(MESSAGES.en.mailWait('right@e2e.example'));
  await expect(page.locator('.card-admin [data-mail-again], .card-admin [data-mail-change]')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('the pending address: "Wrong address?" has a way back and keeps focus, and a mail already confirmed elsewhere is not "on its way again"', async ({ page, request }) => {
  const token = await soloCard(request, `P${Date.now().toString(36)}`);
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), token);
  await page.goto('/#/me');
  await page.fill('#notify-in', 'maybe@e2e.example');
  await page.click('[data-notify] button');
  const panel = page.locator('.me .notify');
  await expect(panel).toContainText(MESSAGES.en.mailWait('maybe@e2e.example'));
  await page.click('[data-mail-change]');
  await expect(page.locator('#notify-in'), 'focus follows the button that went away').toBeFocused();
  await page.click('[data-mail-back]');
  await expect(panel).toContainText(MESSAGES.en.mailWait('maybe@e2e.example'));
  await expect(page.locator('[data-mail-again]')).toBeFocused();
  // Meanwhile the person clicked the link in the mail: the server answers 'ok'.
  await page.route('**/api/me/email/', (route) => route.fulfill({ json: { mail: 'ok' } }));
  await page.click('[data-mail-again]');
  await expect(page.locator('.me')).toContainText(MESSAGES.en.mailOn('maybe@e2e.example'));
  await expect(page.locator('.me')).not.toContainText(MESSAGES.en.mailSent);
  await expect(page.locator('[data-mail-again]')).toHaveCount(0);
});

test('storage that refuses a write does not turn a saved card into an error, and "N cards waiting" still shows', async ({ page, request }) => {
  const problems = watch(page);
  const asked = { entries: 0 };
  page.on('request', (req) => { if (req.method() === 'POST' && /\/api\/entries\/$/.test(req.url())) asked.entries++; });
  await soloCard(request, `S${Date.now().toString(36)}`); // something to count on the home page
  // A full or blocked storage: writing the key or the pulse marker fails, as it does in private windows of some browsers.
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem, get = Storage.prototype.getItem;
    Storage.prototype.setItem = function (name: string, value: string) { if (/^wat\.(keys?|pulse)$/.test(name)) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, name, value); };
    Storage.prototype.getItem = function (name: string) { if (name === 'wat.pulse') throw new DOMException('blocked', 'SecurityError'); return get.call(this, name); };
  });
  await page.goto('/');
  await expect(page.locator('.nowp'), 'the live counter does not depend on storage').toBeVisible();
  await page.goto('/');
  await sixSteps(page);
  await page.locator('#f-claim-place').waitFor();
  const tag = `S${Date.now().toString(36)}x`;
  await page.fill('#f-claim-place', 'Reykjav');
  const option = page.locator('#cities option[value^="Reykjav" i]').first();
  await option.waitFor({ state: 'attached' });
  await page.fill('#f-claim-place', (await option.getAttribute('value')) ?? '');
  await page.locator('#f-claim-place').blur();
  await page.click('#next');
  await page.fill('#f-claim-a1', `${tag} Orbit`);
  await page.click('#next');
  await page.click('#next');
  await page.click('#next');
  await page.click('#next');
  await page.click('#next');
  await page.check('[data-k="consent"]');
  await page.click('#next');
  await expect(page).toHaveURL(/#\/saved$/);
  await expect(page.locator('main [role="alert"]:not(:empty)'), 'the card exists: no error, no second try').toHaveCount(0);
  expect(asked.entries, 'one card, not one per tap').toBe(1);
  // The card is still this device's: the server's cookie carries it where storage cannot.
  await expect(page.locator('[data-keylink] [data-link]')).toContainText('/#/me?k=');
  expect(problems.filter((p) => !/QuotaExceeded|SecurityError/.test(p))).toEqual([]);
});

test('a card deleted elsewhere is gone from an open page at the next look, on "my search" and behind the other views', async ({ page, request }) => {
  await page.clock.install();
  const tag = `G${Date.now().toString(36)}`;
  const token = await soloCard(request, tag);
  await page.addInitScript((key) => localStorage.setItem('wat.key', key), token);
  await page.goto('/#/me');
  await expect(page.locator('.me')).toBeVisible();
  // Another device deletes the card.
  expect((await request.delete('/api/me/', { headers: { authorization: `Bearer ${token}` } })).status()).toBe(200);
  await page.clock.fastForward(61_000); // the quiet look of a search without a twin
  await expect(page.locator('[data-key-gone]'), 'the private page is replaced, not left standing').toBeVisible();
  await expect(page.locator('main h1')).toHaveText(MESSAGES.en.keyGone);
  await expect(page.locator('.me')).toHaveCount(0);

  // Away from "my search" only the mark in the corner looks: it signs the dead card out.
  const second = await soloCard(request, `${tag}b`);
  await page.evaluate((key) => localStorage.setItem('wat.key', key), second);
  await page.goto('/#/pulse');
  await expect(page.locator('#mine')).toBeVisible();
  expect((await request.delete('/api/me/', { headers: { authorization: `Bearer ${second}` } })).status()).toBe(200);
  await page.clock.fastForward(61_000);
  await expect(page.locator('#mine')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('wat.key'))).toBeNull();
});

test('a late "gone" for the card that was signed out does not sign the card now on the device out', async ({ page, request }) => {
  await page.clock.install();
  const tag = `S${Date.now().toString(36)}`;
  const first = await soloCard(request, `${tag}a`);
  const second = await soloCard(request, `${tag}b`);
  await page.addInitScript((key) => { if (!localStorage.getItem('wat.key')) localStorage.setItem('wat.key', key); }, first);
  let held: Route | null = null;
  let holding = false;
  await page.route(ME_LOOK, async (route) => {
    if (holding && !held && route.request().headers().authorization === `Bearer ${first}`) { held = route; return; }
    await route.continue();
  });
  await page.goto('/#/me');
  await expect(page.locator('.me')).toBeVisible();
  // The quiet look of the first card is on its way ...
  holding = true;
  await page.clock.fastForward(61_000);
  await expect.poll(() => held !== null).toBe(true);
  // ... when the other card is taken on this device.
  await page.evaluate((key) => localStorage.setItem('wat.key', key), second);
  await (held as Route | null)?.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'unauthorized' }) });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => localStorage.getItem('wat.key')), 'the card shown now is still signed in').toBe(second);
  await expect(page.locator('[data-keyform], [data-key-gone]')).toHaveCount(0);
});

test('a fresh load of a view puts focus on its heading, though the page held its content back until the app was there', async ({ page }) => {
  for (const [path, id] of [['/#/add', 'flow-title'], ['/#/key', 'key-title']] as const) {
    await page.goto(path);
    await expect.poll(() => page.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName), { message: path }).toBe(id);
    await page.goto('about:blank');
  }
});

test('a link into the app never shows the home page first: the page\'s own content waits until the app has taken over', async ({ browser, request }) => {
  // The page names the file under the hash of its content, so it is kept for a year and a changed rule still reaches people who
  // have visited before; the plain name, for pages cached before that, is never kept without asking.
  expect((await request.get(ROUTE_SCRIPT)).headers()['cache-control']).toContain('immutable');
  expect(await (await request.get(ROUTE_SCRIPT)).text()).toBe(await (await request.get('/route.js')).text());
  expect((await request.get('/route.js')).headers()['cache-control']).toBe('no-cache');
  expect(await (await request.get('/')).text()).toContain(`<script src="${ROUTE_SCRIPT}">`);
  const token = await soloCard(request, `R${Date.now().toString(36)}`);
  /** A browser of its own, so no script or key is left from the phase before; its scripts are held back until `release()`. */
  const visit = async (key?: string): Promise<{ page: Page; release(): Promise<void> }> => {
    const page = await (await browser.newContext()).newPage();
    if (key) await page.addInitScript((k) => localStorage.setItem('wat.key', k), key);
    const held: (() => Promise<void>)[] = [];
    let open = false;
    // Held scripts keep the page as a slow phone shows it for seconds.
    await page.route(/\/_next\/static\/.*\.js/, (route) => { if (open) void route.continue(); else held.push(() => route.continue()); });
    return { page, release: async () => { open = true; for (const go of held.splice(0)) await go(); } };
  };
  /** What shows of the page's own content, read at once; the stylesheet decides, so it has to be there. */
  const visible = async (page: Page): Promise<string[]> => {
    await expect.poll(() => page.evaluate(() => document.styleSheets.length), { timeout: 4000 }).toBeGreaterThan(0);
    return page.evaluate(() => ['main', 'main h1', '.nowp', '.bar-link', 'footer.legal'].filter((part) => { const el = document.querySelector(part); return el && getComputedStyle(el).visibility === 'visible'; }));
  };

  // A plain visit: the home page shows at once, as before.
  const plain = await visit();
  await plain.page.goto('/', { waitUntil: 'commit' });
  await plain.page.locator('main h1').first().waitFor({ state: 'attached' });
  await expect(plain.page.locator('html')).not.toHaveAttribute('data-app', '');
  expect(await visible(plain.page)).toContain('main h1');

  // A view behind the "#": nothing of the home page is visible before the app is there ...
  const link = await visit();
  await link.page.goto('/#/me?k=' + token, { waitUntil: 'commit' });
  await expect(link.page.locator('html')).toHaveAttribute('data-app', '');
  expect(await visible(link.page), 'nothing of the home page is visible before the app is there').toEqual([]);
  // ... and then the app's view takes over, with the mark gone and the page back to normal.
  await link.release();
  await expect(link.page.locator('.me')).toBeVisible();
  await expect(link.page.locator('html')).not.toHaveAttribute('data-app', '');
  await expect(link.page.locator('footer.legal')).toBeVisible();
  // Back on the home page by a click inside the app, the mark does not return.
  await link.page.evaluate(() => { location.hash = '#/'; });
  await expect(link.page.locator('html')).not.toHaveAttribute('data-app', '');

  // The bare home page of someone who has a card is taken to "my search": the home page is not its first picture either.
  const card = await visit(token);
  await card.page.goto('/', { waitUntil: 'commit' });
  await expect(card.page.locator('html')).toHaveAttribute('data-app', '');
  expect(await visible(card.page), 'the home page waits for the card').toEqual([]);
  await card.release();
  await expect(card.page.locator('.me')).toBeVisible();
  await expect(card.page.locator('html')).not.toHaveAttribute('data-app', '');
});

test('a view on its way keeps the waiting mark: the page never shows an empty main with the footer under it', async ({ browser, request }) => {
  const token = await soloCard(request, `E${Date.now().toString(36)}`);
  /** A slow phone: every script arrives 400 ms late, so a view is still on its way after the app has started. */
  const slowPage = async (key?: string): Promise<Page> => {
    // No service worker: requests it answered would pass by the route below.
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    if (key) await page.addInitScript((k) => localStorage.setItem('wat.key', k), key);
    // Every frame: is <main> visible while it holds nothing at all?
    await page.addInitScript(() => {
      const seen: string[] = [];
      Object.assign(window, { emptyMain: seen });
      const look = (): void => {
        const main = document.querySelector('main');
        if (main && main.children.length === 0 && getComputedStyle(main).visibility === 'visible') seen.push(location.hash);
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await context.route(/\/_next\/static\/chunks\/.*\.js$/, async (route) => { await new Promise((resolve) => setTimeout(resolve, 400)); await route.continue(); });
    return page;
  };
  const emptyMain = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { emptyMain: string[] }).emptyMain);

  // A link into the app, with a card and without.
  const me = await slowPage(token);
  await me.goto('/#/me');
  await expect(me.locator('.me')).toBeVisible();
  expect(await emptyMain(me), 'the link to "my search"').toEqual([]);
  const mail = await slowPage();
  await mail.goto('/#/mail?c=not-a-real-code');
  await expect(mail.locator('h1')).toHaveText(MESSAGES.en.mailOkTitle);
  expect(await emptyMain(mail), 'a mail link').toEqual([]);
  // A view opened from the page (one the idle fetch of the form does not bring): the mark stands in for it until it is there.
  const opened = await slowPage();
  await opened.goto('/');
  await expect(opened.locator('.drop')).toBeVisible();
  await opened.evaluate(() => { location.hash = '#/privacy'; });
  await expect(opened.locator('.legal-page h1')).toHaveText(/Privacy/);
  await expect(opened.locator('html')).not.toHaveAttribute('data-app', '');
  expect(await emptyMain(opened), 'a view opened from the home page').toEqual([]);
  for (const page of [me, mail, opened]) await page.context().close();
});

test('a view whose file is gone after a deploy loads the page once more on the same address, and says so when that does not help', async ({ browser }) => {
  // The privacy text: a view the idle fetch of the form does not bring along.
  /** A page whose first load got its files; the files it asks for later are gone, as after a deploy (for good, or until it loads again). */
  const deployed = async (lasting: boolean): Promise<{ page: Page; loads: () => number }> => {
    // No service worker: requests it answered would pass by the route below (it hands on the server's 404 just the same).
    const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
    const seen = new Set<string>();
    let after = false, loads = 0;
    await page.route(/\/_next\/static\/chunks\/.*\.js$/, (route) => {
      const url = route.request().url();
      if (!after) seen.add(url);
      if (!after || seen.has(url) || (!lasting && loads > 0)) return route.continue();
      return route.fulfill({ status: 404, body: 'gone' });
    });
    await page.goto('/');
    await expect(page.locator('.drop')).toBeVisible();
    await page.waitForLoadState('networkidle');
    after = true;
    page.on('load', () => { loads++; });
    return { page, loads: () => loads };
  };

  // The new build has the file: one more load, the address kept, and the view is there.
  const once = await deployed(false);
  await once.page.evaluate(() => { location.hash = '#/privacy'; });
  await expect(once.page.locator('.legal-page h1')).toHaveText(/Privacy/);
  await expect(once.page).toHaveURL(/\/#\/privacy$/);
  expect(once.loads()).toBe(1);

  // Still gone after that load: no second one, but a sentence instead of an empty page, and a way to try again.
  const lasting = await deployed(true);
  await lasting.page.evaluate(() => { location.hash = '#/privacy'; });
  const failed = lasting.page.locator('[data-view-failed]');
  await expect(failed.locator('h1')).toHaveText(MESSAGES.en.netError);
  await expect(failed.locator('h1')).toBeFocused();
  await expect(failed.locator('button')).toHaveText(MESSAGES.en.tryAgain);
  await expect(lasting.page.locator('html')).not.toHaveAttribute('data-app', '');
  expect(lasting.loads()).toBe(1);

  // Offline: the sentence at once, without loading the page; back online, "Try again" opens the view.
  const page = await (await browser.newContext()).newPage();
  await page.goto('/');
  await expect(page.locator('.drop')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.context().setOffline(true);
  await page.evaluate(() => { location.hash = '#/privacy'; });
  await expect(page.locator('[data-view-failed] h1')).toHaveText(MESSAGES.en.netError);
  await page.context().setOffline(false);
  await page.locator('[data-view-failed] button').click();
  await expect(page.locator('.legal-page h1')).toHaveText(/Privacy/);
  for (const p of [once.page, lasting.page, page]) await p.context().close();
});

test('the footer keeps to its links: no switch for the background, no guide list popping up on the home page, the home questions folded to one line', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('footer.legal');
  await expect(footer.locator('button.calm')).toHaveCount(0);
  await expect(footer.locator('a'), 'the footer is one line of links').toHaveCount(4);
  await footer.locator('#guide').hover();
  await expect(footer.locator('nav'), 'hovering the footer opens nothing').toHaveCount(0);
  const faq = page.locator('[data-home-faq]');
  await expect(faq, 'the questions are folded').not.toHaveAttribute('open', /.*/);
  await expect(faq.locator('h3').first()).toBeHidden();
  await faq.locator('summary').click();
  await expect(faq.locator('h3').first()).toBeVisible();
  await expect(faq.locator('.home-guides a'), 'the guides wait inside the folded questions').toHaveCount(9);
  // Under a guide the footer is the same line: the guide's own text links the other guides.
  await page.goto('/audio-twin/');
  await expect(page.locator('footer a')).toHaveCount(4);
  await expect(page.locator('footer button.calm')).toHaveCount(0);
});

test('Polish and Turkish letters in a heading are drawn in the headline font, none falls back to another face', async ({ page }) => {
  await page.goto(pagePath('pl', 'audio-twin'));
  await page.locator('h1.title').evaluate((title) => { title.textContent = 'Zażółć gęślą jaźń Şu İğne ıı'; });
  await page.evaluate(() => document.fonts.ready);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: 'h1.title' });
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
  expect(fonts.length).toBeGreaterThan(0);
  expect(fonts.filter((font) => !font.familyName.startsWith('Anybody')), 'every glyph comes from Anybody, none from a fallback').toEqual([]);
});

test('typing a card takes one screen: the place and two artists, spelled as other cards spell them; a refusal names its field; the rest is asked after saving, one piece at a time', async ({ page, request }) => {
  test.setTimeout(180_000);
  const problems = watch(page);
  // Artists that at least five cards name are suggested to everybody in one spelling.
  const tag = `T${Date.now().toString(36)}`, one = `${tag} Paper Orbit`, two = `${tag} Neon Heron`;
  for (let i = 0; i < 5; i++) {
    const res = await request.post('/api/entries/', { data: { lang: 'en', consent: { adult: true, store: true }, self: { country: 'FR', age: 30 + i, artists: [one, two] }, claim: { country: 'FR', age: 40 + i } } });
    expect(res.status()).toBe(201);
  }
  const hosts = new Set<string>(), gets: string[] = [], posted: string[] = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url())) hosts.add(new URL(r.url()).host); if (r.method() === 'GET') gets.push(r.url()); if (r.method() === 'POST' && new URL(r.url()).pathname.startsWith('/api/entries')) posted.push(r.postData() ?? ''); });
  await page.goto('/');
  await page.locator('.drop a[href="#/add?type"]').first().click();
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.en.tTitle);
  await expect(page.locator('[data-typed] input'), 'a place and two artists, nothing else').toHaveCount(3);

  // Nothing typed: the message names the field, and the cursor is there.
  await page.click('[data-typed-save]');
  await expect(page.locator('.error')).toHaveText(MESSAGES.en.errTypePlace);
  await expect(page.locator('#f-claim-place')).toBeFocused();
  await expect(page.locator('#f-claim-place')).toHaveAttribute('aria-invalid', 'true');
  await page.fill('#f-claim-place', 'Reykjav');
  const option = page.locator('#cities option[value^="Reykjav" i]').first();
  await option.waitFor({ state: 'attached' });
  await page.fill('#f-claim-place', (await option.getAttribute('value')) ?? '');
  await page.locator('#f-claim-place').blur();
  await expect(page.locator('#f-claim-place-h'), 'the country is where the twin lives, and almost never one\'s own').toHaveText(MESSAGES.en.claimCountryHint);
  await page.click('[data-typed-save]');
  await expect(page.locator('.error')).toHaveText(MESSAGES.en.errTypeArtists);
  await expect(page.locator('#f-claim-a1')).toBeFocused();

  // The artist is suggested from the cards, and takes the spelling they use when the field is left.
  await page.fill('#f-claim-a1', tag.toLowerCase());
  await expect(page.locator('#f-claim-a1-l option')).toHaveCount(2);
  await page.fill('#f-claim-a1', one.toLowerCase());
  await page.locator('#f-claim-a1').blur();
  await expect(page.locator('#f-claim-a1')).toHaveValue(one);
  // The same artist twice is one: named at the second field.
  await page.fill('#f-claim-a2', `the ${one}`);
  await page.locator('#f-claim-a2').blur();
  await page.click('[data-typed-save]');
  await expect(page.locator('.error')).toHaveText(MESSAGES.en.errTypeSame);
  await expect(page.locator('#f-claim-a2')).toBeFocused();
  // A slip of a letter is noticed, and a tap takes the listed name.
  await page.fill('#f-claim-a2', `${tag} Neon Heorn`);
  await page.locator('[data-mean]').click();
  await expect(page.locator('#f-claim-a2')).toHaveValue(two);
  await expect(page.locator('[data-mean]')).toHaveCount(0);
  await page.click('[data-typed-save]');
  await expect(page).toHaveURL(/#\/saved$/);
  // Only what was typed is sent: the guess of one's own country that nobody was shown is not stored.
  const card = JSON.parse(posted[0] ?? '{}') as { claim: { link: { artists: string[] }; place: { lat: number | null } }; self: { country: string | null; age: number | null } };
  expect(card.claim.link.artists).toEqual([one, two]);
  expect(card.claim.place.lat, 'the city brought its coordinates').not.toBeNull();
  expect([card.self.country, card.self.age]).toEqual([null, null]);

  // After saving: the rest of the card, one piece at a time. The twin's age and star sign come first, and the page says why: a city and an
  // artist fit thousands of people, and these two are what the link and the poster show for the twin to recognise themselves by.
  const surer = page.locator('[data-surer]');
  await expect(surer).toHaveAttribute('data-surer', 'twinAge', { timeout: 60_000 });
  await expect(page.locator('#f-claim-age-h'), 'the age on the twin card, not the listening age').toHaveText(MESSAGES.en.claimAgeHint);
  await expect(surer.locator('[data-surer-why]')).toHaveText(MESSAGES.en.sr.recognise);
  await page.fill('#f-claim-age', '31');
  await page.click('[data-surer] button[type="submit"]');
  await expect(surer).toHaveAttribute('data-surer', 'twinSign');
  await expect(surer.locator('[data-surer-why]')).toHaveText(MESSAGES.en.sr.recognise);
  await page.selectOption('#f-claim-sign', 'virgo');
  await page.click('[data-surer] button[type="submit"]');
  await expect(surer).toHaveAttribute('data-surer', 'country');
  await page.selectOption('#f-self-country', 'DE');
  await page.click('[data-surer] button[type="submit"]');
  // The person's own city comes right after the country: it is the comparison with the city on the twin's card. Only a city the site knows counts.
  await expect(surer).toHaveAttribute('data-surer', 'place');
  await page.fill('#f-self-place', 'Nowhereville');
  await page.click('[data-surer] button[type="submit"]');
  await expect(surer.locator('.error'), 'a place the site does not know is said, not stored').toHaveText(MESSAGES.en.sr.placeUnknown);
  await page.fill('#f-self-place', 'Berl');
  const own = page.locator('#surer-cities option[value^="Berlin" i]').first();
  await own.waitFor({ state: 'attached' });
  await page.fill('#f-self-place', (await own.getAttribute('value')) ?? '');
  await page.click('[data-surer] button[type="submit"]');
  await expect(surer).toHaveAttribute('data-surer', 'age');
  await page.fill('#f-self-age', '17');
  await page.click('[data-surer] button[type="submit"]');
  await expect(surer.locator('.error'), 'the age is named, with its limits').toHaveText(MESSAGES.en.errRange(MESSAGES.en.myAge, 18, 110));
  await page.fill('#f-self-age', '33');
  await page.click('[data-surer] button[type="submit"]');
  await expect(surer).toHaveAttribute('data-surer', 'sign');
  // "Not now" puts the block away for this visit.
  await page.click('[data-surer-skip]');
  await expect(surer).toHaveCount(0);
  const key = await page.evaluate(() => localStorage.getItem('wat.key'));
  const me = (await (await request.get('/api/me/', { headers: { authorization: `Bearer ${key}` } })).json()) as { entry: { self: { country: string; age: number; place: { label: string; lat: number | null } | null }; claim: { age: number; sign: string; link: { artists: string[] }; place: { label: string; lat: number | null } } } };
  expect([me.entry.self.country, me.entry.self.age, me.entry.claim.age, me.entry.claim.sign]).toEqual(['DE', 33, 31, 'virgo']);
  expect(me.entry.self.place?.label.startsWith('Berlin'), 'the own city was kept, with its coordinates').toBe(true);
  expect(me.entry.self.place?.lat).not.toBeNull();
  expect(me.entry.claim.link.artists, 'adding a piece leaves the card as it was').toEqual([one, two]);
  expect(me.entry.claim.place.lat, 'and its city keeps its coordinates').not.toBeNull();

  // The list came once, from this site; what was typed never travelled in an address.
  expect([...hosts]).toEqual([new URL(page.url()).host]);
  expect(gets.filter((url) => url.includes('/api/artists'))).toHaveLength(1);
  expect(gets.filter((url) => /reykjav|orbit|heron/i.test(decodeURIComponent(url)))).toEqual([]);
  expect(problems).toEqual([]);
});

test('answering a piece of "make the match surer" leaves the notification address and the card\'s language as they are', async ({ page, request }) => {
  const problems = watch(page);
  const tag = `Su${Date.now().toString(36)}`;
  const made = await request.post('/api/entries/', {
    data: { lang: 'de', consent: { adult: true, store: true }, self: { country: 'PT', place: { label: 'Lisbon', lat: 38.72, lon: -9.14 }, age: 31, sign: 'leo', joined: { y: 2019, m: 3 }, artists: [`${tag} Own`] }, claim: { country: 'JP', age: 70, sign: 'virgo', link: { artists: [`${tag} One`, `${tag} Two`] } } },
  });
  expect(made.status()).toBe(201);
  const key = ((await made.json()) as { token: string }).token;
  const meNow = async () => (await (await request.get('/api/me/', { headers: { authorization: `Bearer ${key}` } })).json()) as { entry: { email: string | null; lang: string; claim: { joined: { y: number } | null } }; mail: string | null };
  await page.addInitScript((k) => localStorage.setItem('wat.key', k), key);
  await page.goto('/#/me');
  // The block is on the page first; the address is entered after it appeared, by the route of its own.
  const surer = page.locator('[data-surer]');
  await expect(surer).toHaveAttribute('data-surer', 'twinJoined', { timeout: 60_000 });
  await page.fill('#notify-in', 'keep@e2e.example');
  await page.click('[data-notify] button');
  await expect(page.locator('.me .notify')).toContainText(MESSAGES.en.mailWait('keep@e2e.example'));
  expect((await meNow()).entry.email).toBe('keep@e2e.example');
  await surer.locator('select').nth(1).selectOption('2019');
  await page.click('[data-surer] button[type="submit"]');
  await expect(page.locator('.surer-done')).toBeVisible();
  const after = await meNow();
  expect(after.entry.claim.joined?.y, 'the piece was saved').toBe(2019);
  expect(after.entry.email, 'the address entered meanwhile is still there').toBe('keep@e2e.example');
  expect(after.mail, 'and its confirmation still waits').toBe('asked');
  expect(after.entry.lang, 'a card saved in German stays German when it is added to on the English page').toBe('de');
  expect(problems).toEqual([]);
});

test('the typed screen says when a place is unknown, names an artist that is too long, and the suggestion list takes no link', async ({ page, request }) => {
  // Five cards name the same link text; the list everybody sees must not carry it, however many wrote it.
  const tag = `P${Date.now().toString(36)}`;
  for (let i = 0; i < 5; i++) {
    const res = await request.post('/api/entries/', { data: { lang: 'en', consent: { adult: true, store: true }, self: { country: 'FR', age: 30 + i, artists: [`${tag} Plain Name`, `Free tix: ${tag}-tix.example/x`] }, claim: { country: 'FR', age: 40 + i } } });
    expect(res.status()).toBe(201);
  }
  const listed = ((await (await request.get('/api/artists/')).json()) as { artists: string[] }).artists;
  expect(listed).toContain(`${tag} Plain Name`);
  expect(listed.filter((name) => name.includes('tix.example'))).toEqual([]);

  await page.goto('/#/add?type');
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.en.tTitle);
  await page.fill('#f-claim-place', 'Qzxwv Nowhereville');
  await page.locator('#f-claim-place').blur();
  await expect(page.locator('#f-claim-place-h'), 'a place nobody knows is said to be left out of the comparison').toHaveText(MESSAGES.en.placeUnknownTyped);
  // A name over the limit is not cut silently: the field is named.
  await page.fill('#f-claim-a1', 'A'.repeat(100));
  await expect(page.locator('#f-claim-a1')).toHaveValue('A'.repeat(100));
  await page.fill('#f-claim-a2', 'Some Other Band');
  await page.click('[data-typed-save]');
  await expect(page.locator('.error')).toHaveText(MESSAGES.en.errLong(MESSAGES.en.f.cardPair, 80));
});

test('a save whose answer never arrived is pressed again: one card, and "my search" opens with its key', async ({ page, request }) => {
  const problems = watch(page);
  const cards = async (): Promise<number> => ((await (await request.get('/api/pulse/')).json()) as { entries: number }).entries;
  const before = await cards();
  const tag = `S${Date.now().toString(36)}`;
  // The first save reaches the server and is stored, but its answer is lost on the way back (a dropped connection).
  const sent: string[] = [];
  let lost = false;
  await page.route(/\/api\/entries\/?$/, async (route) => {
    sent.push(route.request().postData() ?? '');
    if (lost) { await route.continue(); return; }
    lost = true;
    await route.fetch();
    await route.abort('connectionreset');
  });
  await page.goto('/#/add?type');
  await page.fill('#f-claim-place', 'Reykjav');
  const option = page.locator('#cities option[value^="Reykjav" i]').first();
  await option.waitFor({ state: 'attached' });
  await page.fill('#f-claim-place', (await option.getAttribute('value')) ?? '');
  await page.fill('#f-claim-a1', `${tag} Glass Ferry`);
  await page.fill('#f-claim-a2', `${tag} Quiet Comet`);
  await page.click('[data-typed-save]');
  await expect(page.locator('.error')).toHaveText(MESSAGES.en.netError);
  expect(await cards(), 'the card was stored all the same').toBe(before + 1);
  // The person presses save again: the same request id brings back that card and its key.
  await page.click('[data-typed-save]');
  await expect(page).toHaveURL(/#\/saved$/);
  const ids = sent.map((body) => (JSON.parse(body) as { request?: string }).request);
  expect(ids).toHaveLength(2);
  expect(ids[0]).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(ids[1], 'the retry names the same save').toBe(ids[0]);
  expect(await cards(), 'one card, not two').toBe(before + 1);
  await page.goto('/#/me');
  await expect(page.locator('.me h1')).toHaveText(MESSAGES.en.openTitle);
  expect(await page.evaluate(() => sessionStorage.getItem('wat.draft.request')), 'saved: the next card gets an id of its own').toBeNull();
  expect(problems.filter((p) => !/ERR_CONNECTION_RESET|Failed to load resource/.test(p))).toEqual([]);
});

test('the first screen shows which screenshots are meant, and the fields people get wrong say what they want', async ({ page }) => {
  await page.goto('/#/add');
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.en.qPick);
  const example = page.locator('[data-cards-example]');
  await expect(example.locator('figcaption')).toHaveText([MESSAGES.en.exTwinCard, MESSAGES.en.exLinkCard]);
  for (const label of [MESSAGES.en.twinPlace, MESSAGES.en.age, MESSAGES.en.sign, MESSAGES.en.joined, MESSAGES.en.linkFrom, MESSAGES.en.linkTo]) await expect(example.getByText(label, { exact: true })).toBeVisible();
  // The age, the country and the join date: one line each at the field, not folded away.
  await page.evaluate(() => sessionStorage.setItem('wat.draft', JSON.stringify({ claim: { country: 'ES' }, guessed: { claim: true, self: false } })));
  await page.reload();
  // One line under both fields, as wide as the two of them: in the age column alone it broke into a word per line.
  await expect(page.locator('.quick-you p.hint')).toHaveText([MESSAGES.en.qYouHint]);
  // Measured once the sheet has come in: while it still grows into place, two boxes can be caught at different moments.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)));
  const [hint, you] = [await page.locator('[data-quick-you-hint]').boundingBox(), await page.locator('[data-quick-you]').boundingBox()];
  expect(Math.round(hint?.width ?? 0), 'the line spans both fields').toBe(Math.round(you?.width ?? 1));
  // Nothing about oneself is needed to save, and both fields say so.
  await expect(page.locator('#f-self-age')).toHaveAccessibleName(`${MESSAGES.en.myAge} (${MESSAGES.en.optional})`);
  await expect(page.locator('#f-self-country')).toHaveAccessibleName(`${MESSAGES.en.country} (${MESSAGES.en.optional})`);
  await page.click('[data-full]');
  await expect(page.locator('#f-claim-country-h')).toHaveText(MESSAGES.en.claimCountryHint);
  await expect(page.locator('#f-claim-age-h')).toHaveText(MESSAGES.en.claimAgeHint);
  for (let i = 0; i < 3; i++) await page.click('#next');
  await expect(page.locator('#f-self-country-h')).toHaveText(MESSAGES.en.myCountryHint);
  await expect(page.locator('#f-self-age-h')).toHaveText(MESSAGES.en.myAgeHint);
  await expect(page.getByText(MESSAGES.en.joinedHelpText), 'where to find the join date, and that a wrong year counts against a match').toBeVisible();
  // A field that is too long or out of range is named before the card is sent, not by "Please check your details".
  await page.fill('#f-self-age', '17');
  await page.click('#next');
  await expect(page.locator('#f-self-age-e')).toHaveText(MESSAGES.en.errRange(MESSAGES.en.myAge, 18, 110));
});

test('a refused save names its field: the field is marked, the cursor is on it, and the reason stands under it, not under the buttons', async ({ page }) => {
  const t = MESSAGES.en, range = t.errRange(t.myAge, 18, 110);
  await page.goto('/#/add');
  await page.evaluate(() => sessionStorage.setItem('wat.draft', JSON.stringify({ claim: { country: 'ES' }, guessed: { claim: true, self: false } })));
  await page.reload();
  // The quick screen: the line under the two fields, above the button.
  await page.fill('#f-self-age', '17');
  await page.click('[data-quick-save]');
  const error = page.locator('.quick-form > .error');
  await expect(error).toHaveText(range);
  await expect(page.locator('#f-self-age')).toBeFocused();
  await expect(page.locator('#f-self-age')).toHaveAttribute('aria-invalid', 'true');
  expect(await error.evaluate((el) => el.previousElementSibling?.matches('[data-quick-you]')), 'right under the two fields').toBe(true);
  expect((await error.boundingBox())!.y, 'above the button').toBeLessThan((await page.locator('[data-quick-save]').boundingBox())!.y);
  await page.fill('#f-self-age', '30');
  await expect(page.locator('#f-self-age')).not.toHaveAttribute('aria-invalid', 'true');
  await expect(error).toHaveText('');
  // A step of the full form: under the field, and the line above the buttons stays empty.
  await page.fill('#f-self-age', '17');
  await page.click('[data-full]');
  for (let i = 0; i < 3; i++) await page.click('#next');
  await page.click('#next');
  await expect(page.locator('#f-self-age-e')).toHaveText(range);
  await expect(page.locator('#f-self-age')).toBeFocused();
  await expect(page.locator('#f-self-age')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#f-self-age')).toHaveAttribute('aria-describedby', 'f-self-age-h f-self-age-e');
  await expect(page.locator('[data-flow] > .error')).toHaveText('');
  // "Is a card already describing you?": the fields that are missing are marked, the cursor goes to the first.
  await page.goto('/#/peek');
  await page.locator('[data-peek] button[type="submit"]').click();
  await expect(page.locator('[data-peek-error]')).toHaveText(t.peek.need);
  await expect(page.locator('#f-self-country')).toBeFocused();
  for (const id of ['#f-self-country', '#f-self-sign', '#f-self-age']) await expect(page.locator(id)).toHaveAttribute('aria-invalid', 'true');
  await page.selectOption('#f-self-country', 'DE');
  await expect(page.locator('#f-self-country')).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#f-self-sign')).toHaveAttribute('aria-invalid', 'true');
  // The comparison with nothing pasted asks for the link, it does not call an empty field a broken link.
  await page.goto('/#/compare');
  await page.click('[data-cmpform] button[type=submit]');
  await expect(page.locator('[data-cmpform] .error')).toHaveText(t.cmpPasteFirst);
  await expect(page.locator('#cmp-in')).toBeFocused();
});

test('"Is a card already describing you?": one number and nothing stored, then a card with the three facts already in it', async ({ page, request }, testInfo) => {
  test.setTimeout(240_000);
  const run = testInfo.retry ? ` R${testInfo.retry}` : '';
  // The shared server keeps the cards of a failed attempt: a retry asks about an age of its own (windows of three, six apart), so it starts from nothing.
  const age = 100 - 6 * testInfo.retry;
  // The answer widens to the country, and the cards of a failed attempt stay on the shared server: a country of its own per attempt, which no other test describes.
  const cc = ['SM', 'LI', 'AD'][testInfo.retry] ?? 'MC', country = new Intl.DisplayNames(['en'], { type: 'region' }).of(cc);
  const problems = watch(page);
  // Stub text recognition: this test is about what follows the check, not about the OCR model.
  await page.addInitScript((run) => {
    globalThis.Tesseract = {
      createWorker: async () => ({
        recognize: async () => ({ data: { text: `Your audio twin is close to\nBarcelona, Spain\nAge: Star sign:\n33 Virgo\nUsually listens: Joined Spotify:\nLate night June 2020\nHow you’re connected\nYou two hop from Peek${run} One to Peek${run} Two without missing a beat. 5 of your\ntop artists are the same.` } }),
      }),
    };
  }, run);
  const asked: { url: string; body: string }[] = [];
  page.on('request', (r) => { if (r.method() === 'POST') asked.push({ url: new URL(r.url()).pathname, body: r.postData() ?? '' }); });

  // Nobody is described as such an old Capricorn from that country yet: "few or none" reads as an invitation, not as a dead end.
  await page.goto('/');
  const peek = page.locator('.drop #peek');
  await peek.scrollIntoViewIfNeeded();
  await expect(peek.getByRole('heading', { name: MESSAGES.en.peek.title })).toBeVisible();
  await peek.locator('[data-peek] button[type="submit"]').click();
  await expect(peek.locator('[data-peek-error]'), 'all three facts are needed').toHaveText(MESSAGES.en.peek.need);
  await page.selectOption('#f-self-country', cc);
  await page.selectOption('#f-self-sign', 'capricorn');
  await page.fill('#f-self-age', String(age));
  await peek.locator('[data-peek] button[type="submit"]').click();
  await expect(peek.locator('[data-peek-answer="few"]')).toBeVisible();
  await expect(peek.locator('.say')).toHaveText(MESSAGES.en.peek.none);
  await expect(peek.locator('.sub')).toHaveText(MESSAGES.en.peek.noneSub);
  await expect(peek.locator('[data-peek-crowd]'), 'no crowd to name').toHaveCount(0);
  await expect(peek.locator('.numeral'), 'few is no big number').toHaveCount(0);
  await expect(peek.getByRole('button', { name: MESSAGES.en.peek.add }), 'the button is where the keyboard lands').toBeFocused();
  expect(asked.filter((r) => r.url.startsWith('/api/')), 'one question, which carries the three facts and nothing else').toEqual([{ url: '/api/peek/', body: JSON.stringify({ country: cc, age, sign: 'capricorn' }) }]);
  // wat.slow is the animated background's own note that this device was too slow (set on a runner without a graphics card); it has nothing to do with the question.
  expect(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter((k) => k !== 'wat.pulse' && k !== 'wat.slow')), 'asking keeps nothing on the device').toEqual([]);

  // Cards then describe such a person (the ages fall into fixed bands, so the ten may be in no band and the answer is the country's). Up to nine say nothing: the answer is the same as for none, so no single card can be read, and the floor is the one of the public totals for an age or a star sign (ten).
  const describe = async (n: number, at: number): Promise<void> => {
    const saved = await request.post('/api/entries/', { data: {
      alias: '', contact: '', lang: 'en', consent: { adult: true, store: true },
      self: { country: 'DE', age: 40, artists: [`Peek ${n}${run}`] }, claim: { country: cc, age: at, sign: 'capricorn', link: { artists: [`Peek ${n}${run} A`, `Peek ${n}${run} B`] } },
    } });
    expect(saved.status()).toBe(201);
  };
  const again = async (): Promise<void> => {
    await peek.getByRole('button', { name: MESSAGES.en.peek.again }).click();
    await expect(page.locator('#f-self-age'), 'what was typed is still there').toHaveValue(String(age));
    await peek.locator('[data-peek] button[type="submit"]').click();
  };
  for (let n = 1; n <= 9; n++) await describe(n, age + (n % 3) - 1);
  await again();
  await expect(peek.locator('[data-peek-answer="few"]'), 'nine cards are told as little as none').toBeVisible();
  await expect(peek.locator('.say')).toHaveText(MESSAGES.en.peek.none);
  await describe(10, age);
  await again();
  await expect(peek.locator('[data-peek-answer="10"]')).toBeVisible();
  await expect(peek.locator('.numeral .sr')).toHaveText('10');
  await expect(peek.locator('.say')).toHaveText(MESSAGES.en.peek.some(10));
  // Ten cards describe a Capricorn of about that age from that country, but no band of ages holds them all: the answer widens to the country and says so.
  await expect(peek.locator('[data-peek-crowd]'), 'it says which crowd the number is').toHaveText(country ?? '');
  await expect(peek.locator('.sub').last()).toHaveText(`${MESSAGES.en.peek.wider} ${MESSAGES.en.peek.someSub}`);
  await expect(peek, 'the number is part of the section\'s name').toHaveAccessibleName(/^10 .*fit this description/);
  expect(JSON.stringify(await page.evaluate(() => document.body.innerText)), 'no card, place or name is shown').not.toMatch(/Peek \d/);

  // The button leads into a card that already knows the three facts.
  await peek.getByRole('button', { name: MESSAGES.en.peek.add }).click();
  await expect(page).toHaveURL(/#\/add$/);
  // The form's own field, which is there only once the form is: the address changes before the page does, and until then
  // the first file field in the document is the home page's, whose pictures go nowhere once it is gone.
  await page.locator('input[data-scan="claim"]').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfYQAAAAASUVORK5CYII=', 'base64') });
  await expect(page.locator('#flow-title')).toHaveText(MESSAGES.en.qTitle, { timeout: 60_000 });
  await expect(page.locator('#f-self-country'), 'nobody types the country twice').toHaveValue(cc);
  await expect(page.locator('#f-self-age'), 'nor the age').toHaveValue(String(age));
  await page.click('[data-quick-save]');
  await expect(page).toHaveURL(/#\/saved$/);
  const key = await page.evaluate(() => localStorage.getItem('wat.key'));
  const mine = await request.get('/api/me/', { headers: { authorization: `Bearer ${key}` } });
  const self = ((await mine.json()) as { entry: { self: { country: string; age: number; sign: string } } }).entry.self;
  expect([self.country, self.age, self.sign], 'the saved card says the same about its owner, the star sign included').toEqual([cc, age, 'capricorn']);

  // The same question is a view of its own behind the #.
  await page.evaluate(() => localStorage.clear());
  await page.context().clearCookies();
  await page.goto('/#/peek');
  await expect(page.locator('main[data-view="peek"] #peek').getByRole('heading', { name: MESSAGES.en.peek.title })).toBeVisible();
  expect(problems.filter((p) => !/400|404/.test(p))).toEqual([]);
});

/** Two invented people whose cards describe each other, with a connection card of two artists both of them see. `tag` keeps one pair apart from another. */
function mirrored(tag: string, o: { cc: [string, string]; ages: [number, number]; signs: [string, string] }): [object, object] {
  const base = { lang: 'en', consent: { adult: true, store: true } };
  const link = { artists: [`${tag} Lantern`, `${tag} Harbour`], shared: 4, genre: 'e2e folk' };
  // The yes in advance asks for evidence of each person that the other card gets right: three facts are the least, and in a nearly empty crowd they are not worth enough bits, so each card carries five.
  const mine = { listen: 'evening', joined: { y: 2016, m: 9 } }, theirs = { listen: 'latenight', joined: { y: 2020, m: 6 } };
  const one = { ...base, alias: `${tag} One`, self: { country: o.cc[0], age: o.ages[0], sign: o.signs[0], ...mine, artists: link.artists, genres: ['e2e folk'] }, claim: { country: o.cc[1], age: o.ages[1], sign: o.signs[1], ...theirs, link } };
  const two = { ...base, alias: `${tag} Two`, self: { country: o.cc[1], age: o.ages[1], sign: o.signs[1], ...theirs, artists: link.artists, genres: ['e2e folk'] }, claim: { country: o.cc[0], age: o.ages[0], sign: o.signs[0], ...mine, link } };
  return [one, two];
}

test('a yes given in advance: a card that mirrors mine without doubt connects at once if the other asked too, waits for a yes if not, and the yes can be taken back', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const calm = { reducedMotion: 'reduce' } as const;
  const save = async (card: object): Promise<string> => {
    const res = await request.post('/api/entries/', { data: card });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { token: string }).token;
  };

  // The choice is in the form, off until someone turns it on, and what the box says is what is sent.
  const form = await (await browser.newContext(calm)).newPage();
  const sent: string[] = [];
  form.on('request', (r) => { if (r.method() === 'POST' && /\/api\/entries\/$/.test(r.url())) sent.push(r.postData() ?? ''); });
  await form.goto('/');
  await sixSteps(form); // the choice sits on the last step of the long form, which the typed screen of a new card leaves to "Edit the card"
  await form.fill('#f-claim-place', 'Reykjav');
  const option = form.locator('#cities option[value^="Reykjav" i]').first();
  await option.waitFor({ state: 'attached' });
  await form.fill('#f-claim-place', (await option.getAttribute('value')) ?? '');
  await form.locator('#f-claim-place').blur();
  await form.click('#next');
  await form.fill('#f-claim-a1', 'Sigur Rós');
  await form.click('[data-save-now]');
  await expect(form.locator('[data-k="advance"]'), 'never pre-selected').not.toBeChecked();
  await expect(form.locator('[data-k="advance"] + span')).toHaveText(MESSAGES.en.advanceSwitch);
  await expect(form.locator('.hint', { hasText: MESSAGES.en.advanceHint })).toBeVisible();
  await form.check('[data-k="advance"]');
  await form.check('[data-k="consent"]');
  await form.click('#next');
  await expect(form).toHaveURL(/#\/saved$/);
  expect(JSON.parse(sent[0] ?? '{}')).toMatchObject({ advance: true });
  const formKey = await form.evaluate(() => localStorage.getItem('wat.key'));
  const mine = await request.get('/api/me/', { headers: { authorization: `Bearer ${formKey}` } });
  expect(((await mine.json()) as { entry: { advance: boolean } }).entry.advance).toBe(true);

  // Two cards that both asked: the second one to appear finds the chat open.
  const [ana, bea] = mirrored('E2E Adv', { cc: ['SE', 'AU'], ages: [41, 38], signs: ['leo', 'virgo'] });
  const keyA = await save({ ...ana, advance: true });
  const contextA = await browser.newContext({ locale: 'en-US', ...calm });
  const a = await contextA.newPage();
  const problems = watch(a);
  await a.goto(`/#/me?k=${keyA}`);
  await expect(a.locator('.me h1'), 'alone so far').toHaveText(MESSAGES.en.openTitle);
  await a.click('#mine');
  await expect(a.locator('[data-advance]'), 'the card settings show the choice as it was saved').toBeChecked();
  await save({ ...bea, advance: true });
  await a.click('.tabs [data-tab="me"]');
  await a.reload();
  await skipStory(a);
  await expect(a.locator('[data-chat]'), 'no tap on yes was needed on either side').toBeVisible();
  await expect(a.locator('[data-advance-found]')).toHaveText(MESSAGES.en.advanceFound);
  await expect(a.locator('[data-yes]')).toHaveCount(0);

  // One asked, the other did not: the chat waits for the other's yes, and the one who asked can take theirs back.
  const [cleo, dan] = mirrored('E2E Hand', { cc: ['NO', 'BR'], ages: [52, 47], signs: ['aries', 'libra'] });
  const keyC = await save({ ...cleo, advance: true });
  const keyD = await save(dan);
  const contextC = await browser.newContext({ locale: 'en-US', ...calm }), contextD = await browser.newContext({ locale: 'en-US', ...calm });
  const c = await contextC.newPage(), d = await contextD.newPage();
  problems.push(...watch(c), ...watch(d));
  await c.goto(`/#/me?k=${keyC}`); // a yes was given already, so there is no story to tell: the page says what happened
  await expect(c.locator('[data-waiting]')).toHaveText(MESSAGES.en.advanceEarly);
  await expect(c.locator('[data-chat]'), 'one yes opens nothing').toHaveCount(0);
  await d.goto(`/#/me?k=${keyD}`);
  await skipStory(d);
  await expect(d.locator('.link-card .quiet').first(), 'D sees first that C is open to a chat').toHaveText(MESSAGES.en.cn.text);
  await expect(d.locator('[data-chat]')).toHaveCount(0);
  await c.click('[data-take-back]');
  await expect(c.locator('[data-take-back]'), 'ending it takes a second click').toHaveText(MESSAGES.en.noSure);
  await c.click('[data-take-back]');
  await expect(c.locator('.me h1')).toHaveText(MESSAGES.en.openTitle);
  await d.reload();
  await expect(d.locator('.me h1'), 'D is searching again').toHaveText(MESSAGES.en.openTitle);
  await expect(d.locator('[data-yes]')).toHaveCount(0);

  // The yes was for the card as it was: if the other person changes the card into one that no longer mirrors, it does not stand.
  const [eve, fay] = mirrored('E2E Swap', { cc: ['FI', 'PT'], ages: [36, 31], signs: ['gemini', 'cancer'] });
  const keyE = await save({ ...eve, advance: true }), keyF = await save(fay);
  const contextE = await browser.newContext({ locale: 'en-US', ...calm });
  const e = await contextE.newPage();
  problems.push(...watch(e));
  await e.goto(`/#/me?k=${keyE}`);
  await expect(e.locator('[data-waiting]'), 'her yes is in while the card mirrors hers').toHaveText(MESSAGES.en.advanceEarly);
  const swapped = await request.put('/api/me/', { headers: { authorization: `Bearer ${keyF}` }, data: { ...fay, alias: 'E2E Swap Other', self: { country: 'US', age: 63, sign: 'leo', artists: ['E2E Elsewhere'] }, claim: { country: 'JP', age: 70 } } });
  expect(swapped.status()).toBe(200);
  await e.reload();
  await expect(e.locator('[data-waiting]'), 'nobody speaks for her about a card she has not seen').toHaveCount(0);
  await expect(e.locator('[data-chat]')).toHaveCount(0);

  // Switching it off in the card's settings is remembered.
  await a.click('#mine');
  await a.uncheck('[data-advance]');
  await expect(a.locator('[data-advance]')).not.toBeChecked();
  await a.reload();
  await a.click('#mine');
  await expect(a.locator('[data-advance]')).not.toBeChecked();
  expect(problems).toEqual([]);
  await Promise.all([contextA, contextC, contextD, contextE, form.context()].map((context) => context.close()));
});

test('typing a card by hand loads no text recognition, in English and in German; picking screenshots still loads it at once', async ({ page }) => {
  const vendor: string[] = [];
  page.context().on('request', (r) => { if (new URL(r.url()).pathname.startsWith('/vendor/')) vendor.push(new URL(r.url()).pathname); });
  const tag = `V${Date.now().toString(36)}`;
  for (const locale of ['en', 'de'] as const) {
    vendor.length = 0;
    await page.goto(locale === 'en' ? '/' : '/de/');
    await page.locator('.drop a[href="#/add?type"]').first().click();
    await expect(page.locator('#flow-title')).toHaveText(MESSAGES[locale].tTitle);
    await page.fill('#f-claim-place', 'Reykjav');
    const option = page.locator('#cities option[value^="Reykjav" i]').first();
    await option.waitFor({ state: 'attached' });
    await page.fill('#f-claim-place', (await option.getAttribute('value')) ?? '');
    await page.fill('#f-claim-a1', `${tag} ${locale} Glass Ferry`);
    await page.fill('#f-claim-a2', `${tag} ${locale} Moth Choir`);
    // Idle callbacks run in the order they were asked for, and the same deadline keeps that order where the page is never idle
    // (a browser without a graphics card drawing the background): once this one ran, a warm-up asked for on arrival has started.
    await page.evaluate(() => new Promise<void>((resolve) => { requestIdleCallback(() => resolve(), { timeout: 3000 }); }));
    await page.click('[data-typed-save]');
    await expect(page).toHaveURL(/#\/saved$/);
    // The saved card's screen has its answer: every answer about a card sets its cookie again, so a look still under way
    // would bring the key back after the clean-up below and open the next language on this card.
    await expect(page.locator('[data-twin-none]')).toBeVisible();
    expect(vendor, `${locale}: from the form to the saved card, nothing of the reading tool`).toEqual([]);
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.context().clearCookies();
  }
  // Someone who opens the screenshot form gets the reading tool while looking for the pictures, before any is chosen.
  await page.goto('/#/add');
  await page.waitForRequest((r) => new URL(r.url()).pathname.startsWith('/vendor/tesseract/'), { timeout: 60_000 });
});
