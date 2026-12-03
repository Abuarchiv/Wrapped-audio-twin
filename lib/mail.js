// E-Mail-Bescheid. Mit RESEND_API_KEY geht die Mail über Resend raus, sonst landet sie lokal in data/outbox.log.
// In keiner Mail stehen Daten aus einer Karte: nur der Hinweis, dass sich etwas getan hat, und der Abmelde-Link.
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const TEXT = {
  de: {
    confirm: ['Bitte bestätige deine E-Mail-Adresse', (u, c) => `Du möchtest eine Nachricht bekommen, sobald sich bei deiner Suche auf Wrapped Audio Twin etwas tut.\n\nBestätige deine Adresse hier:\n${u}/#/mail?do=ok&c=${c}\n\nWarst du das nicht? Dann musst du nichts tun. Ohne Bestätigung schreiben wir dir nie wieder.`],
    match: ['Jemand passt zu deiner Karte', (u) => `Auf Wrapped Audio Twin hat jemand eine Karte abgetippt, die zu deiner passt.\n\nSchau sie dir an und entscheide, ob das dein Twin ist:\n${u}/#/ich\n\nÖffne die Seite auf dem Gerät, mit dem du dich eingetragen hast, oder nimm deinen gespeicherten Link.`],
    yes: ['Die andere Hälfte hat Ja gesagt', (u) => `Die Person zu deinem Treffer auf Wrapped Audio Twin hat bestätigt.\n\nSchau nach, was jetzt noch fehlt:\n${u}/#/ich`],
    open: ['Ihr habt euch gefunden', (u) => `Ihr habt beide bestätigt und beide zugestimmt. Der Kontaktweg deines Twins ist jetzt sichtbar:\n${u}/#/ich`],
    stop: (u, c) => `Keine Mails mehr: ${u}/#/mail?do=stop&c=${c}`,
  },
  en: {
    confirm: ['Please confirm your email address', (u, c) => `You asked to be told when something happens with your search on Wrapped Audio Twin.\n\nConfirm your address here:\n${u}/#/mail?do=ok&c=${c}\n\nNot you? Then do nothing. Without confirmation we will never write again.`],
    match: ['Someone fits your card', (u) => `Someone on Wrapped Audio Twin typed in a card that fits yours.\n\nHave a look and decide whether this is your twin:\n${u}/#/ich\n\nOpen the page on the device you signed up with, or use your saved link.`],
    yes: ['The other half said yes', (u) => `The person behind your match on Wrapped Audio Twin has confirmed.\n\nSee what is still missing:\n${u}/#/ich`],
    open: ['You found each other', (u) => `You both confirmed and both agreed. Your twin's contact is now visible:\n${u}/#/ich`],
    stop: (u, c) => `No more emails: ${u}/#/mail?do=stop&c=${c}`,
  },
  es: {
    confirm: ['Confirma tu dirección de correo', (u, c) => `Pediste que te avisemos cuando pase algo con tu búsqueda en Wrapped Audio Twin.\n\nConfirma tu dirección aquí:\n${u}/#/mail?do=ok&c=${c}\n\n¿No fuiste tú? Entonces no hagas nada. Sin confirmación no volveremos a escribirte.`],
    match: ['Alguien encaja con tu tarjeta', (u) => `En Wrapped Audio Twin alguien escribió una tarjeta que encaja con la tuya.\n\nMírala y decide si es tu twin:\n${u}/#/ich\n\nAbre la página en el dispositivo con el que te registraste o usa tu enlace guardado.`],
    yes: ['La otra mitad dijo que sí', (u) => `La persona de tu coincidencia en Wrapped Audio Twin ha confirmado.\n\nMira qué falta todavía:\n${u}/#/ich`],
    open: ['Se encontraron', (u) => `Ambos confirmaron y ambos aceptaron. El contacto de tu twin ya está visible:\n${u}/#/ich`],
    stop: (u, c) => `No más correos: ${u}/#/mail?do=stop&c=${c}`,
  },
  pt: {
    confirm: ['Confirme seu endereço de e-mail', (u, c) => `Você pediu um aviso quando algo acontecer com a sua busca no Wrapped Audio Twin.\n\nConfirme seu endereço aqui:\n${u}/#/mail?do=ok&c=${c}\n\nNão foi você? Então não faça nada. Sem confirmação, nunca mais escreveremos.`],
    match: ['Alguém combina com seu cartão', (u) => `No Wrapped Audio Twin, alguém digitou um cartão que combina com o seu.\n\nDê uma olhada e decida se é o seu twin:\n${u}/#/ich\n\nAbra a página no aparelho em que você se cadastrou ou use seu link salvo.`],
    yes: ['A outra metade disse sim', (u) => `A pessoa do seu match no Wrapped Audio Twin confirmou.\n\nVeja o que ainda falta:\n${u}/#/ich`],
    open: ['Vocês se encontraram', (u) => `Vocês dois confirmaram e concordaram. O contato do seu twin agora está visível:\n${u}/#/ich`],
    stop: (u, c) => `Chega de e-mails: ${u}/#/mail?do=stop&c=${c}`,
  },
  fr: {
    confirm: ['Confirme ton adresse e-mail', (u, c) => `Tu as demandé un message dès qu’il se passe quelque chose dans ta recherche sur Wrapped Audio Twin.\n\nConfirme ton adresse ici\u00a0:\n${u}/#/mail?do=ok&c=${c}\n\nCe n’était pas toi\u00a0? Alors ne fais rien. Sans confirmation, nous ne t’écrirons plus jamais.`],
    match: ['Quelqu’un correspond à ta carte', (u) => `Sur Wrapped Audio Twin, quelqu’un a recopié une carte qui correspond à la tienne.\n\nRegarde-la et décide si c’est ton twin\u00a0:\n${u}/#/ich\n\nOuvre la page sur l’appareil utilisé pour ton inscription, ou prends ton lien enregistré.`],
    yes: ['L’autre moitié a dit oui', (u) => `La personne de ton match sur Wrapped Audio Twin a confirmé.\n\nRegarde ce qui manque encore\u00a0:\n${u}/#/ich`],
    open: ['Vous vous êtes trouvés', (u) => `Vous avez tous les deux confirmé et accepté. Le contact de ton twin est maintenant visible\u00a0:\n${u}/#/ich`],
    stop: (u, c) => `Plus d’e-mails\u00a0: ${u}/#/mail?do=stop&c=${c}`,
  },
};

export const MAIL_LANGS = Object.keys(TEXT);

export function mailText(lang, kind, url, code, to) {
  const t = TEXT[lang] || TEXT.de, [subject, body] = t[kind];
  // Links open the site in the language of the mail: English lives at /, the others under /de/, /es/, /pt/, /fr/.
  const home = `${url}${TEXT[lang] && lang !== 'en' ? `/${lang}` : (TEXT[lang] ? '' : '/de')}`;
  return { to, subject: `Wrapped Audio Twin: ${subject}`, text: kind === 'confirm' ? body(home, code) : `${body(home, code)}\n\n${t.stop(home, code)}` };
}

export function mailer({ key = process.env.RESEND_API_KEY, from = process.env.MAIL_FROM, outbox = null } = {}) {
  // send.ready sagt der Oberfläche, ob es überhaupt einen Versandweg gibt; ohne ihn bietet sie kein E-Mail-Feld an.
  return Object.assign(send, { ready: Boolean((key && from) || outbox) });
  async function send(mail) {
    if (key && from) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(8000),
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text }),
      });
      if (!res.ok) throw new Error(`Mailversand fehlgeschlagen: ${res.status}`);
      return;
    }
    if (!outbox) throw new Error('Kein Mailversand eingerichtet (RESEND_API_KEY, MAIL_FROM)');
    await mkdir(path.dirname(outbox), { recursive: true });
    await appendFile(outbox, `${JSON.stringify({ at: new Date().toISOString(), ...mail })}\n`);
  };
}
