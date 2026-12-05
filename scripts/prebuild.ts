// Generates the static files Next.js serves from public/ but does not build itself. Runs before `next dev` and
// `next build` (see package.json):
//   public/cities/<letter>.txt  the world's cities split by first letter, loaded on demand while someone types
//   public/robots.txt           always
//   public/sitemap.xml          only when the public origin is known (PUBLIC_URL, or a production build on Vercel)
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CITY_SHARDS, cityLineNames, cityShard } from '../src/client/places.ts';
import { searchGuide } from '../src/content/guides/index.ts';
import { DEFAULT_LOCALE, LOCALES, allPagePaths, buildDate, isSearchGuideSlug, pagePath, publicOrigin } from '../src/domain/locales.ts';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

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

export const robotsTxt = (origin: string): string => `User-agent: *\nAllow: /\nDisallow: /api/\n${origin ? `\nSitemap: ${origin}/sitemap.xml\n` : ''}`;

/** Every page, each listing all its language versions (itself included) and its own pictures. `lastmod` is the deploy date. */
export function sitemapXml(origin: string, lastmod = buildDate()): string {
  const urls = allPagePaths().map(({ locale, slug, path: pathname }) => {
    const alternates = [...LOCALES.map((l) => [l, pagePath(l, slug)] as const), ['x-default', pagePath(DEFAULT_LOCALE, slug)] as const]
      .map(([lang, href]) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${origin + href}"/>`).join('\n');
    const images = (isSearchGuideSlug(slug) ? searchGuide(locale, slug).images ?? [] : [])
      .map((src) => `\n    <image:image><image:loc>${origin + src}</image:loc></image:image>`).join('');
    return `  <url>\n    <loc>${origin + pathname}</loc>\n    <lastmod>${lastmod}</lastmod>\n${alternates}${images}\n  </url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const origin = publicOrigin();
  const files: Record<string, string> = { ...cityShards(readFileSync(path.join(PUBLIC, 'cities.txt'), 'utf8')), 'robots.txt': robotsTxt(origin) };
  if (origin) files['sitemap.xml'] = sitemapXml(origin);
  else rmSync(path.join(PUBLIC, 'sitemap.xml'), { force: true }); // never ship a sitemap left over from another build
  for (const [file, text] of Object.entries(files)) {
    const to = path.join(PUBLIC, file);
    mkdirSync(path.dirname(to), { recursive: true });
    writeFileSync(to, text);
  }
  console.log(origin ? `Static files generated for ${origin}` : 'Static files generated without a public origin (no canonical URLs, no sitemap). Set PUBLIC_URL for a release build.');
}
