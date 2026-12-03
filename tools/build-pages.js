// Baut je Sprache eine Einstiegsseite aus tools/page.html und den Texten in public/i18n.js:
// public/index.html (Englisch, Standard), public/de/index.html, public/es/index.html …, dazu public/robots.txt.
// Kennt der Bau die öffentliche Adresse (PUBLIC_URL, sonst die Produktionsadresse von Vercel oder Netlify),
// kommen Canonical, hreflang, absolute Vorschau-Adressen und public/sitemap.xml dazu.
// Aufruf: npm run build
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PATHS = { en: '/', de: '/de/', es: '/es/', pt: '/pt/', fr: '/fr/' }; // erste Sprache = Standard (x-default)
const NAMES = { en: 'English', de: 'Deutsch', es: 'Español', pt: 'Português', fr: 'Français' }; // jede Sprache in ihrer eigenen Schreibweise
const OG_LOCALE = { en: 'en_US', de: 'de_DE', es: 'es_ES', pt: 'pt_BR', fr: 'fr_FR' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function buildPages(origin = '') {
  origin = origin.replace(/\/$/, '');
  const ctx = vm.createContext({});
  vm.runInContext(`${readFileSync(path.join(ROOT, 'public/i18n.js'), 'utf8')};this.T = T`, ctx);
  const tpl = readFileSync(path.join(ROOT, 'tools/page.html'), 'utf8');
  const langs = Object.keys(PATHS), out = {};
  for (const lang of langs) {
    const t = ctx.T[lang], url = origin + PATHS[lang];
    if (!t) throw new Error(`Texte fehlen: ${lang}`);
    const ld = {
      '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Wrapped Audio Twin', description: t.metaDesc,
      applicationCategory: 'SocialNetworkingApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript',
      inLanguage: lang, isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, ...(origin && { url }),
    };
    const seo = [
      ...(origin ? [
        `<link rel="canonical" href="${url}">`,
        ...langs.map((l) => `<link rel="alternate" hreflang="${l}" href="${origin + PATHS[l]}">`),
        `<link rel="alternate" hreflang="x-default" href="${origin + PATHS[langs[0]]}">`,
        `<meta property="og:url" content="${url}">`,
      ] : []),
      '<meta property="og:type" content="website">',
      '<meta property="og:site_name" content="Wrapped Audio Twin">',
      `<meta property="og:title" content="${esc(t.metaTitle)}">`,
      `<meta property="og:description" content="${esc(t.metaDesc)}">`,
      `<meta property="og:locale" content="${OG_LOCALE[lang]}">`,
      ...langs.filter((l) => l !== lang).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}">`),
      `<meta property="og:image" content="${origin}/og.jpg">`,
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      `<meta property="og:image:alt" content="${esc(ctx.T.en.r1)}">`,
      '<meta name="twitter:card" content="summary_large_image">',
      `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
    ].map((l) => `  ${l}`).join('\n');
    const langOptions = langs.map((l) => `<option value="${l}" lang="${l}"${l === lang ? ' selected' : ''}>${NAMES[l]}</option>`).join('');
    const vars = { lang, langOptions, seo };
    out[`${PATHS[lang].slice(1)}index.html`] = tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => {
      if (k in vars) return vars[k];
      if (typeof t[k] !== 'string') throw new Error(`Text fehlt: ${lang}.${k}`);
      return esc(t[k]);
    });
  }
  out['robots.txt'] = `User-agent: *\nAllow: /\nDisallow: /api/\n${origin ? `\nSitemap: ${origin}/sitemap.xml\n` : ''}`;
  if (origin) {
    const alt = [...langs.map((l) => [l, PATHS[l]]), ['x-default', PATHS[langs[0]]]].map(([l, p]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${origin + p}"/>`).join('\n');
    out['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${langs.map((l) => `  <url>\n    <loc>${origin + PATHS[l]}</loc>\n${alt}\n  </url>`).join('\n')}\n</urlset>\n`;
  }
  return out;
}

// Die öffentliche Adresse: ausdrücklich gesetzt, sonst nur bei einem Produktionsbau des Hosters. Vorschauen bekommen keine.
export const publicOrigin = (env = process.env) =>
  env.PUBLIC_URL
  || (env.VERCEL_ENV === 'production' && env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`)
  || (env.NETLIFY && env.CONTEXT === 'production' && env.URL)
  || '';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const origin = publicOrigin();
  for (const [file, text] of Object.entries(buildPages(origin))) {
    const to = path.join(ROOT, 'public', file);
    mkdirSync(path.dirname(to), { recursive: true });
    writeFileSync(to, text);
  }
  console.log(origin ? `Seiten gebaut für ${origin}` : 'Seiten gebaut ohne öffentliche Adresse (kein Canonical, keine Sitemap). Für den Start PUBLIC_URL setzen.');
}
