// What the words promise and how they read: every promise matches what the server does, and each language keeps one
// register and one name for each thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { guidePage } from '../src/content/guides/index.ts';
import { GUIDE_SLUGS, LOCALES, SEARCH_GUIDE_SLUGS, LEGAL_SLUGS } from '../src/domain/locales.ts';
import type { Locale } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';
import { mailText } from '../src/server/mail.ts';
import type { MailKind } from '../src/server/mail.ts';

/** Every string of a language, including what its functions say for typical arguments. */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (typeof value === 'function') {
    const said = (value as (...a: unknown[]) => unknown)(2, 3);
    if (typeof said === 'string') out.push(said);
  } else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) strings(v, out);
  return out;
}
const plain = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;/g, ' ');

test('the email promise names every kind of mail the server sends, in all nine languages', () => {
  // api.ts sends: a fitting card, the other half's yes, an open chat, a message (at most every six hours), a hello and a hello back.
  const old: Record<Locale, RegExp> = {
    en: /Never otherwise/, de: /Sonst nie/, es: /Nunca por otro motivo/, pt: /Nunca por outro motivo/, fr: /Jamais autrement/,
    it: /Mai per altro/, nl: /Verder nooit/, pl: /Poza tym nigdy/, tr: /Başka hiçbir zaman/,
  };
  const six: Record<Locale, RegExp> = { en: /six hours/, de: /sechs Stunden/, es: /seis horas/, pt: /seis horas/, fr: /six heures/, it: /sei ore/, nl: /zes uur/, pl: /sześć godzin/, tr: /altı saatte/ };
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    assert.doesNotMatch(t.emailHint, old[locale], `${locale}: "only when someone fits your card" is no longer all we write about`);
    assert.match(t.mailOkText, six[locale], `${locale}: the consent text names the limit for messages`);
    assert.ok(t.emailHint.length > 90 && t.mailOkText.length > 120, `${locale}: says more than the fitting card`);
  }
  for (const kind of ['match', 'early', 'yes', 'open', 'message', 'hello', 'mutual'] as MailKind[]) assert.ok(mailText('en', kind, 'https://x.example', 'c', 'a@b.example').subject, `the server really sends "${kind}"`);
});

test('"two yeses open the chat" is not said where two hellos open one as well', () => {
  const stale: Record<Locale, RegExp> = {
    en: /two yeses/i, de: /zwei Ja/, es: /dos síes/, pt: /dois sins/, fr: /deux oui/, it: /due sì/, nl: /twee keer ja/, pl: /dwa „tak”/, tr: /iki evet/,
  };
  for (const locale of LOCALES) {
    assert.doesNotMatch(MESSAGES[locale].r6, stale[locale], `${locale}.r6`);
    assert.doesNotMatch(MESSAGES[locale].metaDesc, stale[locale], `${locale}.metaDesc`);
    // The guide that tells the way in also tells the other one: people who listen like you.
    assert.match(plain(guidePage(locale, 'audio-twin').html), new RegExp(MESSAGES[locale].pplSwitch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${locale}: the how-to names the People switch`);
  }
});

test('screenshots are never "uploaded" in the words of the shared poster or the story', () => {
  assert.doesNotMatch(MESSAGES.de.posterCall, /hoch/);
  for (const locale of ['es', 'pt'] as const) assert.doesNotMatch(`${MESSAGES[locale].posterCall} ${MESSAGES[locale].y2a}`, /\b(Sube|subió|Envie|enviou)\b/, locale);
  assert.doesNotMatch(plain(guidePage('es', 'audio-twin').html), /suba una tarjeta/);
  assert.doesNotMatch(plain(guidePage('pt', 'audio-twin').html), /enviar um cartão/);
});

test('the first screen says which pictures to choose and that they stay on the device', () => {
  assert.match(MESSAGES.en.dropPromise, /Audio Twin screenshots/);
  assert.match(MESSAGES.en.dropPromise, /never leave your device/);
  for (const locale of LOCALES) assert.ok(MESSAGES[locale].dropPromise.length > 40 && MESSAGES[locale].dropPromise !== MESSAGES.en.dropPromise || locale === 'en', `${locale}: translated`);
});

test('Spanish: one register for people who are two ("vosotros"), never "ustedes" next to it', () => {
  const es = strings(MESSAGES.es).join('\n');
  const mails = (['confirm', 'match', 'early', 'yes', 'open', 'message', 'hello', 'mutual'] as MailKind[]).map((k) => mailText('es', k, 'u', 'c', 'a@b.c').text).join('\n');
  assert.doesNotMatch(`${es}\n${mails}`, /\b(Ustedes|ustedes|Están|Comparen|Añadan|Ya pueden|les espera|dijeron que sí|Se encontraron)\b/);
  assert.match(mails, /Os encontrasteis|dijisteis/, 'the mail for an open chat speaks like the screens');
  assert.doesNotMatch(MESSAGES.es.candTitle + MESSAGES.es.f.sameCountry, /gemelo/, 'a twin is "twin" on every screen');
});

test('Portuguese: "você" register and one word each for twin and match', () => {
  const pt = strings(MESSAGES.pt).join('\n');
  assert.doesNotMatch(pt, /\bEspera\.|\bVai, comece|combinaç|correspondência|gêmeo(?! musical)/);
  assert.equal(MESSAGES.pt.y1a, 'Espere.');
});

test('French: "salut" for hello in the screens and the mails, a real tab label, and no space before ? : ; ! »', () => {
  const fr = strings(MESSAGES.fr), mails = (['hello', 'mutual'] as MailKind[]).map((k) => mailText('fr', k, 'u', 'c', 'a@b.c').text);
  assert.doesNotMatch([...fr, ...mails].join('\n'), /bonjour|Écoute quand toi|deux salut\b|Vous deux seulement|\bGens\b(?! comme)/);
  assert.equal(MESSAGES.fr.tabPeople, 'Personnes');
  // A line break between a word and its punctuation leaves the mark alone at the start of the next line: it needs a no-break space.
  const pages = [
    ...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS, ...LEGAL_SLUGS,
  ].map((slug) => plain(guidePage('fr', slug).html));
  const bare = /[^  \s] [?:;!»]|« /;
  for (const text of [...fr, ...pages]) {
    const hit = text.replace(/https?:\/\/\S+/g, '').match(new RegExp(`.{0,20}${bare.source}.{0,10}`, 's'));
    assert.equal(hit, null, `plain space before punctuation: "${hit?.[0]}"`);
  }
});

test('German: du-form without a formal-looking "Ihre", and a notification that reads like a sentence', () => {
  const de = strings(MESSAGES.de).join('\n');
  assert.doesNotMatch(de, /\bIhre\b|\bIhr Wrapped|E-Mail-Bescheid|E-Mail für den Bescheid|steht bei Leute\b/);
  assert.equal(MESSAGES.de.notifyBtn, 'Benachrichtige mich');
  assert.match(MESSAGES.de.mailWait('a@e.example'), /Klick zuerst auf den Link in der Mail, die wir an a@e\.example geschickt haben/);
  // One imperative form: the short one ("Wähl", not "Wähle").
  assert.doesNotMatch(de, /\b(Wähle|Prüfe|Füge|Tippe|Bestätige|Speichere)\b/);
});

test('home FAQ: every language answers the same questions, French keeps its no-break spaces, German its short imperatives', async () => {
  const { HOME_FAQ } = await import('../src/content/home-faq.ts');
  for (const locale of LOCALES) {
    const faq = HOME_FAQ[locale];
    assert.equal(faq.faq.length, HOME_FAQ.en.faq.length, `${locale}: same number of questions`);
    assert.deepEqual(faq.faq.map((item) => item.more?.[0]), HOME_FAQ.en.faq.map((item) => item.more?.[0]), `${locale}: same guides linked`);
    if (locale !== 'en') assert.notEqual(faq.how, HOME_FAQ.en.how, `${locale}: translated`);
  }
  const fr = strings(HOME_FAQ.fr).join('\n');
  assert.doesNotMatch(fr, /[^  \s] [?:;!»]/);
  assert.doesNotMatch(strings(HOME_FAQ.de).join('\n'), /\b(Wähle|Prüfe|Füge|Tippe|Bestätige|Speichere|Ihre)\b/);
});

test('guide texts: true to the one-screen form, no "?." after a linked question, one name per thing, plain English', () => {
  const page = (locale: Locale, slug: (typeof GUIDE_SLUGS)[number] | (typeof SEARCH_GUIDE_SLUGS)[number]): string => plain(guidePage(locale, slug).html);
  const heads = (locale: Locale, slug: (typeof SEARCH_GUIDE_SLUGS)[number]): string[] => [...guidePage(locale, slug).html.matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => m[1]!);
  // The form is one screen now: no numbered steps, and nothing about the person themselves is required (src/client/draft.ts).
  const steps: Record<Locale, RegExp> = {
    en: /\bstep [15]\b|requires your own/i, de: /Schritt [15]\b|fragt das Formular trotzdem/, es: /\bpaso [15]\b|pide tu propio país/, pt: /\bpasso [15]\b|ainda pede seu próprio/,
    fr: /étape [15]\b|demande quand même/, it: /\bpasso [15]\b|chiede comunque/, nl: /\bstap [15]\b|vraagt wel om je eigen/, pl: /\bkroku [15]\b|i tak pyta/, tr: /[15]\. adımda|yine de kendi ülkeni/,
  };
  const yourself: Record<Locale, RegExp> = {
    en: /details about yourself/, de: /Angaben über dich/, es: /te pide sobre ti/, pt: /sobre você que o formulário/, fr: /renseignements demandés sur toi/,
    it: /dati su di te che ti vengono chiesti/, nl: /gegevens over jezelf die het formulier vraagt/, pl: /dane o sobie, o które prosi/, tr: /senin hakkında istenen bilgileri/,
  };
  // The site holds well over a thousand cards: "new, so few cards" is no longer true.
  const few: Record<Locale, RegExp> = {
    en: /few cards/, de: /wenige Karten/, es: /pocas tarjetas/, pt: /poucos cartões/, fr: /peu de cartes/, it: /poche schede/, nl: /weinig kaarten/, pl: /kart jest na razie niewiele/, tr: /az kart var/,
  };
  // Spotify's control on Home is a filter; "feed" was a second name for it.
  const feed: Record<Locale, RegExp> = {
    en: /Wrapped feed/i, de: /Wrapped-Feed/, es: /feed de Wrapped/, pt: /\bfeed\b/, fr: /fil Wrapped/, it: /feed di Wrapped/, nl: /Wrapped-feed/, pl: /kanał Wrapped/, tr: /Wrapped akış/,
  };
  // Our own legal notice names a person and a way to reach them, not a street address, so the advice cannot ask for one.
  const address: Record<Locale, RegExp> = {
    en: /real address|a request’s address/, de: /echter Anschrift|Adresse einer Anfrage/, es: /dirección real|dirección de una petición/, pt: /endereço real|endereço de uma requisição/,
    fr: /vraie adresse|adresse d’une requête/, it: /indirizzo vero|indirizzo di una richiesta/, nl: /echt adres|adres van een verzoek/, pl: /prawdziwym adresem|adres żądania/, tr: /Gerçek bir adresi|isteğin adresi/,
  };
  for (const locale of LOCALES) {
    for (const slug of [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS]) {
      const hit = page(locale, slug).match(/.{0,40}\?\s*\..{0,10}/);
      assert.equal(hit, null, `${locale}/${slug}: a linked question ends the sentence with "?.": "${hit?.[0]}"`);
      assert.doesNotMatch(page(locale, slug), feed[locale], `${locale}/${slug}: the Wrapped filter has one name`);
    }
    assert.doesNotMatch(page(locale, 'audio-twin-card-checklist'), steps[locale], `${locale}: the checklist describes the form there is`);
    assert.doesNotMatch(page(locale, 'contact-audio-twin'), yourself[locale], `${locale}: starting a search asks for the card's clues only`);
    assert.doesNotMatch(page(locale, 'audio-twin'), few[locale], `${locale}: the how-to does not say few cards are in`);
    assert.doesNotMatch(page(locale, 'is-audio-twin-finder-safe'), address[locale], `${locale}: the safety advice fits the site's own notice`);
    // The contact page asks its question once, in its title; the later heading says what it answers.
    const contact = heads(locale, 'contact-audio-twin');
    assert.equal(contact.filter((h) => /chat|czat|sohbet/i.test(h)).length, 1, `${locale}: one heading about how the chat works`);
  }
  assert.ok(heads('en', 'contact-audio-twin').includes('How does the chat here work?'));
  assert.ok(heads('de', 'contact-audio-twin').includes('Wie funktioniert der Chat hier?'));
  // The Wrapped guide's heading is a question a person asks; the misspellings people type stay in the answer.
  assert.ok(heads('en', 'spotify-wrapped-2026').includes('Wrap, Wrapped or Rap: which one is your recap?'));
  assert.ok(heads('de', 'spotify-wrapped-2026').includes('Wrap, Wrapped oder Rap: Was ist dein Jahresrückblick?'));
  for (const locale of ['en', 'de', 'it', 'nl', 'pl', 'tr'] as const) {
    assert.match(page(locale, 'spotify-wrapped-2026'), /Spotify Wrap 2026/, `${locale}: the search words stay in the answer`);
    assert.ok(heads(locale, 'spotify-wrapped-2026').every((h) => !/Spotify (Wrap|Rap)\b/.test(h)), `${locale}: no search phrase as a heading`);
  }
  // English: "open to being contacted", and "twin" in lower case except in the name "Audio Twin".
  const english = [...GUIDE_SLUGS, ...SEARCH_GUIDE_SLUGS].map((slug) => page('en', slug)).join('\n');
  assert.doesNotMatch(`${english}\n${strings(MESSAGES.en).join('\n')}`, /open to be contacted/i);
  const capital = english.match(/.{0,30}(?<!Audio )(?<!Apollo )\bTwin\b.{0,20}/);
  assert.equal(capital, null, `English writes "twin": "${capital?.[0]}"`);
  assert.match(page('en', 'is-audio-twin-finder-safe'), /IP address is kept only as a salted hash/);
  // German: what the safety and what-is guides say reads like German, not like a translation.
  assert.match(page('de', 'is-audio-twin-finder-safe'), /Niemand prüft, hier oder anderswo, wer jemand wirklich ist/);
  assert.match(page('de', 'what-is-audio-twin'), /ist unabhängig und wird von Spotify weder betrieben noch empfohlen/);
});
