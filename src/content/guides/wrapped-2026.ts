// How to open Spotify Wrapped 2026 and where the Audio Twin appears in it. Links carry "{home}", which becomes the language root.
import type { Locale } from '../../domain/locales.ts';
import { NEWSROOM } from './not-showing.ts';
import type { SearchGuide } from './types.ts';

const ANNOUNCEMENT = 'https://newsroom.spotify.com/2026-12-02/2026-wrapped-user-experience/';
const link = (url: string, label: string): string => `<a class="textlink" href="${url}">${label}</a>`;

export const WRAPPED_2026: Record<Locale, SearchGuide> = {
  en: {
    link: 'Spotify Wrapped 2026 guide',
    title: 'Spotify Wrapped 2026: How to See Yours and Find Audio Twin',
    desc: 'Open your Spotify Wrapped 2026, find your Top Songs playlist, and see where Audio Twin appears. Check what to do if either story is missing.',
    h1: 'Spotify Wrapped 2026: How to open it and find your Audio Twin',
    lede: 'Spotify released Wrapped 2026 on December 2. Open the Spotify mobile app, select Wrapped on Home and tap Your Stories. If Spotify included Audio Twin in your recap, you can find it by tapping through those stories.',
    sections: [
      ['How do I find my Spotify Wrapped 2026?', `<ol><li>Update Spotify on your iPhone or Android phone.</li><li>On Home, tap the Wrapped filter. Swipe across the filters if it is out of view.</li><li>Open Your Stories. You can also start from the ${link('https://www.spotify.com/wrapped/', 'official Spotify Wrapped hub')}.</li></ol><p>Spotify explains the steps in its ${link('https://support.spotify.com/us/article/spotify-wrapped/', 'Wrapped help page')}.</p>`],
      ['Is “Spotify Wrap 2026” the same as Wrapped?', `<p>Spotify calls its annual personal listening recap <strong>Spotify Wrapped</strong>. If you mean your listening stats when you search for “Spotify Wrap” or “Spotify Rap 2026,” open Wrapped. If you want rap releases or charts for 2026, those are separate from your personal recap.</p>`],
      ['Where do I see my 2026 Top Songs and genres?', `<p>Your Wrapped stories include personal listening stats and a Your Top Songs 2026 playlist you can save to Your Library. The Top 5 Genres story is where you can check if rap or hip-hop was among your most-played genres. Spotify’s ${link(ANNOUNCEMENT, '2026 Wrapped announcement')} explains the stories.</p>`],
      ['What is the Twin in Spotify Wrapped?', `<p>${link(NEWSROOM, 'Audio Twin')} is an anonymous listener in another country with a similar part of your music taste. If you see the story, save the profile, connection and gifted-song cards that appear. The ${link('{home}audio-twin-card-checklist/', 'Audio Twin card checklist')} walks through each one.</p><p>If you want to find the person from your card, ${link('{home}contact-audio-twin/', 'see how two listeners can compare their clues')} and choose whether to get in touch.</p>`],
      ['Why is Wrapped or Audio Twin missing?', `<p>If the recap is missing after an update, check that you’re using the account you listened on. Spotify requires 30 different songs from at least five artists, with at least 30 seconds played per track, from January 1 to November 15, 2026. See ${link('https://support.spotify.com/us/article/spotify-wrapped-eligibility/', 'Spotify’s Wrapped eligibility requirements')}. If your recap opens but the twin story is absent, use our ${link('{home}audio-twin-not-showing/', 'Audio Twin troubleshooting guide')}.</p>`],
    ],
  },
  de: {
    link: 'Ratgeber zu Spotify Wrapped 2026',
    title: 'Spotify Wrapped 2026 finden: Jahresrückblick und Audio Twin',
    desc: 'So öffnest du den Spotify-Jahresrückblick 2026, findest deine Top-Songs und siehst, wo dein Audio Twin steht. Mit Hilfe, falls der Rückblick fehlt.',
    h1: 'Spotify Wrapped 2026 finden und den Audio Twin sehen',
    lede: 'Spotify hat Wrapped 2026 am 2. Dezember veröffentlicht. Öffne in der Spotify-App den Wrapped-Feed und tippe auf „Deine Storys“. Wenn du einen Audio Twin bekommen hast, findest du ihn beim Durchtippen deines Jahresrückblicks.',
    sections: [
      ['Wo finde ich meinen Spotify-Jahresrückblick 2026?', `<ol><li>Aktualisiere Spotify auf deinem iPhone oder Android-Handy.</li><li>Tippe auf „Start“ und wähle oben den Filter „Wrapped“. Wische zur Seite, falls der Filter außerhalb des sichtbaren Bereichs liegt.</li><li>Öffne „Deine Storys“. Du kannst auch über die ${link('https://www.spotify.com/de/wrapped/', 'offizielle Wrapped-Seite von Spotify')} einsteigen.</li></ol><p>Die einzelnen Schritte stehen auch in der ${link('https://support.spotify.com/de/article/spotify-wrapped/', 'Spotify-Hilfe zu Wrapped')}.</p>`],
      ['Heißt es Spotify Wrap, Wrapped oder Spotify Rap 2026?', '<p>Der persönliche Spotify-Jahresrückblick heißt <strong>Spotify Wrapped</strong>. Wenn du mit „Spotify Rap 2026“ deine Jahresstatistik meinst, such in der App nach „Wrapped“. Suchst du Rap-Neuerscheinungen oder Rap-Charts, sind das andere Playlists als dein persönlicher Jahresrückblick.</p>'],
      ['Wo sehe ich meine Top-Songs und ob Rap zu meinen Top-Genres gehört?', `<p>Aus dem Rückblick kannst du deine Playlist „Deine Top-Songs 2026“ in der Bibliothek speichern. In der Story zu deinen Top-Genres siehst du, ob zum Beispiel Rap oder Hip-Hop unter deinen häufig gehörten Genres war. Eine Übersicht der Storys findest du in ${link(ANNOUNCEMENT, 'Spotifys Ankündigung zu Wrapped 2026')}.</p>`],
      ['Was bedeutet Twin bei Spotify Wrapped?', `<p>${link(NEWSROOM, 'Audio Twin')} ist die Wrapped-Story über deinen Musikzwilling. Spotify zeigt dir anonym einen Menschen aus einem anderen Land, mit dem du einen Teil deines Musikgeschmacks teilst. Sichere die angezeigten Karten. Die ${link('{home}audio-twin-card-checklist/', 'Screenshot-Checkliste')} zeigt, welche Hinweise auf welcher Karte stehen.</p><p>In unserem ${link('{home}contact-audio-twin/', 'Ratgeber zum Kontakt')} steht, wie zwei Personen ihre Karten vergleichen und sich bei einem Treffer freiwillig melden können.</p>`],
      ['Was tun, wenn Wrapped oder der Audio Twin fehlt?', `<p>Fehlt der gesamte Rückblick auch nach einem App-Update, prüfe zuerst, ob du im richtigen Konto angemeldet bist. Spotify zählt vom 1. Januar bis zum 15. November 2026. In dieser Zeit musst du mindestens 30 verschiedene Songs von mindestens fünf Artists jeweils mindestens 30 Sekunden lang gehört haben. Weitere Details stehen in ${link('https://support.spotify.com/de/article/spotify-wrapped-eligibility/', 'Spotifys Voraussetzungen für Wrapped')}. Wenn dein Rückblick da ist und nur die Twin-Story fehlt, helfen die Hinweise unter ${link('{home}audio-twin-not-showing/', 'Audio Twin wird nicht angezeigt')}.</p>`],
    ],
  },
  es: {
    link: 'Guía de Spotify Wrapped 2026',
    title: 'Spotify Wrapped 2026: cómo verlo y encontrar tu Audio Twin',
    desc: 'Abre tu resumen de Spotify 2026, guarda tus canciones más escuchadas y encuentra la historia de tu Audio Twin. Qué revisar si no aparece.',
    h1: 'Cómo ver tu Spotify Wrapped 2026 y encontrar tu Audio Twin',
    lede: 'Spotify lanzó Wrapped 2026 el 2 de diciembre. En la app móvil, entra en Inicio, elige el filtro Wrapped y abre Tus historias. Si Spotify te asignó un gemelo musical, verás su historia al avanzar por el resumen.',
    sections: [
      ['¿Dónde está mi resumen de Spotify 2026?', `<p>Actualiza Spotify en tu móvil. Desliza los filtros de Inicio si Wrapped queda fuera de vista y toca Tus historias. También puedes empezar desde la ${link('https://www.spotify.com/es/wrapped/', 'página oficial de Wrapped')}. Consulta los pasos en ${link('https://support.spotify.com/es/article/spotify-wrapped/', 'la ayuda de Spotify')}.</p>`],
      ['¿Dónde veo mis canciones y géneros más escuchados?', `<p>Desde las historias puedes guardar «Tu top de canciones en 2026» en Tu biblioteca. Si el rap o el hip-hop está entre tus géneros más escuchados, búscalo en el resumen de géneros. Ese resumen describe tus escuchas personales, mientras que las listas editoriales recopilan música para descubrir. Consulta ${link(ANNOUNCEMENT, 'las historias de Wrapped anunciadas por Spotify')}.</p>`],
      ['¿Qué es el gemelo musical de Spotify Wrapped?', `<p>La historia ${link(NEWSROOM, 'Audio Twin')} presenta de forma anónima a alguien de otro país con quien compartes parte de tus gustos. Guarda las tarjetas de perfil, conexión y canción regalada que veas. La ${link('{home}audio-twin-card-checklist/', 'guía de capturas')} muestra qué datos sirven para comparar tarjetas. También puedes leer ${link('{home}contact-audio-twin/', 'cómo buscar y contactar con tu gemelo musical')}.</p>`],
      ['¿Por qué no veo Wrapped o el Audio Twin?', `<p>Comprueba que usas la cuenta con la que escuchaste música. Para el resumen de 2026, Spotify pide al menos 30 canciones de cinco artistas diferentes, con un mínimo de 30 segundos por canción entre el 1 de enero y el 15 de noviembre. Consulta ${link('https://support.spotify.com/es/article/spotify-wrapped-eligibility/', 'los requisitos de Wrapped')}. Si solo falta el gemelo musical, revisa ${link('{home}audio-twin-not-showing/', 'por qué no aparece el Audio Twin')}.</p>`],
    ],
  },
  pt: {
    link: 'Guia da Retrospectiva Spotify 2026',
    title: 'Retrospectiva Spotify 2026: como ver o Wrapped e achar seu Audio Twin',
    desc: 'Veja onde abrir sua Retrospectiva Spotify 2026, salvar suas músicas mais ouvidas e encontrar o Audio Twin. Saiba o que fazer se ele não aparecer.',
    h1: 'Como abrir a Retrospectiva Spotify 2026 e encontrar seu Audio Twin',
    lede: 'O Spotify lançou a Retrospectiva 2026 em 2 de dezembro. No app para celular, abra o filtro da Retrospectiva na página inicial e toque nas suas histórias. Se você recebeu um gêmeo musical, ele aparece ao avançar pelo resumo.',
    sections: [
      ['Onde vejo meu Spotify Wrapped 2026?', `<p>Atualize o Spotify no celular. Na tela inicial, deslize os filtros horizontalmente se a Retrospectiva não estiver à vista. Abra o feed e toque nas suas histórias. Você também pode começar pela ${link('https://www.spotify.com/br-pt/wrapped/', 'página oficial da Retrospectiva')}. Confira as instruções na ${link('https://support.spotify.com/br-pt/article/spotify-wrapped/', 'ajuda do Spotify')}.</p>`],
      ['Como salvo as músicas mais ouvidas de 2026?', `<p>Nas histórias da Retrospectiva, encontre a playlist com suas músicas mais ouvidas e salve-a na Sua Biblioteca. Se rap ou hip-hop estiver entre os seus gêneros mais ouvidos, veja o resultado na história de gêneros. Esse é o seu resultado pessoal. As playlists editoriais apresentam seleções para descobrir música. Conheça ${link(ANNOUNCEMENT, 'as histórias da Retrospectiva anunciadas pelo Spotify')}.</p>`],
      ['O que é o gêmeo musical da Retrospectiva?', `<p>O ${link(NEWSROOM, 'Audio Twin')} apresenta anonimamente uma pessoa de outro país que compartilha parte do seu gosto musical. Salve os cartões que aparecerem: perfil, conexão e música presenteada. Use a ${link('{home}audio-twin-card-checklist/', 'lista de capturas')} e veja ${link('{home}contact-audio-twin/', 'como procurar seu gêmeo musical e entrar em contato')}.</p>`],
      ['Por que a Retrospectiva ou o Audio Twin não aparece?', `<p>Confira se você está na conta que usou para ouvir música em 2026. Para gerar a Retrospectiva, o Spotify exige pelo menos 30 músicas diferentes de cinco artistas, com no mínimo 30 segundos por faixa, entre 1º de janeiro e 15 de novembro. Veja ${link('https://support.spotify.com/br-pt/article/spotify-wrapped-eligibility/', 'os requisitos da Retrospectiva')}. Se só a história do gêmeo estiver faltando, veja ${link('{home}audio-twin-not-showing/', 'por que o Audio Twin pode não aparecer')}.</p>`],
    ],
  },
  fr: {
    link: 'Guide du Spotify Wrapped 2026',
    title: 'Spotify Wrapped 2026\u00a0: voir ton Wrapped et trouver ton Audio Twin',
    desc: 'Retrouve ton bilan Spotify 2026, ta playlist de titres préférés et la story Audio Twin. Découvre quoi vérifier si ton récap ou ton jumeau musical manque.',
    h1: 'Comment voir ton Spotify Wrapped 2026 et trouver ton Audio Twin',
    lede: 'Spotify a lancé le Wrapped 2026 le 2 décembre. Dans l’appli mobile, ouvre le filtre Wrapped depuis l’accueil, puis touche Tes stories. Si Spotify t’a attribué un jumeau musical, tu le découvriras en parcourant ton bilan.',
    sections: [
      ['Où retrouver mon bilan Spotify 2026\u00a0?', `<p>Mets l’appli Spotify à jour sur ton téléphone. Sur l’accueil, fais défiler les filtres horizontalement si Wrapped n’apparaît pas. Ouvre le fil Wrapped et touche Tes stories. Tu peux aussi partir de la ${link('https://www.spotify.com/fr/wrapped/', 'page officielle de Wrapped')}. Les étapes figurent dans ${link('https://support.spotify.com/fr/article/spotify-wrapped/', 'l’aide Spotify')}.</p>`],
      ['Où voir mes titres et genres les plus écoutés\u00a0?', `<p>Dans tes stories, repère Ton Top Titres 2026 et ajoute la playlist à ta bibliothèque. La story consacrée à tes genres te permet de voir si le rap ou le hip-hop figurent parmi tes écoutes principales. Ces résultats reflètent ton année personnelle. Les playlists éditoriales proposent leurs propres sélections. Voir ${link(ANNOUNCEMENT, 'les stories annoncées par Spotify')}.</p>`],
      ['Que signifie Audio Twin dans Spotify Wrapped\u00a0?', `<p>La story ${link(NEWSROOM, 'Audio Twin')} te présente anonymement quelqu’un d’un autre pays avec une partie de tes goûts musicaux. Enregistre les cartes que tu vois, du profil au morceau offert en passant par les artistes qui vous relient. Consulte ${link('{home}audio-twin-card-checklist/', 'le guide des captures')} et ${link('{home}contact-audio-twin/', 'les étapes pour retrouver et contacter ton jumeau musical')}.</p>`],
      ['Pourquoi mon Wrapped ou mon Audio Twin est introuvable\u00a0?', `<p>Vérifie que tu utilises le compte avec lequel tu as écouté de la musique. Pour le Wrapped 2026, Spotify demande au moins 30 titres différents de cinq artistes, écoutés au moins 30 secondes chacun entre le 1er janvier et le 15 novembre. Consulte ${link('https://support.spotify.com/fr/article/spotify-wrapped-eligibility/', 'les conditions d’accès à Wrapped')}. Si seule la story manque, vois ${link('{home}audio-twin-not-showing/', 'pourquoi Audio Twin ne s’affiche pas')}.</p>`],
    ],
  },
  it: {
    link: 'Guida a Spotify Wrapped 2026',
    title: 'Spotify Wrapped 2026: come vedere il tuo e trovare l’Audio Twin',
    desc: 'Apri il tuo Spotify Wrapped 2026, trova la playlist dei brani più ascoltati e scopri dove compare l’Audio Twin. Cosa fare se manca uno dei due.',
    h1: 'Spotify Wrapped 2026: come aprirlo e trovare il tuo Audio Twin',
    lede: 'Spotify ha pubblicato Wrapped 2026 il 2 dicembre. Apri l’app mobile di Spotify, seleziona Wrapped nella Home e tocca Le tue storie. Se Spotify ha incluso l’Audio Twin nel tuo riepilogo, lo trovi scorrendo quelle storie.',
    sections: [
      ['Come trovo il mio Spotify Wrapped 2026?', `<ol><li>Aggiorna Spotify sul tuo iPhone o telefono Android.</li><li>Nella Home, tocca il filtro Wrapped. Scorri i filtri di lato se non lo vedi.</li><li>Apri Le tue storie. Puoi anche partire dal ${link('https://www.spotify.com/it/wrapped/', 'sito ufficiale di Spotify Wrapped')}.</li></ol><p>Spotify spiega i passaggi nella sua ${link('https://support.spotify.com/it/article/spotify-wrapped/', 'pagina di aiuto su Wrapped')}.</p>`],
      ['«Spotify Wrap 2026» è la stessa cosa di Wrapped?', `<p>Spotify chiama <strong>Spotify Wrapped</strong> il suo riepilogo personale annuale di ascolto. Se cercando «Spotify Wrap» o «Spotify Rap 2026» intendi le tue statistiche di ascolto, apri Wrapped. Se vuoi le uscite rap o le classifiche del 2026, sono cose separate dal tuo riepilogo personale.</p>`],
      ['Dove vedo i miei brani e generi top del 2026?', `<p>Le tue storie Wrapped includono statistiche personali di ascolto e una playlist I tuoi brani più ascoltati del 2026 che puoi salvare nella Libreria. Nella storia dei 5 generi top puoi controllare se rap o hip-hop erano tra i tuoi generi più ascoltati. L’${link(ANNOUNCEMENT, 'annuncio di Spotify su Wrapped 2026')} spiega le storie.</p>`],
      ['Cos’è il Twin in Spotify Wrapped?', `<p>${link(NEWSROOM, 'Audio Twin')} è un ascoltatore anonimo di un altro paese con una parte dei tuoi gusti musicali. Se vedi la storia, salva le schede del profilo, del collegamento e della canzone regalata che compaiono. L’${link('{home}audio-twin-card-checklist/', 'elenco delle schede Audio Twin')} le passa in rassegna una per una.</p><p>Se vuoi trovare la persona della tua scheda, ${link('{home}contact-audio-twin/', 'scopri come due ascoltatori possono confrontare i loro indizi')} e decidere se mettersi in contatto.</p>`],
      ['Perché mancano Wrapped o l’Audio Twin?', `<p>Se il riepilogo manca dopo un aggiornamento, controlla di usare l’account con cui hai ascoltato. Spotify richiede 30 brani diversi di almeno cinque artisti, con almeno 30 secondi di ascolto per brano, dal 1° gennaio al 15 novembre 2026. Guarda ${link('https://support.spotify.com/it/article/spotify-wrapped-eligibility/', 'i requisiti di Spotify per ricevere Wrapped')}. Se il riepilogo si apre ma la storia del twin non c’è, usa la nostra ${link('{home}audio-twin-not-showing/', 'guida per risolvere i problemi con l’Audio Twin')}.</p>`],
    ],
  },
  nl: {
    link: 'Gids over Spotify Wrapped 2026',
    title: 'Spotify Wrapped 2026 bekijken en je Audio Twin vinden',
    desc: 'Open je Spotify Wrapped 2026, vind je playlist met topnummers en zie waar de Audio Twin staat. Lees wat je kunt doen als een van beide stories ontbreekt.',
    h1: 'Spotify Wrapped 2026: zo open je hem en vind je je Audio Twin',
    lede: 'Spotify bracht Wrapped 2026 uit op 2 december. Open de mobiele Spotify-app, kies op Home het filter Wrapped en tik op Jouw verhalen. Heeft Spotify een Audio Twin in je overzicht gezet, dan vind je die door door die stories te tikken.',
    sections: [
      ['Hoe vind ik mijn Spotify Wrapped 2026?', `<ol><li>Werk Spotify bij op je iPhone of Android-telefoon.</li><li>Tik op Home op het filter Wrapped. Veeg zijwaarts door de filters als het buiten beeld staat.</li><li>Open Jouw verhalen. Je kunt ook beginnen bij de ${link('https://www.spotify.com/nl/wrapped/', 'officiële Wrapped-pagina van Spotify')}.</li></ol><p>Spotify legt de stappen uit op de ${link('https://support.spotify.com/nl/article/spotify-wrapped/', 'helppagina over Wrapped')}.</p>`],
      ['Is “Spotify Wrap 2026” hetzelfde als Wrapped?', `<p>Spotify noemt het jaarlijkse persoonlijke luisteroverzicht <strong>Spotify Wrapped</strong>. Bedoel je je luisterstatistieken als je zoekt op “Spotify Wrap” of “Spotify Rap 2026”, open dan Wrapped. Zoek je rapreleases of hitlijsten van 2026, dan staan die los van je persoonlijke overzicht.</p>`],
      ['Waar zie ik mijn topnummers en genres van 2026?', `<p>Je Wrapped-stories bevatten persoonlijke luisterstatistieken en een playlist Jouw topnummers 2026 die je in Je bibliotheek kunt bewaren. In de story met je top 5 genres zie je of rap of hiphop bij je meest gespeelde genres zat. De ${link(ANNOUNCEMENT, 'aankondiging van Spotify over Wrapped 2026')} legt de stories uit.</p>`],
      ['Wat is de Twin in Spotify Wrapped?', `<p>${link(NEWSROOM, 'Audio Twin')} is een anonieme luisteraar in een ander land met een vergelijkbaar deel van jouw muzieksmaak. Zie je de story, bewaar dan de profielkaart, de verbindingskaart en de kaart met het cadeaunummer. De ${link('{home}audio-twin-card-checklist/', 'checklist voor Audio Twin-kaarten')} loopt ze stuk voor stuk langs.</p><p>Wil je de persoon van je kaart vinden, ${link('{home}contact-audio-twin/', 'lees dan hoe twee luisteraars hun aanwijzingen kunnen vergelijken')} en kies zelf of je contact opneemt.</p>`],
      ['Waarom ontbreekt Wrapped of Audio Twin?', `<p>Ontbreekt het overzicht na een update, controleer dan of je het account gebruikt waarmee je hebt geluisterd. Spotify eist 30 verschillende nummers van minstens vijf artiesten, van elk nummer minstens 30 seconden afgespeeld, van 1 januari tot en met 15 november 2026. Zie ${link('https://support.spotify.com/nl/article/spotify-wrapped-eligibility/', 'de voorwaarden van Spotify voor Wrapped')}. Opent je overzicht wel maar ontbreekt de twin-story, gebruik dan onze ${link('{home}audio-twin-not-showing/', 'gids voor als je Audio Twin ontbreekt')}.</p>`],
    ],
  },
  pl: {
    link: 'Poradnik o Spotify Wrapped 2026',
    title: 'Spotify Wrapped 2026: jak je zobaczyć i znaleźć Audio Twin',
    desc: 'Otwórz swoje Spotify Wrapped 2026, znajdź playlistę z ulubionymi utworami i zobacz, gdzie jest Audio Twin. Co zrobić, gdy brakuje jednej z historii.',
    h1: 'Spotify Wrapped 2026: jak je otworzyć i znaleźć swojego Audio Twin',
    lede: 'Spotify udostępniło Wrapped 2026 2 grudnia. Otwórz aplikację mobilną Spotify, wybierz Wrapped na stronie głównej i dotknij „Twoje historie”. Jeśli Spotify uwzględniło Audio Twin w twoim podsumowaniu, znajdziesz go, przeglądając te historie.',
    sections: [
      ['Jak znaleźć moje Spotify Wrapped 2026?', `<ol><li>Zaktualizuj Spotify na iPhonie lub telefonie z Androidem.</li><li>Na stronie głównej dotknij filtra Wrapped. Jeśli go nie widać, przesuń palcem po filtrach.</li><li>Otwórz „Twoje historie”. Możesz też zacząć od ${link('https://www.spotify.com/wrapped/', 'oficjalnej strony Spotify Wrapped')}.</li></ol><p>Kroki opisuje Spotify na ${link('https://support.spotify.com/pl/article/spotify-wrapped/', 'stronie pomocy o Wrapped')}.</p>`],
      ['Czy „Spotify Wrap 2026” to to samo co Wrapped?', `<p>Roczne osobiste podsumowanie słuchania Spotify nazywa <strong>Spotify Wrapped</strong>. Jeśli wpisując „Spotify Wrap” albo „Spotify Rap 2026”, masz na myśli swoje statystyki słuchania, otwórz Wrapped. Jeśli chcesz rapowych premier albo list przebojów z 2026 roku, to osobna sprawa, niezwiązana z twoim osobistym podsumowaniem.</p>`],
      ['Gdzie zobaczę moje najczęściej słuchane utwory i gatunki z 2026?', `<p>Twoje historie Wrapped zawierają osobiste statystyki słuchania i playlistę z twoimi najczęściej słuchanymi utworami 2026, którą możesz zapisać w swojej bibliotece. W historii z pięcioma najczęściej słuchanymi gatunkami sprawdzisz, czy rap albo hip-hop były wśród twoich najczęściej odtwarzanych gatunków. Historie wyjaśnia ${link(ANNOUNCEMENT, 'ogłoszenie Spotify o Wrapped 2026')}.</p>`],
      ['Czym jest Twin w Spotify Wrapped?', `<p>${link(NEWSROOM, 'Audio Twin')} to anonimowy słuchacz z innego kraju, który ma podobny fragment twojego gustu muzycznego. Jeśli zobaczysz tę historię, zapisz karty profilu, połączenia i podarowanego utworu, które się pojawią. ${link('{home}audio-twin-card-checklist/', 'Lista kontrolna kart Audio Twin')} omawia każdą z nich.</p><p>Jeśli chcesz odnaleźć osobę z twojej karty, ${link('{home}contact-audio-twin/', 'zobacz, jak dwaj słuchacze mogą porównać swoje wskazówki')} i zdecyduj, czy nawiązać kontakt.</p>`],
      ['Dlaczego brakuje Wrapped albo Audio Twin?', `<p>Jeśli po aktualizacji brakuje podsumowania, sprawdź, czy korzystasz z konta, na którym słuchasz muzyki. Spotify wymaga 30 różnych utworów co najmniej pięciu artystów, odtworzonych co najmniej 30 sekund każdy, w okresie od 1 stycznia do 15 listopada 2026. Zobacz ${link('https://support.spotify.com/pl/article/spotify-wrapped-eligibility/', 'wymagania Spotify dotyczące Wrapped')}. Jeśli podsumowanie się otwiera, ale historii z twinem brak, skorzystaj z naszego ${link('{home}audio-twin-not-showing/', 'poradnika, co zrobić, gdy brakuje Audio Twin')}.</p>`],
    ],
  },
  tr: {
    link: 'Spotify Wrapped 2026 rehberi',
    title: 'Spotify Wrapped 2026: Nasıl görülür, Audio Twin nerede?',
    desc: 'Spotify Wrapped 2026’nı aç, En Çok Dinlediğin Şarkılar çalma listeni bul ve Audio Twin’in (ses ikizi) nerede çıktığını gör. Hikâyeler eksikse ne yapacağını öğren.',
    h1: 'Spotify Wrapped 2026: Nasıl açılır ve Audio Twin nasıl bulunur?',
    lede: 'Spotify, Wrapped 2026’yı 2 Aralık’ta yayımladı. Spotify mobil uygulamasını aç, Ana Sayfa’da Wrapped’ı seç ve Hikâyelerin’e dokun. Spotify özetine Audio Twin’i de koyduysa bu hikâyelerde dokunarak ilerlerken bulabilirsin.',
    sections: [
      ['Spotify Wrapped 2026’mı nasıl bulurum?', `<ol><li>iPhone ya da Android telefonunda Spotify’ı güncelle.</li><li>Ana Sayfa’da Wrapped filtresine dokun. Görünmüyorsa filtreleri yana kaydır.</li><li>Hikâyelerin’i aç. İstersen ${link('https://www.spotify.com/tr-tr/wrapped/', 'resmi Spotify Wrapped sayfasından')} da başlayabilirsin.</li></ol><p>Spotify adımları ${link('https://support.spotify.com/tr-tr/article/spotify-wrapped/', 'Wrapped yardım sayfasında')} anlatıyor.</p>`],
      ['“Spotify Wrap 2026” ile Wrapped aynı şey mi?', `<p>Spotify, yıllık kişisel dinleme özetine <strong>Spotify Wrapped</strong> diyor. “Spotify Wrap” ya da “Spotify Rap 2026” diye aratırken dinleme istatistiklerini kastediyorsan Wrapped’ı aç. 2026’nın rap çıkışlarını ya da listelerini arıyorsan bunlar kişisel özetinden ayrı.</p>`],
      ['2026 En Çok Dinlediğim Şarkıları ve türleri nerede görürüm?', `<p>Wrapped hikâyelerin kişisel dinleme istatistiklerini ve Kitaplığına kaydedebileceğin bir 2026 En Çok Dinlediğin Şarkılar çalma listesini içeriyor. En çok dinlediğin 5 tür hikâyesinde rap ya da hip-hop’un en çok çaldığın türler arasında olup olmadığını görebilirsin. Spotify’ın ${link(ANNOUNCEMENT, '2026 Wrapped duyurusu')} hikâyeleri anlatıyor.</p>`],
      ['Spotify Wrapped’daki ikiz (Twin) nedir?', `<p>${link(NEWSROOM, 'Audio Twin')}, müzik zevkinin bir kısmını paylaşan, başka bir ülkeden anonim bir dinleyici. Hikâyeyi görürsen çıkan profil, bağlantı ve hediye şarkı kartlarını kaydet. ${link('{home}audio-twin-card-checklist/', 'Audio Twin kart kontrol listesi')} her birini adım adım anlatıyor.</p><p>Kartındaki kişiyi bulmak istiyorsan ${link('{home}contact-audio-twin/', 'iki dinleyicinin ipuçlarını nasıl karşılaştırabileceğine bak')} ve iletişime geçip geçmeyeceğine sen karar ver.</p>`],
      ['Wrapped ya da Audio Twin neden görünmüyor?', `<p>Özet bir güncellemeden sonra yoksa dinleme yaptığın hesabı kullandığından emin ol. Spotify, 1 Ocak ile 15 Kasım 2026 arasında en az beş sanatçıdan 30 farklı şarkı ve şarkı başına en az 30 saniye dinleme istiyor. ${link('https://support.spotify.com/tr-tr/article/spotify-wrapped-eligibility/', 'Spotify’ın Wrapped uygunluk şartlarına')} bak. Özetin açılıyor ama ikiz hikâyesi yoksa ${link('{home}audio-twin-not-showing/', 'Audio Twin sorun giderme rehberimizi')} kullan.</p>`],
    ],
  },
};
