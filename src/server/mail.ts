// Match notifications by email. With RESEND_API_KEY the mail goes out through Resend, otherwise it lands in a local
// outbox file. No mail ever contains data from a card: only the note that something happened, and the unsubscribe link.
// Every mail goes out twice in one: as plain text, and as "a story in the inbox" (brand book, chapter 20).
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_LOCALE, homePath, isLocale } from '../domain/locales.ts';
import type { Locale } from '../domain/locales.ts';

export type MailKind = 'confirm' | 'match' | 'early' | 'yes' | 'open' | 'message' | 'hello' | 'mutual';
/** The weekly note is a mail of its own: it takes numbers, and its footer stops only itself (`weeklyMail`). */
type AnyKind = MailKind | 'weekly';
/** `html` is the designed version of the same words; a note to the operator goes out as plain text only. */
export interface Mail { to: string; subject: string; text: string; html?: string }
type Body = (url: string, code: string) => string;
type Texts = Record<MailKind, [subject: string, body: Body]> & {
  /** The weekly note: totals only, never a card. `inCountry` is null below ten cards, and then the line is left out. */
  weekly: [subject: string, body: (url: string, added: number, inCountry: number | null, date: string) => string];
  stop: Body;
  /** The weekly note's own unsubscribe: what it is called in the footer, and the line under the plain text. */
  stopWeekly: [label: string, line: Body];
  /** What the button of each mail says. */
  cta: Record<AnyKind, string>;
  /** The foot of the designed mail: why it came, how to stop it, the legal notice, and who we are not. */
  foot: [why: string, stop: string, imprint: string, independent: string];
};

/**
 * The words of the weekly note: the line with the cards added since a day (`{date}`, `{n}`), the line with the cards among
 * them that name the twin's country (`{n}`, left out below ten), and the way to the search. Whole sentences, so that no
 * language needs a plural or a colon of its own.
 */
const weeklyBody = (cards: string, country: string, look: string): Texts['weekly'][1] => (u, added, inCountry, date) =>
  `${cards.replace('{date}', date).replace('{n}', String(added))}${inCountry === null ? '' : `\n${country.replace('{n}', String(inCountry))}`}\n\n${look}\n${u}/#/me`;
const stopWeeklyAt = (label: string, colon = ': '): Texts['stopWeekly'] => [label, (u, c) => `${label}${colon}${u}/#/mail?do=stopweekly&c=${c}`];

const TEXT: Record<Locale, Texts> = {
  de: {
    confirm: ['Bitte bestätige deine E-Mail-Adresse', (u, c) => `Du möchtest eine Nachricht bekommen, sobald sich bei deiner Suche auf Wrapped Audio Twin etwas tut.\n\nBestätige deine Adresse hier:\n${u}/#/mail?do=ok&c=${c}\n\nWarst du das nicht? Dann musst du nichts tun. Ohne Bestätigung schreiben wir dir nie wieder.`],
    match: ['Jemand passt zu deiner Karte', (u) => `Auf Wrapped Audio Twin hat jemand eine Karte abgetippt, die zu deiner passt.\n\nSchau sie dir an und entscheide, ob das dein Twin ist:\n${u}/#/me\n\nÖffne die Seite auf dem Gerät, mit dem du dich eingetragen hast, oder nimm deinen gespeicherten Link.`],
    early: ['Dein Ja wartet', (u) => `Auf Wrapped Audio Twin ist eine Karte aufgetaucht, die ohne jeden Zweifel zu deiner passt. Du hattest vorab Ja gesagt, dein Ja zählt also schon. Der Chat öffnet sich, sobald die andere Person auch Ja sagt.\n\nSchau nach oder nimm dein Ja zurück:\n${u}/#/me`],
    yes: ['Die andere Hälfte hat Ja gesagt', (u) => `Die Person zu deinem Treffer auf Wrapped Audio Twin hat bestätigt.\n\nSchau nach, was jetzt noch fehlt:\n${u}/#/me`],
    open: ['Ihr habt euch gefunden', (u) => `Ihr habt beide Ja gesagt. Ihr könnt euch jetzt schreiben:\n${u}/#/messages`],
    message: ['Du hast eine neue Nachricht', (u) => `Auf Wrapped Audio Twin wartet eine neue Nachricht auf dich:\n${u}/#/messages`],
    hello: ['Jemand hat Hallo gesagt', (u) => `Auf Wrapped Audio Twin hat jemand Hallo gesagt, der etwas mit deiner Karte gemeinsam hat.\n\nSchau nach, wer es ist, und sag Hallo zurück:\n${u}/#/people`],
    mutual: ['Ihr habt beide Hallo gesagt', (u) => `Die Person, der du auf Wrapped Audio Twin Hallo gesagt hast, hat zurückgegrüßt. Euer privater Chat ist jetzt offen:\n${u}/#/messages`],
    weekly: ['Deine Wochennotiz', weeklyBody('Neue Karten seit dem {date}: {n}.', 'Mindestens {n} davon nennen das Land, in dem dein Twin lebt.', 'Deine Suche ist noch offen. Schau hier nach:')],
    stopWeekly: stopWeeklyAt('Keine Wochennotizen mehr'),
    stop: (u, c) => `Keine Mails mehr: ${u}/#/mail?do=stop&c=${c}`,
    cta: { confirm: 'Adresse bestätigen', match: 'Treffer ansehen', early: 'Nachsehen', yes: 'Nachsehen', open: 'Chat öffnen', message: 'Nachricht lesen', hello: 'Ansehen', mutual: 'Chat öffnen', weekly: 'Meine Suche ansehen' },
    foot: ['Du bekommst diese Mail, weil du sie auf wrappedaudiotwin.com bestellt hast.', 'Keine Mails mehr', 'Impressum', 'Wrapped Audio Twin ist ein unabhängiges Fan-Projekt und gehört nicht zu Spotify.'],
  },
  en: {
    confirm: ['Please confirm your email address', (u, c) => `You asked to be told when something happens with your search on Wrapped Audio Twin.\n\nConfirm your address here:\n${u}/#/mail?do=ok&c=${c}\n\nNot you? Then do nothing. Without confirmation we will never write again.`],
    match: ['Someone fits your card', (u) => `Someone on Wrapped Audio Twin typed in a card that fits yours.\n\nHave a look and decide whether this is your twin:\n${u}/#/me\n\nOpen the page on the device you signed up with, or use your saved link.`],
    early: ['Your yes is waiting', (u) => `A card that fits yours without doubt turned up on Wrapped Audio Twin. You said yes in advance, so your yes already counts. The chat opens as soon as the other person says yes too.\n\nHave a look, or take your yes back:\n${u}/#/me`],
    yes: ['The other half said yes', (u) => `The person behind your match on Wrapped Audio Twin has confirmed.\n\nSee what is still missing:\n${u}/#/me`],
    open: ['You found each other', (u) => `You both said yes. You can write to each other now:\n${u}/#/messages`],
    message: ['You have a new message', (u) => `A new message is waiting for you on Wrapped Audio Twin:\n${u}/#/messages`],
    hello: ['Someone said hi', (u) => `Someone on Wrapped Audio Twin who shares something with your card said hi.\n\nSee who it is and say hi back:\n${u}/#/people`],
    mutual: ['You both said hi', (u) => `The person you said hi to on Wrapped Audio Twin said hi back. Your private chat is open now:\n${u}/#/messages`],
    weekly: ['Your weekly note', weeklyBody('New cards since {date}: {n}.', 'At least {n} of them name the country your twin lives in.', 'Your search is still open. Look at it here:')],
    stopWeekly: stopWeeklyAt('No more weekly notes'),
    stop: (u, c) => `No more emails: ${u}/#/mail?do=stop&c=${c}`,
    cta: { confirm: 'Confirm address', match: 'See my match', early: 'Have a look', yes: 'Have a look', open: 'Open chat', message: 'Read message', hello: 'Take a look', mutual: 'Open chat', weekly: 'See my search' },
    foot: ['You get this email because you asked for it on wrappedaudiotwin.com.', 'No more emails', 'Legal notice', 'Wrapped Audio Twin is an independent fan project, not affiliated with Spotify.'],
  },
  es: {
    confirm: ['Confirma tu dirección de correo', (u, c) => `Pediste que te avisemos cuando pase algo con tu búsqueda en Wrapped Audio Twin.\n\nConfirma tu dirección aquí:\n${u}/#/mail?do=ok&c=${c}\n\n¿No fuiste tú? Entonces no hagas nada. Sin confirmación no volveremos a escribirte.`],
    match: ['Alguien encaja con tu tarjeta', (u) => `En Wrapped Audio Twin alguien escribió una tarjeta que encaja con la tuya.\n\nMírala y decide si es tu twin:\n${u}/#/me\n\nAbre la página en el dispositivo con el que te registraste o usa tu enlace guardado.`],
    early: ['Tu sí está esperando', (u) => `En Wrapped Audio Twin apareció una tarjeta que encaja con la tuya sin ninguna duda. Dijiste que sí por adelantado, así que tu sí ya cuenta. El chat se abre en cuanto la otra persona también diga que sí.\n\nEcha un vistazo o retira tu sí:\n${u}/#/me`],
    yes: ['La otra mitad dijo que sí', (u) => `La persona de tu coincidencia en Wrapped Audio Twin ha confirmado.\n\nMira qué falta todavía:\n${u}/#/me`],
    open: ['Os encontrasteis', (u) => `Los dos dijisteis que sí. Ya podéis escribiros:\n${u}/#/messages`],
    message: ['Tienes un mensaje nuevo', (u) => `Tienes un mensaje nuevo en Wrapped Audio Twin:\n${u}/#/messages`],
    hello: ['Alguien te saludó', (u) => `En Wrapped Audio Twin te saludó alguien que tiene algo en común con tu tarjeta.\n\nMira quién es y devuelve el saludo:\n${u}/#/people`],
    mutual: ['Os habéis saludado los dos', (u) => `La persona a la que saludaste en Wrapped Audio Twin te devolvió el saludo. Vuestro chat privado ya está abierto:\n${u}/#/messages`],
    weekly: ['Tu nota semanal', weeklyBody('Tarjetas nuevas desde el {date}: {n}.', 'Al menos {n} de ellas nombran el país donde vive tu twin.', 'Tu búsqueda sigue abierta. Mírala aquí:')],
    stopWeekly: stopWeeklyAt('No más notas semanales'),
    stop: (u, c) => `No más correos: ${u}/#/mail?do=stop&c=${c}`,
    cta: { confirm: 'Confirmar dirección', match: 'Ver mi coincidencia', early: 'Echar un vistazo', yes: 'Echar un vistazo', open: 'Abrir chat', message: 'Leer mensaje', hello: 'Echar un vistazo', mutual: 'Abrir chat', weekly: 'Ver mi búsqueda' },
    foot: ['Recibes este correo porque lo pediste en wrappedaudiotwin.com.', 'No más correos', 'Aviso legal', 'Wrapped Audio Twin es un proyecto independiente de fans, sin relación con Spotify.'],
  },
  pt: {
    confirm: ['Confirme seu endereço de e-mail', (u, c) => `Você pediu um aviso quando algo acontecer com a sua busca no Wrapped Audio Twin.\n\nConfirme seu endereço aqui:\n${u}/#/mail?do=ok&c=${c}\n\nNão foi você? Então não faça nada. Sem confirmação, nunca mais escreveremos.`],
    match: ['Alguém combina com seu cartão', (u) => `No Wrapped Audio Twin, alguém digitou um cartão que combina com o seu.\n\nDê uma olhada e decida se é o seu twin:\n${u}/#/me\n\nAbra a página no aparelho em que você se cadastrou ou use seu link salvo.`],
    early: ['Seu sim está esperando', (u) => `No Wrapped Audio Twin apareceu um cartão que combina com o seu sem nenhuma dúvida. Você disse sim antecipadamente, então seu sim já vale. O chat abre assim que a outra pessoa também disser sim.\n\nDê uma olhada ou retire seu sim:\n${u}/#/me`],
    yes: ['A outra metade disse sim', (u) => `A pessoa do seu match no Wrapped Audio Twin confirmou.\n\nVeja o que ainda falta:\n${u}/#/me`],
    open: ['Vocês se encontraram', (u) => `Vocês dois disseram sim. Agora podem conversar:\n${u}/#/messages`],
    message: ['Você tem uma nova mensagem', (u) => `Uma nova mensagem está esperando você no Wrapped Audio Twin:\n${u}/#/messages`],
    hello: ['Alguém disse oi', (u) => `No Wrapped Audio Twin, alguém que tem algo em comum com o seu cartão disse oi.\n\nVeja quem é e diga oi de volta:\n${u}/#/people`],
    mutual: ['Vocês dois disseram oi', (u) => `A pessoa para quem você disse oi no Wrapped Audio Twin disse oi de volta. O chat privado de vocês já está aberto:\n${u}/#/messages`],
    weekly: ['Sua nota semanal', weeklyBody('Cartões novos desde {date}: {n}.', 'Pelo menos {n} delas citam o país onde mora o seu twin.', 'Sua busca continua aberta. Veja aqui:')],
    stopWeekly: stopWeeklyAt('Chega de notas semanais'),
    stop: (u, c) => `Chega de e-mails: ${u}/#/mail?do=stop&c=${c}`,
    cta: { confirm: 'Confirmar endereço', match: 'Ver meu match', early: 'Dar uma olhada', yes: 'Dar uma olhada', open: 'Abrir chat', message: 'Ler mensagem', hello: 'Dar uma olhada', mutual: 'Abrir chat', weekly: 'Ver minha busca' },
    foot: ['Você recebe este e-mail porque pediu em wrappedaudiotwin.com.', 'Chega de e-mails', 'Aviso legal', 'O Wrapped Audio Twin é um projeto independente de fãs, sem ligação com o Spotify.'],
  },
  fr: {
    confirm: ['Confirme ton adresse e-mail', (u, c) => `Tu as demandé un message dès qu’il se passe quelque chose dans ta recherche sur Wrapped Audio Twin.\n\nConfirme ton adresse ici\u00a0:\n${u}/#/mail?do=ok&c=${c}\n\nCe n’était pas toi\u00a0? Alors ne fais rien. Sans confirmation, nous ne t’écrirons plus jamais.`],
    match: ['Quelqu’un correspond à ta carte', (u) => `Sur Wrapped Audio Twin, quelqu’un a recopié une carte qui correspond à la tienne.\n\nRegarde-la et décide si c’est ton twin\u00a0:\n${u}/#/me\n\nOuvre la page sur l’appareil utilisé pour ton inscription, ou prends ton lien enregistré.`],
    early: ['Ton oui attend', (u) => `Une carte qui correspond à la tienne sans aucun doute est apparue sur Wrapped Audio Twin. Tu avais dit oui d’avance, donc ton oui compte déjà. Le chat s’ouvre dès que l’autre personne dit oui aussi.\n\nJette un œil ou retire ton oui\u00a0:\n${u}/#/me`],
    yes: ['L’autre moitié a dit oui', (u) => `La personne de ton match sur Wrapped Audio Twin a confirmé.\n\nRegarde ce qui manque encore\u00a0:\n${u}/#/me`],
    open: ['Vous vous êtes trouvés', (u) => `Vous avez dit oui tous les deux. Vous pouvez maintenant vous écrire\u00a0:\n${u}/#/messages`],
    message: ['Tu as un nouveau message', (u) => `Un nouveau message t’attend sur Wrapped Audio Twin\u00a0:\n${u}/#/messages`],
    hello: ['Quelqu’un t’a dit salut', (u) => `Sur Wrapped Audio Twin, quelqu’un qui a un point commun avec ta carte t’a dit salut.\n\nRegarde qui c’est et réponds\u00a0:\n${u}/#/people`],
    mutual: ['Vous vous êtes dit salut', (u) => `La personne à qui tu as dit salut sur Wrapped Audio Twin t’a répondu. Votre chat privé est maintenant ouvert\u00a0:\n${u}/#/messages`],
    weekly: ['Ta note de la semaine', weeklyBody('Nouvelles cartes depuis le {date}\u00a0: {n}.', 'Au moins {n} d’entre elles citent le pays où vit ton twin.', 'Ta recherche est toujours ouverte. Regarde-la ici\u00a0:')],
    stopWeekly: stopWeeklyAt('Plus de notes hebdomadaires', '\u00a0: '),
    stop: (u, c) => `Plus d’e-mails\u00a0: ${u}/#/mail?do=stop&c=${c}`,
    cta: { confirm: 'Confirmer l’adresse', match: 'Voir mon match', early: 'Jeter un œil', yes: 'Jeter un œil', open: 'Ouvrir le chat', message: 'Lire le message', hello: 'Jeter un œil', mutual: 'Ouvrir le chat', weekly: 'Voir ma recherche' },
    foot: ['Tu reçois cet e-mail parce que tu l’as demandé sur wrappedaudiotwin.com.', 'Plus d’e-mails', 'Mentions légales', 'Wrapped Audio Twin est un projet de fans indépendant, sans lien avec Spotify.'],
  },
  it: {
    confirm: ['Conferma il tuo indirizzo email', (u, c) => `Hai chiesto di essere avvisato quando succede qualcosa con la tua ricerca su Wrapped Audio Twin.\n\nConferma il tuo indirizzo qui:\n${u}/#/mail?do=ok&c=${c}\n\nNon eri tu? Allora non fare nulla. Senza conferma non ti scriveremo mai più.`],
    match: ['Qualcuno corrisponde alla tua scheda', (u) => `Su Wrapped Audio Twin qualcuno ha inserito una scheda che corrisponde alla tua.\n\nDai un’occhiata e decidi se è il tuo twin:\n${u}/#/me\n\nApri la pagina sul dispositivo con cui ti sei iscritto, oppure usa il tuo link salvato.`],
    early: ['Il tuo sì è in attesa', (u) => `Su Wrapped Audio Twin è comparsa una scheda che corrisponde alla tua senza alcun dubbio. Avevi detto sì in anticipo, quindi il tuo sì conta già. La chat si apre appena anche l’altra persona dice sì.\n\nDai un’occhiata o ritira il tuo sì:\n${u}/#/me`],
    yes: ['L’altra metà ha detto sì', (u) => `La persona dietro la tua corrispondenza su Wrapped Audio Twin ha confermato.\n\nGuarda cosa manca ancora:\n${u}/#/me`],
    open: ['Vi siete trovati', (u) => `Avete detto sì entrambi. Ora potete scrivervi:\n${u}/#/messages`],
    message: ['Hai un nuovo messaggio', (u) => `Un nuovo messaggio ti aspetta su Wrapped Audio Twin:\n${u}/#/messages`],
    hello: ['Qualcuno ti ha salutato', (u) => `Su Wrapped Audio Twin ti ha salutato qualcuno che ha qualcosa in comune con la tua scheda.\n\nGuarda chi è e ricambia il saluto:\n${u}/#/people`],
    mutual: ['Vi siete salutati entrambi', (u) => `La persona che hai salutato su Wrapped Audio Twin ha ricambiato il saluto. La vostra chat privata è aperta:\n${u}/#/messages`],
    weekly: ['La tua nota settimanale', weeklyBody('Schede nuove dal {date}: {n}.', 'Almeno {n} di queste nominano il paese in cui vive il tuo twin.', 'La tua ricerca è ancora aperta. Dai un’occhiata qui:')],
    stopWeekly: stopWeeklyAt('Niente più note settimanali'),
    stop: (u, c) => `Niente più email: ${u}/#/mail?do=stop&c=${c}`,
    cta: { confirm: 'Conferma l’indirizzo', match: 'Vedi la mia corrispondenza', early: 'Dai un’occhiata', yes: 'Dai un’occhiata', open: 'Apri la chat', message: 'Leggi il messaggio', hello: 'Dai un’occhiata', mutual: 'Apri la chat', weekly: 'Vedi la mia ricerca' },
    foot: ['Ricevi questa email perché l’hai richiesta su wrappedaudiotwin.com.', 'Niente più email', 'Note legali', 'Wrapped Audio Twin è un progetto indipendente di fan, non affiliato a Spotify.'],
  },
  nl: {
    confirm: ['Bevestig je e-mailadres', (u, c) => `Je wilde een bericht krijgen zodra er iets gebeurt met je zoektocht op Wrapped Audio Twin.\n\nBevestig hier je adres:\n${u}/#/mail?do=ok&c=${c}\n\nWas jij dit niet? Doe dan niets. Zonder bevestiging mailen we je nooit meer.`],
    match: ['Iemand past bij je kaart', (u) => `Iemand op Wrapped Audio Twin heeft een kaart ingevuld die bij de jouwe past.\n\nKijk ernaar en beslis of dit je twin is:\n${u}/#/me\n\nOpen de pagina op het apparaat waarmee je je hebt aangemeld, of gebruik je opgeslagen link.`],
    early: ['Je ja wacht', (u) => `Op Wrapped Audio Twin is een kaart verschenen die zonder twijfel bij de jouwe past. Je had vooraf ja gezegd, dus je ja telt al mee. De chat gaat open zodra de ander ook ja zegt.\n\nKijk even of neem je ja terug:\n${u}/#/me`],
    yes: ['De andere helft zei ja', (u) => `De persoon achter je match op Wrapped Audio Twin heeft bevestigd.\n\nKijk wat er nog ontbreekt:\n${u}/#/me`],
    open: ['Jullie hebben elkaar gevonden', (u) => `Jullie zeiden allebei ja. Jullie kunnen elkaar nu schrijven:\n${u}/#/messages`],
    message: ['Je hebt een nieuw bericht', (u) => `Er wacht een nieuw bericht op je op Wrapped Audio Twin:\n${u}/#/messages`],
    hello: ['Iemand zei hallo', (u) => `Iemand op Wrapped Audio Twin die iets met je kaart gemeen heeft, zei hallo.\n\nKijk wie het is en zeg hallo terug:\n${u}/#/people`],
    mutual: ['Jullie zeiden allebei hallo', (u) => `De persoon tegen wie je op Wrapped Audio Twin hallo zei, zei hallo terug. Jullie privéchat is nu open:\n${u}/#/messages`],
    weekly: ['Je wekelijkse notitie', weeklyBody('Nieuwe kaarten sinds {date}: {n}.', 'Minstens {n} daarvan noemen het land waar je twin woont.', 'Je zoektocht staat nog open. Kijk hier:')],
    stopWeekly: stopWeeklyAt('Geen wekelijkse notities meer'),
    stop: (u, c) => `Geen e-mails meer: ${u}/#/mail?do=stop&c=${c}`,
    cta: { confirm: 'Adres bevestigen', match: 'Mijn match bekijken', early: 'Kijk maar', yes: 'Kijk maar', open: 'Chat openen', message: 'Bericht lezen', hello: 'Kijk maar', mutual: 'Chat openen', weekly: 'Mijn zoektocht bekijken' },
    foot: ['Je krijgt deze e-mail omdat je erom hebt gevraagd op wrappedaudiotwin.com.', 'Geen e-mails meer', 'Colofon', 'Wrapped Audio Twin is een onafhankelijk fanproject en heeft geen verband met Spotify.'],
  },
  pl: {
    confirm: ['Potwierdź swój adres e-mail', (u, c) => `Prosisz o powiadomienie, gdy coś wydarzy się w twoim wyszukiwaniu na Wrapped Audio Twin.\n\nPotwierdź swój adres tutaj:\n${u}/#/mail?do=ok&c=${c}\n\nTo nie ty? Wtedy nic nie rób. Bez potwierdzenia nigdy więcej nie napiszemy.`],
    match: ['Ktoś pasuje do twojej karty', (u) => `Ktoś na Wrapped Audio Twin wpisał kartę, która pasuje do twojej.\n\nZerknij i zdecyduj, czy to twój twin:\n${u}/#/me\n\nOtwórz stronę na urządzeniu, na którym dodawana była twoja karta, albo użyj zapisanego linku.`],
    early: ['Twoje „tak” czeka', (u) => `W Wrapped Audio Twin pojawiła się karta, która bez cienia wątpliwości pasuje do twojej. Twoje „tak” dane z góry już się liczy. Czat otworzy się, gdy druga osoba też powie „tak”.\n\nZerknij albo cofnij swoje „tak”:\n${u}/#/me`],
    yes: ['Druga połowa powiedziała „tak”', (u) => `Osoba z twojego dopasowania na Wrapped Audio Twin potwierdziła.\n\nSprawdź, czego jeszcze brakuje:\n${u}/#/me`],
    open: ['Odnaleźliście się', (u) => `Oboje powiedzieliście „tak”. Możecie teraz do siebie pisać:\n${u}/#/messages`],
    message: ['Masz nową wiadomość', (u) => `Na Wrapped Audio Twin czeka na ciebie nowa wiadomość:\n${u}/#/messages`],
    hello: ['Ktoś powiedział „cześć”', (u) => `Ktoś na Wrapped Audio Twin, kto ma coś wspólnego z twoją kartą, powiedział „cześć”.\n\nZobacz, kto to, i odpowiedz:\n${u}/#/people`],
    mutual: ['Oboje powiedzieliście „cześć”', (u) => `Twoje „cześć” na Wrapped Audio Twin dostało odpowiedź. Wasz prywatny czat jest już otwarty:\n${u}/#/messages`],
    weekly: ['Twoja cotygodniowa notatka', weeklyBody('Nowe karty od {date}: {n}.', 'Co najmniej {n} z nich wymienia kraj, w którym mieszka twój twin.', 'Twoje wyszukiwanie wciąż trwa. Zajrzyj tutaj:')],
    stopWeekly: stopWeeklyAt('Koniec z cotygodniowymi notatkami'),
    stop: (u, c) => `Koniec z e-mailami: ${u}/#/mail?do=stop&c=${c}`,
    cta: { confirm: 'Potwierdź adres', match: 'Zobacz moje dopasowanie', early: 'Zerknij', yes: 'Zerknij', open: 'Otwórz czat', message: 'Przeczytaj wiadomość', hello: 'Zerknij', mutual: 'Otwórz czat', weekly: 'Zobacz moje wyszukiwanie' },
    foot: ['Dostajesz tego e-maila, bo zamówiono go na wrappedaudiotwin.com.', 'Koniec z e-mailami', 'Nota prawna', 'Wrapped Audio Twin to niezależny projekt fanowski, niezwiązany ze Spotify.'],
  },
  tr: {
    confirm: ['Lütfen e-posta adresini onayla', (u, c) => `Wrapped Audio Twin’deki aramanda bir şey olduğunda haber verilmesini istedin.\n\nAdresini buradan onayla:\n${u}/#/mail?do=ok&c=${c}\n\nSen değil misin? O zaman bir şey yapma. Onay olmadan sana bir daha asla yazmayacağız.`],
    match: ['Biri kartına uyuyor', (u) => `Wrapped Audio Twin’de biri seninkine uyan bir kart yazdı.\n\nBir göz at ve ikizin olup olmadığına karar ver:\n${u}/#/me\n\nSayfayı kaydolduğun cihazda aç ya da kayıtlı bağlantını kullan.`],
    early: ['Evetin bekliyor', (u) => `Wrapped Audio Twin’de seninkine hiç şüphe bırakmayacak şekilde uyan bir kart ortaya çıktı. Önceden evet demiştin, bu yüzden evetin şimdiden sayılıyor. Diğer kişi de evet dediğinde sohbet açılır.\n\nBir göz at ya da evetini geri al:\n${u}/#/me`],
    yes: ['Karşı taraf evet dedi', (u) => `Wrapped Audio Twin’deki eşleşmenin arkasındaki kişi onayladı.\n\nNelerin eksik kaldığına bak:\n${u}/#/me`],
    open: ['Birbirinizi buldunuz', (u) => `İkiniz de evet dediniz. Artık birbirinize yazabilirsiniz:\n${u}/#/messages`],
    message: ['Yeni bir mesajın var', (u) => `Wrapped Audio Twin’de seni yeni bir mesaj bekliyor:\n${u}/#/messages`],
    hello: ['Biri merhaba dedi', (u) => `Wrapped Audio Twin’de kartınla ortak bir noktası olan biri merhaba dedi.\n\nKim olduğuna bak ve sen de merhaba de:\n${u}/#/people`],
    mutual: ['İkiniz de merhaba dediniz', (u) => `Wrapped Audio Twin’de merhaba dediğin kişi sana karşılık verdi. Özel sohbetiniz artık açık:\n${u}/#/messages`],
    weekly: ['Haftalık notun', weeklyBody('{date} tarihinden beri yeni kartlar: {n}.', 'Bunların en az {n} tanesi twin’inin yaşadığı ülkeyi yazıyor.', 'Araman hâlâ açık. Buradan bak:')],
    stopWeekly: stopWeeklyAt('Haftalık not istemiyorum'),
    stop: (u, c) => `Artık e-posta istemiyorum: ${u}/#/mail?do=stop&c=${c}`,
    cta: { confirm: 'Adresi onayla', match: 'Eşleşmemi gör', early: 'Bir göz at', yes: 'Bir göz at', open: 'Sohbeti aç', message: 'Mesajı oku', hello: 'Bir göz at', mutual: 'Sohbeti aç', weekly: 'Aramamı gör' },
    foot: ['Bu e-postayı wrappedaudiotwin.com üzerinden istediğin için alıyorsun.', 'Artık e-posta istemiyorum', 'Yasal bilgiler', 'Wrapped Audio Twin bağımsız bir hayran projesidir, Spotify ile bir bağı yoktur.'],
  },
};

/** Builds one mail. Every mail but the confirmation request ends with the unsubscribe link. */
export function mailText(lang: Locale, kind: MailKind, url: string, code: string, to: string): Mail & { html: string } {
  // A card stored without a known language gets the default one, in the text and in the links alike.
  const known = isLocale(lang) ? lang : DEFAULT_LOCALE, t = TEXT[known], [subject, body] = t[kind];
  // Links open the site in the language of the mail. The texts append "/#/…" themselves, so the root comes without its slash.
  const home = url + homePath(known).replace(/\/$/, '');
  const text = body(home, code);
  return { to, subject: `Wrapped Audio Twin: ${subject}`, text: kind === 'confirm' ? text : `${text}\n\n${t.stop(home, code)}`, html: mailHtml(known, kind, subject, text, t, url, home, code) };
}

/**
 * The weekly note: how many cards were added since the last one and, from ten cards on, how many of them name the
 * country the person's twin lives in. Totals only, so it carries no card detail, and it ends with its own unsubscribe.
 */
export function weeklyMail(lang: Locale, url: string, code: string, to: string, { added, inCountry, since }: { added: number; inCountry: number | null; since: number }): Mail & { html: string } {
  const known = isLocale(lang) ? lang : DEFAULT_LOCALE, t = TEXT[known], [subject, body] = t.weekly;
  const home = url + homePath(known).replace(/\/$/, '');
  // The day the count begins, in the person's own language and in UTC like every other day this site counts.
  const text = body(home, added, inCountry, new Intl.DateTimeFormat(known, { dateStyle: 'long', timeZone: 'UTC' }).format(since));
  return { to, subject: `Wrapped Audio Twin: ${subject}`, text: `${text}\n\n${t.stopWeekly[1](home, code)}`, html: mailHtml(known, 'weekly', subject, text, t, url, home, code) };
}

// The colour each mail speaks in (brand book, chapter 07): lavender for proof, coral for the twin, ice for the match.
const STORY: Record<AnyKind, string> = { confirm: '#a1a2f7', match: '#f7948b', early: '#a1a2f7', yes: '#a1a2f7', open: '#ccfcfc', message: '#ccfcfc', hello: '#a1a2f7', mutual: '#ccfcfc', weekly: '#a1a2f7' };
const DISPLAY = "font-family:Anybody,'Arial Black',Arial,sans-serif;", PLAIN = "font-family:Figtree,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;";
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/**
 * The designed mail. Tables and inline styles on purpose: Gmail, Outlook and Apple Mail ignore most of modern CSS.
 * It says the same as the plain text: the lines of the body become paragraphs, its link becomes the button.
 */
function mailHtml(lang: Locale, kind: AnyKind, subject: string, body: string, t: Texts, origin: string, home: string, code: string): string {
  const lines = body.split('\n').map((line) => line.trim()).filter(Boolean);
  const link = lines.find((line) => /^https?:/.test(line)) ?? home;
  // A line that only led up to the link ("Confirm your address here:") ends in a full stop here: the button follows.
  const paragraphs = lines.filter((line) => !/^https?:/.test(line)).map((line) => line.replace(/\s*:$/, '.'));
  const [lead = '', ...rest] = paragraphs;
  const [why, stop, imprint, independent] = t.foot;
  const p = (line: string, color: string, size: number, margin: string): string => `<p style="margin:${margin}; ${PLAIN} font-size:${size}px; line-height:1.55; color:${color}; text-align:center;">${esc(line)}</p>`;
  // The weekly note stops only itself: its footer link is not the one that ends all mail.
  const foot = [esc(why), `${kind === 'confirm' ? '' : `<a href="${esc(`${home}/#/mail?do=${kind === 'weekly' ? 'stopweekly' : 'stop'}&c=${code}`)}" style="color:#ffffff; text-decoration:underline;">${esc(kind === 'weekly' ? t.stopWeekly[0] : stop)}</a> &nbsp;·&nbsp; `}<a href="${esc(`${home}/#/imprint`)}" style="color:#ffffff; text-decoration:underline;">${esc(imprint)}</a>`, esc(independent)].join('<br>');
  return `<!DOCTYPE html>
<html lang="${lang}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${esc(subject)}</title>
<style>
  @media (max-width: 620px) { .wrap { width: 100% !important; } .pad { padding-left: 24px !important; padding-right: 24px !important; } .h { font-size: 26px !important; } }
  a { color: inherit; }
</style>
</head>
<body style="margin:0; padding:0; background:#1f1f1f; -webkit-font-smoothing:antialiased;">
<div style="display:none; max-height:0; overflow:hidden; opacity:0; color:#1f1f1f;">${esc(lead)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#1f1f1f" style="background:#1f1f1f;">
  <tr>
    <td align="center" style="padding:32px 12px 48px;">
      <table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px; max-width:600px;">
        <tr>
          <td style="border-radius:28px 28px 0 0; overflow:hidden; line-height:0; font-size:0;">
            <img src="${esc(origin)}/brand/email-band.jpg" width="600" height="180" alt="" style="display:block; width:100%; max-width:600px; height:auto; border:0; border-radius:28px 28px 0 0;">
          </td>
        </tr>
        <tr>
          <td bgcolor="#2a2a2a" class="pad" align="center" style="background:#2a2a2a; padding:40px 56px 16px; border-radius:0 0 28px 28px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding-right:10px; vertical-align:middle;"><img src="${esc(origin)}/brand/mark-ink.png" width="30" height="25" alt="" style="display:block; border:0;"></td>
                <td style="vertical-align:middle; ${DISPLAY} font-weight:800; font-size:13px; letter-spacing:0.02em; color:#ffffff;">Wrapped Audio Twin</td>
              </tr>
            </table>
            <h1 class="h" style="margin:36px 0 16px; ${DISPLAY} font-weight:800; font-size:30px; line-height:1.15; letter-spacing:-0.01em; color:${STORY[kind]}; text-align:center;">${esc(subject)}</h1>
            ${p(lead, '#ffffff', 16, '0 0 32px')}
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
              <tr>
                <td bgcolor="#ffffff" style="background:#ffffff; border-radius:999px;">
                  <a href="${esc(link)}" style="display:inline-block; padding:16px 34px; ${PLAIN} font-weight:700; font-size:16px; line-height:1.2; color:#1f1f1f; text-decoration:none; border-radius:999px;">${esc(t.cta[kind])}</a>
                </td>
              </tr>
            </table>
            <p style="margin:20px 0 ${rest.length ? 20 : 32}px; ${PLAIN} font-size:12px; line-height:1.5; color:#b3b3b3; text-align:center; word-break:break-all;">${esc(link)}</p>
            ${rest.map((line, i) => p(line, '#b3b3b3', 13, `0 0 ${i === rest.length - 1 ? 32 : 10}px`)).join('\n            ')}
          </td>
        </tr>
        <tr>
          <td class="pad" align="center" style="padding:28px 56px 0; ${PLAIN} font-size:12px; line-height:1.6; color:#b3b3b3;">${foot}</td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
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
        body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
      });
      if (!res.ok) throw new Error(`Sending mail failed: ${res.status}`);
      return;
    }
    if (!outbox) throw new Error('No mail delivery configured (RESEND_API_KEY, MAIL_FROM)');
    await mkdir(path.dirname(outbox), { recursive: true });
    // The outbox is for reading during development: it keeps the text and leaves the designed version out.
    await appendFile(outbox, `${JSON.stringify({ at: new Date().toISOString(), to: mail.to, subject: mail.subject, text: mail.text })}\n`);
  }
  return Object.assign(send, { ready: Boolean((key && from) || outbox) });
}
