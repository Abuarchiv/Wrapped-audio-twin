// Impressum und Datenschutz in allen Sprachen der Seite.
// name und email hat der Betreiber am 2026-12-03 genannt. Wären sie leer, stünde auf den Seiten sichtbar, dass sie fehlen.
// Die Adresse ist eine Weiterleitung (IONOS) an sein eigenes Postfach.
const OPERATOR = {
  name: 'Abubakar Abdi Tube',
  email: 'hallo@wrappedaudiotwin.com',
  host: 'Vercel Inc. (USA)',
  db: 'Supabase Inc. (USA; Frankfurt, EU)',
  mail: 'Resend Inc. (USA)',
};

// Je Sprache zwei ganze Sätze (Name, Adresse), weil sich das Verb nach dem Wort richtet.
const LEGAL_MISSING = {
  de: ['Name fehlt noch und wird vor dem Start eingetragen', 'Adresse fehlt noch und wird vor dem Start eingetragen'],
  en: ['Name still missing, to be added before launch', 'Address still missing, to be added before launch'],
  es: ['El nombre falta todavía y se añadirá antes del lanzamiento', 'La dirección falta todavía y se añadirá antes del lanzamiento'],
  pt: ['O nome ainda falta e será adicionado antes do lançamento', 'O endereço ainda falta e será adicionado antes do lançamento'],
  fr: ['Le nom manque encore et sera ajouté avant le lancement', 'L’adresse manque encore et sera ajoutée avant le lancement'],
};
const legalOperator = (lang, o = OPERATOR) => {
  const miss = (i) => `<span class="missing">${LEGAL_MISSING[lang][i]}</span>`;
  return { ...o, name: o.name || miss(0), contact: o.email ? `<a class="textlink" href="mailto:${o.email}">${o.email}</a>` : miss(1) };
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
  es: {
    imprint: ['Aviso legal', (o) => `
      <p class="quiet">Servicio privado, sin fines comerciales.</p>
      <h2>Responsable</h2><p>${o.name}</p><p>Wrapped Audio Twin se gestiona de forma privada y gratuita.</p>
      <h2>Contacto</h2><p>Correo: ${o.contact}</p>
      <h2>Independencia</h2><p>Wrapped Audio Twin es un proyecto de fans y no tiene relación con Spotify. «Spotify» y «Wrapped» son marcas de Spotify AB y se mencionan aquí solo para describir para qué sirve este sitio.</p>
      <h2>Fuentes</h2><p>Datos de lugares: GeoNames (CC BY 4.0). Contornos de los continentes: Natural Earth (dominio público). Tipografías: Anybody y Figtree (SIL Open Font License). Reconocimiento de texto: tesseract.js (Apache-2.0).</p>`],
    privacy: ['Privacidad', (o) => `
      <p class="quiet">En resumen: solo guardamos lo que tú escribes. No hay cuentas, ni cookies, ni publicidad, ni rastreo.</p>
      <h2>Quién es responsable</h2><p>${o.name}, correo: ${o.contact}</p>
      <h2>Qué guardamos</h2><p>Tu tarjeta: lo que Wrapped mostró sobre tu twin y lo que escribes sobre ti (país, lugar aproximado redondeado a unos 10 km, edad, signo zodiacal, hora de escucha, mes en que te uniste, música). Además tu contacto, un nombre si quieres y una dirección de correo para avisos si quieres. De tu enlace guardamos solo un hash, no el enlace.</p>
      <h2>Para qué y con qué base</h2><p>Únicamente para comparar tu tarjeta con las de otras personas y ponerlos en contacto. La base es tu consentimiento (art. 6.1.a del RGPD). Puedes retirarlo en cualquier momento borrando tu tarjeta.</p>
      <h2>Quién ve qué</h2><p>Nadie puede explorar las tarjetas. Otra persona solo ve lo que su propio Wrapped mostró sobre ti, y solo cuando ambas tarjetas encajan con claridad. Ve tu contacto solo cuando ambos han confirmado y ambos han aceptado. Nadie ve tu dirección de correo. Solo son públicos el número de tarjetas y un punto por región del mundo en una cuadrícula de 5 grados (varios cientos de kilómetros).</p>
      <h2>Cuánto tiempo</h2><p>Hasta que borres tu tarjeta, como máximo 180 días después del último cambio. Al borrar se eliminan de inmediato la tarjeta, las decisiones y la dirección de correo.</p>
      <h2>Avisos por correo</h2><p>Solo si introduces una dirección y haces clic en el enlace del correo de confirmación. Los correos no contienen ningún dato de las tarjetas. Cada correo incluye un enlace para darse de baja. Envío: ${o.mail}.</p>
      <h2>Capturas de pantalla</h2><p>Si eliges capturas de pantalla, tu navegador lee el texto por sí mismo. Las imágenes no salen de tu dispositivo.</p>
      <h2>En tu dispositivo</h2><p>Tu navegador recuerda tu enlace, el idioma, el borrador y qué coincidencias ya viste (localStorage y sessionStorage). Sirve solo para el funcionamiento del sitio. Con «Cerrar sesión en este dispositivo» eliminas el enlace.</p>
      <h2>Tecnología y destinatarios</h2><p>El sitio está alojado en ${o.host} y la base de datos en ${o.db}. Al abrir el sitio, el proveedor de alojamiento trata datos técnicamente necesarios, como tu dirección IP. Para evitar registros masivos guardamos un hash truncado de tu dirección IP durante 24 horas como máximo. Los datos pueden transferirse a EE. UU.; los proveedores se apoyan en el Marco de Privacidad de Datos UE-EE. UU. o en cláusulas contractuales tipo. Las tipografías y los scripts se sirven desde nuestro propio servidor; no se integran servicios de terceros.</p>
      <h2>Edad mínima</h2><p>Este sitio es para personas de 18 años o más.</p>
      <h2>Tus derechos</h2><p>Puedes solicitar acceso, rectificación, supresión, limitación y una copia de tus datos, y presentar una reclamación ante una autoridad de protección de datos. Cambiar y borrar es más rápido con tu enlace. Si no, escribe a la dirección de arriba.</p>`],
  },
  pt: {
    imprint: ['Aviso legal', (o) => `
      <p class="quiet">Serviço privado, sem fins comerciais.</p>
      <h2>Responsável</h2><p>${o.name}</p><p>O Wrapped Audio Twin é mantido de forma privada e gratuita.</p>
      <h2>Contato</h2><p>E-mail: ${o.contact}</p>
      <h2>Independência</h2><p>O Wrapped Audio Twin é um projeto de fãs e não tem relação com o Spotify. “Spotify” e “Wrapped” são marcas da Spotify AB e são citadas aqui apenas para descrever para que serve este site.</p>
      <h2>Fontes</h2><p>Dados de lugares: GeoNames (CC BY 4.0). Contornos dos continentes: Natural Earth (domínio público). Tipografias: Anybody e Figtree (SIL Open Font License). Reconhecimento de texto: tesseract.js (Apache-2.0).</p>`],
    privacy: ['Privacidade', (o) => `
      <p class="quiet">Em resumo: só guardamos o que você mesmo digita. Não há contas, cookies, anúncios nem rastreamento.</p>
      <h2>Quem é responsável</h2><p>${o.name}, e-mail: ${o.contact}</p>
      <h2>O que guardamos</h2><p>Seu cartão: o que o Wrapped mostrou sobre seu twin e o que você informa sobre si (país, lugar aproximado arredondado para cerca de 10 km, idade, signo, horário de escuta, mês em que entrou, música). Também seu contato, um nome se quiser e um endereço de e-mail para avisos se quiser. Do seu link guardamos apenas um hash, não o link.</p>
      <h2>Para quê e com que base</h2><p>Apenas para comparar seu cartão com os de outras pessoas e aproximar vocês. A base é o seu consentimento (art. 6.º, n.º 1, alínea a, do RGPD). Você pode retirá-lo a qualquer momento apagando seu cartão.</p>
      <h2>Quem vê o quê</h2><p>Ninguém pode navegar pelos cartões. Outra pessoa só vê o que o próprio Wrapped dela mostrou sobre você, e só quando os dois cartões combinam com clareza. Ela só vê seu contato depois que vocês dois confirmarem e concordarem. Ninguém vê seu endereço de e-mail. São públicos apenas o número de cartões e um ponto por região do mundo em uma grade de 5 graus (várias centenas de quilômetros).</p>
      <h2>Por quanto tempo</h2><p>Até você apagar seu cartão, no máximo 180 dias após a última alteração. Apagar remove na hora o cartão, as decisões e o endereço de e-mail.</p>
      <h2>Avisos por e-mail</h2><p>Só se você informar um endereço e clicar no link do e-mail de confirmação. Os e-mails não contêm nenhum dado dos cartões. Todo e-mail tem um link para cancelar. Envio: ${o.mail}.</p>
      <h2>Capturas de tela</h2><p>Se você escolher capturas de tela, seu navegador lê o texto sozinho. As imagens não saem do seu aparelho.</p>
      <h2>No seu aparelho</h2><p>Seu navegador guarda seu link, o idioma, o rascunho e quais matches você já viu (localStorage e sessionStorage). Isso serve apenas para o funcionamento do site. Com “Sair neste aparelho” você remove o link.</p>
      <h2>Tecnologia e destinatários</h2><p>O site é hospedado por ${o.host} e o banco de dados por ${o.db}. Ao abrir o site, o provedor de hospedagem trata dados tecnicamente necessários, como seu endereço IP. Para evitar cadastros em massa, guardamos um hash truncado do seu endereço IP por no máximo 24 horas. Os dados podem ser transferidos para os EUA; os provedores se baseiam no Data Privacy Framework UE-EUA ou em cláusulas contratuais padrão. Fontes e scripts são servidos do nosso próprio servidor; nenhum serviço de terceiros é incorporado.</p>
      <h2>Idade mínima</h2><p>Este site é para pessoas com 18 anos ou mais.</p>
      <h2>Seus direitos</h2><p>Você pode pedir acesso, correção, exclusão, limitação e uma cópia dos seus dados, e pode reclamar a uma autoridade de proteção de dados. Alterar e apagar é mais rápido pelo seu link. Caso contrário, escreva para o endereço acima.</p>`],
  },
  fr: {
    imprint: ['Mentions légales', (o) => `
      <p class="quiet">Service privé, non commercial.</p>
      <h2>Responsable</h2><p>${o.name}</p><p>Wrapped Audio Twin est géré à titre privé et gratuitement.</p>
      <h2>Contact</h2><p>E-mail\u00a0: ${o.contact}</p>
      <h2>Indépendance</h2><p>Wrapped Audio Twin est un projet de fans, sans lien avec Spotify. «\u00a0Spotify\u00a0» et «\u00a0Wrapped\u00a0» sont des marques de Spotify AB et ne sont citées ici que pour décrire à quoi sert ce site.</p>
      <h2>Sources</h2><p>Données de lieux\u00a0: GeoNames (CC BY 4.0). Contours des continents\u00a0: Natural Earth (domaine public). Polices\u00a0: Anybody et Figtree (SIL Open Font License). Reconnaissance de texte\u00a0: tesseract.js (Apache-2.0).</p>`],
    privacy: ['Confidentialité', (o) => `
      <p class="quiet">En bref\u00a0: nous n’enregistrons que ce que tu saisis toi-même. Il n’y a ni comptes, ni cookies, ni publicité, ni pistage.</p>
      <h2>Qui est responsable</h2><p>${o.name}, e-mail\u00a0: ${o.contact}</p>
      <h2>Ce que nous enregistrons</h2><p>Ta carte\u00a0: ce que Wrapped a montré de ton twin et ce que tu indiques sur toi (pays, lieu approximatif arrondi à environ 10 km, âge, signe astrologique, moment d’écoute, mois d’inscription, musique). S’y ajoutent ton contact, un nom si tu le souhaites et une adresse e-mail pour les notifications si tu le souhaites. De ton lien, nous ne gardons qu’une empreinte, pas le lien lui-même.</p>
      <h2>Pourquoi, et sur quelle base</h2><p>Uniquement pour comparer ta carte avec celles des autres et vous réunir. La base est ton consentement (art. 6, paragraphe 1, point a, du RGPD). Tu peux le retirer à tout moment en supprimant ta carte.</p>
      <h2>Qui voit quoi</h2><p>Personne ne peut parcourir les cartes. Une autre personne ne voit que ce que son propre Wrapped a montré de toi, et seulement si les deux cartes correspondent clairement. Elle ne voit ton contact qu’une fois que vous avez tous les deux confirmé et accepté. Personne ne voit ton adresse e-mail. Seuls sont publics le nombre de cartes et un point par région du monde sur une grille de 5 degrés (plusieurs centaines de kilomètres).</p>
      <h2>Combien de temps</h2><p>Jusqu’à ce que tu supprimes ta carte, au plus 180 jours après la dernière modification. La suppression efface aussitôt la carte, les décisions et l’adresse e-mail.</p>
      <h2>Notifications par e-mail</h2><p>Seulement si tu indiques une adresse et cliques sur le lien de l’e-mail de confirmation. Les e-mails ne contiennent aucune donnée issue des cartes. Chaque e-mail comporte un lien de désabonnement. Envoi\u00a0: ${o.mail}.</p>
      <h2>Captures d’écran</h2><p>Si tu choisis des captures d’écran, ton navigateur lit lui-même le texte. Les images ne quittent pas ton appareil.</p>
      <h2>Sur ton appareil</h2><p>Ton navigateur retient ton lien, la langue, ton brouillon et les matchs que tu as déjà vus (localStorage et sessionStorage). Cela sert uniquement au fonctionnement du site. «\u00a0Se déconnecter sur cet appareil\u00a0» supprime le lien.</p>
      <h2>Technique et destinataires</h2><p>Le site est hébergé par ${o.host}, la base de données par ${o.db}. Quand tu ouvres le site, l’hébergeur traite des données techniquement nécessaires, comme ton adresse IP. Pour empêcher les inscriptions en masse, nous conservons une empreinte tronquée de ton adresse IP pendant 24 heures au plus. Des données peuvent être transférées vers les États-Unis\u00a0; les prestataires s’appuient sur le cadre de protection des données UE-États-Unis ou sur des clauses contractuelles types. Les polices et les scripts sont servis depuis notre propre serveur\u00a0; aucun service tiers n’est intégré.</p>
      <h2>Âge minimum</h2><p>Ce site s’adresse aux personnes de 18 ans et plus.</p>
      <h2>Tes droits</h2><p>Tu peux demander l’accès, la rectification, l’effacement, la limitation et une copie de tes données, et déposer une réclamation auprès d’une autorité de protection des données. Le plus rapide pour modifier ou supprimer est de passer par ton lien. Sinon, écris à l’adresse ci-dessus.</p>`],
  },
};
