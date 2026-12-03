// Baut Startseite und Ratgeber je Sprache aus tools/page.html, den Texten in public/i18n.js und tools/guide.js:
// die Einstiegsseite und drei Ratgeber je Sprache, dazu public/robots.txt.
// Kennt der Bau die öffentliche Adresse (PUBLIC_URL, sonst die Produktionsadresse von Vercel oder Netlify),
// kommen Canonical, hreflang, absolute Vorschau-Adressen und public/sitemap.xml dazu.
// Aufruf: npm run build
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { GUIDE, GUIDE_SLUG } from './guide.js';
import { MISSING, MISSING_SLUG, NEWSROOM } from './missing-guide.js';
import { MATCH, MATCH_SLUG, MATCH_SOURCE } from './match-guide.js';
import { runMatchDemo } from './match-demo.js';
import { ENGLISH_SEARCH } from './english-search.js';
import { GERMAN_SEARCH } from './german-search.js';
import { WRAPPED_2026, WRAPPED_SLUG } from './wrapped-2026.js';
import { INTERNATIONAL_SEARCH } from './international-search.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PATHS = { en: '/', de: '/de/', es: '/es/', pt: '/pt/', fr: '/fr/' }; // erste Sprache = Standard (x-default)
const PAGES = { home: '', guide: GUIDE_SLUG, missing: MISSING_SLUG, match: MATCH_SLUG };                              // Seite -> Adresse unterhalb der Sprache
const LANGS = Object.keys(PATHS);
const SEARCH = { en: ENGLISH_SEARCH, de: GERMAN_SEARCH, ...INTERNATIONAL_SEARCH };
const pageEntries = [
  ...Object.entries(PAGES),
  ...[...Object.keys(ENGLISH_SEARCH), WRAPPED_SLUG].map(slug => ['search', slug]),
];
export const searchPaths = () => pageEntries.flatMap(([, slug]) => LANGS.map(lang => PATHS[lang] + slug));
const searchResources = (lang, current) => {
  const links = Object.entries({ ...SEARCH[lang], [WRAPPED_SLUG]: WRAPPED_2026[lang] })
    .filter(([slug]) => slug !== current)
    .map(([slug, page]) => `<a class="textlink" href="${PATHS[lang] + slug}">${esc(page.link)}</a>`);
  return `<p>${links.join(' · ')}</p>`;
};
const NAMES = { en: 'English', de: 'Deutsch', es: 'Español', pt: 'Português', fr: 'Français' }; // jede Sprache in ihrer eigenen Schreibweise
const OG_LOCALE = { en: 'en_US', de: 'de_DE', es: 'es_ES', pt: 'pt_BR', fr: 'fr_FR' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Skripte und Stile tragen ihren Inhalt als Versionsnummer in der Adresse und dürfen deshalb dauerhaft im Browser liegen
// (netlify.toml): Wer wiederkommt, fragt nur noch die Seite selbst ab. Ändert sich eine Datei, ändert sich ihre Adresse.
export const stamped = (html) => html.replace(/(src|href)="\/([\w-]+\.(?:js|css))"/g, (_, attr, file) =>
  `${attr}="/${file}?v=${createHash('sha256').update(readFileSync(path.join(ROOT, 'public', file))).digest('hex').slice(0, 8)}"`);
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,:;?!])/g, '$1').trim();

// Die Städteliste (public/cities.txt, gut 30.000 Zeilen) nach dem ersten Buchstaben des gefalteten Namens geteilt:
// public/cities/a.txt … z.txt und 0.txt für alles andere. Eine Stadt steht unter jedem Anfangsbuchstaben ihrer Namen.
// Die App lädt nur den Buchstaben, den jemand tippt. Faltung und Schlüssel kommen aus public/places.js, wie in der App.
export const CITY_KEYS = [...'abcdefghijklmnopqrstuvwxyz', '0'];
export function cityShards() {
  const ctx = vm.createContext({});
  vm.runInContext(`${readFileSync(path.join(ROOT, 'public/places.js'), 'utf8')};this.cityShard = cityShard`, ctx);
  const parts = Object.fromEntries(CITY_KEYS.map((k) => [k, []]));
  for (const line of readFileSync(path.join(ROOT, 'public/cities.txt'), 'utf8').split('\n')) {
    if (line) for (const k of new Set(line.split('|')[0].split(';').map(ctx.cityShard))) parts[k].push(line);
  }
  return Object.fromEntries(CITY_KEYS.map((k) => [`cities/${k}.txt`, parts[k].join('\n') + (parts[k].length ? '\n' : '')]));
}

// Derselbe Inhalt wie die Story der Startseite, für Leser ohne JavaScript. Die App ersetzt ihn beim Start.
const HOME_MAIN = `    <section class="static">
      <h1 class="say">{{r1}}</h1>
      <p class="sub">{{r1s}}</p>{{searchIntro}}
      <h2>{{r2}}</h2><p>{{r2s}}</p>
      <h2>{{r4}}</h2><p>{{r4s}}</p>
      <h2>{{r5}}</h2><p>{{r5s}}</p>
      <h2>{{r6}}</h2>
      <ul><li>{{v1k}}: {{v1}}</li><li>{{v2k}}: {{v2}}</li><li>{{v3k}}: {{v3}}</li><li>{{v4k}}: {{v4}}</li></ul>
      <p><a class="textlink" href="{{guideHref}}">{{guide}}</a> · <a class="textlink" href="{{missingHref}}">{{missingLink}}</a> · <a class="textlink" href="{{matchHref}}">{{matchLink}}</a></p>
{{searchResources}}
      <p>{{noscript}}</p>
      <p>{{builtBy}} <a class="textlink" href="https://github.com/Abuarchiv">Abuarchiv</a>.</p>
    </section>`;

// Der Ratgeber steht fertig im HTML und bleibt dort stehen; die App legt nur ihre Kulisse dahinter.
function guideMain(g, t, home, missing, slug) {
  const related = missing
    ? `<a class="textlink" href="${home + GUIDE_SLUG}">${esc(t.guide)}</a>`
    : `<a class="textlink" href="${home + MISSING_SLUG}">${esc(MISSING[g.lang].link)}</a>`;
  const start = `<a class="btn" href="${home}#/eintragen">${esc(t.start)}</a>`;
  const compare = slug === 'contact-audio-twin/'
    ? `<a class="textlink" href="${home}#/vergleichen">${esc(MATCH[g.lang].compareLink)}</a>`
    : '';
  const parts = g.sections.map(([q, html], i) => `      <h2>${esc(q)}</h2>\n      ${html.replaceAll('{home}', home)}${i === 3 && !missing ? `\n      <div class="row">${start}</div>` : ''}`);
  return `    <article class="legal-page guide">\n      <h1 class="title">${esc(g.h1)}</h1>\n      <p class="quiet">${esc(g.lede)}</p>\n${parts.join('\n')}\n      ${searchResources(g.lang, slug)}<div class="row">${related} · <a class="textlink" href="${home + MATCH_SLUG}">${esc(MATCH[g.lang].link)}</a></div>${missing ? '' : `\n      <div class="row">${start}${compare}</div>`}\n    </article>`;
}

// A build must never publish an example whose advertised outcome disagrees with the matcher.
function renderMatchDemo(g, t, home) {
  const d = runMatchDemo();
  if (!d.matching || d.lookalike || d.ambiguous || d.oneYes || !d.twoYeses) throw new Error('Matching-Demo: Ergebnis geändert');
  const examples = g.choices.map(([label, text], i) => `      <details class="case"><summary>${esc(label)}</summary><p>${esc(text)}</p><p><strong>${esc(g.results[i])}</strong></p></details>`).join('\n');
  return `    <article class="legal-page guide match-demo">
      <h1 class="title">${esc(g.h1)}</h1>
      <p class="quiet">${esc(g.lede)} <a class="textlink" href="${NEWSROOM}">Spotify Newsroom</a>.</p>
      <h2>${esc(g.compareTitle)}</h2>
      <p>${esc(g.compareIntro)}</p>
      <ol>${g.compareSteps.map(step => `<li>${esc(step)}</li>`).join('')}</ol>
      <p>${esc(g.comparePrivacy)}</p>
      <p><a class="btn" href="${home}#/vergleichen">${esc(g.compareLink)}</a></p>
      <h2>${esc(g.demoTitle)}</h2>
      <p>${esc(g.demoIntro)}</p>
${examples}
      <p class="quiet">${esc(g.caveat)}</p>
      <p>${esc(t.builtBy)} <a class="textlink" href="https://github.com/Abuarchiv">Abuarchiv</a>. <a class="textlink" href="${MATCH_SOURCE}">${esc(g.source)}</a></p>
      <div class="row"><a class="btn" href="${home}#/eintragen">${esc(t.start)}</a><a class="textlink" href="${home + GUIDE_SLUG}">${esc(g.next)}</a></div>
    </article>`;
}

export function buildPages(origin = '') {
  origin = origin.replace(/\/$/, '');
  const ctx = vm.createContext({});
  vm.runInContext(`${readFileSync(path.join(ROOT, 'public/i18n.js'), 'utf8')};this.T = T`, ctx);
  const tpl = readFileSync(path.join(ROOT, 'tools/page.html'), 'utf8');
  const out = {}, urls = [];
  const fill = (text, vars, t, lang) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (k in vars) return vars[k];
    if (typeof t[k] !== 'string') throw new Error(`Text fehlt: ${lang}.${k}`);
    return esc(t[k]);
  });
  for (const [page, slug] of pageEntries) for (const lang of LANGS) {
    const search = page === 'search';
    const t = ctx.T[lang], guide = page !== 'home', missing = page === 'missing', match = page === 'match';
    const g = slug === WRAPPED_SLUG ? WRAPPED_2026[lang] : search ? SEARCH[lang][slug] : match ? MATCH[lang] : missing ? MISSING[lang] : GUIDE[lang];
    const url = origin + PATHS[lang] + slug;
    if (!t || !g) throw new Error(`Texte fehlen: ${lang}`);
    const title = guide ? g.title : t.metaTitle, desc = guide ? g.desc : t.metaDesc;
    const ld = missing || match || search
      ? {
        '@context': 'https://schema.org', '@type': 'Article', headline: g.h1, description: desc, inLanguage: lang,
        author: { '@type': 'Organization', name: 'Wrapped Audio Twin', ...(origin && { url: origin + '/' }) },
        ...(origin && { url, mainEntityOfPage: url, image: g.images?.map(path => origin + path) ?? (origin + '/og.jpg') }),
      }
      : guide
      ? {
        '@context': 'https://schema.org', '@type': 'FAQPage', name: g.h1, inLanguage: lang, ...(origin && { url }),
        mainEntity: g.sections.map(([q, html]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(html) } })),
      }
      : {
        '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Wrapped Audio Twin', description: desc,
        applicationCategory: 'SocialNetworkingApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript',
        inLanguage: lang, isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, ...(origin && { url }),
      };
    const seo = [
      ...(origin ? [
        `<link rel="canonical" href="${url}">`,
        ...LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${origin + PATHS[l] + slug}">`),
        `<link rel="alternate" hreflang="x-default" href="${origin + PATHS.en + slug}">`,
        `<meta property="og:url" content="${url}">`,
      ] : []),
      ...(origin === 'https://wrappedaudiotwin.com' && page === 'home' && lang === 'en' ? ['<meta name="msvalidate.01" content="C8B021B8FABF8A235B1BCDDBACD5B39B">'] : []),
      `<meta property="og:type" content="${guide ? 'article' : 'website'}">`,
      '<meta property="og:site_name" content="Wrapped Audio Twin">',
      `<meta property="og:title" content="${esc(title)}">`,
      `<meta property="og:description" content="${esc(desc)}">`,
      `<meta property="og:locale" content="${OG_LOCALE[lang]}">`,
      ...LANGS.filter((l) => l !== lang).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}">`),
      `<meta property="og:image" content="${origin}/og.jpg">`,
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      `<meta property="og:image:alt" content="${esc(ctx.T.en.r1)}">`,
      '<meta name="twitter:card" content="summary_large_image">',
      `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
      ...(origin && page === 'home' && lang === 'en' ? [`<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Wrapped Audio Twin', url: origin + '/' })}</script>`] : []),
    ].map((l) => `  ${l}`).join('\n');
    const langOptions = LANGS.map((l) => `<option value="${l}" lang="${l}"${l === lang ? ' selected' : ''}>${NAMES[l]}</option>`).join('');
    const vars = {
      lang, langOptions, seo, title: esc(title), desc: esc(desc),
      main: match ? renderMatchDemo(g, t, PATHS[lang]) : guide ? guideMain({ ...g, lang }, t, PATHS[lang], missing, slug) : fill(HOME_MAIN, { guideHref: PATHS[lang] + GUIDE_SLUG, missingHref: PATHS[lang] + MISSING_SLUG, missingLink: esc(MISSING[lang].link), matchHref: PATHS[lang] + MATCH_SLUG, matchLink: esc(MATCH[lang].link),
        searchIntro: lang === 'en' ? `<p><a class="btn" href="/#/eintragen">${esc(t.start)}</a></p><p><a class="textlink" href="/audio-twin-card-checklist/">Which cards do I need?</a></p><p>Both people need to enter their own clues. Contact is only shared if both agree.</p>` : lang === 'de' ? `<p>Suche nach dem Musikzwilling aus deinem Spotify Wrapped 2026. Wenn ihr beide eure Karten eintragt, können wir eure Hinweise vergleichen.</p><p><a class="btn" href="/de/#/eintragen">Audio-Twin-Suche starten</a></p>` : '',
        searchResources: searchResources(lang),
      }, t, lang),
      markHref: guide ? PATHS[lang] : '#/', guideHref: PATHS[lang] + GUIDE_SLUG,
    };
    out[`${(PATHS[lang] + slug).slice(1)}index.html`] = stamped(fill(tpl, vars, t, lang));
    urls.push([PATHS[lang] + slug, slug, g.images ?? []]);
  }
  Object.assign(out, cityShards());
  out['robots.txt'] = `User-agent: *\nAllow: /\nDisallow: /api/\n${origin ? `\nSitemap: ${origin}/sitemap.xml\n` : ''}`;
  if (origin) {
    const alt = (slug) => [...LANGS.map((l) => [l, PATHS[l]]), ['x-default', PATHS.en]].map(([l, p]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${origin + p + slug}"/>`).join('\n');
    out['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.map(([p, slug, images]) => `  <url>\n    <loc>${origin + p}</loc>\n${alt(slug)}${images.map(path => `\n    <image:image><image:loc>${origin + path}</image:loc></image:image>`).join('')}\n  </url>`).join('\n')}\n</urlset>\n`;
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
