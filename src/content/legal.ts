// Legal notice and privacy policy in every language of the site, as ready-made HTML.
// The operator's name and contact address are public by law (German Impressum). If one were empty, the page
// would say so visibly instead of hiding the gap.
import type { Locale } from '../domain/locales.ts';

export interface Operator { name: string; email: string; host: string; db: string; mail: string }
export const OPERATOR: Operator = {
  name: 'Abubakar Abdi Tube',
  email: 'hallo@wrappedaudiotwin.com',
  host: 'Vercel Inc. (USA)',
  db: 'Supabase Inc. (USA; Frankfurt, EU)',
  mail: 'Resend Inc. (USA)',
};

// Two whole sentences per language (name, address), because the verb depends on the noun.
const MISSING: Record<Locale, [name: string, address: string]> = {
  de: ['Name fehlt noch und wird vor dem Start eingetragen', 'Adresse fehlt noch und wird vor dem Start eingetragen'],
  en: ['Name still missing, to be added before launch', 'Address still missing, to be added before launch'],
  es: ['El nombre falta todavía y se añadirá antes del lanzamiento', 'La dirección falta todavía y se añadirá antes del lanzamiento'],
  pt: ['O nome ainda falta e será adicionado antes do lançamento', 'O endereço ainda falta e será adicionado antes do lançamento'],
  fr: ['Le nom manque encore et sera ajouté avant le lancement', 'L’adresse manque encore et sera ajoutée avant le lancement'],
};

/** The operator as the texts need it: values as HTML, with a visible marker where something is missing. */
export interface LegalOperator extends Operator { contact: string }
export function legalOperator(locale: Locale, operator: Operator = OPERATOR): LegalOperator {
  const missing = (i: 0 | 1): string => `<span class="missing">${MISSING[locale][i]}</span>`;
  return { ...operator, name: operator.name || missing(0), contact: operator.email ? `<a class="textlink" href="mailto:${operator.email}">${operator.email}</a>` : missing(1) };
}

export type LegalPage = 'imprint' | 'privacy';
type LegalText = [title: string, body: (o: LegalOperator) => string];

export const LEGAL: Record<Locale, Record<LegalPage, LegalText>> = {
  de: {
    imprint: ['Impressum', (o: LegalOperator) => `
      <p class="quiet">Privates, nicht-kommerzielles Angebot.</p>
      <h2>Betreiber</h2><p>${o.name}</p><p>Wrapped Audio Twin wird privat und kostenlos betrieben.</p>
      <h2>Kontakt</h2><p>E-Mail: ${o.contact}</p>
      <p><a class="textlink" href="/credits/">Lizenzen</a></p>`],
    privacy: ['Datenschutz', (o: LegalOperator) => `
      <p class="quiet">Für deine Suche speichern wir die Angaben, die du abschickst. Screenshots werden nur auf deinem Gerät gelesen. Es gibt keine Werbe-Cookies und kein Besuchertracking in der App.</p>
      <h2>Wer verantwortlich ist</h2><p>${o.name}, E-Mail: ${o.contact}</p>
      <h2>Was wir speichern</h2><p>Deine Karte: was Wrapped über deinen Twin gezeigt hat, und was du über dich einträgst (Land, ungefährer Ort auf etwa 10 km gerundet, Alter, Sternzeichen, Hörzeit, Beitrittsmonat, Musik). Dazu deinen Kontaktweg, auf Wunsch einen Namen und auf Wunsch eine E-Mail-Adresse für den Bescheid. Von deinem Link speichern wir nur einen Prüfwert, nicht den Link selbst.</p>
      <h2>Wozu und auf welcher Grundlage</h2><p>Wir gleichen freiwillig eingetragene Karten ab. Grundlage dafür und für optionale Treffer-Mails ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du kannst sie für die Suche durch Löschen der Karte und für Mails über den Abmeldelink widerrufen. Den sicheren Betrieb und den Schutz vor Missbrauch stützen wir auf unser berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO).</p>
      <h2>Wer was sieht</h2><p>Karten sind nicht öffentlich durchsuchbar. Bei einem möglichen Treffer zeigen wir Hinweise zum Abgleich, aber nicht die gesamte fremde Karte. Deinen gewählten Kontaktweg sieht die andere Person erst, wenn ihr beide den Treffer bestätigt und euren Kontakt freigebt. Die Adresse für Benachrichtigungen bleibt privat. Öffentlich sind nur Summen: wie viele Karten es gibt und wie viele neu sind, wie viele Paare sich gefunden haben, grobe Kartenpunkte in einem 5-Grad-Raster, die am häufigsten genannten Länder, Artists und Genres sowie das häufigste Sternzeichen, die häufigste Hörzeit und das mittlere Alter. Ein Land erscheint ab 3 Karten, ein Artist oder Genre ab 5, Sternzeichen, Hörzeit und Alter ab 10 Karten.</p>
      <h2>Chat</h2><p>Wenn ihr beide Ja sagt und beide offen für Kontakt seid, könnt ihr euch hier schreiben, nur mit Text. Die Nachrichten speichern wir, sichtbar nur für euch beide. Sie werden gelöscht, sobald einer von euch die Verbindung beendet, blockiert oder seine Karte löscht, spätestens nach 180 Tagen. Wer „Blockieren &amp; melden“ wählt, hinterlässt eine Kopie der letzten Nachrichten zur Prüfung von Missbrauch; sie wird nach höchstens 180 Tagen gelöscht. Grundlage ist für den Chat deine Einwilligung, für die Meldung unser berechtigtes Interesse am Schutz vor Missbrauch (Art. 6 Abs. 1 lit. a und f DSGVO).</p>
      <h2>Wie lange</h2><p>Einträge sind zur Löschung nach 180 Tagen ohne Änderung vorgesehen. Die App räumt abgelaufene Einträge bei späteren Anfragen auf. Über „Karte löschen“ entfernst du Karte, Trefferentscheidungen und Benachrichtigungsadresse direkt aus der aktiven Datenbank. Die frühere Neon-Datenbank wird nicht mehr von der Website genutzt. Sie enthält eine schreibgeschützte Kopie für die Absicherung des Umzugs.</p>
      <h2>E-Mail-Bescheid</h2><p>Falls E-Mail-Benachrichtigungen angeboten werden, musst du freiwillig eine Adresse angeben und sie bestätigen. Versand über ${o.mail}. Die Mails enthalten keine Kartendetails und haben einen Abmeldelink.</p>
      <h2>Screenshots</h2><p>Dein Browser liest die Bilder direkt auf deinem Gerät. Die Bilder werden nicht übertragen. Wenn du die Karte speicherst, senden wir nur die Formularwerte, einschließlich der Angaben, die du aus dem Screenshot übernimmst.</p>
      <h2>Auf deinem Gerät</h2><p>Der private Suchschlüssel und die zuletzt gesehenen Treffer- und Aktivitätsstände bleiben im Browserspeicher. Entwürfe bleiben im aktuellen Tab. „Auf diesem Gerät abmelden“ entfernt den Schlüssel. Die öffentliche Einladung enthält ihn und die Kartendaten nicht. Die Startadresse öffnet sich in der Sprache deines Landes (unser Hoster leitet es aus der IP-Adresse ab, wir speichern es nicht), sonst in der deines Geräts. Wählst du in der Fußzeile eine Sprache, merkt sich ein Cookie diese Wahl für ein Jahr; es enthält nur die Sprache.</p>
      <h2>Technik und Empfänger</h2><p>Die Website läuft bei ${o.host}, die aktive Datenbank bei ${o.db}. Beim Aufruf verarbeitet Vercel technisch nötige Verbindungsdaten wie die IP-Adresse. Gegen Massen-Einträge nutzt die App einen gekürzten, mit einem geheimen Zusatz berechneten IP-Prüfwert. Er zählt für Ratenlimits und wird bei der nächsten Bereinigung nach Ablauf des Tagesfensters gelöscht. Auch bei EU-Hosting kann die Anbieter-Verarbeitung außerhalb des EWR stattfinden. Die Anbieter beschreiben ihre Schutzmaßnahmen in den <a class="textlink" href="https://vercel.com/legal/dpa">Vercel-Datenschutzbedingungen</a> und <a class="textlink" href="https://supabase.com/legal/dpa">Supabase-Datenschutzbedingungen</a>.</p>
      <h2>Mindestalter</h2><p>Die Seite ist für Menschen ab 18 Jahren.</p>
      <h2>Deine Rechte</h2><p>Du kannst Auskunft, Berichtigung, Löschung, Einschränkung und Herausgabe deiner Daten verlangen und dich bei einer Datenschutz-Aufsichtsbehörde beschweren. Am schnellsten geht Ändern und Löschen über deinen Link. Sonst schreib an die Adresse oben.</p>`],
  },
  en: {
    imprint: ['Legal notice', (o: LegalOperator) => `
      <p class="quiet">Private, non-commercial service.</p>
      <h2>Operator</h2><p>${o.name}</p><p>Wrapped Audio Twin is run privately and free of charge.</p>
      <h2>Contact</h2><p>Email: ${o.contact}</p>
      <p><a class="textlink" href="/credits/">Licences</a></p>`],
    privacy: ['Privacy', (o: LegalOperator) => `
      <p class="quiet">We save the information you submit for your search. Your browser reads screenshots on your device. The app does not use advertising cookies or visitor analytics.</p>
      <h2>Who is responsible</h2><p>${o.name}, email: ${o.contact}</p>
      <h2>What we store</h2><p>Your card: what Wrapped showed about your twin, and what you enter about yourself (country, approximate place rounded to about 10 km, age, star sign, listening time, month you joined, music). Also your contact, a name if you like, and an email address for notifications if you like. Of your link we keep only a hash, not the link itself.</p>
      <h2>Why, and on what basis</h2><p>We use submitted cards to look for matches. Your consent covers the search and optional alerts (Art. 6(1)(a) GDPR). Delete your card to withdraw consent for the search, or use the unsubscribe link for alerts. Our legitimate interest in running the service securely and preventing abuse covers the necessary technical processing (Art. 6(1)(f) GDPR).</p>
      <h2>Who sees what</h2><p>Cards cannot be browsed publicly. A possible match can see details needed to check the match, not the other person’s full card. Your chosen contact is only shown after both confirm and both opt in to sharing it. Your notification email stays private. Only totals are public: how many cards there are and how many are new, how many pairs found each other, approximate dots on a five-degree grid, the countries, artists and genres named most often, and the most common star sign, listening time and median age. A country shows from 3 cards, an artist or genre from 5, star sign, listening time and age from 10 cards.</p>
      <h2>Chat</h2><p>Once you both say yes and are both open to be contacted, you can write to each other here, text only. We store the messages, visible only to the two of you. They are deleted as soon as either of you ends the connection, blocks, or deletes their card, and after 180 days at the latest. Choosing “Block &amp; report” leaves a copy of the latest messages for review of abuse; it is deleted after 180 days at the latest. The chat rests on your consent, the report on our legitimate interest in preventing abuse (Art. 6(1)(a) and (f) GDPR).</p>
      <h2>How long</h2><p>Cards are due for deletion after 180 days without a change. The app removes expired cards on a subsequent request. “Delete card” removes your card, match decisions and notification address from the active database. The former Neon database no longer serves the site and holds a read-only copy to safeguard the migration.</p>
      <h2>Email notifications</h2><p>If alerts are offered, you have to opt in and confirm your address. Emails use ${o.mail}, contain no card details and include an unsubscribe link.</p>
      <h2>Screenshots</h2><p>Your browser reads the images on your device. The images are not transmitted. When you save your card, we receive only the form values, including anything you accepted from the screenshot.</p>
      <h2>On your device</h2><p>Your private key and last-seen match and activity markers stay in browser storage. Drafts stay in the current tab. “Sign out on this device” removes the key. The public invitation does not include that key or card details. The start address opens in the language of your country (our host derives it from your IP address; we do not store it), otherwise in that of your device. If you pick a language in the footer, a cookie remembers that choice for one year; it holds nothing but the language.</p>
      <h2>Technology and recipients</h2><p>${o.host} hosts the site and ${o.db} hosts the active database. Vercel processes technical connection data such as your IP address. To limit bulk signup attempts the app checks a short, salted hash of your IP and purges it during a subsequent cleanup once the daily window expires. Provider processing can take place outside the EEA even with EU hosting. See the <a class="textlink" href="https://vercel.com/legal/dpa">Vercel DPA</a> and <a class="textlink" href="https://supabase.com/legal/dpa">Supabase DPA</a> for their safeguards.</p>
      <h2>Minimum age</h2><p>This site is for people aged 18 and over.</p>
      <h2>Your rights</h2><p>You can ask for access, correction, deletion, restriction and a copy of your data, and you can complain to a data protection authority. Changing and deleting is quickest through your link. Otherwise write to the address above.</p>`],
  },
  es: {
    imprint: ['Aviso legal', (o: LegalOperator) => `
      <p class="quiet">Servicio privado, sin fines comerciales.</p>
      <h2>Responsable</h2><p>${o.name}</p><p>Wrapped Audio Twin se gestiona de forma privada y gratuita.</p>
      <h2>Contacto</h2><p>Correo: ${o.contact}</p>
      <p><a class="textlink" href="/credits/">Licencias</a></p>`],
    privacy: ['Privacidad', (o: LegalOperator) => `
      <p class="quiet">Guardamos los datos que envías para la búsqueda. Tu navegador lee las capturas en tu dispositivo. La app no usa cookies publicitarias ni análisis de visitas.</p>
      <h2>Quién es responsable</h2><p>${o.name}, correo: ${o.contact}</p>
      <h2>Qué guardamos</h2><p>Tu tarjeta: lo que Wrapped mostró sobre tu twin y lo que escribes sobre ti (país, lugar aproximado redondeado a unos 10 km, edad, signo zodiacal, hora de escucha, mes en que te uniste, música). Además tu contacto, un nombre si quieres y una dirección de correo para avisos si quieres. De tu enlace guardamos solo un hash, no el enlace.</p>
      <h2>Para qué y con qué base</h2><p>Comparamos las tarjetas enviadas con tu consentimiento (art. 6.1.a del RGPD), también para los avisos opcionales. Puedes retirarlo borrando la tarjeta o usando el enlace de baja para los avisos. El tratamiento técnico necesario se basa en nuestro interés legítimo de operar el servicio con seguridad y prevenir abusos (art. 6.1.f).</p>
      <h2>Quién ve qué</h2><p>No hay una lista pública de tarjetas. Ante una posible coincidencia se muestran pistas para comprobarla, no la tarjeta completa de la otra persona. Tu contacto se muestra solo si ambos confirman y deciden compartirlo. Tu correo de avisos queda privado. Solo son públicos los totales: cuántas tarjetas hay y cuántas son nuevas, cuántas parejas se encontraron, puntos aproximados en una cuadrícula de 5 grados, los países, artistas y géneros más nombrados, y el signo zodiacal y la hora de escucha más frecuentes y la edad mediana. Un país aparece a partir de 3 tarjetas; un artista o género, a partir de 5; signo, hora de escucha y edad, a partir de 10 tarjetas.</p>
      <h2>Chat</h2><p>Cuando los dos dicen que sí y están abiertos a contacto, pueden escribirse aquí, solo con texto. Guardamos los mensajes, visibles solo para ustedes dos. Se borran en cuanto uno termina la conexión, bloquea o borra su tarjeta, y como muy tarde a los 180 días. Quien elige «Bloquear y denunciar» deja una copia de los últimos mensajes para revisar abusos; se borra como muy tarde a los 180 días. El chat se basa en tu consentimiento y la denuncia en nuestro interés legítimo en evitar abusos (art. 6.1.a y f del RGPD).</p>
      <h2>Cuánto tiempo</h2><p>Las tarjetas se marcan para borrar tras 180 días sin cambios. La app elimina las caducadas en una solicitud posterior. Al borrar una tarjeta se eliminan de la base activa sus datos, las decisiones y el correo de avisos. La antigua base de Neon ya no sirve al sitio y conserva una copia de solo lectura para proteger la migración.</p>
      <h2>Avisos por correo</h2><p>Si están disponibles, son opcionales y debes confirmar tu dirección. Se envían mediante ${o.mail}, no incluyen datos de la tarjeta y tienen un enlace para darte de baja.</p>
      <h2>Capturas de pantalla</h2><p>Tu navegador lee las imágenes en tu dispositivo. No se envían. Al guardar la tarjeta, solo se envían los valores del formulario, incluidos los que aceptaste de la captura.</p>
      <h2>En tu dispositivo</h2><p>El navegador guarda tu clave privada y los indicadores de coincidencias y actividad ya vistas. El borrador queda en la pestaña actual. Cerrar sesión en este dispositivo quita la clave. La invitación pública no incluye ni la clave ni los detalles de la tarjeta. La dirección de inicio se abre en el idioma de tu país (nuestro proveedor de alojamiento lo deduce de tu dirección IP; no lo guardamos) y, si no, en el de tu dispositivo. Si eliges un idioma en el pie de página, una cookie recuerda esa elección durante un año; solo contiene el idioma.</p>
      <h2>Tecnología y destinatarios</h2><p>El sitio usa ${o.host} y la base activa está en ${o.db}. Vercel procesa datos técnicos como la IP. Para limitar registros masivos, la app usa un hash corto de tu IP con un valor secreto y lo borra en una limpieza posterior cuando termina la ventana diaria. Los proveedores pueden tratar datos fuera del EEE incluso con alojamiento europeo. Consulta las garantías de <a class="textlink" href="https://vercel.com/legal/dpa">Vercel</a> y <a class="textlink" href="https://supabase.com/legal/dpa">Supabase</a>.</p>
      <h2>Edad mínima</h2><p>Este sitio es para personas de 18 años o más.</p>
      <h2>Tus derechos</h2><p>Puedes solicitar acceso, rectificación, supresión, limitación y una copia de tus datos, y presentar una reclamación ante una autoridad de protección de datos. Cambiar y borrar es más rápido con tu enlace. Si no, escribe a la dirección de arriba.</p>`],
  },
  pt: {
    imprint: ['Aviso legal', (o: LegalOperator) => `
      <p class="quiet">Serviço privado, sem fins comerciais.</p>
      <h2>Responsável</h2><p>${o.name}</p><p>O Wrapped Audio Twin é mantido de forma privada e gratuita.</p>
      <h2>Contato</h2><p>E-mail: ${o.contact}</p>
      <p><a class="textlink" href="/credits/">Licenças</a></p>`],
    privacy: ['Privacidade', (o: LegalOperator) => `
      <p class="quiet">Guardamos os dados que você envia para a busca. O navegador lê as capturas no seu aparelho. O app não usa cookies de publicidade nem análise de visitas.</p>
      <h2>Quem é responsável</h2><p>${o.name}, e-mail: ${o.contact}</p>
      <h2>O que guardamos</h2><p>Seu cartão: o que o Wrapped mostrou sobre seu twin e o que você informa sobre si (país, lugar aproximado arredondado para cerca de 10 km, idade, signo, horário de escuta, mês em que entrou, música). Também seu contato, um nome se quiser e um endereço de e-mail para avisos se quiser. Do seu link guardamos apenas um hash, não o link.</p>
      <h2>Para quê e com que base</h2><p>Comparamos os cartões com seu consentimento (art. 6.º, n.º 1, alínea a, do RGPD), que também se aplica aos avisos opcionais. Você pode retirar o consentimento apagando o cartão ou cancelando os avisos pelo link da mensagem. O tratamento técnico necessário tem como base nosso interesse legítimo em operar o serviço com segurança e evitar abusos (art. 6.º, n.º 1, alínea f).</p>
      <h2>Quem vê o quê</h2><p>Não existe lista pública de cartões. Em uma possível combinação aparecem pistas para conferir, não o cartão completo da outra pessoa. O contato só é mostrado depois que os dois confirmam e aceitam compartilhá-lo. O e-mail de aviso fica privado. Só os totais são públicos: quantos cartões existem e quantos são novos, quantos pares se encontraram, pontos aproximados em uma grade de 5 graus, os países, artistas e gêneros mais citados, e o signo e o horário de escuta mais comuns e a idade mediana. Um país aparece a partir de 3 cartões; um artista ou gênero, a partir de 5; signo, horário de escuta e idade, a partir de 10 cartões.</p>
      <h2>Chat</h2><p>Quando os dois dizem sim e estão abertos a contato, vocês podem conversar aqui, só com texto. Guardamos as mensagens, visíveis só para vocês dois. Elas são apagadas assim que um de vocês encerra a conexão, bloqueia ou apaga o cartão, e no máximo após 180 dias. Quem escolhe “Bloquear e denunciar” deixa uma cópia das últimas mensagens para análise de abuso; ela é apagada no máximo após 180 dias. O chat se baseia no seu consentimento e a denúncia no nosso interesse legítimo em evitar abusos (art. 6.º, n.º 1, alíneas a e f, do RGPD).</p>
      <h2>Por quanto tempo</h2><p>Os cartões ficam prontos para exclusão após 180 dias sem alteração. O app remove os expirados numa solicitação posterior. Ao apagar o cartão, ele, as decisões e o e-mail de avisos saem do banco ativo. O banco antigo da Neon não atende mais ao site e mantém uma cópia somente para leitura para resguardar a migração.</p>
      <h2>Avisos por e-mail</h2><p>Quando disponíveis, os avisos são opcionais e você precisa confirmar seu endereço. As mensagens, enviadas por ${o.mail}, não incluem dados do cartão e têm um link para cancelar.</p>
      <h2>Capturas de tela</h2><p>Seu navegador lê as imagens no aparelho. As imagens não são enviadas. Ao guardar seu cartão, só enviamos os valores do formulário, incluindo os que você aceitou da captura.</p>
      <h2>No seu aparelho</h2><p>A chave privada e os indicadores de combinações e atividade que você já viu ficam no navegador. O rascunho fica na aba atual. Sair neste aparelho remove a chave. O convite público não inclui a chave nem os dados do cartão. O endereço inicial abre no idioma do seu país (nosso provedor de hospedagem o deduz do seu endereço IP; não o guardamos) ou, se não houver, no do seu aparelho. Se você escolher um idioma no rodapé, um cookie guarda essa escolha por um ano; ele contém apenas o idioma.</p>
      <h2>Tecnologia e destinatários</h2><p>O site usa ${o.host} e o banco ativo fica em ${o.db}. A Vercel processa dados técnicos, como o IP. Para limitar cadastros em massa, o app usa um hash curto do IP com um valor secreto e o remove numa limpeza posterior ao fim da janela diária. Mesmo com hospedagem na UE, os provedores podem tratar dados fora do EEE. Veja as proteções da <a class="textlink" href="https://vercel.com/legal/dpa">Vercel</a> e da <a class="textlink" href="https://supabase.com/legal/dpa">Supabase</a>.</p>
      <h2>Idade mínima</h2><p>Este site é para pessoas com 18 anos ou mais.</p>
      <h2>Seus direitos</h2><p>Você pode pedir acesso, correção, exclusão, limitação e uma cópia dos seus dados, e pode reclamar a uma autoridade de proteção de dados. Alterar e apagar é mais rápido pelo seu link. Caso contrário, escreva para o endereço acima.</p>`],
  },
  fr: {
    imprint: ['Mentions légales', (o: LegalOperator) => `
      <p class="quiet">Service privé, non commercial.</p>
      <h2>Responsable</h2><p>${o.name}</p><p>Wrapped Audio Twin est géré à titre privé et gratuitement.</p>
      <h2>Contact</h2><p>E-mail\u00a0: ${o.contact}</p>
      <p><a class="textlink" href="/credits/">Licences</a></p>`],
    privacy: ['Confidentialité', (o: LegalOperator) => `
      <p class="quiet">Nous conservons les données que tu envoies pour ta recherche. Ton navigateur lit les captures sur ton appareil. L’application n’utilise ni cookies publicitaires ni mesure d’audience.</p>
      <h2>Qui est responsable</h2><p>${o.name}, e-mail\u00a0: ${o.contact}</p>
      <h2>Ce que nous enregistrons</h2><p>Ta carte\u00a0: ce que Wrapped a montré de ton twin et ce que tu indiques sur toi (pays, lieu approximatif arrondi à environ 10 km, âge, signe astrologique, moment d’écoute, mois d’inscription, musique). S’y ajoutent ton contact, un nom si tu le souhaites et une adresse e-mail pour les notifications si tu le souhaites. De ton lien, nous ne gardons qu’une empreinte, pas le lien lui-même.</p>
      <h2>Pourquoi, et sur quelle base</h2><p>Ton consentement couvre la comparaison des cartes et les notifications facultatives (art. 6, par. 1, point a, du RGPD). Tu peux le retirer en supprimant ta carte ou en te désabonnant des notifications. Le traitement technique nécessaire relève de notre intérêt légitime à faire fonctionner le service en sécurité et à prévenir les abus (art. 6, par. 1, point f).</p>
      <h2>Qui voit quoi</h2><p>Il n’existe pas de liste publique de cartes. En cas de correspondance possible, des indices permettent de la vérifier, sans montrer la carte complète de l’autre personne. Ton contact est révélé seulement si vous confirmez et autorisez tous les deux le partage. L’adresse de notification reste privée. Seuls des totaux sont publics : le nombre de fiches et de nouvelles fiches, le nombre de paires qui se sont trouvées, des points approximatifs sur une grille de 5 degrés, les pays, artistes et genres les plus cités, ainsi que le signe astrologique et le moment d’écoute les plus fréquents et l’âge médian. Un pays apparaît à partir de 3 fiches, un artiste ou un genre à partir de 5, le signe, le moment d’écoute et l’âge à partir de 10 fiches.</p>
      <h2>Chat</h2><p>Quand vous dites oui tous les deux et êtes tous les deux ouverts au contact, vous pouvez vous écrire ici, en texte seulement. Nous enregistrons les messages, visibles uniquement par vous deux. Ils sont supprimés dès que l’un de vous met fin à la connexion, bloque ou supprime sa carte, et au plus tard après 180 jours. Choisir «\u00a0Bloquer et signaler\u00a0» laisse une copie des derniers messages pour vérifier un abus\u00a0; elle est supprimée au plus tard après 180 jours. Le chat repose sur ton consentement, le signalement sur notre intérêt légitime à prévenir les abus (art. 6, par. 1, a et f du RGPD).</p>
      <h2>Combien de temps</h2><p>Les cartes sont à supprimer après 180 jours sans modification. L’application efface les cartes expirées lors d’une requête ultérieure. Supprimer ta carte retire de la base active la carte, les décisions et l’adresse de notification. L’ancienne base Neon ne sert plus le site et conserve une copie en lecture seule pour sécuriser la migration.</p>
      <h2>Notifications par e-mail</h2><p>Quand elles sont proposées, elles sont facultatives et nécessitent la confirmation de ton adresse. Les e-mails passent par ${o.mail}, ne contiennent pas de détails de ta carte et incluent un lien de désabonnement.</p>
      <h2>Captures d’écran</h2><p>Ton navigateur lit les images sur ton appareil. Elles ne sont pas envoyées. Lorsque tu enregistres la carte, seules les valeurs du formulaire sont envoyées, y compris celles que tu as acceptées depuis la capture.</p>
      <h2>Sur ton appareil</h2><p>Le navigateur conserve la clé privée et les marqueurs d’activité et de correspondances déjà vues. Le brouillon reste dans l’onglet actuel. Se déconnecter sur cet appareil retire la clé. L’invitation publique ne contient ni ta clé ni les données de ta carte. L’adresse d’accueil s’ouvre dans la langue de ton pays (notre hébergeur le déduit de ton adresse IP ; nous ne le conservons pas), sinon dans celle de ton appareil. Si tu choisis une langue en bas de page, un cookie retient ce choix pendant un an ; il ne contient que la langue.</p>
      <h2>Technique et destinataires</h2><p>${o.host} héberge le site et ${o.db} la base active. Vercel traite des données de connexion comme ton adresse IP. Pour limiter les inscriptions en masse, l’application utilise une empreinte courte de ton IP calculée avec une valeur secrète et la retire lors d’un nettoyage après la fenêtre quotidienne. Même avec un hébergement dans l’UE, les prestataires peuvent traiter des données hors EEE. Voir les garanties de <a class="textlink" href="https://vercel.com/legal/dpa">Vercel</a> et de <a class="textlink" href="https://supabase.com/legal/dpa">Supabase</a>.</p>
      <h2>Âge minimum</h2><p>Ce site s’adresse aux personnes de 18 ans et plus.</p>
      <h2>Tes droits</h2><p>Tu peux demander l’accès, la rectification, l’effacement, la limitation et une copie de tes données, et déposer une réclamation auprès d’une autorité de protection des données. Le plus rapide pour modifier ou supprimer est de passer par ton lien. Sinon, écris à l’adresse ci-dessus.</p>`],
  },
};
