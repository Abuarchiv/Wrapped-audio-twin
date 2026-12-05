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
