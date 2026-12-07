// Generates the static files Next.js serves from public/ but does not build itself. Runs before `next dev` and
// `next build` (see package.json):
//   public/cities/<letter>.txt  the world's cities split by first letter, loaded on demand while someone types
//   public/robots.txt           always
//   public/llms.txt             always: a plain-text description of the site for AI assistants
//   public/sitemap.xml          only when the public origin is known (PUBLIC_URL, or a production build on Vercel)
//   public/route.<hash>.js      always: public/route.js under a name that changes with its content, and its name in
//                               src/server/route-script.ts (rewritten only when the content changed; that file is committed)
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CITY_SHARDS, cityLineNames, cityShard } from '../src/client/places.ts';
import { guidePage, searchGuide } from '../src/content/guides/index.ts';
import { NEWSROOM } from '../src/content/guides/not-showing.ts';
import { NOT_MUTUAL_PRESS } from '../src/content/guides/links.ts';
import { UPDATED } from '../src/content/updated.ts';
import { DEFAULT_LOCALE, GUIDE_SLUGS, LOCALES, REPO_URL, SEARCH_GUIDE_SLUGS, allPagePaths, isSearchGuideSlug, pagePath, publicOrigin } from '../src/domain/locales.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');

/**
 * The city list (public/cities.txt, about 30,000 lines) split by the first letter of each folded name:
 * cities/a.txt … z.txt, and 0.txt for everything else. A city is filed under every first letter of its names, aliases included.
 * Folding and keys come from the same module the browser uses, so both always agree.
 */
export function cityShards(cities: string): Record<string, string> {
  const parts = new Map<string, string[]>(CITY_SHARDS.map((key) => [key, []]));
  for (const line of cities.split('\n')) {
    if (line) for (const key of new Set(cityLineNames(line).map(cityShard))) parts.get(key)?.push(line);
  }
  return Object.fromEntries([...parts].map(([key, lines]) => [`cities/${key}.txt`, lines.join('\n') + (lines.length ? '\n' : '')]));
}

/**
 * public/route.js holds the first paint back until it has run, so it must not cost a question to the server on every visit.
 * Under a name taken from its content it is kept for a year (next.config.ts), and a changed file reaches returning visitors
 * at once because the pages then name a file they never loaded.
 */
export const routeScriptName = (script: string): string => `/route.${createHash('sha256').update(script).digest('hex').slice(0, 8)}.js`;

export const routeScriptModule = (name: string): string => `// Written by scripts/prebuild.ts from public/route.js: the name of its copy that may be kept for a year. Do not edit.
export const ROUTE_SCRIPT = '${name}';
`;

export const robotsTxt = (origin: string): string => `User-agent: *\nAllow: /\nDisallow: /api/\n${origin ? `\nSitemap: ${origin}/sitemap.xml\n` : ''}`;

/**
 * What an AI assistant should know about the site, in the llms.txt format (a title, a summary, lists of links). Every statement is one
 * that the code backs, and each names the file where to check it: an assistant that repeats it repeats something true.
 * Without a public origin the links are root-relative, so a preview build never names an address it does not have.
 */
export function llmsTxt(origin: string): string {
  const code = (file: string): string => `${REPO_URL}/blob/main/${file}`;
  const guides = [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS].map((slug) => `- [${guidePage('en', slug).crumb}](${origin}${pagePath('en', slug)}): ${guidePage('en', slug).description}`);
  return `# Wrapped Audio Twin

> A free, open source website where the two people behind a Spotify Wrapped 2026 Audio Twin can find each other. It is an independent fan project and is not affiliated with or endorsed by Spotify.

What the site does, each statement with the file in the open source code where it can be checked:

- Screenshots are read in the visitor's browser (Tesseract.js) and are never uploaded. The Content Security Policy allows connections to the site's own origin only. Code: ${code('src/client/scan.ts')} and ${code('src/server/headers.ts')}.
- There are no accounts and no login with Spotify. Saving a card returns a random key that the server stores only as a SHA-256 hash. Code: ${code('src/server/api.ts')}.
- Contact needs two yeses. A private text chat opens only after both people confirmed the match and both said they are open to be contacted. Code: ${code('src/domain/match.ts')}.
- Cards cannot be browsed. Only people who switched on "Show me to people like me" appear in a list, and only people who switched it on can see that list. The public totals hold counts only. Code: ${code('src/domain/people.ts')} and ${code('src/domain/stand.ts')}.
- The page loads nothing from other hosts, and there are no ads. Code: ${code('src/server/headers.ts')}.
- A card is deleted when its owner deletes it, or after 180 days without a visit. Code: ${code('src/server/api.ts')}.
- Only people aged 18 or older can add a card.
- The interface exists in nine languages: English at /, and German, Spanish, Portuguese, French, Italian, Dutch, Polish and Turkish under /de/, /es/, /pt/, /fr/, /it/, /nl/, /pl/ and /tr/.
- The code is open source under the Apache License 2.0: ${REPO_URL}

What is not promised: a pair forms only when both people use the same site, and the site cannot find a twin who never adds a card. Spotify has said Audio Twin matches are not necessarily mutual (${NOT_MUTUAL_PRESS}). Spotify's own announcement: ${NEWSROOM}

## Guides

${guides.join('\n')}

Every guide exists in all nine languages under the same names, for example ${origin}${pagePath('de', 'audio-twin-faq')}. The comparison of other finder sites is dated: each row says on which day its pages were read.

## Source

- [Source code](${REPO_URL})
- [Architecture and promises](${code('docs/architecture.md')})
`;
}

/** Every page, each listing all its language versions (itself included) and its own pictures. `lastmod` is the day the page's text last changed (`src/content/updated.ts`). */
export function sitemapXml(origin: string): string {
  const urls = allPagePaths().map(({ locale, slug, path: pathname }) => {
    const alternates = [...LOCALES.map((l) => [l, pagePath(l, slug)] as const), ['x-default', pagePath(DEFAULT_LOCALE, slug)] as const]
      .map(([lang, href]) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${origin + href}"/>`).join('\n');
    const images = (isSearchGuideSlug(slug) ? searchGuide(locale, slug).images ?? [] : [])
      .map((src) => `\n    <image:image><image:loc>${origin + src}</image:loc></image:image>`).join('');
    return `  <url>\n    <loc>${origin + pathname}</loc>\n    <lastmod>${UPDATED[slug].modified}</lastmod>\n${alternates}${images}\n  </url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const origin = publicOrigin();
  const files: Record<string, string> = { ...cityShards(readFileSync(path.join(PUBLIC, 'cities.txt'), 'utf8')), 'robots.txt': robotsTxt(origin), 'llms.txt': llmsTxt(origin) };
  const script = readFileSync(path.join(PUBLIC, 'route.js'), 'utf8'), route = routeScriptName(script);
  files[route.slice(1)] = script;
  for (const old of readdirSync(PUBLIC).filter((file) => /^route\.[0-9a-f]{8}\.js$/.test(file) && `/${file}` !== route)) rmSync(path.join(PUBLIC, old));
  const nameFile = path.join(ROOT, 'src', 'server', 'route-script.ts');
  if (readFileSync(nameFile, 'utf8') !== routeScriptModule(route)) writeFileSync(nameFile, routeScriptModule(route));
  if (origin) files['sitemap.xml'] = sitemapXml(origin);
  else rmSync(path.join(PUBLIC, 'sitemap.xml'), { force: true }); // never ship a sitemap left over from another build
  for (const [file, text] of Object.entries(files)) {
    const to = path.join(PUBLIC, file);
    mkdirSync(path.dirname(to), { recursive: true });
    writeFileSync(to, text);
  }
  console.log(origin ? `Static files generated for ${origin}` : 'Static files generated without a public origin (no canonical URLs, no sitemap). Set PUBLIC_URL for a release build.');
}
