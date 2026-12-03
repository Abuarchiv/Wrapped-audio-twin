// Meldet alle Seiten an IndexNow (Bing, Yandex, Seznam, Naver): nach einem Deploy mit neuem Inhalt einmal aufrufen.
// Der Schlüssel ist öffentlich und liegt als public/<schlüssel>.txt auf der Seite; damit beweist die Seite, dass die Meldung von ihr kommt.
// Aufruf: PUBLIC_URL=https://wrappedaudiotwin.com node tools/indexnow.js
import { readdirSync } from 'node:fs';
import { PATHS, PAGES, publicOrigin } from './build-pages.js';

const origin = publicOrigin().replace(/\/$/, '');
if (!origin) throw new Error('PUBLIC_URL fehlt');
const key = readdirSync(new URL('../public/', import.meta.url)).map((f) => /^([0-9a-f]{32})\.txt$/.exec(f)?.[1]).find(Boolean);
if (!key) throw new Error('Schlüsseldatei public/<32 Hex-Zeichen>.txt fehlt');
const urlList = Object.values(PAGES).flatMap((slug) => Object.values(PATHS).map((p) => origin + p + slug));
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(origin).host, key, keyLocation: `${origin}/${key}.txt`, urlList }),
});
console.log(`IndexNow: ${res.status} für ${urlList.length} Adressen`); // 200 oder 202 = angenommen
if (!res.ok) process.exitCode = 1;
