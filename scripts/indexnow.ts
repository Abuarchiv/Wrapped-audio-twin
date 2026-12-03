// Reports every page to IndexNow (Bing, Yandex, Seznam, Naver): run once after a deploy with new content.
// The key is public and served as public/<key>.txt; that is how the site proves the report comes from it.
// Usage: PUBLIC_URL=https://wrappedaudiotwin.com npm run indexnow
import { readdirSync } from 'node:fs';
import { allPagePaths, publicOrigin } from '../src/domain/locales.ts';

const origin = publicOrigin();
if (!origin) throw new Error('PUBLIC_URL is not set');
const key = readdirSync(new URL('../public/', import.meta.url)).map((file) => /^([0-9a-f]{32})\.txt$/.exec(file)?.[1]).find(Boolean);
if (!key) throw new Error('Key file public/<32 hex characters>.txt is missing');
const urlList = allPagePaths().map(({ path }) => origin + path);
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(origin).host, key, keyLocation: `${origin}/${key}.txt`, urlList }),
});
console.log(`IndexNow: ${res.status} for ${urlList.length} URLs`); // 200 or 202 = accepted
if (!res.ok) process.exitCode = 1;
