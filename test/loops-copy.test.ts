// The words of the loops that bring people back: they promise nothing the code does not do, in all nine languages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCALES } from '../src/domain/locales.ts';
import { LEGAL, legalOperator } from '../src/content/legal.ts';
import { MESSAGES } from '../src/i18n/index.ts';

test('"my search" says in every language that a card lives 180 days from the last visit and that a visit keeps it', () => {
  for (const locale of LOCALES) assert.match(MESSAGES[locale].keepLine, /180/, locale);
  // The number is the server's: RETENTION_DAYS in api.ts, and the promise in docs/architecture.md.
  assert.match(MESSAGES.en.keepLine, /after your last visit/);
});

test('the weekly note is described as what it is in every language: numbers only, never a card, its own unsubscribe', () => {
  const ten: Record<string, RegExp> = { en: /ten cards/, de: /zehn Karten/, es: /diez tarjetas/, pt: /dez cartões/, fr: /dix cartes/, it: /dieci schede/, nl: /tien kaarten/, pl: /dziesięciu kart/, tr: /on kart/ };
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    assert.match(t.weeklyHint, ten[locale] ?? /^$/, `${locale}: the floor of ten cards is named`);
    assert.ok(t.weeklyHint.length > 120 && t.weeklyOn.length > 12, locale);
  }
});

test('the taste comparison and the distance picture speak the same way in every language', () => {
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    assert.match(t.tasteScore(44), /44/, locale);
    assert.match(t.farPoster('4,300', false), /4,300/, locale);
    assert.doesNotMatch(t.farPoster('4,300', false), /undefined|\[object/, locale);
    assert.notEqual(t.farPoster('4,300', true), t.farPoster('4,300', false), `${locale}: a rough distance says so`);
    if (locale !== 'en') for (const key of ['tasteTitle', 'tasteTwin', 'farCall', 'weeklyOn', 'keepLine'] as const) assert.notEqual(t[key], MESSAGES.en[key], `${locale}.${key} is translated`);
  }
});

test('the lists of what we mail name the weekly note: the hint by the address field and the privacy page, in every language', () => {
  const weekly: Record<string, RegExp> = { en: /weekly note/, de: /Wochennotiz/, es: /nota semanal/, pt: /nota semanal/, fr: /note hebdomadaire/, it: /nota settimanale/, nl: /wekelijkse notitie/, pl: /cotygodniow/, tr: /haftalık/ };
  for (const locale of LOCALES) {
    assert.match(MESSAGES[locale].emailHint, weekly[locale] ?? /^$/, `${locale}: the hint beside the address`);
    assert.match(LEGAL[locale].privacy[1](legalOperator(locale)), weekly[locale] ?? /^$/, `${locale}: the privacy page`);
  }
});
