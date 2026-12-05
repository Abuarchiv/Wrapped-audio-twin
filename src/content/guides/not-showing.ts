// The guide "Audio Twin not showing?", per language at <language>/audio-twin-not-showing/.
// What it says about Spotify is sourced: Spotify's newsroom and Spotify's support pages.
import type { Locale } from '../../domain/locales.ts';
import type { FaqGuide } from './types.ts';

export const NEWSROOM = 'https://newsroom.spotify.com/2026-12-02/-wrapped-audio-twin/';

const support = (locale: string, article: string, label: string): string => `<a class="textlink" href="https://support.spotify.com/${locale}/article/${article}/">${label}</a>`;
const local = (url: string, label: string): string => `<a class="textlink" href="${url}">${label}</a>`;
const spotify = (label: string): string => `<a class="textlink" href="${NEWSROOM}">${label}</a>`;

export const NOT_SHOWING: Record<Locale, FaqGuide & { link: string }> = {
  en: {
    title: 'Spotify Audio Twin Not Showing Up in Wrapped? What to Check',
    desc: 'No Audio Twin in Spotify Wrapped 2026? Check the mobile app, the age requirement and how Spotify matches listeners. Learn what you can actually fix.',
    h1: 'Why isn’t my Spotify Wrapped Audio Twin showing?',
    link: 'Audio Twin not showing?',
    lede: 'If you can see your 2026 Wrapped but there’s no Audio Twin story, you may not have been paired. Spotify requires you to be 18 or older and to match with a listener in another country.',
    sections: [
      ['Where do I see my Audio Twin in Spotify Wrapped 2026?', `<ol><li>Update Spotify and open the mobile app on the account you used in 2026.</li><li>From Home, open the Wrapped filter and tap Your Stories. If the filter is off screen, swipe across the filters.</li><li>Tap through the full recap. If Spotify assigned you an Audio Twin, it appears as a story. The Your Top Songs playlist only shows songs.</li></ol><p>See ${support('us', 'spotify-wrapped', 'Spotify’s instructions for opening Wrapped')}.</p>`],
      ['Wrapped is there, but my Audio Twin is not showing', `<p>According to ${spotify('Spotify’s Audio Twin announcement')}, this story requires both an age of 18 or older and a match with someone in another country. If you have checked all the stories, the missing card alone does not tell you the reason. Only Spotify can assign the match.</p>`],
      ['The entire Wrapped recap is missing', `<p>Check ${support('us', 'spotify-wrapped-eligibility', 'Spotify’s Wrapped eligibility and device requirements')}. For help opening the full recap, follow the ${local('{home}spotify-wrapped-2026/', 'Wrapped 2026 guide')}.</p>`],
      ['I saw my Audio Twin, but the card has disappeared', `<p>Reopen your own Wrapped stories in the app. If you saved a screenshot, use the ${local('{home}audio-twin-card-checklist/', 'card checklist')} to see which clues you can use. The finder compares clues you provide and has no access to your Spotify account.</p>`],
      ['I saved my card, but the finder shows no match', '<p>The other person may not have entered their clues yet, or the available clues may be too ambiguous. Reopen your existing search with the private link and check the artist pair or gifted song against your screenshots. Keep your search link private.</p>'],
    ],
  },
  de: {
    title: 'Audio Twin wird nicht angezeigt? Spotify Wrapped 2026',
    desc: 'Kein Audio Twin in Spotify Wrapped 2026? Hier findest du die Story in der App, erfährst, warum sie fehlen kann und was du mit einem Screenshot tun kannst.',
    h1: 'Audio Twin wird nicht angezeigt? Das kannst du prüfen',
    link: 'Audio Twin fehlt?',
    lede: 'Wenn dein Wrapped 2026 da ist, aber die Audio-Twin-Story fehlt, hat Spotify dir möglicherweise niemanden zugeteilt. Du musst mindestens 18 sein und Spotify muss einen passenden Twin in einem anderen Land finden.',
    sections: [
      ['Wo sehe ich meinen Audio Twin in Spotify Wrapped 2026?', `<ol><li>Aktualisiere Spotify auf dem Handy und melde dich mit dem Konto an, mit dem du 2026 gehört hast.</li><li>Tippe auf „Start“, öffne den Filter „Wrapped“ und dann „Deine Storys“. Wische bei Bedarf durch die Filter.</li><li>Tippe deinen Rückblick durch. Wenn Spotify dir einen Audio Twin zugeteilt hat, erscheint er als eigene Story. Die Playlist „Deine Top-Songs 2026“ enthält nur Songs.</li></ol><p>Die einzelnen Schritte stehen in der ${support('de', 'spotify-wrapped', 'Spotify-Hilfe zu Wrapped')}.</p>`],
      ['Mein Wrapped ist da, aber ich habe keinen Audio Twin', `<p>Laut ${spotify('Spotifys Ankündigung zu Audio Twin')} gibt es zwei Voraussetzungen: Du bist mindestens 18 und Spotify hat eine passende Person in einem anderen Land gefunden. Aus der fehlenden Karte allein lässt sich der Grund nicht erkennen. Spotify entscheidet über die Zuteilung.</p>`],
      ['Der gesamte Jahresrückblick fehlt', `<p>Prüfe die ${support('de', 'spotify-wrapped-eligibility', 'Voraussetzungen für den Jahresrückblick')}. Hilfe beim Öffnen findest du im ${local('{home}spotify-wrapped-2026/', 'Ratgeber zu Spotify Wrapped 2026')}.</p>`],
      ['Ich habe meinen Audio Twin schon gesehen, aber die Karte ist weg', `<p>Öffne in der App noch einmal deine Wrapped-Storys. Hast du einen Screenshot gespeichert, findest du in der ${local('{home}audio-twin-card-checklist/', 'Karten-Checkliste')} die passenden Hinweise für die Suche. Der Finder vergleicht Hinweise, die du selbst eingibst. Auf dein Spotify-Konto hat er keinen Zugriff.</p>`],
      ['Im Finder wird nach dem Eintragen kein Treffer angezeigt', '<p>Vielleicht hat die andere Person ihre Hinweise noch nicht eingetragen oder die Angaben lassen mehrere Treffer zu. Öffne deine bestehende Suche über deinen privaten Suchlink und prüfe das Künstlerpaar oder den geschenkten Song anhand deiner Screenshots. Behalte den Suchlink für dich.</p>'],
    ],
  },
  es: {
    title: 'No aparece tu Audio Twin en Spotify Wrapped: qué revisar',
    desc: '¿No ves tu Audio Twin en Spotify Wrapped 2026? Revisa la app móvil y los requisitos de edad y coincidencia. Descubre qué puedes hacer si falta la historia.',
    h1: '¿Por qué no aparece mi Audio Twin en Spotify Wrapped?',
    link: '¿No aparece tu Audio Twin?',
    lede: 'Si ves tu Wrapped 2026 pero no la historia del Audio Twin, es posible que Spotify no te haya asignado a nadie. Debes tener al menos 18 años y coincidir con alguien de otro país.',
    sections: [
      ['¿Dónde veo mi Audio Twin en Spotify Wrapped 2026?', `<ol><li>Actualiza Spotify y abre la app móvil con la cuenta que usaste en 2026.</li><li>En Inicio, selecciona el filtro Wrapped y abre Tus historias. Si no ves el filtro, desliza hacia los lados.</li><li>Avanza por el resumen completo. Si Spotify te asignó un Audio Twin, aparecerá como una historia del resumen.</li></ol><p>Consulta ${support('es', 'spotify-wrapped', 'cómo abrir Wrapped en la ayuda de Spotify')}.</p>`],
      ['Veo mi Wrapped, pero no aparece mi Audio Twin', `<p>Según ${spotify('el anuncio de Audio Twin')}, necesitas tener al menos 18 años y que Spotify encuentre una coincidencia en otro país. Si has revisado todas las historias, la ausencia de la tarjeta no revela el motivo. Spotify realiza la asignación.</p>`],
      ['No veo el resumen de Wrapped', `<p>Comprueba ${support('es', 'spotify-wrapped-eligibility', 'los requisitos generales de Spotify Wrapped')}. Para abrir el resumen, sigue la ${local('{home}spotify-wrapped-2026/', 'guía de Spotify Wrapped 2026')}.</p>`],
      ['Ya vi la tarjeta de Audio Twin, pero ha desaparecido', `<p>Vuelve a abrir tus historias. Si guardaste una captura, usa la ${local('{home}audio-twin-card-checklist/', 'lista de tarjetas')} para saber qué pistas aprovechar. El buscador compara las pistas que aportas y no tiene acceso a tu cuenta de Spotify.</p>`],
      ['Guardé mi tarjeta, pero el buscador no muestra coincidencias', '<p>La otra persona puede no haber registrado sus pistas todavía o puede que los datos encajen con varias personas. Abre tu búsqueda con el enlace privado y comprueba la pareja de artistas o la canción regalada en tus capturas. Guarda ese enlace para ti.</p>'],
    ],
  },
  pt: {
    title: 'Audio Twin não aparece no Spotify Wrapped? Veja por quê',
    desc: 'Seu Audio Twin não apareceu no Spotify Wrapped 2026? Confira o app, a idade mínima e as regras da combinação. Veja o que dá para fazer se ele não aparecer.',
    h1: 'Por que meu Audio Twin não aparece no Spotify Wrapped?',
    link: 'Seu Audio Twin não apareceu?',
    lede: 'Se seu Wrapped 2026 aparece, mas a história do Audio Twin não, talvez o Spotify não tenha encontrado um par. É preciso ter pelo menos 18 anos e combinar com alguém de outro país.',
    sections: [
      ['Onde vejo meu Audio Twin na Retrospectiva Spotify 2026?', `<ol><li>Atualize o Spotify e entre no app do celular com a conta que usou em 2026.</li><li>Na tela inicial, abra o filtro da Retrospectiva e toque nas suas histórias. Deslize pelos filtros se precisar.</li><li>Passe pela retrospectiva completa. Se o Spotify encontrou seu Audio Twin, ele aparece como uma das histórias.</li></ol><p>Veja ${support('br-pt', 'spotify-wrapped', 'como abrir a Retrospectiva segundo o Spotify')}.</p>`],
      ['A Retrospectiva aparece, mas meu Audio Twin não', `<p>Segundo ${spotify('o anúncio do Audio Twin')}, você precisa ter pelo menos 18 anos e o Spotify precisa encontrar uma pessoa compatível em outro país. Depois de conferir as histórias, o cartão ausente não revela o motivo. A escolha do par fica com o Spotify.</p>`],
      ['A Retrospectiva inteira não aparece', `<p>Confira ${support('br-pt', 'spotify-wrapped-eligibility', 'os requisitos da Retrospectiva')}. Para encontrar suas histórias, siga o ${local('{home}spotify-wrapped-2026/', 'guia da Retrospectiva Spotify 2026')}.</p>`],
      ['Eu já vi a história do Audio Twin, mas o cartão sumiu', `<p>Abra suas histórias de novo. Se você salvou uma captura de tela, veja no ${local('{home}audio-twin-card-checklist/', 'guia dos cartões')} quais pistas usar. O buscador cruza as pistas que você informa e não acessa sua conta do Spotify.</p>`],
      ['Salvei meu cartão, mas a busca está sem resultados', '<p>A outra pessoa talvez ainda não tenha cadastrado as pistas, ou os dados podem combinar com mais de uma pessoa. Reabra sua busca pelo link privado e confira os dois artistas ou a música presenteada nas capturas. Guarde esse link para você.</p>'],
    ],
  },
  fr: {
    title: 'Audio Twin absent de Spotify Wrapped\u00a0: quoi vérifier\u00a0?',
    desc: 'Ton Audio Twin manque dans Spotify Wrapped 2026\u00a0? Vérifie l’appli mobile, l’âge requis et les conditions du rapprochement. Voici ce que tu peux faire.',
    h1: 'Pourquoi mon Audio Twin ne s’affiche pas dans Spotify Wrapped\u00a0?',
    link: 'Ton Audio Twin ne s’affiche pas\u00a0?',
    lede: 'Si ton Wrapped 2026 s’affiche sans la story Audio Twin, Spotify ne t’a peut-être trouvé personne. Tu dois avoir au moins 18 ans et la personne associée doit être dans un autre pays.',
    sections: [
      ['Où voir mon Audio Twin dans Spotify Wrapped 2026\u00a0?', `<ol><li>Mets Spotify à jour et ouvre l’appli mobile avec le compte utilisé en 2026.</li><li>Depuis l’accueil, sélectionne le filtre Wrapped, puis Tes stories. Fais défiler les filtres si nécessaire.</li><li>Parcours le récapitulatif complet. Si Spotify t’a attribué un Audio Twin, il apparaît dans une story.</li></ol><p>Consulte ${support('fr', 'spotify-wrapped', 'l’aide Spotify pour ouvrir Wrapped')}.</p>`],
      ['Mon Wrapped s’affiche, mais je ne vois pas mon Audio Twin', `<p>D’après ${spotify('l’annonce de Spotify sur Audio Twin')}, il faut avoir au moins 18 ans et être associé à une personne d’un autre pays. Si tu as parcouru toutes les stories, l’absence de la carte ne suffit pas à en connaître la raison. Spotify décide de l’association.</p>`],
      ['Tout le Wrapped est introuvable', `<p>Vérifie ${support('fr', 'spotify-wrapped-eligibility', 'les conditions d’accès à Wrapped')}. Pour retrouver tes stories, consulte le ${local('{home}spotify-wrapped-2026/', 'guide Spotify Wrapped 2026')}.</p>`],
      ['J’ai déjà vu ma carte Audio Twin, mais elle a disparu', `<p>Rouvre tes stories dans l’appli. Si tu as une capture, utilise le ${local('{home}audio-twin-card-checklist/', 'guide des cartes')} pour retrouver les bons indices. Notre outil compare ceux que tu fournis et n’a pas accès à ton compte Spotify.</p>`],
      ['J’ai enregistré ma carte, mais la recherche ne donne rien', '<p>L’autre personne n’a peut-être pas encore saisi ses indices, ou plusieurs personnes correspondent aux informations disponibles. Rouvre ta recherche avec ton lien privé et compare les deux artistes ou le morceau offert à tes captures. Garde ce lien pour toi.</p>'],
    ],
  },
  it: {
    title: 'Audio Twin non compare in Spotify Wrapped? Cosa controllare',
    desc: 'Nessun Audio Twin nel tuo Spotify Wrapped 2026? Controlla l’app mobile, l’età minima e come Spotify abbina gli ascoltatori. Cosa puoi davvero sistemare.',
    h1: 'Perché il mio Audio Twin di Spotify Wrapped non compare?',
    link: 'L’Audio Twin non compare?',
    lede: 'Se vedi il tuo Wrapped 2026 ma non c’è la storia Audio Twin, forse Spotify non ti ha abbinato a nessuno. Devi avere almeno 18 anni e l’abbinamento deve essere con un ascoltatore di un altro paese.',
    sections: [
      ['Dove vedo il mio Audio Twin in Spotify Wrapped 2026?', `<ol><li>Aggiorna Spotify e apri l’app mobile con l’account che hai usato nel 2026.</li><li>Dalla Home, apri il filtro Wrapped e tocca Le tue storie. Se il filtro è fuori dallo schermo, scorri i filtri di lato.</li><li>Scorri tutto il riepilogo. Se Spotify ti ha assegnato un Audio Twin, compare come storia. La playlist I tuoi brani più ascoltati mostra solo canzoni.</li></ol><p>Guarda ${support('it', 'spotify-wrapped', 'le istruzioni di Spotify per aprire Wrapped')}.</p>`],
      ['Wrapped c’è, ma il mio Audio Twin non compare', `<p>Secondo ${spotify('l’annuncio di Spotify su Audio Twin')}, questa storia richiede di avere almeno 18 anni e di essere abbinati a qualcuno in un altro paese. Se hai guardato tutte le storie, la scheda mancante da sola non ti dice il motivo. L’abbinamento lo assegna soltanto Spotify.</p>`],
      ['Manca tutto il riepilogo Wrapped', `<p>Controlla ${support('it', 'spotify-wrapped-eligibility', 'i requisiti di Spotify per ricevere Wrapped e per i dispositivi')}. Per aprire il riepilogo completo, segui la ${local('{home}spotify-wrapped-2026/', 'guida a Wrapped 2026')}.</p>`],
      ['Ho visto il mio Audio Twin, ma la scheda è sparita', `<p>Riapri le tue storie Wrapped nell’app. Se hai salvato uno screenshot, usa l’${local('{home}audio-twin-card-checklist/', 'elenco delle schede')} per capire quali indizi puoi usare. Il nostro strumento confronta gli indizi che inserisci tu e non ha nessun accesso al tuo account Spotify.</p>`],
      ['Ho salvato la mia scheda, ma non compare nessuna corrispondenza', '<p>L’altra persona potrebbe non aver ancora inserito i suoi indizi, oppure gli indizi disponibili potrebbero essere troppo ambigui. Riapri la tua ricerca con il link privato e confronta la coppia di artisti o la canzone regalata con i tuoi screenshot. Tieni il link della ricerca per te.</p>'],
    ],
  },
  nl: {
    title: 'Audio Twin niet te zien in Spotify Wrapped? Dit check je',
    desc: 'Geen Audio Twin in Spotify Wrapped 2026? Controleer de mobiele app, de leeftijdseis en hoe Spotify luisteraars koppelt. Lees wat je zelf kunt oplossen.',
    h1: 'Waarom zie ik mijn Spotify Wrapped Audio Twin niet?',
    link: 'Audio Twin niet zichtbaar?',
    lede: 'Zie je je Wrapped 2026 wel, maar geen Audio Twin-story, dan ben je misschien niet gekoppeld. Spotify eist dat je 18 of ouder bent en dat je wordt gekoppeld aan een luisteraar in een ander land.',
    sections: [
      ['Waar zie ik mijn Audio Twin in Spotify Wrapped 2026?', `<ol><li>Werk Spotify bij en open de mobiele app met het account dat je in 2026 gebruikte.</li><li>Open vanaf Home het filter Wrapped en tik op Jouw verhalen. Staat het filter buiten beeld, veeg dan zijwaarts door de filters.</li><li>Tik door het hele overzicht. Heeft Spotify je een Audio Twin gegeven, dan verschijnt die als story. De playlist Jouw topnummers toont alleen nummers.</li></ol><p>Zie ${support('nl', 'spotify-wrapped', 'de instructies van Spotify om Wrapped te openen')}.</p>`],
      ['Wrapped is er wel, maar mijn Audio Twin niet', `<p>Volgens ${spotify('de aankondiging van Spotify over Audio Twin')} vraagt deze story om een leeftijd van 18 of ouder én een match met iemand in een ander land. Heb je alle stories bekeken, dan zegt alleen de ontbrekende kaart nog niets over de reden. Alleen Spotify kan de match toewijzen.</p>`],
      ['Het hele Wrapped-overzicht ontbreekt', `<p>Bekijk ${support('nl', 'spotify-wrapped-eligibility', 'de voorwaarden en apparaateisen van Spotify voor Wrapped')}. Hulp bij het openen van het hele overzicht vind je in de ${local('{home}spotify-wrapped-2026/', 'gids over Wrapped 2026')}.</p>`],
      ['Ik zag mijn Audio Twin, maar de kaart is verdwenen', `<p>Open je eigen Wrapped-stories in de app opnieuw. Heb je een screenshot bewaard, gebruik dan de ${local('{home}audio-twin-card-checklist/', 'checklist voor kaarten')} om te zien welke aanwijzingen je kunt gebruiken. De vinder vergelijkt aanwijzingen die jij invult en heeft geen toegang tot je Spotify-account.</p>`],
      ['Ik heb mijn kaart opgeslagen, maar de vinder toont geen match', '<p>De ander heeft misschien nog geen aanwijzingen ingevuld, of de beschikbare aanwijzingen zijn te dubbelzinnig. Open je bestaande zoektocht opnieuw met de privélink en vergelijk het artiestenpaar of het cadeaunummer met je screenshots. Houd je zoeklink privé.</p>'],
    ],
  },
  pl: {
    title: 'Audio Twin nie pokazuje się w Spotify Wrapped? Co sprawdzić',
    desc: 'Nie ma Audio Twin w Spotify Wrapped 2026? Sprawdź aplikację mobilną, wymóg wieku i sposób łączenia słuchaczy. Zobacz, co naprawdę możesz zrobić.',
    h1: 'Dlaczego nie widzę swojego Audio Twin w Spotify Wrapped?',
    link: 'Audio Twin się nie pokazuje?',
    lede: 'Jeśli widzisz swoje Wrapped 2026, ale nie ma historii z Audio Twin, możliwe, że nikt nie został ci przypisany. Spotify wymaga ukończenia 18 lat i połączenia ze słuchaczem z innego kraju.',
    sections: [
      ['Gdzie zobaczę swojego Audio Twin w Spotify Wrapped 2026?', `<ol><li>Zaktualizuj Spotify i otwórz aplikację mobilną na koncie, na którym słuchasz muzyki w 2026 roku.</li><li>Na stronie głównej otwórz filtr Wrapped i dotknij „Twoje historie”. Jeśli filtra nie widać, przesuń palcem po filtrach.</li><li>Przejdź przez całe podsumowanie. Jeśli Spotify przypisało ci Audio Twin, pojawi się jako jedna z historii. Playlista z twoimi najczęściej słuchanymi utworami pokazuje tylko piosenki.</li></ol><p>Zobacz ${support('pl', 'spotify-wrapped', 'instrukcję Spotify, jak otworzyć Wrapped')}.</p>`],
      ['Wrapped jest, ale mojego Audio Twin nie widać', `<p>Według ${spotify('ogłoszenia Spotify o Audio Twin')} ta historia wymaga ukończenia 18 lat i połączenia z kimś z innego kraju. Nawet gdy przejrzysz wszystkie historie, brak samej karty nie mówi, dlaczego tak jest. Dopasowanie przypisuje wyłącznie Spotify.</p>`],
      ['Brakuje całego podsumowania Wrapped', `<p>Sprawdź ${support('pl', 'spotify-wrapped-eligibility', 'wymagania Spotify dotyczące Wrapped i urządzeń')}. Pomoc w otwarciu pełnego podsumowania znajdziesz w ${local('{home}spotify-wrapped-2026/', 'poradniku o Wrapped 2026')}.</p>`],
      ['Widziałem swojego Audio Twin, ale karta zniknęła', `<p>Otwórz ponownie swoje historie Wrapped w aplikacji. Jeśli masz zapisany zrzut ekranu, użyj ${local('{home}audio-twin-card-checklist/', 'listy kontrolnej kart')}, żeby sprawdzić, które wskazówki możesz wykorzystać. Wyszukiwarka porównuje wskazówki, które podajesz, i nie ma dostępu do twojego konta Spotify.</p>`],
      ['Zapisałem kartę, ale wyszukiwarka nie pokazuje dopasowania', '<p>Druga osoba mogła jeszcze nie wpisać swoich wskazówek albo dostępne wskazówki są zbyt niejednoznaczne. Otwórz swoje wyszukiwanie prywatnym linkiem i porównaj parę artystów albo podarowany utwór ze swoimi zrzutami ekranu. Nie udostępniaj swojego linku do wyszukiwania.</p>'],
    ],
  },
  tr: {
    title: 'Audio Twin Wrapped’da görünmüyor mu? Neye bakmalı',
    desc: 'Spotify Wrapped 2026’da Audio Twin yok mu? Mobil uygulamayı, yaş şartını ve eşleşme kurallarını kontrol et. Hikâye yoksa neler yapabileceğini öğren.',
    h1: 'Spotify Wrapped’da Audio Twin’im neden görünmüyor?',
    link: 'Audio Twin görünmüyor mu?',
    lede: 'Wrapped 2026’nı görüyorsun ama Audio Twin hikâyesi yoksa sana kimse atanmamış olabilir. Spotify için 18 yaşında ya da daha büyük olman ve başka bir ülkeden biriyle eşleşmen gerekiyor.',
    sections: [
      ['Spotify Wrapped 2026’da Audio Twin’imi nerede görürüm?', `<ol><li>Spotify’ı güncelle ve 2026’da kullandığın hesapla mobil uygulamayı aç.</li><li>Ana Sayfa’da Wrapped filtresini seç ve Hikâyelerin’e dokun. Filtre ekranın dışındaysa filtreleri yana kaydır.</li><li>Özetin tamamını dokunarak ilerle. Spotify sana bir Audio Twin atadıysa özetin içinde bir hikâye olarak çıkar.</li></ol><p>${support('tr-tr', 'spotify-wrapped', 'Spotify’ın Wrapped’ı açma yönergelerine')} bak.</p>`],
      ['Wrapped var ama Audio Twin’im görünmüyor', `<p>${spotify('Spotify’ın Audio Twin duyurusuna')} göre bu hikâye için hem 18 yaşında ya da daha büyük olmak hem de başka bir ülkeden biriyle eşleşmek gerekiyor. Tüm hikâyelere baktıysan, kartın olmaması nedenini göstermez. Eşleştirmeyi yalnızca Spotify yapar.</p>`],
      ['Wrapped özetinin tamamı yok', `<p>${support('tr-tr', 'spotify-wrapped-eligibility', 'Spotify’ın Wrapped uygunluk ve cihaz şartlarına')} bak. Özeti açmakta yardım için ${local('{home}spotify-wrapped-2026/', 'Wrapped 2026 rehberini')} izle.</p>`],
      ['Audio Twin’imi görmüştüm ama kart kayboldu', `<p>Uygulamada kendi Wrapped hikâyelerini yeniden aç. Ekran görüntüsü kaydettiysen hangi ipuçlarını kullanabileceğini görmek için ${local('{home}audio-twin-card-checklist/', 'kart kontrol listesine')} bak. Arama aracı senin verdiğin ipuçlarını karşılaştırır ve Spotify hesabına erişimi yoktur.</p>`],
      ['Kartımı kaydettim ama arama aracı eşleşme göstermiyor', '<p>Karşı taraf ipuçlarını henüz girmemiş olabilir ya da elimizdeki ipuçları fazla belirsiz olabilir. Mevcut aramanı özel bağlantınla yeniden aç ve sanatçı çiftini ya da hediye şarkıyı ekran görüntülerinle karşılaştır. Arama bağlantını kimseyle paylaşma.</p>'],
    ],
  },
};
