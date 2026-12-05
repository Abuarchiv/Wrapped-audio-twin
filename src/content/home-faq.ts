// The home page's plain answer to what people search for: how the finder works, and the questions they ask before
// they trust it. Shown the same with and without JavaScript, so search engines and visitors read the same page.
// Every claim matches the interface texts and the privacy page; links name a guide by its slug.
import type { GuideSlug, Locale, SearchGuideSlug } from '../domain/locales.ts';

export interface HomeFaq {
  how: string;
  steps: [string, string, string];
  faqTitle: string;
  faq: { q: string; a: string; more?: [GuideSlug | SearchGuideSlug, string] }[];
}

/** French puts a no-break space before ? : ; ! so a line never starts with the mark. */
const fr = (text: string): string => text.replace(/ ([?:;!])/g, ' $1');

const FR: HomeFaq = {
  how: 'Comment trouver ton Audio Twin ici',
  steps: [
    'Choisis les captures Audio Twin de ton Wrapped 2026, ou saisis les indices : ville, âge, signe, heure d’écoute, année d’arrivée sur Spotify. Ton navigateur lit les images lui-même.',
    'Vérifie ta carte et enregistre-la. Pas de compte ni de connexion à Spotify : tu reçois un lien privé.',
    'On cherche la carte qui reflète la tienne, dans les deux sens. Si elle correspond sans équivoque, vous la voyez tous les deux, et le chat s’ouvre quand vous dites oui ou salut tous les deux.',
  ],
  faqTitle: 'Questions fréquentes',
  faq: [
    { q: 'Est-ce que je peux trouver la vraie personne derrière mon Audio Twin ?', a: 'Spotify ne montre jamais de nom. Si ton twin enregistre aussi sa carte ici, on compare les deux cartes. On ne montre une correspondance que si elle est sans équivoque, sinon personne.', more: ['audio-twin-match', 'Comment marche la correspondance'] },
    { q: 'Mes captures sont-elles envoyées ?', a: 'Non. Ton navigateur lit les captures sur ton appareil, elles ne le quittent jamais. On enregistre seulement les indices de la carte que tu as vérifiés.' },
    { q: 'Et si mon twin n’est pas encore là ?', a: 'Ta carte attend. Si tu laisses une adresse e-mail, on t’écrit quand une carte correspond. Tu peux supprimer ta carte à tout moment, et elle expire après 180 jours sans visite.', more: ['audio-twin-card-checklist', 'Quelles captures il te faut'] },
    { q: 'Est-ce gratuit, et est-ce que ça vient de Spotify ?', a: 'C’est gratuit, sans cookies publicitaires ni suivi des visiteurs, et le code est open source. C’est un site indépendant, sans lien avec Spotify.', more: ['what-is-audio-twin', 'Qu’est-ce que l’Audio Twin ?'] },
    { q: 'Mon Audio Twin n’apparaît pas dans Wrapped. Que faire ?', a: 'Il faut avoir 18 ans et Spotify ne trouve pas un twin pour tout le monde. Le guide explique les raisons connues.', more: ['audio-twin-not-showing', 'Audio Twin absent ?'] },
  ],
};

export const HOME_FAQ: Record<Locale, HomeFaq> = {
  en: {
    how: 'How to find your Audio Twin here',
    steps: [
      'Choose your Audio Twin screenshots from Wrapped 2026, or type the clues: city, age, star sign, listening time, the year they joined Spotify. Your browser reads the pictures itself.',
      'Check your card and save it. No account and no Spotify login: you get a private link.',
      'We look for the card that mirrors yours, in both directions. When it fits without doubt, you both see it, and a chat opens when you both say yes or hi.',
    ],
    faqTitle: 'Questions people ask',
    faq: [
      { q: 'Can I find the real person behind my Audio Twin?', a: 'Spotify never shows a name. If your twin saves their card here too, we compare both cards. We only show a match when it is unambiguous; otherwise we show nobody.', more: ['audio-twin-match', 'How the match works'] },
      { q: 'Are my screenshots uploaded?', a: 'No. Your browser reads the screenshots on your device, and they never leave it. We only save the card clues you checked.' },
      { q: 'What if my twin isn’t here yet?', a: 'Your card waits. Leave an email address and we write when a card fits. You can delete your card any time, and it ends after 180 days without a visit.', more: ['audio-twin-card-checklist', 'Which screenshots you need'] },
      { q: 'Is it free, and is it from Spotify?', a: 'It is free, with no advertising cookies or visitor tracking, and the code is open source. It is an independent site, not affiliated with Spotify.', more: ['what-is-audio-twin', 'What is Audio Twin?'] },
      { q: 'My Audio Twin isn’t showing in Wrapped. What now?', a: 'You need to be 18 or older, and Spotify does not find a twin for everyone. The guide lists the known reasons.', more: ['audio-twin-not-showing', 'Audio Twin not showing?'] },
    ],
  },
  de: {
    how: 'So findest du hier deinen Audio Twin',
    steps: [
      'Wähl die Audio-Twin-Screenshots aus deinem Wrapped 2026 oder tipp die Hinweise ein: Stadt, Alter, Sternzeichen, Hörzeit, Beitrittsjahr bei Spotify. Dein Browser liest die Bilder selbst.',
      'Prüf deine Karte und speicher sie. Kein Konto, kein Spotify-Login: Du bekommst einen privaten Link.',
      'Wir suchen die Karte, die deine spiegelt, in beide Richtungen. Passt sie eindeutig, seht ihr sie beide, und ein Chat öffnet sich, wenn ihr beide Ja oder Hallo sagt.',
    ],
    faqTitle: 'Häufige Fragen',
    faq: [
      { q: 'Kann ich den echten Menschen hinter meinem Audio Twin finden?', a: 'Spotify zeigt nie einen Namen. Trägt dein Twin seine Karte auch hier ein, vergleichen wir beide Karten. Einen Treffer zeigen wir nur, wenn er eindeutig ist, sonst niemanden.', more: ['audio-twin-match', 'So funktioniert der Abgleich'] },
      { q: 'Werden meine Screenshots hochgeladen?', a: 'Nein. Dein Browser liest die Screenshots auf deinem Gerät, sie verlassen es nie. Gespeichert werden nur die Kartenhinweise, die du geprüft hast.' },
      { q: 'Was, wenn mein Twin noch nicht da ist?', a: 'Deine Karte wartet. Mit einer E-Mail-Adresse schreiben wir dir, sobald eine Karte passt. Du kannst deine Karte jederzeit löschen, und nach 180 Tagen ohne Besuch läuft sie ab.', more: ['audio-twin-card-checklist', 'Welche Screenshots du brauchst'] },
      { q: 'Ist das kostenlos, und kommt es von Spotify?', a: 'Es ist kostenlos, ohne Werbe-Cookies und ohne Besuchertracking, und der Code ist Open Source. Es ist eine unabhängige Seite ohne Verbindung zu Spotify.', more: ['what-is-audio-twin', 'Was ist Audio Twin?'] },
      { q: 'Mein Audio Twin wird in Wrapped nicht angezeigt. Was nun?', a: 'Du musst mindestens 18 sein, und Spotify findet nicht für alle einen Twin. Der Ratgeber nennt die bekannten Gründe.', more: ['audio-twin-not-showing', 'Twin fehlt?'] },
    ],
  },
  es: {
    how: 'Cómo encontrar aquí a tu Audio Twin',
    steps: [
      'Elige las capturas de Audio Twin de tu Wrapped 2026 o escribe las pistas: ciudad, edad, signo, hora de escucha, año en que se unió a Spotify. Tu navegador lee las imágenes por sí mismo.',
      'Revisa tu tarjeta y guárdala. Sin cuenta y sin iniciar sesión en Spotify: recibes un enlace privado.',
      'Buscamos la tarjeta que refleja la tuya, en ambas direcciones. Si encaja sin duda, la veis los dos, y el chat se abre cuando los dos decís sí o hola.',
    ],
    faqTitle: 'Preguntas frecuentes',
    faq: [
      { q: '¿Puedo encontrar a la persona real detrás de mi Audio Twin?', a: 'Spotify nunca muestra un nombre. Si tu twin guarda también su tarjeta aquí, comparamos las dos tarjetas. Solo mostramos una coincidencia si es inequívoca; si no, no mostramos a nadie.', more: ['audio-twin-match', 'Cómo funciona la coincidencia'] },
      { q: '¿Se suben mis capturas?', a: 'No. Tu navegador lee las capturas en tu dispositivo y nunca salen de él. Solo guardamos las pistas de la tarjeta que has revisado.' },
      { q: '¿Y si mi twin todavía no está?', a: 'Tu tarjeta espera. Si dejas un correo, te escribimos cuando una tarjeta encaje. Puedes borrar tu tarjeta cuando quieras, y caduca tras 180 días sin una visita.', more: ['audio-twin-card-checklist', 'Qué capturas necesitas'] },
      { q: '¿Es gratis y es de Spotify?', a: 'Es gratis, sin cookies publicitarias ni seguimiento de visitantes, y el código es abierto. Es un sitio independiente, sin relación con Spotify.', more: ['what-is-audio-twin', '¿Qué es Audio Twin?'] },
      { q: 'Mi Audio Twin no aparece en Wrapped. ¿Qué hago?', a: 'Necesitas tener 18 años o más, y Spotify no encuentra un twin para todo el mundo. La guía explica los motivos conocidos.', more: ['audio-twin-not-showing', '¿No aparece tu Audio Twin?'] },
    ],
  },
  pt: {
    how: 'Como encontrar seu Audio Twin aqui',
    steps: [
      'Escolha as capturas do Audio Twin do seu Wrapped 2026 ou digite as pistas: cidade, idade, signo, horário de escuta, ano em que entrou no Spotify. Seu navegador lê as imagens sozinho.',
      'Confira seu cartão e salve. Sem conta e sem entrar no Spotify: você recebe um link privado.',
      'Procuramos o cartão que espelha o seu, nas duas direções. Quando ele bate sem dúvida, vocês dois veem, e o chat abre quando vocês dois dizem sim ou oi.',
    ],
    faqTitle: 'Perguntas frequentes',
    faq: [
      { q: 'Posso encontrar a pessoa real por trás do meu Audio Twin?', a: 'O Spotify nunca mostra um nome. Se seu twin também salvar o cartão aqui, comparamos os dois cartões. Só mostramos um match quando ele é inequívoco; senão, não mostramos ninguém.', more: ['audio-twin-match', 'Como o match funciona'] },
      { q: 'Minhas capturas são enviadas?', a: 'Não. Seu navegador lê as capturas no seu aparelho, e elas nunca saem dele. Só salvamos as pistas do cartão que você conferiu.' },
      { q: 'E se meu twin ainda não estiver aqui?', a: 'Seu cartão espera. Se você deixar um e-mail, escrevemos quando um cartão bater. Você pode apagar seu cartão quando quiser, e ele expira depois de 180 dias sem uma visita.', more: ['audio-twin-card-checklist', 'Quais capturas você precisa'] },
      { q: 'É grátis, e é do Spotify?', a: 'É grátis, sem cookies de publicidade nem rastreamento de visitantes, e o código é aberto. É um site independente, sem ligação com o Spotify.', more: ['what-is-audio-twin', 'O que é Audio Twin?'] },
      { q: 'Meu Audio Twin não aparece no Wrapped. E agora?', a: 'Você precisa ter 18 anos ou mais, e o Spotify não encontra um twin para todo mundo. O guia lista os motivos conhecidos.', more: ['audio-twin-not-showing', 'Audio Twin não aparece?'] },
    ],
  },
  fr: { ...FR, how: fr(FR.how), steps: FR.steps.map(fr) as HomeFaq['steps'], faqTitle: fr(FR.faqTitle), faq: FR.faq.map((item) => ({ ...item, q: fr(item.q), a: fr(item.a), more: item.more && [item.more[0], fr(item.more[1])] })) },
  it: {
    how: 'Come trovare qui il tuo Audio Twin',
    steps: [
      'Scegli gli screenshot Audio Twin del tuo Wrapped 2026 o scrivi gli indizi: città, età, segno, orario di ascolto, anno di iscrizione a Spotify. Il tuo browser legge le immagini da solo.',
      'Controlla la tua scheda e salvala. Niente account e niente accesso a Spotify: ricevi un link privato.',
      'Cerchiamo la scheda che rispecchia la tua, in entrambe le direzioni. Se combacia senza dubbi, la vedete entrambi, e la chat si apre quando dite entrambi sì o ciao.',
    ],
    faqTitle: 'Domande frequenti',
    faq: [
      { q: 'Posso trovare la persona reale dietro il mio Audio Twin?', a: 'Spotify non mostra mai un nome. Se anche il tuo twin salva qui la sua scheda, confrontiamo le due schede. Mostriamo una corrispondenza solo se è inequivocabile, altrimenti nessuno.', more: ['audio-twin-match', 'Come funziona la corrispondenza'] },
      { q: 'I miei screenshot vengono caricati?', a: 'No. Il tuo browser legge gli screenshot sul tuo dispositivo e non lo lasciano mai. Salviamo solo gli indizi della scheda che hai controllato.' },
      { q: 'E se il mio twin non è ancora qui?', a: 'La tua scheda aspetta. Se lasci un indirizzo email, ti scriviamo quando una scheda combacia. Puoi cancellare la scheda quando vuoi, e scade dopo 180 giorni senza una visita.', more: ['audio-twin-card-checklist', 'Quali screenshot ti servono'] },
      { q: 'È gratis, ed è di Spotify?', a: 'È gratis, senza cookie pubblicitari né tracciamento dei visitatori, e il codice è open source. È un sito indipendente, non affiliato a Spotify.', more: ['what-is-audio-twin', 'Cos’è Audio Twin?'] },
      { q: 'Il mio Audio Twin non compare in Wrapped. E ora?', a: 'Devi avere almeno 18 anni, e Spotify non trova un twin per tutti. La guida elenca i motivi noti.', more: ['audio-twin-not-showing', 'Audio Twin non compare?'] },
    ],
  },
  nl: {
    how: 'Zo vind je hier je Audio Twin',
    steps: [
      'Kies de Audio Twin-screenshots uit je Wrapped 2026 of typ de aanwijzingen over: stad, leeftijd, sterrenbeeld, luistertijd, het jaar waarin die persoon bij Spotify kwam. Je browser leest de afbeeldingen zelf.',
      'Controleer je kaart en sla hem op. Geen account en niet inloggen bij Spotify: je krijgt een privélink.',
      'We zoeken de kaart die de jouwe spiegelt, in beide richtingen. Past die zonder twijfel, dan zien jullie hem allebei, en de chat gaat open als jullie allebei ja of hallo zeggen.',
    ],
    faqTitle: 'Veelgestelde vragen',
    faq: [
      { q: 'Kan ik de echte persoon achter mijn Audio Twin vinden?', a: 'Spotify toont nooit een naam. Slaat je twin hier ook een kaart op, dan vergelijken we beide kaarten. We tonen alleen een match als die eenduidig is, anders niemand.', more: ['audio-twin-match', 'Zo werkt de match'] },
      { q: 'Worden mijn screenshots geüpload?', a: 'Nee. Je browser leest de screenshots op je apparaat en ze verlaten het nooit. We slaan alleen de kaartaanwijzingen op die je hebt gecontroleerd.' },
      { q: 'En als mijn twin er nog niet is?', a: 'Je kaart wacht. Laat je een e-mailadres achter, dan schrijven we zodra een kaart past. Je kunt je kaart altijd verwijderen, en na 180 dagen zonder bezoek verloopt hij.', more: ['audio-twin-card-checklist', 'Welke screenshots je nodig hebt'] },
      { q: 'Is het gratis, en is het van Spotify?', a: 'Het is gratis, zonder advertentiecookies of bezoekerstracking, en de code is open source. Het is een onafhankelijke site zonder band met Spotify.', more: ['what-is-audio-twin', 'Wat is Audio Twin?'] },
      { q: 'Mijn Audio Twin verschijnt niet in Wrapped. Wat nu?', a: 'Je moet 18 of ouder zijn, en Spotify vindt niet voor iedereen een twin. De gids noemt de bekende redenen.', more: ['audio-twin-not-showing', 'Audio Twin niet te zien?'] },
    ],
  },
  pl: {
    how: 'Jak znaleźć tu swojego Audio Twin',
    steps: [
      'Wybierz zrzuty ekranu Audio Twin z twojego Wrapped 2026 albo wpisz wskazówki: miasto, wiek, znak zodiaku, porę słuchania, rok dołączenia do Spotify. Przeglądarka sama odczytuje obrazy.',
      'Sprawdź swoją kartę i zapisz ją. Bez konta i bez logowania do Spotify: dostajesz prywatny link.',
      'Szukamy karty, która odbija twoją, w obu kierunkach. Gdy pasuje bez wątpliwości, oboje ją widzicie, a czat otwiera się, gdy oboje powiecie „tak” albo „cześć”.',
    ],
    faqTitle: 'Częste pytania',
    faq: [
      { q: 'Czy mogę znaleźć prawdziwą osobę za moim Audio Twin?', a: 'Spotify nigdy nie pokazuje imienia. Jeśli twój twin też zapisze tu kartę, porównamy obie karty. Dopasowanie pokazujemy tylko wtedy, gdy jest jednoznaczne, inaczej nikogo.', more: ['audio-twin-match', 'Jak działa dopasowanie'] },
      { q: 'Czy moje zrzuty ekranu są wysyłane?', a: 'Nie. Przeglądarka odczytuje zrzuty na twoim urządzeniu i nigdy go nie opuszczają. Zapisujemy tylko sprawdzone przez ciebie wskazówki z karty.' },
      { q: 'A jeśli mojego twina jeszcze tu nie ma?', a: 'Twoja karta czeka. Jeśli zostawisz adres e-mail, napiszemy, gdy jakaś karta będzie pasować. Kartę możesz usunąć w każdej chwili, a po 180 dniach bez wizyty wygasa.', more: ['audio-twin-card-checklist', 'Jakich zrzutów potrzebujesz'] },
      { q: 'Czy to jest darmowe i czy to od Spotify?', a: 'Jest darmowe, bez reklamowych plików cookie i śledzenia odwiedzających, a kod jest open source. To niezależna strona, niezwiązana ze Spotify.', more: ['what-is-audio-twin', 'Czym jest Audio Twin?'] },
      { q: 'Mój Audio Twin nie pojawia się w Wrapped. Co teraz?', a: 'Musisz mieć co najmniej 18 lat, a Spotify nie znajduje twina dla każdego. Poradnik wymienia znane powody.', more: ['audio-twin-not-showing', 'Nie widzisz Audio Twin?'] },
    ],
  },
  tr: {
    how: 'Audio Twin’ini burada nasıl bulursun',
    steps: [
      'Wrapped 2026’daki Audio Twin ekran görüntülerini seç ya da ipuçlarını yaz: şehir, yaş, burç, dinleme saati, Spotify’a katılma yılı. Tarayıcın görselleri kendisi okur.',
      'Kartını kontrol et ve kaydet. Hesap yok, Spotify girişi yok: özel bir bağlantı alırsın.',
      'Seninkini yansıtan kartı iki yönde de ararız. Şüphesiz uyuyorsa ikiniz de görürsünüz; sohbet, ikiniz de evet ya da merhaba derseniz açılır.',
    ],
    faqTitle: 'Sık sorulan sorular',
    faq: [
      { q: 'Audio Twin’imin arkasındaki gerçek kişiyi bulabilir miyim?', a: 'Spotify asla bir isim göstermez. Twin’in de kartını buraya kaydederse iki kartı karşılaştırırız. Bir eşleşmeyi yalnızca netse gösteririz, değilse kimseyi göstermeyiz.', more: ['audio-twin-match', 'Eşleşme nasıl çalışır'] },
      { q: 'Ekran görüntülerim yükleniyor mu?', a: 'Hayır. Tarayıcın ekran görüntülerini cihazında okur ve cihazından hiç çıkmazlar. Yalnızca kontrol ettiğin kart ipuçlarını kaydederiz.' },
      { q: 'Twin’im henüz burada değilse?', a: 'Kartın bekler. Bir e-posta adresi bırakırsan, bir kart uyduğunda sana yazarız. Kartını istediğin an silebilirsin; 180 gün ziyaret olmadan kalırsa süresi dolar.', more: ['audio-twin-card-checklist', 'Hangi ekran görüntüleri gerekir'] },
      { q: 'Ücretsiz mi, Spotify’ın mı?', a: 'Ücretsizdir; reklam çerezi ve ziyaretçi takibi yoktur, kodu açık kaynaktır. Spotify ile bağlantısı olmayan bağımsız bir sitedir.', more: ['what-is-audio-twin', 'Audio Twin nedir?'] },
      { q: 'Audio Twin’im Wrapped’da görünmüyor. Ne yapmalıyım?', a: 'En az 18 yaşında olman gerekir ve Spotify herkese bir twin bulamaz. Rehber bilinen nedenleri sıralar.', more: ['audio-twin-not-showing', 'Audio Twin görünmüyor mu?'] },
    ],
  },
};
