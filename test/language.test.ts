// Which language the bare address opens in: a choice in the footer, then the country, then the device.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCALES } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';
import { COUNTRY_LOCALE, acceptedLocale, preferredLocale } from '../src/domain/preferred-locale.ts';

test('language of "/": the choice in the footer first, then the country, then the device, then English', () => {
  assert.equal(preferredLocale({ chosen: 'en', country: 'DE', accepted: 'de-DE' }), 'en', 'a choice outranks country and device');
  assert.equal(preferredLocale({ chosen: 'fr', country: 'US', accepted: 'en-US' }), 'fr');
  assert.equal(preferredLocale({ chosen: 'klingon', country: 'DE', accepted: 'en' }), 'de', 'a cookie we did not write is ignored');
  assert.equal(preferredLocale({ country: 'DE', accepted: 'en-US,en;q=0.9' }), 'de', 'the country outranks the device');
  assert.equal(preferredLocale({ country: 'US', accepted: 'de-DE,de;q=0.9' }), 'en', 'also when the country speaks English');
  assert.equal(preferredLocale({ country: 'br', accepted: 'en' }), 'pt', 'the country code in any case');
  for (const [country, locale] of [['IT', 'it'], ['NL', 'nl'], ['PL', 'pl'], ['TR', 'tr']] as const) assert.equal(preferredLocale({ country, accepted: 'en-US' }), locale, `${country}: the country decides`);
  for (const country of ['CH', 'BE', 'CA', 'JP', '', null, undefined]) {
    assert.equal(preferredLocale({ country, accepted: 'fr-CH,fr;q=0.9,de;q=0.8' }), 'fr', `${String(country)}: several languages or unknown, the device decides`);
  }
  assert.equal(preferredLocale({ country: 'JP', accepted: 'ja' }), 'en', 'none of our languages: English');
  assert.equal(preferredLocale({}), 'en', 'a crawler sends neither country nor language');
});

test('device language: the browser\'s order of preference, regions folded into their language', () => {
  assert.equal(acceptedLocale('pt-BR,pt;q=0.9,en;q=0.8'), 'pt');
  assert.equal(acceptedLocale('es-419'), 'es');
  assert.equal(acceptedLocale('ja,de;q=0.5,fr;q=0.7'), 'fr', 'the highest weight among our languages');
  assert.equal(acceptedLocale('en;q=0.4, de;q=0.9'), 'de');
  assert.equal(acceptedLocale('de;q=0, en'), 'en', 'q=0 means "not this one"');
  assert.equal(acceptedLocale('EN-us'), 'en');
  assert.equal(acceptedLocale('nl-BE,nl;q=0.9,en;q=0.5'), 'nl');
  assert.equal(acceptedLocale('tr-TR,tr;q=0.9'), 'tr');
  for (const nothing of ['', '*', 'ja,zh-CN;q=0.8', ';;;', null, undefined]) assert.equal(acceptedLocale(nothing), null, String(nothing));
});

test('country table: valid codes, one language each, every language covered', () => {
  for (const [code, locale] of COUNTRY_LOCALE) {
    assert.match(code, /^[A-Z]{2}$/, code);
    assert.ok(LOCALES.includes(locale), code);
  }
  assert.deepEqual([...new Set(COUNTRY_LOCALE.values())].sort(), [...LOCALES].sort());
  for (const mixed of ['CH', 'BE', 'LU', 'CA']) assert.equal(COUNTRY_LOCALE.has(mixed), false, `${mixed} has several languages`);
});

test('crawlers are told apart from people, so "/" never redirects a search engine', async () => {
  const { isCrawler } = await import('../src/domain/preferred-locale.ts');
  assert.equal(isCrawler('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), true);
  assert.equal(isCrawler('Mozilla/5.0 (compatible; bingbot/2.0)'), true);
  assert.equal(isCrawler('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1'), false);
  assert.equal(isCrawler('Mozilla/5.0 (compatible; Google-InspectionTool/1.0)'), true, 'the URL inspection of Search Console does not say "bot"');
  assert.equal(isCrawler('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'), false);
  for (const agent of ['WhatsApp/2.23.20.0 A', 'Mozilla/5.0 (compatible; SkypeUriPreview Preview/0.5)', 'Pinterest/0.2 (+http://www.pinterest.com/bot.html)', 'vkShare; +http://vk.com/dev/Share', 'http.rb/5.1.1 (Mastodon/4.3.0; +https://mastodon.social/)']) {
    assert.equal(isCrawler(agent), true, `${agent}: a link preview must see the English home page`);
  }
  assert.equal(isCrawler(null), false);
});

test('two buttons on one story slide never carry the same name: "continue" is not the label of "next"', () => {
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    // A screen reader lists them by name: one that resumes and one that advances must be told apart.
    assert.notEqual(t.yPlay, t.next, `${locale}: Play and Next`);
    assert.notEqual(t.yPlay, t.yPause, `${locale}: Play and Pause`);
  }
});
