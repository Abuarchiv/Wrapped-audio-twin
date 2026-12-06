// Draws the link picture of a language (public/og/<locale>.jpg, 1200x630) from the product's own font, colours and mark.
//
//   node scripts/og.ts it nl pl tr        public/og/<language>.jpg, the pictures of the pages
//   node scripts/og.ts you de en ...      public/og/you-<language>.jpg, the pictures of the recognition link `/<language>/you/`
//
// The words are the page's own `ogAlt`: its first sentence is the headline, the rest sits under it (for the recognition link
// they are its `recTitle` and `youLine`, which the page puts into its preview too). The picture and the text of the page
// therefore cannot say different things, and a language never has to wait for a designer to get its own picture. Anybody's Latin Extended-A file carries the Polish and Turkish letters, the same way the site loads it.
// The pictures of en, de, es, pt and fr were made by hand before this script existed and are kept as they were: name only
// the languages that need a new one. A headless Chromium (Playwright, already a dev dependency) does the drawing.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCALES } from '../src/domain/locales.ts';
import type { Locale } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
export const OG_SIZE = { width: 1200, height: 630 };

/** Which picture: the one of a language's pages, or the one of the recognition link ("Is this you?"). */
export type OgKind = 'page' | 'you';
const nbsp = (s: string): string => s.replace(/\u00a0/g, ' ');

/** The headline (the question) and the line under it, from the page's alt text (the recognition link: its own title and line). */
export function ogLines(locale: Locale, kind: OgKind = 'page'): { headline: string; line: string } {
  if (kind === 'you') return { headline: nbsp(MESSAGES[locale].recTitle), line: nbsp(MESSAGES[locale].youLine) };
  const [, headline = '', line = ''] = MESSAGES[locale].ogAlt.match(/^(.+?\?)\s+(.*)$/s) ?? [];
  return { headline: headline.replace(/ /g, ' '), line: line.replace(/ /g, ' ') };
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
const data = (file: string, type: string): string => `data:${type};base64,${readFileSync(path.join(PUBLIC, file)).toString('base64')}`;

/** Sound rings round the mark, in the lavender of proof and the lime of you, as on every screen of the site. */
function rings(): string {
  const bands = Array.from({ length: 9 }, (_, i) => {
    const rx = 250 + i * 118, ry = 100 + i * 70, colour = i % 2 ? '#cded74' : '#a1a2f7';
    return `<ellipse cx="600" cy="315" rx="${rx}" ry="${ry}" fill="none" stroke="${colour}" stroke-width="${14 + i * 3}" opacity="${(0.35 + i * 0.07).toFixed(2)}"/>`;
  }).join('');
  return `<svg width="1200" height="630" viewBox="0 0 1200 630" style="position:absolute;inset:0"><defs><filter id="soft"><feGaussianBlur stdDeviation="5"/></filter>`
    + `<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.5 0"/></filter></defs>`
    + `<g filter="url(#soft)">${bands}</g><rect width="1200" height="630" filter="url(#grain)" opacity="0.18"/></svg>`;
}

export function ogHtml(locale: Locale, kind: OgKind = 'page'): string {
  const { headline, line } = ogLines(locale, kind);
  const font = (file: string, extra = ''): string => `src:url(${data(`fonts/${file}`, 'font/woff2')}) format('woff2');font-weight:100 900;${extra}`;
  return `<!doctype html><html lang="${locale}"><meta charset="utf-8"><style>
@font-face{font-family:Anybody;${font('anybody.woff2', 'font-stretch:50% 150%;')}}
@font-face{font-family:Anybody;${font('anybody-ext.woff2', 'font-stretch:50% 150%;unicode-range:U+0100-0130,U+0132-0148,U+014A-0151,U+0154-017E;')}}
@font-face{font-family:Figtree;${font('figtree.woff2')}}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;position:relative;overflow:hidden;background:radial-gradient(ellipse at 50% 50%,#2a2a2a 0%,#1f1f1f 45%,#0e0e0e 100%);color:#fff;font-family:Figtree,sans-serif;text-align:center}
img{position:absolute;left:496px;top:52px;width:208px}
main{position:absolute;inset:0;background:radial-gradient(ellipse 46% 44% at 50% 62%,#0e0e0eee 30%,#0e0e0e00 100%)}
h1{position:absolute;left:100px;right:100px;bottom:218px;font:800 68px/1.08 Anybody,'Arial Black',sans-serif;font-stretch:125%;color:#a1a2f7;text-wrap:balance;text-shadow:0 0 24px #0e0e0e,0 0 8px #0e0e0e}
p{position:absolute;left:240px;right:240px;top:476px;font:500 25px/1.42 Figtree,sans-serif;text-wrap:balance;text-shadow:0 0 14px #0e0e0e,0 0 5px #0e0e0e}
.site{position:absolute;left:50%;bottom:32px;transform:translateX(-50%);padding:8px 22px;border-radius:99px;background:#0e0e0e;font:700 20px Anybody,sans-serif;font-stretch:125%;letter-spacing:.02em;white-space:nowrap}
</style><body>${rings()}<main></main><img src="${data('brand/mark-badge.png', 'image/png')}" alt=""><h1>${esc(headline)}</h1><p>${esc(line)}</p><div class="site">wrappedaudiotwin.com</div></body></html>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), kind: OgKind = args[0] === 'you' ? 'you' : 'page', wanted = kind === 'you' ? args.slice(1) : args;
  const unknown = wanted.filter((l) => !(LOCALES as readonly string[]).includes(l));
  if (!wanted.length || unknown.length) throw new Error(`Name the languages to draw, from ${LOCALES.join(' ')}${unknown.length ? ` (not: ${unknown.join(' ')})` : ''}.`);
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: OG_SIZE });
    for (const locale of wanted as Locale[]) {
      const file = `${kind === 'you' ? 'you-' : ''}${locale}.jpg`;
      await page.setContent(ogHtml(locale, kind));
      await page.evaluate(() => document.fonts.ready);
      writeFileSync(path.join(PUBLIC, 'og', file), await page.screenshot({ type: 'jpeg', quality: 88 }));
      console.log(`public/og/${file}`);
    }
  } finally {
    await browser.close();
  }
}
