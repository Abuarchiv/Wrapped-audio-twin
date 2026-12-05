// "Audio Twin finders compared": a dated table of the finder sites and the advice to add one's card on more than one.
//
// Rules of this page, because it names other people's sites:
//  - A cell holds only what the site's own pages said on the day they were read (SEEN). Where the pages said nothing it
//    says "not stated"; "none seen" for ads means none showed on the pages that were read.
//  - Counts are the numbers each site prints itself, and nobody checked them. Ours comes from /api/pulse, which anyone can read.
//  - No ranking (the others are in alphabetical order after this site), no judgement, nothing about honesty or a counter.
// The facts are language-neutral codes; each language only owns the words for them, so every language makes the same claims.
// When a site changes, change its row and SEEN together, and the tests will make you look at the other languages too.
import type { Locale } from '../../domain/locales.ts';
import { REPO_URL } from '../../domain/locales.ts';
import { link } from './links.ts';
import { MATCH } from './match.ts';
import type { SearchGuide } from './types.ts';

/** The day every row was read: 5 December 2026. */
export const SEEN = '2026-12-05';

type Account = 'none' | 'noneSignin' | 'login' | 'signup' | 'optional' | 'notStated';
type Email = 'asked' | 'optional' | 'no';
type Shots = 'browser' | 'browserThenServer' | 'typed' | 'notStated';
type Consent = 'both' | 'bothOpen' | 'bothOrAuto' | 'cardsAgree' | 'unlock' | 'waveMatch' | 'notStated';
type Ads = 'none' | 'noneOwn' | 'adsense' | 'sponsor' | 'partner';
type Extra = 'paid' | 'donations';
/** A number is the age the site's own pages state; '16c18' is 16 with contact exchange only from 18. */
type Age = 18 | 16 | 13 | '16c18' | 'notStated';
type CardsKind = 'cards' | 'posters' | 'searching' | 'sharing';

export interface Finder {
  host: string;
  /** This site: its row links home and is the one with its own words ("no ads" is a fact here, not an observation). */
  us?: true;
  languages: number;
  account: Account;
  email?: Email;
  shots: Shots;
  consent: Consent;
  ads: Ads;
  extras: Extra[];
  age: Age;
  /** The number the site prints about itself; `plus` when it prints "8,367+". */
  count?: { n: number; kind: CardsKind; plus?: true };
}

/** This site's own count on SEEN, from /api/pulse (cards, and countries). No pair had confirmed each other yet. */
export const OURS = { cards: 1365, countries: 62 };

export const FINDERS: readonly Finder[] = [
  { host: 'wrappedaudiotwin.com', us: true, languages: 9, account: 'none', email: 'optional', shots: 'browser', consent: 'bothOpen', ads: 'noneOwn', extras: [], age: 18, count: { n: OURS.cards, kind: 'cards' } },
  { host: 'audiotwin.co', languages: 12, account: 'noneSignin', email: 'asked', shots: 'browserThenServer', consent: 'cardsAgree', ads: 'none', extras: [], age: 18, count: { n: 521306, kind: 'searching' } },
  { host: 'audiotwinapp.com', languages: 1, account: 'notStated', email: 'optional', shots: 'browser', consent: 'both', ads: 'partner', extras: ['donations'], age: '16c18', count: { n: 445133, kind: 'searching' } },
  { host: 'audiotwinfinder.xyz', languages: 1, account: 'none', shots: 'browser', consent: 'both', ads: 'none', extras: [], age: 18 },
  { host: 'audiotwinned.com', languages: 1, account: 'optional', shots: 'browser', consent: 'both', ads: 'none', extras: ['paid'], age: '16c18' },
  { host: 'audiotwins.com', languages: 1, account: 'signup', shots: 'browser', consent: 'both', ads: 'none', extras: [], age: 'notStated', count: { n: 2592, kind: 'cards' } },
  { host: 'dearaudiotwin.com', languages: 1, account: 'notStated', email: 'optional', shots: 'browser', consent: 'bothOrAuto', ads: 'none', extras: ['donations'], age: 18 },
  { host: 'findmyaudiotwin.com', languages: 1, account: 'none', email: 'no', shots: 'browser', consent: 'both', ads: 'none', extras: ['donations'], age: 16, count: { n: 954299, kind: 'posters' } },
  { host: 'findyouraudiotwin.com', languages: 1, account: 'notStated', email: 'optional', shots: 'typed', consent: 'cardsAgree', ads: 'none', extras: [], age: 18 },
  { host: 'meetmyaudiotwin.com', languages: 1, account: 'notStated', email: 'asked', shots: 'browser', consent: 'waveMatch', ads: 'sponsor', extras: ['donations'], age: 18, count: { n: 351058, kind: 'sharing' } },
  { host: 'spotifytwin.fly.dev', languages: 1, account: 'notStated', shots: 'browser', consent: 'both', ads: 'none', extras: ['donations'], age: 13, count: { n: 17247, kind: 'searching' } },
  { host: 'twinify.live', languages: 1, account: 'notStated', email: 'optional', shots: 'typed', consent: 'both', ads: 'none', extras: [], age: 18, count: { n: 57, kind: 'searching' } },
  { host: 'whoismyaudiotwin.com', languages: 1, account: 'notStated', email: 'optional', shots: 'browser', consent: 'both', ads: 'none', extras: [], age: 18 },
  { host: 'wrappedtwinfinder.com', languages: 1, account: 'none', email: 'optional', shots: 'browser', consent: 'unlock', ads: 'adsense', extras: ['paid'], age: 18, count: { n: 8384, kind: 'cards', plus: true } },
  { host: 'wrappedtwinfinder.de', languages: 12, account: 'login', shots: 'browser', consent: 'both', ads: 'none', extras: ['donations'], age: 18, count: { n: 164339, kind: 'searching' } },
];

// "No account" is written only where the site itself says so ("no account", "no sign-up"). "No Spotify login" says nothing
// about an account of its own, and "no passwords" does not either: those rows say "not stated".

/** The words for the codes above, in one language. `{n}` and `{date}` are filled in when the table is built. */
interface Words {
  head: [site: string, languages: string, account: string, screenshots: string, consent: string, ads: string, age: string, count: string];
  caption: string;
  seen: string;
  english: string;
  languages: string;
  account: Record<Exclude<Account, 'notStated'>, string>;
  email: Record<Email, string>;
  shots: Record<Exclude<Shots, 'notStated'>, string>;
  consent: Record<Exclude<Consent, 'notStated'>, string>;
  ads: Record<Ads, string>;
  extras: Record<Extra, string>;
  noExtras: string;
  noExtrasOwn: string;
  ageContact: string;
  cards: Record<CardsKind, string>;
  notStated: string;
}

const WORDS: Record<Locale, Words> = {
  en: {
    head: ['Site', 'Languages', 'Account or email', 'Screenshots', 'Both must agree before contact', 'Ads and paid extras', 'Minimum age it states', 'Count it states'],
    caption: 'Audio Twin finders as their own pages described them on {date}',
    seen: 'Read {date}', english: 'English', languages: '{n} languages',
    account: { none: 'No account', login: 'Login by email', optional: 'Account optional', noneSignin: 'No account; sign-in optional', signup: 'Sign-up with email, Google or Spotify' },
    email: { asked: 'email asked', optional: 'email optional', no: 'no email' },
    shots: { browser: 'Read in the browser, not uploaded', browserThenServer: 'Read in the browser; on a server if that fails', typed: 'Typed form; no screenshot upload seen' },
    consent: { both: 'Yes, both must agree', bothOpen: 'Yes: both confirm, and both say they are open to contact', bothOrAuto: 'Yes, or automatic if both leave sharing on and the match is strong', cardsAgree: 'Contact opens when both cards describe each other', unlock: 'No: a handle opens for someone who types your city and age; the site says guesses are limited per card each day', waveMatch: 'No: contacts show to matches and to people you wave at' },
    ads: { none: 'No ads seen', noneOwn: 'No ads', adsense: 'Ads (Google AdSense)', sponsor: 'A paid sponsor line', partner: 'A labelled partner box' },
    extras: { paid: 'paid extras', donations: 'donation link' }, noExtras: 'no paid extras seen', noExtrasOwn: 'no paid extras',
    ageContact: '{n}; contact exchange from {c}',
    cards: { cards: '{n} cards', posters: '{n} posters', searching: '{n} people searching', sharing: '{n} people sharing what they listen to' },
    notStated: 'Not stated',
  },
  de: {
    head: ['Seite', 'Sprachen', 'Konto oder E-Mail', 'Screenshots', 'Beide müssen vor dem Kontakt zustimmen', 'Werbung und bezahlte Extras', 'Genanntes Mindestalter', 'Genannte Zahl'],
    caption: 'Audio-Twin-Finder, wie ihre eigenen Seiten sie am {date} beschrieben haben',
    seen: 'Gelesen am {date}', english: 'Englisch', languages: '{n} Sprachen',
    account: { none: 'Kein Konto', login: 'Login per E-Mail', optional: 'Konto optional', noneSignin: 'Kein Konto; Anmeldung optional', signup: 'Anmeldung per E-Mail, Google oder Spotify' },
    email: { asked: 'E-Mail wird verlangt', optional: 'E-Mail optional', no: 'keine E-Mail' },
    shots: { browser: 'Im Browser gelesen, nicht hochgeladen', browserThenServer: 'Im Browser gelesen; auf einem Server, wenn das scheitert', typed: 'Tippformular; kein Screenshot-Upload gesehen' },
    consent: { both: 'Ja, beide müssen zustimmen', bothOpen: 'Ja: beide bestätigen, und beide sagen, dass sie für Kontakt offen sind', bothOrAuto: 'Ja, oder automatisch, wenn beide das Teilen anlassen und der Treffer stark ist', cardsAgree: 'Kontakt öffnet sich, wenn beide Karten einander beschreiben', unlock: 'Nein: Ein Handle öffnet sich, wenn jemand deine Stadt und dein Alter eintippt; die Seite sagt, dass Versuche pro Karte und Tag begrenzt sind', waveMatch: 'Nein: Kontakte zeigen sich Treffern und Leuten, denen man zuwinkt' },
    ads: { none: 'Keine Werbung gesehen', noneOwn: 'Keine Werbung', adsense: 'Werbung (Google AdSense)', sponsor: 'Eine bezahlte Sponsorenzeile', partner: 'Ein gekennzeichneter Partnerkasten' },
    extras: { paid: 'bezahlte Extras', donations: 'Spendenlink' }, noExtras: 'keine bezahlten Extras gesehen', noExtrasOwn: 'keine bezahlten Extras',
    ageContact: '{n}; Kontaktaustausch ab {c}',
    cards: { cards: '{n} Karten', posters: '{n} Poster', searching: '{n} Suchende', sharing: '{n} Menschen, die teilen, was sie hören' },
    notStated: 'Nicht angegeben',
  },
  es: {
    head: ['Web', 'Idiomas', 'Cuenta o correo', 'Capturas', 'Los dos deben aceptar antes del contacto', 'Anuncios y extras de pago', 'Edad mínima que indica', 'Cifra que indica'],
    caption: 'Buscadores de Audio Twin tal como los describían sus propias páginas el {date}',
    seen: 'Leído el {date}', english: 'Inglés', languages: '{n} idiomas',
    account: { none: 'Sin cuenta', login: 'Acceso por correo', optional: 'Cuenta opcional', noneSignin: 'Sin cuenta; inicio de sesión opcional', signup: 'Registro con correo, Google o Spotify' },
    email: { asked: 'pide correo', optional: 'correo opcional', no: 'sin correo' },
    shots: { browser: 'Se leen en el navegador, no se suben', browserThenServer: 'Se leen en el navegador; en un servidor si eso falla', typed: 'Formulario escrito; no se vio subida de capturas' },
    consent: { both: 'Sí, los dos deben aceptar', bothOpen: 'Sí: los dos confirman y los dos dicen que aceptan ser contactados', bothOrAuto: 'Sí, o automático si los dos dejan activado compartir y la coincidencia es sólida', cardsAgree: 'El contacto se abre cuando las dos tarjetas se describen entre sí', unlock: 'No: el usuario se abre para quien escriba tu ciudad y tu edad; la web dice que los intentos están limitados por tarjeta y día', waveMatch: 'No: los contactos se muestran a las coincidencias y a quien saludas' },
    ads: { none: 'Sin anuncios a la vista', noneOwn: 'Sin anuncios', adsense: 'Anuncios (Google AdSense)', sponsor: 'Una línea de patrocinador de pago', partner: 'Un recuadro de socio señalado como tal' },
    extras: { paid: 'extras de pago', donations: 'enlace de donaciones' }, noExtras: 'sin extras de pago a la vista', noExtrasOwn: 'sin extras de pago',
    ageContact: '{n}; intercambio de contactos desde los {c}',
    cards: { cards: '{n} tarjetas', posters: '{n} carteles', searching: '{n} personas buscando', sharing: '{n} personas que comparten lo que escuchan' },
    notStated: 'No indicado',
  },
  pt: {
    head: ['Site', 'Idiomas', 'Conta ou e-mail', 'Prints', 'Os dois precisam concordar antes do contato', 'Anúncios e extras pagos', 'Idade mínima que informa', 'Número que informa'],
    caption: 'Buscadores de Audio Twin como as próprias páginas deles os descreviam em {date}',
    seen: 'Lido em {date}', english: 'Inglês', languages: '{n} idiomas',
    account: { none: 'Sem conta', login: 'Login por e-mail', optional: 'Conta opcional', noneSignin: 'Sem conta; login opcional', signup: 'Cadastro com e-mail, Google ou Spotify' },
    email: { asked: 'pede e-mail', optional: 'e-mail opcional', no: 'sem e-mail' },
    shots: { browser: 'Lidos no navegador, sem envio', browserThenServer: 'Lidos no navegador; num servidor se isso falhar', typed: 'Formulário digitado; envio de prints não visto' },
    consent: { both: 'Sim, os dois precisam concordar', bothOpen: 'Sim: os dois confirmam e os dois dizem que aceitam ser contatados', bothOrAuto: 'Sim, ou automático se os dois deixam o compartilhamento ligado e o par é forte', cardsAgree: 'O contato abre quando os dois cartões descrevem um ao outro', unlock: 'Não: o usuário abre para quem digitar a sua cidade e idade; o site diz que as tentativas são limitadas por cartão a cada dia', waveMatch: 'Não: os contatos aparecem para os pares e para quem você acena' },
    ads: { none: 'Nenhum anúncio visto', noneOwn: 'Sem anúncios', adsense: 'Anúncios (Google AdSense)', sponsor: 'Uma linha de patrocinador paga', partner: 'Uma caixa de parceiro identificada' },
    extras: { paid: 'extras pagos', donations: 'link de doação' }, noExtras: 'nenhum extra pago visto', noExtrasOwn: 'sem extras pagos',
    ageContact: '{n}; troca de contatos a partir de {c}',
    cards: { cards: '{n} cartões', posters: '{n} pôsteres', searching: '{n} pessoas procurando', sharing: '{n} pessoas compartilhando o que ouvem' },
    notStated: 'Não informado',
  },
  fr: {
    head: ['Site', 'Langues', 'Compte ou e-mail', 'Captures', 'Les deux doivent accepter avant le contact', 'Publicité et options payantes', 'Âge minimum indiqué', 'Chiffre indiqué'],
    caption: 'Sites de recherche d’Audio Twin tels que leurs propres pages les décrivaient le {date}',
    seen: 'Lu le {date}', english: 'Anglais', languages: '{n} langues',
    account: { none: 'Pas de compte', login: 'Connexion par e-mail', optional: 'Compte facultatif', noneSignin: 'Pas de compte\u00a0; connexion facultative', signup: 'Inscription par e-mail, Google ou Spotify' },
    email: { asked: 'e-mail demandé', optional: 'e-mail facultatif', no: 'pas d’e-mail' },
    shots: { browser: 'Lues dans le navigateur, pas envoyées', browserThenServer: 'Lues dans le navigateur\u00a0; sur un serveur si cela échoue', typed: 'Formulaire à saisir\u00a0; pas d’envoi de captures vu' },
    consent: { both: 'Oui, les deux doivent accepter', bothOpen: 'Oui\u00a0: les deux confirment, et les deux disent accepter d’être contactés', bothOrAuto: 'Oui, ou automatique si les deux laissent le partage activé et que la correspondance est solide', cardsAgree: 'Le contact s’ouvre quand les deux cartes se décrivent mutuellement', unlock: 'Non\u00a0: un pseudo s’ouvre à qui saisit ta ville et ton âge\u00a0; le site dit que les essais sont limités par carte et par jour', waveMatch: 'Non\u00a0: les contacts s’affichent aux correspondances et à ceux à qui tu fais signe' },
    ads: { none: 'Pas de publicité vue', noneOwn: 'Pas de publicité', adsense: 'Publicité (Google AdSense)', sponsor: 'Une ligne de sponsor payante', partner: 'Un encadré partenaire signalé comme tel' },
    extras: { paid: 'options payantes', donations: 'lien de dons' }, noExtras: 'pas d’option payante vue', noExtrasOwn: 'pas d’option payante',
    ageContact: '{n}\u00a0; échange de contacts dès {c}',
    cards: { cards: '{n} cartes', posters: '{n} affiches', searching: '{n} personnes en recherche', sharing: '{n} personnes qui partagent ce qu’elles écoutent' },
    notStated: 'Non indiqué',
  },
  it: {
    head: ['Sito', 'Lingue', 'Account o e-mail', 'Screenshot', 'Entrambi devono accettare prima del contatto', 'Pubblicità e extra a pagamento', 'Età minima dichiarata', 'Numero dichiarato'],
    caption: 'Siti di ricerca di Audio Twin come li descrivevano le loro pagine il {date}',
    seen: 'Letto il {date}', english: 'Inglese', languages: '{n} lingue',
    account: { none: 'Nessun account', login: 'Accesso via e-mail', optional: 'Account facoltativo', noneSignin: 'Nessun account; accesso facoltativo', signup: 'Registrazione con email, Google o Spotify' },
    email: { asked: 'e-mail richiesta', optional: 'e-mail facoltativa', no: 'nessuna e-mail' },
    shots: { browser: 'Letti nel browser, non caricati', browserThenServer: 'Letti nel browser; su un server se fallisce', typed: 'Modulo da compilare; nessun caricamento di screenshot visto' },
    consent: { both: 'Sì, entrambi devono accettare', bothOpen: 'Sì: entrambi confermano ed entrambi dicono di accettare di essere contattati', bothOrAuto: 'Sì, oppure in automatico se entrambi lasciano attiva la condivisione e la corrispondenza è forte', cardsAgree: 'Il contatto si apre quando le due schede si descrivono a vicenda', unlock: 'No: il nome utente si apre a chi scrive la tua città e la tua età; il sito dice che i tentativi sono limitati per scheda ogni giorno', waveMatch: 'No: i contatti si mostrano alle corrispondenze e a chi saluti' },
    ads: { none: 'Nessuna pubblicità vista', noneOwn: 'Nessuna pubblicità', adsense: 'Pubblicità (Google AdSense)', sponsor: 'Una riga di sponsor a pagamento', partner: 'Un riquadro partner segnalato come tale' },
    extras: { paid: 'extra a pagamento', donations: 'link per le donazioni' }, noExtras: 'nessun extra a pagamento visto', noExtrasOwn: 'nessun extra a pagamento',
    ageContact: '{n}; scambio di contatti da {c}',
    cards: { cards: '{n} schede', posters: '{n} poster', searching: '{n} persone in cerca', sharing: '{n} persone che condividono ciò che ascoltano' },
    notStated: 'Non dichiarato',
  },
  nl: {
    head: ['Site', 'Talen', 'Account of e-mail', 'Screenshots', 'Beiden moeten akkoord zijn vóór contact', 'Advertenties en betaalde extra’s', 'Minimumleeftijd die ze noemt', 'Aantal dat ze noemt'],
    caption: 'Audio Twin-zoeksites zoals hun eigen pagina’s ze op {date} beschreven',
    seen: 'Gelezen op {date}', english: 'Engels', languages: '{n} talen',
    account: { none: 'Geen account', login: 'Inloggen met e-mail', optional: 'Account optioneel', noneSignin: 'Geen account; inloggen optioneel', signup: 'Aanmelden met e-mail, Google of Spotify' },
    email: { asked: 'e-mail gevraagd', optional: 'e-mail optioneel', no: 'geen e-mail' },
    shots: { browser: 'In de browser gelezen, niet geüpload', browserThenServer: 'In de browser gelezen; op een server als dat mislukt', typed: 'Formulier om in te typen; geen upload van screenshots gezien' },
    consent: { both: 'Ja, beiden moeten akkoord zijn', bothOpen: 'Ja: beiden bevestigen en beiden zeggen dat ze benaderd mogen worden', bothOrAuto: 'Ja, of automatisch als beiden delen aan laten staan en de match sterk is', cardsAgree: 'Contact opent als beide kaarten elkaar beschrijven', unlock: 'Nee: een gebruikersnaam opent voor wie je stad en leeftijd typt; de site zegt dat pogingen per kaart per dag beperkt zijn', waveMatch: 'Nee: contacten zijn zichtbaar voor matches en voor mensen naar wie je zwaait' },
    ads: { none: 'Geen advertenties gezien', noneOwn: 'Geen advertenties', adsense: 'Advertenties (Google AdSense)', sponsor: 'Een betaalde sponsorregel', partner: 'Een als zodanig aangeduid partnerblok' },
    extras: { paid: 'betaalde extra’s', donations: 'donatielink' }, noExtras: 'geen betaalde extra’s gezien', noExtrasOwn: 'geen betaalde extra’s',
    ageContact: '{n}; contact uitwisselen vanaf {c}',
    cards: { cards: '{n} kaarten', posters: '{n} posters', searching: '{n} mensen aan het zoeken', sharing: '{n} mensen die delen wat ze luisteren' },
    notStated: 'Niet vermeld',
  },
  pl: {
    head: ['Strona', 'Języki', 'Konto lub e-mail', 'Zrzuty ekranu', 'Oboje muszą się zgodzić przed kontaktem', 'Reklamy i płatne dodatki', 'Podany minimalny wiek', 'Podana liczba'],
    caption: 'Strony do szukania Audio Twina tak, jak opisywały je własne podstrony {date}',
    seen: 'Sprawdzono {date}', english: 'Angielski', languages: '{n} języków',
    account: { none: 'Bez konta', login: 'Logowanie e-mailem', optional: 'Konto opcjonalne', noneSignin: 'Bez konta; logowanie opcjonalne', signup: 'Rejestracja przez e-mail, Google lub Spotify' },
    email: { asked: 'wymaga e-maila', optional: 'e-mail opcjonalny', no: 'bez e-maila' },
    shots: { browser: 'Czytane w przeglądarce, niewysyłane', browserThenServer: 'Czytane w przeglądarce; na serwerze, jeśli to się nie uda', typed: 'Formularz do wpisania; nie widać wysyłania zrzutów' },
    consent: { both: 'Tak, oboje muszą się zgodzić', bothOpen: 'Tak: oboje potwierdzają i oboje mówią, że zgadzają się na kontakt', bothOrAuto: 'Tak, albo automatycznie, jeśli oboje zostawią udostępnianie włączone i dopasowanie jest mocne', cardsAgree: 'Kontakt otwiera się, gdy obie karty opisują nawzajem siebie', unlock: 'Nie: nazwa użytkownika otwiera się temu, kto wpisze twoje miasto i wiek; strona mówi, że próby są ograniczone na kartę dziennie', waveMatch: 'Nie: kontakty widzą dopasowane osoby i ci, do których pomachasz' },
    ads: { none: 'Nie widać reklam', noneOwn: 'Bez reklam', adsense: 'Reklamy (Google AdSense)', sponsor: 'Płatny wiersz sponsora', partner: 'Oznaczone pole partnera' },
    extras: { paid: 'płatne dodatki', donations: 'link do wsparcia' }, noExtras: 'nie widać płatnych dodatków', noExtrasOwn: 'bez płatnych dodatków',
    ageContact: '{n}; wymiana kontaktów od {c}',
    cards: { cards: '{n} kart', posters: '{n} plakatów', searching: '{n} szukających osób', sharing: '{n} osób dzielących się tym, czego słuchają' },
    notStated: 'Nie podano',
  },
  tr: {
    head: ['Site', 'Diller', 'Hesap veya e-posta', 'Ekran görüntüleri', 'İletişimden önce ikisi de onaylamalı', 'Reklam ve ücretli ekstralar', 'Belirttiği asgari yaş', 'Belirttiği sayı'],
    caption: 'Audio Twin arama siteleri, kendi sayfalarının {date} tarihinde anlattığı şekliyle',
    seen: 'Okundu: {date}', english: 'İngilizce', languages: '{n} dil',
    account: { none: 'Hesap yok', login: 'E-postayla giriş', optional: 'Hesap isteğe bağlı', noneSignin: 'Hesap yok; giriş isteğe bağlı', signup: 'E-posta, Google veya Spotify ile kayıt' },
    email: { asked: 'e-posta isteniyor', optional: 'e-posta isteğe bağlı', no: 'e-posta yok' },
    shots: { browser: 'Tarayıcıda okunur, yüklenmez', browserThenServer: 'Tarayıcıda okunur; olmazsa sunucuda', typed: 'Elle doldurulan form; ekran görüntüsü yüklemesi görülmedi' },
    consent: { both: 'Evet, ikisi de onaylamalı', bothOpen: 'Evet: ikisi de onaylar ve ikisi de iletişime açık olduğunu söyler', bothOrAuto: 'Evet; ya da ikisi de paylaşımı açık bırakır ve eşleşme güçlüyse otomatik', cardsAgree: 'İki kart birbirini anlattığında iletişim açılır', unlock: 'Hayır: kullanıcı adı, şehrini ve yaşını yazan kişiye açılır; site, denemelerin kart başına günlük sınırlı olduğunu söylüyor', waveMatch: 'Hayır: iletişim bilgileri eşleşmelere ve el salladığın kişilere görünür' },
    ads: { none: 'Reklam görülmedi', noneOwn: 'Reklam yok', adsense: 'Reklamlar (Google AdSense)', sponsor: 'Ücretli bir sponsor satırı', partner: 'Ortak olarak işaretlenmiş bir kutu' },
    extras: { paid: 'ücretli ekstralar', donations: 'bağış bağlantısı' }, noExtras: 'ücretli ekstra görülmedi', noExtrasOwn: 'ücretli ekstra yok',
    ageContact: '{n}; iletişim paylaşımı {c} yaşından itibaren',
    cards: { cards: '{n} kart', posters: '{n} poster', searching: '{n} kişi arıyor', sharing: '{n} kişi dinlediklerini paylaşıyor' },
    notStated: 'Belirtilmemiş',
  },
};

/** Date and number formats follow the language. */
const TAGS: Record<Locale, string> = { en: 'en-GB', de: 'de-DE', es: 'es-ES', pt: 'pt-BR', fr: 'fr-FR', it: 'it-IT', nl: 'nl-NL', pl: 'pl-PL', tr: 'tr-TR' };
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const dateIn = (locale: Locale, day = SEEN): string => new Intl.DateTimeFormat(TAGS[locale], { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
const numberIn = (locale: Locale, n: number): string => new Intl.NumberFormat(TAGS[locale]).format(n);
const upper = (locale: Locale, s: string): string => s.charAt(0).toLocaleUpperCase(TAGS[locale]) + s.slice(1);

/** The texts of one row's cells, in the order of the columns. */
export function cells(site: Finder, locale: Locale): string[] {
  const w = WORDS[locale], fill = (text: string, n: string | number): string => text.replace('{n}', String(n));
  const people = [site.account === 'notStated' ? '' : w.account[site.account], site.email ? w.email[site.email] : ''].filter(Boolean);
  const extras = site.extras.map((e) => w.extras[e]);
  const age = site.age === 'notStated' ? w.notStated : site.age === '16c18' ? fill(w.ageContact, 16).replace('{c}', '18') : String(site.age);
  const count = site.count ? fill(w.cards[site.count.kind], numberIn(locale, site.count.n) + (site.count.plus ? '+' : '')) : w.notStated;
  return [
    site.languages === 1 ? w.english : fill(w.languages, site.languages),
    upper(locale, people.join(', ')) || w.notStated,
    w.shots[site.shots === 'notStated' ? 'typed' : site.shots],
    site.consent === 'notStated' ? w.notStated : w.consent[site.consent],
    `${w.ads[site.ads]}; ${extras.join(', ') || (site.us ? w.noExtrasOwn : w.noExtras)}`,
    age,
    count,
  ];
}

/** The table, ready for the page. Every row says on which day it was read. */
export function finderTable(locale: Locale): string {
  const w = WORDS[locale], day = dateIn(locale);
  const rows = FINDERS.map((site) => {
    const href = site.us ? '{home}' : `https://${site.host}/`;
    const name = `<th scope="row"><a class="textlink" href="${href}"${site.us ? '' : ' rel="noopener"'}>${site.host}</a><span class="seen">${esc(w.seen.replace('{date}', day))}</span></th>`;
    const data = cells(site, locale).map((text, i) => `<td data-label="${esc(w.head[i + 1] ?? '')}">${esc(text)}</td>`).join('');
    return `<tr${site.us ? ' class="us"' : ''}>${name}${data}</tr>`;
  }).join('');
  return `<div class="table-wrap"><table class="finders-table"><caption>${esc(w.caption.replace('{date}', day))}</caption><thead><tr>${w.head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

const issues = `${REPO_URL}/issues`;
const n = FINDERS.length;

interface Prose {
  link: string;
  title: string;
  desc: string;
  h1: string;
  lede: string;
  /** Section headings and paragraphs; `{date}`, `{cards}` and `{countries}` are filled in. */
  readHeading: string;
  readNote: string;
  madeHeading: string;
  made: string;
  whyHeading: string;
  why: string;
  elsewhereHeading: string;
  elsewhere: string;
  /** The link to the issue list, then the sentence about the one site that is not in the table. */
  correct: string;
  left: string;
}

const PROSE: Record<Locale, Prose> = {
  en: {
    link: 'Audio Twin finders compared',
    title: 'Audio Twin Finders Compared: Checked {date}',
    desc: 'Languages, accounts, where screenshots are read, consent before contact, ads, minimum age and stated card counts of {n} Audio Twin finders, read on {date}.',
    h1: 'Audio Twin finders compared',
    lede: 'Your Audio Twin can only find you on a site they use too, and nobody knows which one that will be. So add your card on more than one. Here is what {n} finders say about themselves on their own pages, read on {date}.',
    readHeading: 'What the finders say about themselves',
    readNote: 'Every cell is what the site’s own pages said on {date}. “Not stated” means the pages that were read said nothing about it. “No ads seen” and “no paid extras seen” mean that none showed on those pages. The counts are the numbers each site prints about itself, and nobody checked them.',
    madeHeading: 'How this table was made',
    made: 'On {date} the home page of each site, and every privacy, terms, help or about page that it links to, was opened and read in a browser. A site that links none of these was read on its home page alone, and “Not stated” means only that the pages read did not say it. Nothing was typed or submitted on any site. This site is the first row and the others follow in alphabetical order, so the order says nothing. The table ranks nobody and says nothing about how honest a site is or how real its numbers are: it holds only what the pages print. Sites change quickly. If a cell is out of date, {correct} and it will be corrected with a new date.',
    whyHeading: 'Why add your card on more than one site',
    why: 'A pair forms only when both people are on the same site, and nobody knows which site your twin will pick. Spotify has also said matches are not necessarily mutual, so your twin may be looking at someone else. Adding your card on several finders is the honest way to raise your chances. On {date} this site held {cards} cards from {countries} countries, and no pair had confirmed each other here yet. That is why this page tells you to go elsewhere too.',
    elsewhereHeading: 'If you found each other somewhere else',
    elsewhere: 'Two people who already found each other on another site can still compare their cards here, privately: the card travels in a link, is scored in your browser, and nothing is sent or stored.',
    correct: 'tell us in an issue on GitHub',
    left: 'revealmyaudiotwin.com is not in the table: on {date} its own pages said that public saving was disabled, that reveal and messaging were not built yet and that checkout was disabled.',
  },
  de: {
    link: 'Audio-Twin-Finder im Vergleich',
    title: 'Audio-Twin-Finder im Vergleich: geprüft am {date}',
    desc: 'Sprachen, Konto, Ort der Screenshot-Erkennung, Zustimmung vor dem Kontakt, Werbung, Mindestalter und genannte Kartenzahl von {n} Audio-Twin-Finder-Seiten, gelesen am {date}.',
    h1: 'Audio-Twin-Finder im Vergleich',
    lede: 'Dein Audio Twin kann dich nur auf einer Seite finden, die er auch nutzt, und niemand weiß, welche das sein wird. Leg deine Karte also auf mehr als einer Seite an. Hier steht, was {n} Finder-Seiten auf ihren eigenen Seiten über sich sagen, gelesen am {date}.',
    readHeading: 'Was die Finder-Seiten über sich sagen',
    readNote: 'Jede Zelle gibt wieder, was die eigenen Seiten der Seite am {date} sagten. „Nicht angegeben“ heißt: Die gelesenen Seiten sagten dazu nichts. „Keine Werbung gesehen“ und „keine bezahlten Extras gesehen“ heißen: Auf diesen Seiten zeigte sich nichts davon. Die Zahlen sind die, die jede Seite über sich selbst nennt, und niemand hat sie geprüft.',
    madeHeading: 'Wie die Tabelle entstanden ist',
    made: 'Am {date} wurden die Startseite jeder Seite und jede Datenschutz-, Nutzungs-, Hilfe- oder Über-uns-Seite, auf die sie verweist, im Browser geöffnet und gelesen. Eine Seite, die auf keine davon verweist, wurde nur auf ihrer Startseite gelesen, und „Nicht angegeben“ heißt nur, dass die gelesenen Seiten es nicht sagten. Auf keiner Seite wurde etwas eingetippt oder abgeschickt. Diese Seite steht in der ersten Zeile, die anderen folgen alphabetisch, die Reihenfolge sagt also nichts. Die Tabelle reiht niemanden ein und sagt nichts darüber, wie ehrlich eine Seite ist oder wie echt ihre Zahlen sind: Sie enthält nur, was die Seiten selbst drucken. Seiten ändern sich schnell. Ist eine Zelle veraltet, {correct}, dann wird sie mit neuem Datum korrigiert.',
    whyHeading: 'Warum du deine Karte auf mehr als einer Seite anlegen solltest',
    why: 'Ein Paar entsteht nur, wenn beide auf derselben Seite sind, und niemand weiß, für welche sich dein Twin entscheidet. Spotify hat außerdem gesagt, dass die Zuordnungen nicht zwingend gegenseitig sind, dein Twin sucht also vielleicht jemand anderen. Deine Karte auf mehreren Finder-Seiten anzulegen ist der ehrliche Weg, deine Chancen zu erhöhen. Am {date} hatte diese Seite {cards} Karten aus {countries} Ländern, und noch kein Paar hatte sich hier gegenseitig bestätigt. Deshalb sagt dir diese Seite, dass du auch woanders suchen sollst.',
    elsewhereHeading: 'Wenn ihr euch woanders gefunden habt',
    elsewhere: 'Zwei Menschen, die sich schon auf einer anderen Seite gefunden haben, können ihre Karten hier trotzdem privat vergleichen: Die Karte reist in einem Link, wird in deinem Browser bewertet, und nichts wird gesendet oder gespeichert.',
    correct: 'sag es uns in einem Issue auf GitHub',
    left: 'revealmyaudiotwin.com steht nicht in der Tabelle: Am {date} sagten seine eigenen Seiten, das öffentliche Speichern sei abgeschaltet, Freigabe und Nachrichten seien noch nicht gebaut und die Kasse sei deaktiviert.',
  },
  es: {
    link: 'Buscadores de Audio Twin comparados',
    title: 'Buscadores de Audio Twin: comparación del {date}',
    desc: 'Idiomas, cuentas, dónde se leen las capturas, consentimiento antes del contacto, anuncios, edad mínima y cifras de {n} buscadores de Audio Twin, leídos el {date}.',
    h1: 'Buscadores de Audio Twin comparados',
    lede: 'Tu Audio Twin solo puede encontrarte en una web que él también use, y nadie sabe cuál será. Por eso, añade tu tarjeta en más de una. Aquí está lo que {n} buscadores dicen de sí mismos en sus propias páginas, leído el {date}.',
    readHeading: 'Lo que los buscadores dicen de sí mismos',
    readNote: 'Cada celda recoge lo que decían las propias páginas de la web el {date}. «No indicado» significa que las páginas leídas no decían nada al respecto. «Sin anuncios a la vista» y «sin extras de pago a la vista» valen para esas páginas: no se vio nada de eso en ellas. Las cifras son las que cada web publica sobre sí misma, y nadie las ha comprobado.',
    madeHeading: 'Cómo se hizo esta tabla',
    made: 'El {date} se abrieron y leyeron en un navegador la página de inicio de cada web y todas las páginas de privacidad, condiciones, ayuda o información a las que enlaza. Una web que no enlaza ninguna se leyó solo en su página de inicio, y «No indicado» significa únicamente que las páginas leídas no lo decían. No se escribió ni se envió nada en ninguna web. Esta web es la primera fila y las demás siguen en orden alfabético, así que el orden no dice nada. La tabla no clasifica a nadie y no dice nada sobre lo honesta que es una web ni lo reales que son sus cifras: solo contiene lo que las páginas muestran. Las webs cambian rápido. Si una celda está desfasada, {correct} y se corregirá con una fecha nueva.',
    whyHeading: 'Por qué añadir tu tarjeta en más de una web',
    why: 'Una pareja solo se forma si las dos personas están en la misma web, y nadie sabe cuál elegirá tu twin. Spotify también ha dicho que las coincidencias no son necesariamente mutuas, así que tu twin quizá esté buscando a otra persona. Añadir tu tarjeta en varios buscadores es la forma honesta de aumentar tus posibilidades. El {date} esta web tenía {cards} tarjetas de {countries} países, y ninguna pareja se había confirmado aún aquí. Por eso esta página te dice que busques también en otros sitios.',
    elsewhereHeading: 'Si os encontrasteis en otro sitio',
    elsewhere: 'Dos personas que ya se encontraron en otra web pueden comparar aquí sus tarjetas, en privado: la tarjeta viaja en un enlace, se puntúa en tu navegador y no se envía ni se guarda nada.',
    correct: 'avísanos en una issue de GitHub',
    left: 'revealmyaudiotwin.com no está en la tabla: el {date} sus propias páginas decían que guardar públicamente estaba desactivado, que revelar identidades y enviar mensajes aún no estaban construidos y que el pago estaba desactivado.',
  },
  pt: {
    link: 'Buscadores de Audio Twin comparados',
    title: 'Buscadores de Audio Twin: comparação de {date}',
    desc: 'Idiomas, contas, onde os prints são lidos, consentimento antes do contato, anúncios, idade mínima e números informados por {n} buscadores de Audio Twin, lidos em {date}.',
    h1: 'Buscadores de Audio Twin comparados',
    lede: 'O seu Audio Twin só pode te achar num site que ele também use, e ninguém sabe qual será. Por isso, crie o seu cartão em mais de um. Aqui está o que {n} buscadores dizem de si mesmos nas próprias páginas, lido em {date}.',
    readHeading: 'O que os buscadores dizem de si mesmos',
    readNote: 'Cada célula traz o que as páginas do próprio site diziam em {date}. «Não informado» quer dizer que as páginas lidas não diziam nada a respeito. «Nenhum anúncio visto» e «nenhum extra pago visto» valem para essas páginas: nada disso apareceu nelas. Os números são os que cada site publica sobre si mesmo, e ninguém os conferiu.',
    madeHeading: 'Como esta tabela foi feita',
    made: 'Em {date}, a página inicial de cada site e todas as páginas de privacidade, termos, ajuda ou sobre para as quais ela aponta foram abertas e lidas num navegador. Um site que não aponta para nenhuma delas foi lido só na página inicial, e «Não informado» quer dizer apenas que as páginas lidas não diziam isso. Nada foi digitado nem enviado em nenhum site. Este site é a primeira linha e os outros vêm em ordem alfabética, então a ordem não diz nada. A tabela não classifica ninguém e não diz nada sobre o quanto um site é honesto ou o quanto são reais os números dele: só traz o que as páginas mostram. Os sites mudam rápido. Se uma célula estiver desatualizada, {correct} e ela será corrigida com uma data nova.',
    whyHeading: 'Por que criar o seu cartão em mais de um site',
    why: 'Um par só se forma quando as duas pessoas estão no mesmo site, e ninguém sabe qual o seu twin vai escolher. O Spotify também disse que os pares não são necessariamente mútuos, então o seu twin pode estar procurando outra pessoa. Criar o seu cartão em vários buscadores é o jeito honesto de aumentar as suas chances. Em {date} este site tinha {cards} cartões de {countries} países, e nenhum par tinha se confirmado aqui ainda. Por isso esta página diz para você procurar em outros lugares também.',
    elsewhereHeading: 'Se vocês se acharam em outro lugar',
    elsewhere: 'Duas pessoas que já se acharam em outro site ainda podem comparar os cartões aqui, em privado: o cartão viaja num link, é avaliado no seu navegador, e nada é enviado nem guardado.',
    correct: 'avise numa issue do GitHub',
    left: 'O revealmyaudiotwin.com não está na tabela: em {date} as próprias páginas dele diziam que salvar publicamente estava desativado, que revelar identidades e trocar mensagens ainda não estavam construídos e que o pagamento estava desativado.',
  },
  fr: {
    link: 'Sites d’Audio Twin comparés',
    title: 'Sites d’Audio Twin comparés\u00a0: vérifiés le {date}',
    desc: 'Langues, compte, lieu de lecture des captures, accord avant le contact, publicité, âge minimum et chiffres annoncés par {n} sites de recherche d’Audio Twin, lus le {date}.',
    h1: 'Sites de recherche d’Audio Twin comparés',
    lede: 'Ton Audio Twin ne peut te trouver que sur un site qu’il utilise aussi, et personne ne sait lequel ce sera. Ajoute donc ta carte sur plus d’un site. Voici ce que {n} sites disent d’eux-mêmes sur leurs propres pages, lu le {date}.',
    readHeading: 'Ce que les sites disent d’eux-mêmes',
    readNote: 'Chaque cellule reprend ce que disaient les pages du site le {date}. «\u00a0Non indiqué\u00a0» signifie que les pages lues n’en disaient rien. «\u00a0Pas de publicité vue\u00a0» et «\u00a0pas d’option payante vue\u00a0» valent pour ces pages\u00a0: rien de tel n’y apparaissait. Les chiffres sont ceux que chaque site affiche sur lui-même, et personne ne les a vérifiés.',
    madeHeading: 'Comment ce tableau a été fait',
    made: 'Le {date}, la page d’accueil de chaque site et toutes les pages de confidentialité, de conditions, d’aide ou de présentation vers lesquelles elle renvoie ont été ouvertes et lues dans un navigateur. Un site qui n’en lie aucune n’a été lu que sur sa page d’accueil, et «\u00a0Non indiqué\u00a0» signifie seulement que les pages lues ne le disaient pas. Rien n’a été saisi ni envoyé sur aucun site. Ce site est la première ligne et les autres suivent par ordre alphabétique\u00a0: l’ordre ne dit donc rien. Le tableau ne classe personne et ne dit rien de l’honnêteté d’un site ni de la réalité de ses chiffres\u00a0: il ne contient que ce que les pages affichent. Les sites changent vite. Si une cellule est périmée, {correct} et elle sera corrigée avec une nouvelle date.',
    whyHeading: 'Pourquoi ajouter ta carte sur plus d’un site',
    why: 'Une paire ne se forme que si les deux personnes sont sur le même site, et personne ne sait lequel ton twin choisira. Spotify a aussi dit que les correspondances ne sont pas forcément réciproques\u00a0: ton twin cherche peut-être quelqu’un d’autre. Ajouter ta carte sur plusieurs sites est la manière honnête d’augmenter tes chances. Le {date}, ce site comptait {cards} cartes venant de {countries} pays, et aucune paire ne s’y était encore confirmée. C’est pourquoi cette page te dit d’aller aussi voir ailleurs.',
    elsewhereHeading: 'Si vous vous êtes trouvés ailleurs',
    elsewhere: 'Deux personnes qui se sont déjà trouvées sur un autre site peuvent quand même comparer leurs cartes ici, en privé\u00a0: la carte voyage dans un lien, est évaluée dans ton navigateur, et rien n’est envoyé ni enregistré.',
    correct: 'dis-le-nous dans une issue sur GitHub',
    left: 'revealmyaudiotwin.com ne figure pas dans le tableau\u00a0: le {date}, ses propres pages disaient que l’enregistrement public était désactivé, que la révélation d’identité et la messagerie n’étaient pas encore construites et que le paiement était désactivé.',
  },
  it: {
    link: 'Siti per trovare l’Audio Twin a confronto',
    title: 'Siti per l’Audio Twin a confronto: stato al {date}',
    desc: 'Lingue, account, dove si leggono gli screenshot, consenso prima del contatto, pubblicità, età minima e numeri dichiarati da {n} siti per trovare l’Audio Twin, letti il {date}.',
    h1: 'Siti per trovare l’Audio Twin a confronto',
    lede: 'Il tuo Audio Twin può trovarti solo su un sito che usa anche lui, e nessuno sa quale sarà. Quindi aggiungi la tua scheda su più di un sito. Ecco cosa dicono di sé {n} siti sulle loro stesse pagine, letto il {date}.',
    readHeading: 'Cosa dicono di sé i siti',
    readNote: 'Ogni cella riporta ciò che dicevano le pagine del sito il {date}. «Non dichiarato» significa che le pagine lette non dicevano nulla in merito. «Nessuna pubblicità vista» e «nessun extra a pagamento visto» valgono per quelle pagine: lì non compariva niente. I numeri sono quelli che ogni sito stampa su sé stesso, e nessuno li ha verificati.',
    madeHeading: 'Come è stata fatta questa tabella',
    made: 'Il {date} la pagina iniziale di ogni sito e tutte le pagine su privacy, condizioni, aiuto o presentazione a cui rimanda sono state aperte e lette in un browser. Un sito che non ne collega nessuna è stato letto solo nella pagina iniziale, e «Non dichiarato» significa soltanto che le pagine lette non lo dicevano. Su nessun sito è stato digitato o inviato nulla. Questo sito è la prima riga e gli altri seguono in ordine alfabetico, quindi l’ordine non dice nulla. La tabella non classifica nessuno e non dice nulla su quanto sia onesto un sito o quanto siano reali i suoi numeri: contiene solo ciò che le pagine mostrano. I siti cambiano in fretta. Se una cella è superata, {correct} e sarà corretta con una nuova data.',
    whyHeading: 'Perché aggiungere la tua scheda su più di un sito',
    why: 'Una coppia si forma solo se entrambe le persone sono sullo stesso sito, e nessuno sa quale sceglierà il tuo twin. Spotify ha anche detto che le corrispondenze non sono necessariamente reciproche, quindi il tuo twin potrebbe cercare qualcun altro. Aggiungere la tua scheda su più siti è il modo onesto per aumentare le tue possibilità. Il {date} questo sito aveva {cards} schede da {countries} paesi, e nessuna coppia si era ancora confermata qui. Per questo la pagina ti dice di cercare anche altrove.',
    elsewhereHeading: 'Se vi siete trovati altrove',
    elsewhere: 'Due persone che si sono già trovate su un altro sito possono comunque confrontare qui le loro schede, in privato: la scheda viaggia in un link, viene valutata nel tuo browser e non viene inviato né salvato nulla.',
    correct: 'faccelo sapere in una issue su GitHub',
    left: 'revealmyaudiotwin.com non è nella tabella: il {date} le sue stesse pagine dicevano che il salvataggio pubblico era disattivato, che rivelazione dell’identità e messaggi non erano ancora realizzati e che il pagamento era disattivato.',
  },
  nl: {
    link: 'Audio Twin-zoeksites vergeleken',
    title: 'Audio Twin-zoeksites vergeleken: gecontroleerd op {date}',
    desc: 'Talen, accounts, waar screenshots worden gelezen, toestemming vóór contact, advertenties, minimumleeftijd en genoemde aantallen van {n} Audio Twin-zoeksites, gelezen op {date}.',
    h1: 'Audio Twin-zoeksites vergeleken',
    lede: 'Je Audio Twin kan je alleen vinden op een site die hij ook gebruikt, en niemand weet welke dat wordt. Zet je kaart dus op meer dan één site. Dit zeggen {n} zoeksites over zichzelf op hun eigen pagina’s, gelezen op {date}.',
    readHeading: 'Wat de zoeksites over zichzelf zeggen',
    readNote: 'Elke cel geeft weer wat de eigen pagina’s van de site op {date} zeiden. “Niet vermeld” betekent dat de gelezen pagina’s er niets over zeiden. “Geen advertenties gezien” en “geen betaalde extra’s gezien” gelden voor die pagina’s: er stond niets van dien aard. De aantallen zijn die welke elke site over zichzelf toont, en niemand heeft ze gecontroleerd.',
    madeHeading: 'Hoe deze tabel is gemaakt',
    made: 'Op {date} zijn de startpagina van elke site en alle privacy-, voorwaarden-, hulp- of over-ons-pagina’s waarnaar ze verwijst, in een browser geopend en gelezen. Een site die naar geen van die pagina’s verwijst, is alleen op de startpagina gelezen, en “Niet vermeld” betekent alleen dat de gelezen pagina’s het niet zeiden. Op geen enkele site is iets getypt of verstuurd. Deze site is de eerste rij en de andere volgen alfabetisch, dus de volgorde zegt niets. De tabel rangschikt niemand en zegt niets over hoe eerlijk een site is of hoe echt haar aantallen zijn: ze bevat alleen wat de pagina’s zelf tonen. Sites veranderen snel. Is een cel verouderd, {correct}, dan wordt ze met een nieuwe datum verbeterd.',
    whyHeading: 'Waarom je kaart op meer dan één site thuishoort',
    why: 'Een paar ontstaat alleen als beide mensen op dezelfde site zijn, en niemand weet voor welke site je twin kiest. Spotify heeft ook gezegd dat matches niet per se wederkerig zijn, dus je twin zoekt misschien iemand anders. Je kaart op meer zoeksites zetten is de eerlijke manier om je kansen te vergroten. Op {date} had deze site {cards} kaarten uit {countries} landen, en nog geen enkel paar had elkaar hier bevestigd. Daarom zegt deze pagina dat je ook elders moet zoeken.',
    elsewhereHeading: 'Als jullie elkaar elders hebben gevonden',
    elsewhere: 'Twee mensen die elkaar al op een andere site hebben gevonden, kunnen hun kaarten hier toch privé vergelijken: de kaart reist in een link, wordt in je browser beoordeeld en er wordt niets verstuurd of opgeslagen.',
    correct: 'laat het ons weten in een issue op GitHub',
    left: 'revealmyaudiotwin.com staat niet in de tabel: op {date} zeiden de eigen pagina’s dat openbaar opslaan was uitgeschakeld, dat onthullen en berichten nog niet gebouwd waren en dat afrekenen was uitgeschakeld.',
  },
  pl: {
    link: 'Porównanie stron do szukania Audio Twina',
    title: 'Strony do szukania Audio Twina: porównanie z {date}',
    desc: 'Języki, konta, miejsce odczytu zrzutów, zgoda przed kontaktem, reklamy, minimalny wiek i podane liczby kart na {n} stronach do szukania Audio Twina, sprawdzonych {date}.',
    h1: 'Strony do szukania Audio Twina: porównanie',
    lede: 'Twój Audio Twin może cię znaleźć tylko na stronie, z której też korzysta, a nikt nie wie, która to będzie. Dodaj więc swoją kartę na więcej niż jednej. Oto, co {n} stron mówi o sobie na własnych podstronach, sprawdzone {date}.',
    readHeading: 'Co strony mówią o sobie',
    readNote: 'Każda komórka podaje to, co własne podstrony serwisu mówiły {date}. „Nie podano” znaczy, że przeczytane podstrony nic o tym nie mówiły. „Nie widać reklam” i „nie widać płatnych dodatków” dotyczą tych podstron: nic takiego się na nich nie pojawiało. Liczby to te, które każda strona podaje o sobie, i nikt ich nie sprawdzał.',
    madeHeading: 'Jak powstała ta tabela',
    made: '{date} w przeglądarce otwarto i przeczytano stronę główną każdego serwisu oraz wszystkie podstrony o prywatności, regulaminie, pomocy lub o serwisie, do których ona prowadzi. Serwis, który do żadnej z nich nie prowadzi, przeczytano tylko na stronie głównej, a „Nie podano” znaczy jedynie, że przeczytane strony tego nie mówiły. Na żadnej stronie nic nie wpisano ani nie wysłano. Ta strona jest w pierwszym wierszu, a pozostałe idą alfabetycznie, więc kolejność nic nie mówi. Tabela nikogo nie ocenia i nic nie mówi o tym, jak uczciwa jest dana strona ani jak prawdziwe są jej liczby: zawiera tylko to, co strony same podają. Strony szybko się zmieniają. Jeśli komórka jest nieaktualna, {correct}, a poprawimy ją z nową datą.',
    whyHeading: 'Dlaczego dodać kartę na więcej niż jednej stronie',
    why: 'Para powstaje tylko wtedy, gdy obie osoby są na tej samej stronie, a nikt nie wie, którą wybierze twój twin. Spotify powiedział też, że dopasowania nie muszą być wzajemne, więc twój twin może szukać kogoś innego. Dodanie karty na kilku stronach to uczciwy sposób na zwiększenie szans. {date} ta strona miała {cards} kart z {countries} krajów i żadna para nie potwierdziła się tu jeszcze nawzajem. Dlatego ta strona mówi ci, żebyś szukał też gdzie indziej.',
    elsewhereHeading: 'Jeśli znaleźliście się gdzie indziej',
    elsewhere: 'Dwie osoby, które już znalazły się na innej stronie, mogą mimo to porównać tu swoje karty prywatnie: karta podróżuje w linku, jest oceniana w twojej przeglądarce i nic nie jest wysyłane ani zapisywane.',
    correct: 'daj nam znać w zgłoszeniu (issue) na GitHubie',
    left: 'revealmyaudiotwin.com nie ma w tabeli: {date} jego własne strony mówiły, że publiczny zapis jest wyłączony, że ujawnianie tożsamości i wiadomości nie są jeszcze zbudowane, a płatność jest wyłączona.',
  },
  tr: {
    link: 'Audio Twin arama siteleri karşılaştırması',
    title: 'Audio Twin arama siteleri karşılaştırması: {date}',
    desc: 'Dil, hesap, ekran görüntülerinin okunduğu yer, iletişimden önce onay, reklam, asgari yaş ve {n} Audio Twin arama sitesinin belirttiği kart sayıları, {date} tarihinde okundu.',
    h1: 'Audio Twin arama siteleri karşılaştırması',
    lede: 'Audio Twin’in seni ancak onun da kullandığı bir sitede bulabilir ve hangisi olacağını kimse bilmiyor. Bu yüzden kartını birden fazla sitede ekle. {n} sitenin kendi sayfalarında kendileri hakkında söyledikleri burada, {date} tarihinde okundu.',
    readHeading: 'Siteler kendileri hakkında ne diyor',
    readNote: 'Her hücre, sitenin kendi sayfalarının {date} tarihinde söylediğini yazar. “Belirtilmemiş”, okunan sayfaların bu konuda bir şey söylemediği anlamına gelir. “Reklam görülmedi” ve “ücretli ekstra görülmedi”, o sayfalarda böyle bir şey görünmediği demektir. Sayılar her sitenin kendisi hakkında yazdığı sayılardır ve kimse onları doğrulamadı.',
    madeHeading: 'Bu tablo nasıl hazırlandı',
    made: '{date} tarihinde her sitenin ana sayfası ve bağlantı verdiği tüm gizlilik, koşullar, yardım veya hakkında sayfaları bir tarayıcıda açılıp okundu. Bunların hiçbirine bağlantı vermeyen site yalnızca ana sayfasından okundu ve “Belirtilmemiş”, okunan sayfaların bunu söylemediği anlamına gelir. Hiçbir sitede bir şey yazılmadı ya da gönderilmedi. Bu site ilk satırda, diğerleri alfabetik sırada; yani sıra hiçbir şey söylemez. Tablo kimseyi sıralamaz ve bir sitenin ne kadar dürüst olduğu ya da sayılarının ne kadar gerçek olduğu hakkında bir şey söylemez: yalnızca sayfaların kendi yazdıklarını içerir. Siteler hızla değişir. Bir hücre eskidiyse, {correct}; yeni bir tarihle düzeltilir.',
    whyHeading: 'Kartını neden birden fazla sitede eklemelisin',
    why: 'Bir çift ancak iki kişi de aynı sitedeyse oluşur ve ikizinin hangisini seçeceğini kimse bilmiyor. Spotify ayrıca eşleşmelerin karşılıklı olmak zorunda olmadığını söyledi; yani ikizin başka birini arıyor olabilir. Kartını birkaç sitede eklemek şansını artırmanın dürüst yoludur. {date} tarihinde bu sitede {countries} ülkeden {cards} kart vardı ve burada henüz hiçbir çift birbirini onaylamamıştı. Bu sayfa bu yüzden sana başka yerlerde de aramanı söylüyor.',
    elsewhereHeading: 'Birbirinizi başka bir yerde bulduysanız',
    elsewhere: 'Birbirini başka bir sitede zaten bulmuş iki kişi, kartlarını burada yine de özel olarak karşılaştırabilir: kart bir bağlantıda taşınır, tarayıcında puanlanır ve hiçbir şey gönderilmez veya saklanmaz.',
    correct: 'GitHub’da bir issue açarak bize haber ver',
    left: 'revealmyaudiotwin.com tabloda yok: {date} tarihinde kendi sayfaları herkese açık kaydetmenin kapalı olduğunu, kimlik göstermenin ve mesajlaşmanın henüz yapılmadığını ve ödemenin kapalı olduğunu söylüyordu.',
  },
};

const fillAll = (text: string, locale: Locale): string => text.replaceAll('{date}', dateIn(locale)).replaceAll('{n}', String(n)).replaceAll('{cards}', numberIn(locale, OURS.cards)).replaceAll('{countries}', String(OURS.countries));

function build(locale: Locale): SearchGuide {
  const p = PROSE[locale], f = (text: string): string => fillAll(text, locale), compare = MATCH[locale];
  const correct = link(issues, f(p.correct));
  return {
    link: p.link, title: f(p.title), desc: f(p.desc), h1: p.h1, lede: f(p.lede),
    sections: [
      [p.readHeading, `${finderTable(locale)}<p class="quiet">${f(p.readNote)}</p>`],
      [p.madeHeading, `<p>${f(p.made).replace('{correct}', correct)}</p><p>${f(p.left)}</p>`],
      [p.whyHeading, `<p>${f(p.why)}</p>`],
      [p.elsewhereHeading, `<p>${f(p.elsewhere)}</p><p><a class="textlink" href="{home}#/compare">${esc(compare.compareLink)}</a></p>`],
    ],
  };
}

export const FINDERS_GUIDE: Record<Locale, SearchGuide> = Object.fromEntries((Object.keys(WORDS) as Locale[]).map((l) => [l, build(l)])) as Record<Locale, SearchGuide>;
