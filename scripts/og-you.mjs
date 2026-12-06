// Makes the pictures of the recognition link's preview, public/og/you-<language>.jpg: the live stage (the chrome mark and the
// sound rings, as in public/og/<language>.jpg) with the question and its line in that language over it. They are files because
// a chat reads the picture before any script runs. Run it again when `recTitle` or `youLine` change:
//   npm run build && npm start, then: node scripts/og-you.mjs http://localhost:4173
// The stage needs a real graphics driver; headless Chromium on a machine without one draws no rings. The flags ask macOS for Metal.
import { chromium } from '@playwright/test';
import { LOCALES } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';

const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const out = new URL('../public/og/', import.meta.url).pathname;
const browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
for (const locale of LOCALES) {
  const t = MESSAGES[locale];
  const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, bypassCSP: true, locale: 'en-US' });
  const page = await context.newPage();
  await page.goto(`${base}${locale === 'en' ? '/' : `/${locale}/`}`);
  await page.waitForTimeout(4000); // the rings settle
  await page.evaluate(({ title, line }) => {
    const style = document.createElement('style');
    // Everything of the page is hidden but the stage's canvas; the overlay is the only text. The halo is the site's own.
    style.textContent = `
      #__next * { visibility: hidden !important; } #__next #field { visibility: visible !important; }
      #og { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; padding-bottom: 26px; text-align: center; color: #fff; --halo: 0 0 0.4em rgb(14 14 14 / 0.95), 0 0 1.1em rgb(14 14 14 / 0.7), 0 0 2em rgb(14 14 14 / 0.45); }
      #og h1 { margin: 0; font: 900 100px/1 Anybody, sans-serif; font-stretch: 125%; letter-spacing: 0; color: #a1a2f7; text-shadow: var(--halo); }
      #og p { margin: 24px 0 0; max-width: 820px; font: 600 30px/1.3 Figtree, sans-serif; text-shadow: var(--halo); text-wrap: balance; }
      #og b { margin-top: 26px; padding: 9px 26px; border-radius: 999px; background: rgb(14 14 14 / 0.88); font: 800 24px/1.2 Anybody, sans-serif; font-stretch: 125%; }`;
    document.head.append(style);
    const og = document.createElement('div');
    og.id = 'og';
    for (const [tag, text] of [['h1', title], ['p', line], ['b', 'wrappedaudiotwin.com']]) { const el = document.createElement(tag); el.textContent = text; og.append(el); }
    document.body.append(og);
  }, { title: t.recTitle, line: t.youLine });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}you-${locale}.jpg`, type: 'jpeg', quality: 88 });
  await context.close();
  console.log(`you-${locale}.jpg`);
}
await browser.close();
