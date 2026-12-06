// The card checklist's illustrations speak the page's language: a German reader saw "Near Lisbon" under „In der Nähe von Lissabon“.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { LOCALES } from '../src/domain/locales.ts';
import { guidePage } from '../src/content/guides/index.ts';
import { LABELS, localize } from '../scripts/guide-art.ts';

const PUBLIC = new URL('../public', import.meta.url);
const read = (path: string): string => readFileSync(new URL(`.${path}`, `${PUBLIC.href}/`), 'utf8');
const ENGLISH = ['PROFILE', 'FICTIONAL EXAMPLE', 'Near ', 'Joined', 'GIFTED SONG', 'The artist pair', 'top tracks'];

test('every language shows the checklist illustrations from its own folder, with no English label in them', () => {
  for (const locale of LOCALES) {
    const page = guidePage(locale, 'audio-twin-card-checklist');
    const shown = [...page.html.matchAll(/<img class="clue-art" src="([^"]+)"/g)].map((m) => m[1] ?? '');
    assert.equal(shown.length, 3, locale);
    assert.deepEqual(page.jsonLd.image, shown, `${locale}: search engines are told about the same pictures`);
    for (const src of shown) {
      assert.match(src, locale === 'en' ? /^\/guide-art\/audio-twin-[a-z-]+\.svg$/ : new RegExp(`^/guide-art/${locale}/audio-twin-[a-z-]+\\.svg$`), `${locale}: ${src}`);
      assert.ok(existsSync(new URL(`.${src}`, `${PUBLIC.href}/`)), `${locale}: ${src} exists`);
      if (locale === 'en') continue;
      const svg = read(src);
      for (const word of ENGLISH) assert.ok(!svg.includes(word), `${src} still says "${word}"`);
    }
  }
});

test('the translated illustrations are what scripts/guide-art.ts makes from the English ones', () => {
  for (const [locale, labels] of Object.entries(LABELS)) {
    for (const file of ['audio-twin-profile.svg', 'audio-twin-artist-pair.svg', 'audio-twin-gifted-song.svg']) {
      assert.equal(read(`/guide-art/${locale}/${file}`), localize(read(`/guide-art/${file}`), labels), `${locale}/${file}: run node scripts/guide-art.ts`);
    }
  }
});
