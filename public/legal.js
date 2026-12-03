// Impressum und Datenschutz, deutsch und englisch.
// name und email trägt der Betreiber selbst ein. Solange sie leer sind, steht auf den Seiten sichtbar, dass sie fehlen.
const OPERATOR = {
  name: '',
  email: '',
  host: 'Netlify, Inc. (USA)',
  db: 'Neon Inc. (USA)',
  mail: 'Resend Inc. (USA)',
};

const LEGAL_MISSING = { de: 'fehlt noch und wird vor dem Start eingetragen', en: 'still missing, to be added before launch' };
const legalOperator = (lang, o = OPERATOR) => {
  const miss = (what) => `<span class="missing">${what} ${LEGAL_MISSING[lang]}</span>`;
  return { ...o, name: o.name || miss('Name'), contact: o.email ? `<a class="textlink" href="mailto:${o.email}">${o.email}</a>` : miss(lang === 'de' ? 'Adresse' : 'Address') };
};

const LEGAL = {
  de: {
    imprint: ['Impressum', (o) => `
      <p class="quiet">Privates, nicht-kommerzielles Angebot.</p>
      <h2>Betreiber</h2><p>${o.name}</p><p>Wrapped Audio Twin wird privat und kostenlos betrieben.</p>
      <h2>Kontakt</h2><p>E-Mail: ${o.contact}</p>
      <h2>Unabhängigkeit</h2><p>Wrapped Audio Twin ist ein Fan-Projekt und steht in keiner Verbindung zu Spotify. „Spotify“ und „Wrapped“ sind Marken der Spotify AB und werden hier nur genannt, um zu beschreiben, wofür die Seite da ist.</p>
      <h2>Quellen</h2><p>Ortsdaten: GeoNames (CC BY 4.0). Umrisse der Kontinente: Natural Earth (gemeinfrei). Schriften: Anybody und Figtree (SIL Open Font License). Texterkennung: tesseract.js (Apache-2.0).</p>`],
    privacy: ['Datenschutz', (o) => `
      <p class="quiet">Kurz: Wir speichern nur, was du selbst einträgst. Es gibt keine Konten, keine Cookies, keine Werbung und kein Tracking.</p>
      <h2>Wer verantwortlich ist</h2><p>${o.name}, E-Mail: ${o.contact}</p>
      <h2>Was wir speichern</h2><p>Deine Karte: was Wrapped über deinen Twin gezeigt hat, und was du über dich einträgst (Land, ungefährer Ort auf etwa 10 km gerundet, Alter, Sternzeichen, Hörzeit, Beitrittsmonat, Musik). Dazu deinen Kontaktweg, auf Wunsch einen Namen und auf Wunsch eine E-Mail-Adresse für den Bescheid. Von deinem Link speichern wir nur einen Prüfwert, nicht den Link selbst.</p>
      <h2>Wozu und auf welcher Grundlage</h2><p>Einzig, um deine Karte mit den Karten anderer abzugleichen und euch zusammenzubringen. Grundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du kannst sie jederzeit widerrufen, indem du deine Karte löschst.</p>
      <h2>Wer was sieht</h2><p>Niemand kann Karten durchsuchen. Eine andere Person sieht nur, was ihr eigenes Wrapped über dich gezeigt hat, und nur, wenn beide Karten eindeutig zusammenpassen. Deinen Kontaktweg sieht sie erst, wenn ihr beide bestätigt und beide freigegeben habt. Deine E-Mail-Adresse sieht niemand. Öffentlich ist nur die Zahl der Karten und ein Punkt je Weltregion in einem Raster von 5 Grad (mehrere hundert Kilometer).</p>
      <h2>Wie lange</h2><p>Bis du deine Karte löschst, längstens 180 Tage nach der letzten Änderung. Löschen entfernt Karte, Entscheidungen und E-Mail-Adresse sofort.</p>
      <h2>E-Mail-Bescheid</h2><p>Nur wenn du eine Adresse einträgst und den Link in der Bestätigungsmail anklickst. Die Mails enthalten keine Angaben aus Karten. Jede Mail hat einen Abmelde-Link. Versand: ${o.mail}.</p>
      <h2>Screenshots</h2><p>Lädst du Screenshots hoch, liest dein Browser den Text selbst aus. Die Bilder verlassen dein Gerät nicht.</p>
      <h2>Auf deinem Gerät</h2><p>Dein Browser merkt sich deinen Link, die Sprache, den Entwurf und welche Treffer du schon gesehen hast (localStorage und sessionStorage). Das dient nur der Bedienung. Über „Auf diesem Gerät abmelden“ entfernst du den Link.</p>
      <h2>Technik und Empfänger</h2><p>Die Seite läuft bei ${o.host}, die Datenbank bei ${o.db}. Beim Aufruf verarbeitet der Hoster technisch nötige Daten wie deine IP-Adresse. Gegen Massen-Einträge speichern wir einen gekürzten Prüfwert deiner IP-Adresse für höchstens 24 Stunden. Dabei können Daten in die USA übertragen werden; die Anbieter stützen das auf das EU-US Data Privacy Framework oder Standardvertragsklauseln. Schriften und Skripte liegen auf unserem Server, es werden keine Dienste Dritter eingebunden.</p>
      <h2>Mindestalter</h2><p>Die Seite ist für Menschen ab 18 Jahren.</p>
      <h2>Deine Rechte</h2><p>Du kannst Auskunft, Berichtigung, Löschung, Einschränkung und Herausgabe deiner Daten verlangen und dich bei einer Datenschutz-Aufsichtsbehörde beschweren. Am schnellsten geht Ändern und Löschen über deinen Link. Sonst schreib an die Adresse oben.</p>`],
  },
  en: {
    imprint: ['Legal notice', (o) => `
      <p class="quiet">Private, non-commercial service.</p>
      <h2>Operator</h2><p>${o.name}</p><p>Wrapped Audio Twin is run privately and free of charge.</p>
      <h2>Contact</h2><p>Email: ${o.contact}</p>
      <h2>Independence</h2><p>Wrapped Audio Twin is a fan project and is not affiliated with Spotify. “Spotify” and “Wrapped” are trademarks of Spotify AB and are named here only to describe what this site is for.</p>
      <h2>Sources</h2><p>Place data: GeoNames (CC BY 4.0). Continent outlines: Natural Earth (public domain). Typefaces: Anybody and Figtree (SIL Open Font License). Text recognition: tesseract.js (Apache-2.0).</p>`],
    privacy: ['Privacy', (o) => `
      <p class="quiet">In short: we store only what you enter yourself. There are no accounts, no cookies, no ads and no tracking.</p>
      <h2>Who is responsible</h2><p>${o.name}, email: ${o.contact}</p>
      <h2>What we store</h2><p>Your card: what Wrapped showed about your twin, and what you enter about yourself (country, approximate place rounded to about 10 km, age, star sign, listening time, month you joined, music). Also your contact, a name if you like, and an email address for notifications if you like. Of your link we keep only a hash, not the link itself.</p>
      <h2>Why, and on what basis</h2><p>Only to compare your card with other people's cards and bring you together. The basis is your consent (Art. 6(1)(a) GDPR). You can withdraw it at any time by deleting your card.</p>
      <h2>Who sees what</h2><p>Nobody can browse cards. Another person sees only what their own Wrapped showed about you, and only when both cards clearly fit. They see your contact only after you have both confirmed and both agreed. Nobody sees your email address. Public are only the number of cards and one dot per world region on a 5 degree grid (several hundred kilometres).</p>
      <h2>How long</h2><p>Until you delete your card, at most 180 days after the last change. Deleting removes the card, the decisions and the email address at once.</p>
      <h2>Email notifications</h2><p>Only if you enter an address and click the link in the confirmation email. The emails contain nothing from any card. Every email has an unsubscribe link. Sent via ${o.mail}.</p>
      <h2>Screenshots</h2><p>If you upload screenshots, your browser reads the text itself. The images never leave your device.</p>
      <h2>On your device</h2><p>Your browser remembers your link, the language, your draft and which matches you have already seen (localStorage and sessionStorage). This is only for operating the site. “Sign out on this device” removes the link.</p>
      <h2>Technology and recipients</h2><p>The site is hosted by ${o.host}, the database by ${o.db}. When you open the site, the host processes technically necessary data such as your IP address. To stop mass entries we keep a truncated hash of your IP address for at most 24 hours. Data may be transferred to the USA; the providers rely on the EU-US Data Privacy Framework or standard contractual clauses. Fonts and scripts are served from our own server; no third-party services are embedded.</p>
      <h2>Minimum age</h2><p>This site is for people aged 18 and over.</p>
      <h2>Your rights</h2><p>You can ask for access, correction, deletion, restriction and a copy of your data, and you can complain to a data protection authority. Changing and deleting is quickest through your link. Otherwise write to the address above.</p>`],
  },
};
