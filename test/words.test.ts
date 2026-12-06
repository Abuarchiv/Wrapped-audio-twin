// Sentences that must be true in every language: what is said about the key, about how long a card lives, about a country or a
// language inside a sentence, and the mail about a yes given in advance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { OG_SIZE, ogHtml, ogLines } from '../scripts/og.ts';
import { llmsTxt } from '../scripts/prebuild.ts';
import { languageName, regionName } from '../src/client/places.ts';
import { searchGuide } from '../src/content/guides/index.ts';
import { HOME_FAQ } from '../src/content/home-faq.ts';
import { LOCALES, LOCALE_NAMES } from '../src/domain/locales.ts';
import type { Locale } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';
import { mailText } from '../src/server/mail.ts';

test('the key form says in plain words what the server does with the key: it does not keep it, so no mail can carry the link', () => {
  // "It never reaches our server" was said in all nine languages: the browser sends the key in a header and a cookie, as the safety guide says.
  const claimed: Record<Locale, RegExp> = {
    en: /never reaches our server/, de: /erreicht unseren Server nicht/, es: /no llega a nuestro servidor/, pt: /não chega ao nosso servidor/, fr: /n’arrive pas sur notre serveur/,
    it: /non arriva al nostro server/, nl: /bereikt onze server niet/, pl: /nie trafia on na nasz serwer/, tr: /sunucumuza ulaşmaz/,
  };
  const kept: Record<Locale, RegExp> = {
    en: /do not keep it/, de: /heben ihn selbst nicht auf/, es: /no lo guardamos/, pt: /não o guardamos/, fr: /ne le gardons pas/,
    it: /non lo conserviamo/, nl: /bewaren hem zelf niet/, pl: /nie przechowujemy/, tr: /saklamıyoruz/,
  };
  for (const locale of LOCALES) {
    const text = MESSAGES[locale].keyMail;
    assert.doesNotMatch(text, claimed[locale], `${locale}: the link does reach the server`);
    assert.doesNotMatch(text, /\bhash\b/i, `${locale}: no technical word for visitors`);
    assert.match(text, kept[locale], `${locale}: says that the site does not keep the link`);
  }
});

test('retention is one rule wherever it is stated: a card ends after 180 days without a visit', () => {
  const visit: Record<Locale, RegExp> = { en: /visit/, de: /Besuch|besucht/, es: /visit/, pt: /visit/, fr: /visit/, it: /visit/, nl: /bezoek|bezocht/, pl: /wizyt|odwiedzi/, tr: /ziyaret/ };
  const changed: Record<Locale, RegExp> = {
    en: /(without a change|nobody changed)/, de: /(ohne Änderung|niemand geändert)/, es: /(sin cambios|nadie cambió)/, pt: /(sem mudança|sem alteração|ninguém alterou)/, fr: /(sans changement|sans modification|n’a modifiée)/,
    it: /(senza modifiche|nessuno ha modificato)/, nl: /(zonder wijziging|niemand heeft gewijzigd)/, pl: /(bez zmian|nie zmienił)/, tr: /(değişmezse|değişiklik olmazsa|değiştirmediği)/,
  };
  for (const locale of LOCALES) {
    const places: Record<string, string> = {
      'the home FAQ': HOME_FAQ[locale].faq.map((item) => item.a).join('\n'),
      'the FAQ guide': searchGuide(locale, 'audio-twin-faq').sections.map(([, html]) => html).join('\n'),
      'the safety guide': searchGuide(locale, 'is-audio-twin-finder-safe').sections.map(([, html]) => html).join('\n'),
    };
    if (locale === 'en') places['llms.txt'] = llmsTxt('https://twin.example');
    for (const [where, text] of Object.entries(places)) {
      const windows = text.match(/.{0,90}\b180\b.{0,90}/gs) ?? [];
      assert.ok(windows.length > 0, `${locale}: ${where} states the 180 days`);
      for (const window of windows) {
        assert.match(window, visit[locale], `${locale}: ${where} says when the 180 days are counted from: ${window}`);
        assert.doesNotMatch(window, changed[locale], `${locale}: ${where} still says "without a change"`);
      }
    }
  }
});

test('"your twin\'s country" puts the name after a colon or in parentheses, so no article or case has to fit it', () => {
  // "Several recent cards come from United States": en, de, nl, pt and it need the article or a case that a name from Intl.DisplayNames does not bring.
  for (const locale of LOCALES) for (const country of ['US', 'GB', 'NL', 'AE', 'DE']) {
    const place = regionName(country, locale);
    const text = MESSAGES[locale].newSinceIn(place);
    assert.ok(text.endsWith(`${place}.`) || text.endsWith(`(${place}).`), `${locale}: the name closes the sentence: ${text}`);
    assert.match(text.slice(0, text.indexOf(place)), /[:(]\s?$/, `${locale}: a colon or an opening bracket stands before the name: ${text}`);
  }
});

test('a language is named in the reader\'s language, not in its own spelling', () => {
  assert.equal(languageName('fr', 'en'), 'French');
  assert.equal(languageName('fr', 'de'), 'Französisch');
  assert.equal(languageName('de', 'nl'), 'Duits');
  assert.equal(languageName('en', 'tr'), 'İngilizce');
  for (const reader of LOCALES) for (const named of LOCALES) {
    if (reader === named) continue;
    assert.notEqual(languageName(named, reader), LOCALE_NAMES[named], `${reader}: ${named} is not named in its own spelling`);
  }
  // The sentence is built from it: the German note no longer says "auf Français".
  assert.equal(MESSAGES.de.shareLangNote(languageName('fr', 'de')), 'Text und Bild sind auf Französisch, damit dein Twin sie lesen kann.');
  // French has no article that fits every name: "Le allemand", "Le anglais", "Le espagnol" and "Le italien" lack the elision, so the sentence names the thing ("la langue") and the name stands as its apposition.
  for (const wanted of LOCALES) {
    if (wanted === 'fr') continue;
    const text = MESSAGES.fr.shareLangFailed(languageName(wanted, 'fr'), languageName('fr', 'fr'));
    assert.ok(text.startsWith(`La langue ${languageName(wanted, 'fr')} n’a pas pu être chargée`), `fr: ${text}`);
    assert.doesNotMatch(text.split(':')[0] ?? '', /(?:^|\s)(?:Le|le|L’|l’)\p{L}/u, `fr: no bare article before a language name: ${text}`);
  }
  assert.match(MESSAGES.fr.shareLangFailed(languageName('de', 'fr'), languageName('fr', 'fr')), /^La langue allemand n’a pas pu être chargée/);
});

test('the mail about a yes given in advance says it once, and in Brazilian Portuguese', () => {
  const tautology: Record<Locale, RegExp> = {
    en: /given in advance, is already in/, de: /vorab gegeben, ist schon abgegeben/, es: /dado por adelantado, ya está dado/, pt: /dado antecipadamente, já está dado/, fr: /donné d’avance, est déjà là/,
    it: /dato in anticipo, è già stato dato/, nl: /vooraf gegeven, is al gegeven/, pl: /dane z góry, już padło/, tr: /verdiğin evet zaten verildi/,
  };
  for (const locale of LOCALES) {
    const { subject, text } = mailText(locale, 'early', 'https://x.example', 'c', 'a@b.example');
    assert.doesNotMatch(text, tautology[locale], `${locale}: the yes is not "given" twice in one sentence`);
    assert.ok(subject.length > 3 && text.includes('/#/me'), `${locale}: subject and link`);
  }
  const pt = mailText('pt', 'early', 'https://x.example', 'c', 'a@b.example');
  assert.doesNotMatch(`${pt.subject} ${pt.text}`, /à espera|(?<!\p{L})[Oo] seu sim|(?<!\p{L})O seu/u, 'the other Portuguese mails speak Brazilian: "seu", "você"');
});

test('every language has a link picture of its own, and the picture says what the page\'s alt text says', () => {
  // Italian, Dutch, Polish and Turkish pages pointed at a picture that was the English one byte for byte.
  const seen = new Map<string, Locale>();
  for (const locale of LOCALES) {
    const jpg = readFileSync(new URL(`../public/og/${locale}.jpg`, import.meta.url));
    const hash = createHash('sha256').update(jpg).digest('hex');
    assert.equal(seen.get(hash), undefined, `${locale}.jpg is the same file as ${seen.get(hash)}.jpg`);
    seen.set(hash, locale);
    // The size sits in the start-of-frame marker: height, then width.
    const sof = jpg.findIndex((byte, i) => byte === 0xff && (jpg[i + 1] === 0xc0 || jpg[i + 1] === 0xc2));
    assert.deepEqual({ width: jpg.readUInt16BE(sof + 7), height: jpg.readUInt16BE(sof + 5) }, OG_SIZE, `${locale}.jpg: the size link previews expect`);
    // What the generator draws is the alt text, so a reader of the alt text and a viewer of the picture get the same words.
    const { headline, line } = ogLines(locale);
    assert.equal(`${headline} ${line}`, MESSAGES[locale].ogAlt.replace(/\u00a0/g, ' '), `${locale}: headline and line are the whole alt text`);
    assert.ok(headline.endsWith('?') && line.length > 20, `${locale}: a question, then a sentence`);
  }
  assert.match(ogHtml('pl'), /Kim jest twój/);
  assert.match(ogHtml('tr'), /Audio Twin’in kim\?/);
});
