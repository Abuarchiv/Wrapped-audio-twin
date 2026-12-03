// Match notifications by email. With RESEND_API_KEY the mail goes out through Resend, otherwise it lands in a local
// outbox file. No mail ever contains data from a card: only the note that something happened, and the unsubscribe link.
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_LOCALE, homePath, isLocale } from '../domain/locales.ts';
import type { Locale } from '../domain/locales.ts';

export type MailKind = 'confirm' | 'match' | 'yes' | 'open' | 'message' | 'hello' | 'mutual';
export interface Mail { to: string; subject: string; text: string }
type Body = (url: string, code: string) => string;
type Texts = Record<MailKind, [subject: string, body: Body]> & { stop: Body };

const TEXT: Record<Locale, Texts> = {
  de: {
    confirm: ['Bitte bestätige deine E-Mail-Adresse', (u, c) => `Du möchtest eine Nachricht bekommen, sobald sich bei deiner Suche auf Wrapped Audio Twin etwas tut.\n\nBestätige deine Adresse hier:\n${u}/#/mail?do=ok&c=${c}\n\nWarst du das nicht? Dann musst du nichts tun. Ohne Bestätigung schreiben wir dir nie wieder.`],
    match: ['Jemand passt zu deiner Karte', (u) => `Auf Wrapped Audio Twin hat jemand eine Karte abgetippt, die zu deiner passt.\n\nSchau sie dir an und entscheide, ob das dein Twin ist:\n${u}/#/me\n\nÖffne die Seite auf dem Gerät, mit dem du dich eingetragen hast, oder nimm deinen gespeicherten Link.`],
    yes: ['Die andere Hälfte hat Ja gesagt', (u) => `Die Person zu deinem Treffer auf Wrapped Audio Twin hat bestätigt.\n\nSchau nach, was jetzt noch fehlt:\n${u}/#/me`],
    open: ['Ihr habt euch gefunden', (u) => `Ihr habt beide Ja gesagt. Ihr könnt euch jetzt schreiben:\n${u}/#/messages`],
    message: ['Du hast eine neue Nachricht', (u) => `Auf Wrapped Audio Twin wartet eine neue Nachricht auf dich:\n${u}/#/messages`],
    hello: ['Jemand hat Hallo gesagt', (u) => `Auf Wrapped Audio Twin hat jemand Hallo gesagt, der etwas mit deiner Karte gemeinsam hat.\n\nSchau nach, wer es ist, und sag Hallo zurück:\n${u}/#/people`],
    mutual: ['Ihr habt beide Hallo gesagt', (u) => `Die Person, der du auf Wrapped Audio Twin Hallo gesagt hast, hat zurückgegrüßt. Euer privater Chat ist jetzt offen:\n${u}/#/messages`],
    stop: (u, c) => `Keine Mails mehr: ${u}/#/mail?do=stop&c=${c}`,
  },
  en: {
    confirm: ['Please confirm your email address', (u, c) => `You asked to be told when something happens with your search on Wrapped Audio Twin.\n\nConfirm your address here:\n${u}/#/mail?do=ok&c=${c}\n\nNot you? Then do nothing. Without confirmation we will never write again.`],
    match: ['Someone fits your card', (u) => `Someone on Wrapped Audio Twin typed in a card that fits yours.\n\nHave a look and decide whether this is your twin:\n${u}/#/me\n\nOpen the page on the device you signed up with, or use your saved link.`],
    yes: ['The other half said yes', (u) => `The person behind your match on Wrapped Audio Twin has confirmed.\n\nSee what is still missing:\n${u}/#/me`],
    open: ['You found each other', (u) => `You both said yes. You can write to each other now:\n${u}/#/messages`],
    message: ['You have a new message', (u) => `A new message is waiting for you on Wrapped Audio Twin:\n${u}/#/messages`],
    hello: ['Someone said hi', (u) => `Someone on Wrapped Audio Twin who shares something with your card said hi.\n\nSee who it is and say hi back:\n${u}/#/people`],
    mutual: ['You both said hi', (u) => `The person you said hi to on Wrapped Audio Twin said hi back. Your private chat is open now:\n${u}/#/messages`],
    stop: (u, c) => `No more emails: ${u}/#/mail?do=stop&c=${c}`,
  },
  es: {
    confirm: ['Confirma tu dirección de correo', (u, c) => `Pediste que te avisemos cuando pase algo con tu búsqueda en Wrapped Audio Twin.\n\nConfirma tu dirección aquí:\n${u}/#/mail?do=ok&c=${c}\n\n¿No fuiste tú? Entonces no hagas nada. Sin confirmación no volveremos a escribirte.`],
    match: ['Alguien encaja con tu tarjeta', (u) => `En Wrapped Audio Twin alguien escribió una tarjeta que encaja con la tuya.\n\nMírala y decide si es tu twin:\n${u}/#/me\n\nAbre la página en el dispositivo con el que te registraste o usa tu enlace guardado.`],
    yes: ['La otra mitad dijo que sí', (u) => `La persona de tu coincidencia en Wrapped Audio Twin ha confirmado.\n\nMira qué falta todavía:\n${u}/#/me`],
    open: ['Se encontraron', (u) => `Los dos dijeron que sí. Ya pueden escribirse:\n${u}/#/messages`],
    message: ['Tienes un mensaje nuevo', (u) => `Tienes un mensaje nuevo en Wrapped Audio Twin:\n${u}/#/messages`],
    hello: ['Alguien te saludó', (u) => `En Wrapped Audio Twin te saludó alguien que tiene algo en común con tu tarjeta.\n\nMira quién es y devuelve el saludo:\n${u}/#/people`],
    mutual: ['Os habéis saludado los dos', (u) => `La persona a la que saludaste en Wrapped Audio Twin te devolvió el saludo. Vuestro chat privado ya está abierto:\n${u}/#/messages`],
    stop: (u, c) => `No más correos: ${u}/#/mail?do=stop&c=${c}`,
  },
  pt: {
    confirm: ['Confirme seu endereço de e-mail', (u, c) => `Você pediu um aviso quando algo acontecer com a sua busca no Wrapped Audio Twin.\n\nConfirme seu endereço aqui:\n${u}/#/mail?do=ok&c=${c}\n\nNão foi você? Então não faça nada. Sem confirmação, nunca mais escreveremos.`],
    match: ['Alguém combina com seu cartão', (u) => `No Wrapped Audio Twin, alguém digitou um cartão que combina com o seu.\n\nDê uma olhada e decida se é o seu twin:\n${u}/#/me\n\nAbra a página no aparelho em que você se cadastrou ou use seu link salvo.`],
    yes: ['A outra metade disse sim', (u) => `A pessoa do seu match no Wrapped Audio Twin confirmou.\n\nVeja o que ainda falta:\n${u}/#/me`],
    open: ['Vocês se encontraram', (u) => `Vocês dois disseram sim. Agora podem conversar:\n${u}/#/messages`],
    message: ['Você tem uma nova mensagem', (u) => `Uma nova mensagem está esperando você no Wrapped Audio Twin:\n${u}/#/messages`],
    hello: ['Alguém disse oi', (u) => `No Wrapped Audio Twin, alguém que tem algo em comum com o seu cartão disse oi.\n\nVeja quem é e diga oi de volta:\n${u}/#/people`],
    mutual: ['Vocês dois disseram oi', (u) => `A pessoa para quem você disse oi no Wrapped Audio Twin disse oi de volta. O chat privado de vocês já está aberto:\n${u}/#/messages`],
    stop: (u, c) => `Chega de e-mails: ${u}/#/mail?do=stop&c=${c}`,
  },
  fr: {
    confirm: ['Confirme ton adresse e-mail', (u, c) => `Tu as demandé un message dès qu’il se passe quelque chose dans ta recherche sur Wrapped Audio Twin.\n\nConfirme ton adresse ici\u00a0:\n${u}/#/mail?do=ok&c=${c}\n\nCe n’était pas toi\u00a0? Alors ne fais rien. Sans confirmation, nous ne t’écrirons plus jamais.`],
    match: ['Quelqu’un correspond à ta carte', (u) => `Sur Wrapped Audio Twin, quelqu’un a recopié une carte qui correspond à la tienne.\n\nRegarde-la et décide si c’est ton twin\u00a0:\n${u}/#/me\n\nOuvre la page sur l’appareil utilisé pour ton inscription, ou prends ton lien enregistré.`],
    yes: ['L’autre moitié a dit oui', (u) => `La personne de ton match sur Wrapped Audio Twin a confirmé.\n\nRegarde ce qui manque encore\u00a0:\n${u}/#/me`],
    open: ['Vous vous êtes trouvés', (u) => `Vous avez dit oui tous les deux. Vous pouvez maintenant vous écrire\u00a0:\n${u}/#/messages`],
    message: ['Tu as un nouveau message', (u) => `Un nouveau message t’attend sur Wrapped Audio Twin\u00a0:\n${u}/#/messages`],
    hello: ['Quelqu’un t’a dit bonjour', (u) => `Sur Wrapped Audio Twin, quelqu’un qui a un point commun avec ta carte t’a dit bonjour.\n\nRegarde qui c’est et réponds\u00a0:\n${u}/#/people`],
    mutual: ['Vous vous êtes dit bonjour', (u) => `La personne à qui tu as dit bonjour sur Wrapped Audio Twin t’a répondu. Votre chat privé est maintenant ouvert\u00a0:\n${u}/#/messages`],
    stop: (u, c) => `Plus d’e-mails\u00a0: ${u}/#/mail?do=stop&c=${c}`,
  },
};

/** Builds one mail. Every mail but the confirmation request ends with the unsubscribe link. */
export function mailText(lang: Locale, kind: MailKind, url: string, code: string, to: string): Mail {
  // A card stored without a known language gets the default one, in the text and in the links alike.
  const known = isLocale(lang) ? lang : DEFAULT_LOCALE, t = TEXT[known], [subject, body] = t[kind];
  // Links open the site in the language of the mail. The texts append "/#/…" themselves, so the root comes without its slash.
  const home = url + homePath(known).replace(/\/$/, '');
  return { to, subject: `Wrapped Audio Twin: ${subject}`, text: kind === 'confirm' ? body(home, code) : `${body(home, code)}\n\n${t.stop(home, code)}` };
}

export interface Mailer {
  (mail: Mail): Promise<void>;
  /** Whether any delivery route exists. Without one the site does not offer the email field. */
  ready: boolean;
}

export function mailer({ key = process.env.RESEND_API_KEY, from = process.env.MAIL_FROM, outbox = null }: { key?: string | undefined; from?: string | undefined; outbox?: string | null } = {}): Mailer {
  async function send(mail: Mail): Promise<void> {
    if (key && from) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(8000),
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text }),
      });
      if (!res.ok) throw new Error(`Sending mail failed: ${res.status}`);
      return;
    }
    if (!outbox) throw new Error('No mail delivery configured (RESEND_API_KEY, MAIL_FROM)');
    await mkdir(path.dirname(outbox), { recursive: true });
    await appendFile(outbox, `${JSON.stringify({ at: new Date().toISOString(), ...mail })}\n`);
  }
  return Object.assign(send, { ready: Boolean((key && from) || outbox) });
}
