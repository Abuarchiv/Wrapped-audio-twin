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
};

export function mailText(lang, kind, url, code, to) {
  const t = TEXT[lang] || TEXT.de, [subject, body] = t[kind];
  return { to, subject: `Wrapped Audio Twin: ${subject}`, text: kind === 'confirm' ? body(url, code) : `${body(url, code)}\n\n${t.stop(url, code)}` };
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
