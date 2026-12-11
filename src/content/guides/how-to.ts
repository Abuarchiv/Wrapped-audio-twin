// The guide "How to find your Audio Twin", per language at <language>/audio-twin/.
// {home} becomes the home path of the language. What it says about Spotify is sourced: Spotify's newsroom
// (Audio Twin, 18 and over, another country), Spotify's support (Wrapped only in the mobile app) and TechCrunch (no contact).
import type { Locale } from '../../domain/locales.ts';
import { NEWSROOM } from './not-showing.ts';
import type { FaqGuide } from './types.ts';

const official = `<a class="textlink" href="${NEWSROOM}">Spotify Newsroom</a>`;
const PRESS = 'https://techcrunch.com/2026/12/02/someone-made-a-website-to-help-you-find-your-spotify-wrapped-audio-twin/';
const press = `<a class="textlink" href="${PRESS}" rel="noopener">TechCrunch</a>`;

// Per section: [question, HTML]. Section 4 (index 3) holds the steps; the button to add a card follows it.
export const HOW_TO: Record<Locale, FaqGuide> = {
  en: {
    title: 'How to find your Spotify Wrapped Audio Twin (2026)',
    desc: 'How to find your Audio Twin from Spotify Wrapped 2026: see which cards to save, how to enter the clues, and what to do while you wait for your twin.',
    h1: 'How to find your Spotify Wrapped Audio Twin',
    lede: 'Open Spotify Wrapped 2026 on your phone and save the Audio Twin profile and connection cards. Add the screenshots or type the clues into WrappedAudioTwin. If your twin adds their cards too, the finder can compare what each card says about the other person.',
    sections: [
      ['What is the Audio Twin in Spotify Wrapped?', `<p>It is a new part of Spotify Wrapped 2026, announced in the ${official}. Spotify picks one other listener whose year sounded like yours, in another country, and shows you a short profile of them. Only listeners aged 18 and over take part.</p>
      <p>You see your Audio Twin in your personal Wrapped in the Spotify app on your phone. The full Wrapped is not available on desktop or in the web player.</p>
      <p>Still looking for your recap? <a class="textlink" href="{home}spotify-wrapped-2026/">Open Spotify Wrapped 2026 on your phone</a>.</p>`],
      ['What do the Audio Twin cards tell you?', `<ul>
        <li><strong>Where:</strong> a place your twin is close to, for example “close to Barcelona, Spain”. That is a rough area, not necessarily their home town.</li>
        <li><strong>Who:</strong> their age, star sign, the time of day they usually listen, and the month they joined Spotify.</li>
        <li><strong>How you are connected:</strong> two artists that link you, the number of top artists you share, a shared genre and sometimes a shared song.</li>
        <li><strong>A song from their library:</strong> title, artist and how often your twin played it.</li>
      </ul>
      <p>Not every card shows every detail, and the wording depends on the language of your app.</p>`],
      ['Can you contact your Audio Twin on Spotify?', `<p>No. Spotify shows no name and no profile, and you cannot connect inside the app. Spotify told ${press} that the feature is built this way to protect user privacy.</p>`],
      ['How do I find my Spotify twin anyway?', `<p>Your twin got a Wrapped too. If you both put in your twin cards, the two can be compared.</p>
      <ol>
        <li>Open your Wrapped and take screenshots of the twin cards.</li>
        <li>Choose the screenshots: the card with the place and the connection card with the two artists. Your browser reads them itself, and the images never leave your device.</li>
        <li>Check the card that comes out and tap one button. Nothing is asked about you. Typing it in is still possible, if you prefer.</li>
        <li>Keep the link you get. There is no account and no password.</li>
        <li>When someone puts in a card that fits yours, you both see it and each say yes or no. A private chat opens only after two yeses.</li>
      </ol>
      <p>No twin yet? The People tab lists others who listen like you. Switch on “Show me to people like me” to see everyone and to be seen yourself. Say hi: if they say hi back, a private chat opens.</p>`],
      ['How do you know it is really your twin?', `<p>Similar taste is not enough: a lot of people are 27 and love the same artists. So we compare facts in both directions. What your card says about your twin has to fit the other person, and what their card says about their twin has to fit you.</p>
      <p>Rare details count most: the month they joined, the two artists on the connection card, the gifted song. You see field by field what fits, what nearly fits and what differs. Then you decide. If the result is not clear, we show nobody.</p>
      <p>Spotify has not said whether you are also your twin’s twin. If only one direction fits, we tell you so.</p>`],
      ['What if your twin is not here yet?', `<p>Then your card waits. You do not have to be here at the same time: your twin can type in their card next week and you can still match if the clues fit. Cards keep coming in every day, and your twin may add theirs later. Share your search image where your twin might see it. Your card is deleted after 180 days without a visit at the latest, or as soon as you delete it.</p>`],
      ['What happens to your data?', `<p>We store only what you type in. Nobody can browse the cards. There are no accounts and no ads. The only cookies keep your card and your language on this device; nothing tracks you. <a class="textlink" href="{home}#/privacy">Read the details</a>.</p>`],
    ],
  },
  de: {
    title: 'Spotify Wrapped Audio Twin finden: so geht’s (2026)',
    desc: 'So suchst du deinen Audio-Zwilling aus Spotify Wrapped 2026: Welche Karten du brauchst, welche Hinweise du einträgst und was passiert, wenn du noch wartest.',
    h1: 'So findest du deinen Spotify Wrapped Audio Twin',
    lede: 'Öffne Spotify Wrapped 2026 auf dem Handy und sichere die Profilkarte und die Verbindungskarte deines Audio Twins. Gib die Screenshots oder Hinweise bei WrappedAudioTwin ein. Sobald dein Twin seine Karten ebenfalls einträgt, kann der Finder die Hinweise in beide Richtungen prüfen.',
    sections: [
      ['Was ist der Audio Twin in Spotify Wrapped?', `<p>Ein neuer Teil von Spotify Wrapped 2026, angekündigt im ${official}. Spotify sucht einen anderen Menschen aus, dessen Jahr so klang wie deins, in einem anderen Land, und zeigt dir ein kurzes Profil. Dabei sind nur Hörerinnen und Hörer ab 18 Jahren.</p>
      <p>Deinen Audio Twin siehst du in deinem persönlichen Wrapped in der Spotify-App auf dem Handy. Am Computer und im Webplayer gibt es das vollständige Wrapped nicht.</p>
      <p>Suchst du noch deinen Jahresrückblick? <a class="textlink" href="{home}spotify-wrapped-2026/">So öffnest du Spotify Wrapped 2026 auf dem Handy</a>.</p>`],
      ['Was verraten die Audio-Twin-Karten?', `<ul>
        <li><strong>Wo:</strong> ein Ort, in dessen Nähe dein Twin ist, zum Beispiel „in der Nähe von Barcelona, Spanien“. Das ist eine grobe Gegend, nicht unbedingt der Wohnort.</li>
        <li><strong>Wer:</strong> Alter, Sternzeichen, die Tageszeit, zu der dein Twin meistens hört, und der Monat, seit dem er bei Spotify ist.</li>
        <li><strong>Was euch verbindet:</strong> zwei Künstler, die euch verknüpfen, die Zahl eurer gemeinsamen Top-Künstler, ein gemeinsames Genre und manchmal ein gemeinsamer Song.</li>
        <li><strong>Ein Song aus seiner Bibliothek:</strong> Titel, Künstler und wie oft dein Twin ihn gehört hat.</li>
      </ul>
      <p>Nicht jede Karte zeigt jedes Detail, und die Formulierungen hängen von der Sprache deiner App ab.</p>`],
      ['Kann man seinen Audio Twin bei Spotify anschreiben?', `<p>Nein. Spotify zeigt keinen Namen und kein Profil, und in der App könnt ihr euch nicht verbinden. Gegenüber ${press} erklärte Spotify, die Funktion sei so gebaut, um die Privatsphäre zu schützen.</p>`],
      ['Wie findest du deinen Audio Twin trotzdem?', `<p>Dein Twin hat auch ein Wrapped bekommen. Tragt ihr beide eure Twin-Karten ein, lassen sich die zwei Karten vergleichen.</p>
      <ol>
        <li>Öffne dein Wrapped und mach Screenshots von den Twin-Karten.</li>
        <li>Wähle die Screenshots aus: die Karte mit dem Ort und die Verbindungskarte mit den zwei Künstlern. Dein Browser liest sie selbst, die Bilder verlassen dein Gerät nicht.</li>
        <li>Prüf die Karte, die dabei herauskommt, und tipp auf einen Knopf. Über dich wird nichts gefragt. Abtippen geht weiterhin, wenn dir das lieber ist.</li>
        <li>Heb den Link auf, den du bekommst. Es gibt kein Konto und kein Passwort.</li>
        <li>Trägt jemand eine Karte ein, die zu deiner passt, seht ihr sie beide und sagt jeweils Ja oder Nein. Ein privater Chat öffnet sich erst nach zwei Ja.</li>
      </ol>
      <p>Noch kein Twin? Im Reiter „Leute“ siehst du andere, die ähnlich hören wie du. Schalt „Zeig mich Menschen wie mir“ ein, um alle zu sehen und selbst gesehen zu werden. Sag Hallo: Sagt die Person Hallo zurück, öffnet sich ein privater Chat.</p>`],
      ['Woher weißt du, dass es wirklich dein Twin ist?', `<p>Ein ähnlicher Geschmack reicht nicht: Viele Menschen sind 27 und lieben dieselben Künstler. Deshalb vergleichen wir Fakten in beide Richtungen. Was deine Karte über deinen Twin sagt, muss zu der anderen Person passen, und was deren Karte über ihren Twin sagt, muss zu dir passen.</p>
      <p>Seltene Details zählen am meisten: der Beitrittsmonat, die zwei Künstler der Verbindungskarte, der geschenkte Song. Du siehst Feld für Feld, was passt, was fast passt und was abweicht. Dann entscheidest du. Ist das Ergebnis nicht eindeutig, zeigen wir niemanden.</p>
      <p>Spotify hat nicht gesagt, ob du auch der Twin deines Twins bist. Passt nur eine Richtung, sagen wir dir das.</p>`],
      ['Was, wenn dein Twin noch nicht hier ist?', `<p>Dann wartet deine Karte. Ihr müsst nicht gleichzeitig hier sein: Dein Twin kann seine Karte nächste Woche eintragen, und ihr könnt euch finden, wenn die Hinweise passen. Jeden Tag kommen neue Karten dazu, und dein Twin trägt seine vielleicht erst später ein. Teil dein Suchbild dort, wo dein Twin es sehen könnte. Deine Karte wird spätestens nach 180 Tagen ohne Besuch gelöscht, oder sofort, wenn du sie löschst.</p>`],
      ['Was passiert mit deinen Daten?', `<p>Wir speichern nur, was du abtippst. Niemand kann Karten durchsuchen. Es gibt keine Konten und keine Werbung. Die einzigen Cookies halten deine Karte und deine Sprache auf diesem Gerät; nichts verfolgt dich. <a class="textlink" href="{home}#/privacy">Die Einzelheiten stehen im Datenschutz</a>.</p>`],
    ],
  },
  es: {
    title: 'Cómo encontrar a tu gemelo musical de Spotify Wrapped 2026',
    desc: 'Cómo encontrar a tu Audio Twin (gemelo musical) de Spotify Wrapped 2026: sin nombre y sin forma de saludar. Qué dicen las tarjetas y cómo pueden encontrarse.',
    h1: 'Cómo encontrar a tu Audio Twin de Spotify Wrapped',
    lede: 'Abre Spotify Wrapped 2026 en el móvil y guarda la tarjeta de perfil y la de conexión de tu Audio Twin. Añade las capturas o escribe las pistas en WrappedAudioTwin. Si tu gemelo musical añade sus tarjetas, el buscador puede comparar las pistas de los dos.',
    sections: [
      ['¿Qué es el Audio Twin de Spotify Wrapped?', `<p>Es una novedad de Spotify Wrapped 2026, anunciada en ${official}. Spotify elige a otra persona cuyo año sonó como el tuyo, en otro país, y te muestra un perfil breve. Solo participan oyentes de 18 años o más.</p>
      <p>Ves a tu Audio Twin en tu Wrapped personal, en la app de Spotify del móvil. El Wrapped completo no está disponible en el ordenador ni en el reproductor web.</p>`],
      ['¿Qué dicen las tarjetas del Audio Twin?', `<ul>
        <li><strong>Dónde:</strong> un lugar del que tu twin está cerca, por ejemplo «cerca de Barcelona, España». Es una zona aproximada, no necesariamente su ciudad.</li>
        <li><strong>Quién:</strong> su edad, su signo zodiacal, la hora del día en que suele escuchar y el mes en que se unió a Spotify.</li>
        <li><strong>Cómo están conectados:</strong> dos artistas que los unen, el número de artistas top que comparten, un género en común y a veces una canción en común.</li>
        <li><strong>Una canción de su biblioteca:</strong> título, artista y cuántas veces la escuchó tu twin.</li>
      </ul>
      <p>No todas las tarjetas muestran todos los detalles, y el texto depende del idioma de tu app.</p>`],
      ['¿Puedes escribirle a tu Audio Twin en Spotify?', `<p>No. Spotify no muestra nombre ni perfil, y no hay forma de conectar dentro de la app. Spotify dijo a ${press} que la función está hecha así para proteger la privacidad.</p>`],
      ['¿Cómo encontrar a tu Audio Twin de todos modos?', `<p>Tu twin también recibió su Wrapped. Si ambos escriben sus tarjetas del twin, las dos se pueden comparar.</p>
      <ol>
        <li>Abre tu Wrapped y haz capturas de las tarjetas del twin.</li>
        <li>Elige las capturas: la tarjeta con el lugar y la tarjeta de conexión con los dos artistas. Tu navegador las lee por sí mismo y las imágenes no salen de tu dispositivo.</li>
        <li>Revisa la tarjeta que sale y toca un botón. No se te pregunta nada sobre ti. Si lo prefieres, también puedes escribirla.</li>
        <li>Guarda el enlace que recibes. No hay cuenta ni contraseña.</li>
        <li>Cuando alguien añada una tarjeta que encaje con la tuya, ambos la ven y cada uno dice sí o no. El chat privado solo se abre después de dos síes.</li>
      </ol>
      <p>¿Todavía sin twin? La pestaña «Gente» muestra a otras personas que escuchan como tú. Activa «Mostrarme a gente como yo» para verlas a todas y para que te vean. Saluda: si te devuelven el saludo, se abre un chat privado.</p>`],
      ['¿Cómo sabes que de verdad es tu twin?', `<p>Un gusto parecido no basta: mucha gente tiene 27 años y ama a los mismos artistas. Por eso comparamos datos en ambas direcciones. Lo que tu tarjeta dice de tu twin tiene que encajar con la otra persona, y lo que su tarjeta dice de su twin tiene que encajar contigo.</p>
      <p>Los detalles poco comunes pesan más: el mes en que se unió, los dos artistas de la tarjeta de conexión, la canción regalada. Ves campo por campo qué coincide, qué casi coincide y qué no. Luego decides tú. Si el resultado no es claro, no mostramos a nadie.</p>
      <p>Spotify no ha dicho si tú también eres el twin de tu twin. Si solo encaja una dirección, te lo decimos.</p>`],
      ['¿Y si tu twin todavía no está aquí?', `<p>Entonces tu tarjeta espera. No hace falta estar aquí al mismo tiempo: tu twin puede escribir su tarjeta la semana que viene y podrán encontrarse si las pistas coinciden. Cada día llegan tarjetas nuevas, y puede que tu twin añada la suya más adelante. Comparte tu imagen de búsqueda donde tu twin pueda verla. Tu tarjeta se borra como máximo tras 180 días sin una visita, o en cuanto la borres tú.</p>`],
      ['¿Qué pasa con tus datos?', `<p>Solo guardamos lo que escribes. Nadie puede explorar las tarjetas. No hay cuentas ni publicidad. Las únicas cookies guardan tu tarjeta y tu idioma en este dispositivo; nada te rastrea. <a class="textlink" href="{home}#/privacy">Lee los detalles</a>.</p>`],
    ],
  },
  pt: {
    title: 'Como encontrar seu Audio Twin do Spotify Wrapped (2026)',
    desc: 'Como encontrar seu Audio Twin (gêmeo musical) da Retrospectiva Spotify Wrapped 2026: sem nome e sem jeito de dar oi. O que os cartões dizem e como se achar.',
    h1: 'Como encontrar seu Audio Twin do Spotify Wrapped',
    lede: 'Abra a Retrospectiva Spotify 2026 no celular e salve os cartões de perfil e de conexão do seu Audio Twin. Adicione as capturas ou digite as pistas no WrappedAudioTwin. Se seu gêmeo musical também adicionar os cartões dele, a ferramenta pode comparar as pistas dos dois.',
    sections: [
      ['O que é o Audio Twin do Spotify Wrapped?', `<p>É uma novidade do Spotify Wrapped 2026, anunciada no ${official}. O Spotify escolhe outra pessoa cujo ano soou como o seu, em outro país, e mostra um perfil curto dela. Só participam ouvintes com 18 anos ou mais.</p>
      <p>Você vê seu Audio Twin no seu Wrapped pessoal, no app do Spotify no celular. O Wrapped completo não está disponível no computador nem no player web.</p>`],
      ['O que os cartões do Audio Twin dizem?', `<ul>
        <li><strong>Onde:</strong> um lugar perto do qual seu twin está, por exemplo “perto de Barcelona, Espanha”. É uma região aproximada, não necessariamente a cidade dele.</li>
        <li><strong>Quem:</strong> idade, signo, o horário em que costuma ouvir e o mês em que entrou no Spotify.</li>
        <li><strong>Como vocês estão conectados:</strong> dois artistas que ligam vocês, o número de artistas favoritos em comum, um gênero em comum e às vezes uma música em comum.</li>
        <li><strong>Uma música da biblioteca dele:</strong> título, artista e quantas vezes seu twin ouviu.</li>
      </ul>
      <p>Nem todo cartão mostra todos os detalhes, e o texto depende do idioma do seu app.</p>`],
      ['Dá para falar com seu Audio Twin no Spotify?', `<p>Não. O Spotify não mostra nome nem perfil, e não há como se conectar dentro do app. O Spotify disse ao ${press} que o recurso foi feito assim para proteger a privacidade.</p>`],
      ['Como encontrar seu Audio Twin mesmo assim?', `<p>Seu twin também recebeu um Wrapped. Se vocês dois digitarem os cartões do twin, dá para comparar os dois.</p>
      <ol>
        <li>Abra seu Wrapped e faça capturas de tela dos cartões do twin.</li>
        <li>Escolha as capturas: o cartão com o lugar e o cartão de conexão com os dois artistas. Seu navegador lê tudo sozinho e as imagens não saem do seu aparelho.</li>
        <li>Confira o cartão que aparece e toque em um botão. Nada é perguntado sobre você. Se preferir, ainda dá para digitar.</li>
        <li>Guarde o link que você recebe. Não há conta nem senha.</li>
        <li>Quando alguém adicionar um cartão que combine com o seu, vocês dois veem e cada um diz sim ou não. O chat privado só abre depois de dois sins.</li>
      </ol>
      <p>Ainda sem twin? A aba “Pessoas” mostra quem ouve música como você. Ative “Me mostrar para gente como eu” para ver todo mundo e ser visto também. Diga oi: se a pessoa responder com um oi, um chat privado se abre.</p>`],
      ['Como saber se é mesmo o seu twin?', `<p>Gosto parecido não basta: muita gente tem 27 anos e ama os mesmos artistas. Por isso comparamos dados nas duas direções. O que seu cartão diz sobre seu twin precisa combinar com a outra pessoa, e o que o cartão dela diz sobre o twin dela precisa combinar com você.</p>
      <p>Detalhes raros pesam mais: o mês em que entrou, os dois artistas do cartão de conexão, a música de presente. Você vê campo por campo o que combina, o que quase combina e o que difere. Depois, você decide. Se o resultado não for claro, não mostramos ninguém.</p>
      <p>O Spotify não disse se você também é o twin do seu twin. Se só uma direção combinar, avisamos.</p>`],
      ['E se seu twin ainda não estiver aqui?', `<p>Então seu cartão espera. Vocês não precisam estar aqui ao mesmo tempo: seu twin pode digitar o cartão dele na semana que vem e vocês podem se encontrar se as pistas baterem. Todo dia chegam cartões novos, e seu twin pode adicionar o dele mais tarde. Compartilhe sua imagem de busca onde seu twin possa ver. Seu cartão é apagado no máximo após 180 dias sem uma visita, ou assim que você apagar.</p>`],
      ['O que acontece com seus dados?', `<p>Só guardamos o que você digita. Ninguém pode navegar pelos cartões. Não há contas nem anúncios. Os únicos cookies guardam seu cartão e seu idioma neste dispositivo; nada rastreia você. <a class="textlink" href="{home}#/privacy">Veja os detalhes</a>.</p>`],
    ],
  },
  fr: {
    title: 'Comment trouver ton Audio Twin Spotify Wrapped (2026)',
    desc: 'Comment trouver ton Audio Twin (jumeau musical) de Spotify Wrapped 2026\u00a0: ni nom ni moyen de dire bonjour. Ce que disent les cartes, et comment vous retrouver.',
    h1: 'Comment trouver ton Audio Twin Spotify Wrapped',
    lede: 'Ouvre Spotify Wrapped 2026 sur ton téléphone et garde les cartes de profil et de connexion de ton Audio Twin. Ajoute les captures ou saisis les indices sur WrappedAudioTwin. Si ton jumeau musical ajoute ses cartes, le site peut comparer vos indices dans les deux sens.',
    sections: [
      ['Qu’est-ce que l’Audio Twin de Spotify Wrapped ?', `<p>C’est une nouveauté de Spotify Wrapped 2026, annoncée dans le ${official}. Spotify choisit une autre personne dont l’année a sonné comme la tienne, dans un autre pays, et t’en montre un court profil. Seules les personnes de 18 ans et plus participent.</p>
      <p>Tu vois ton Audio Twin dans ton Wrapped personnel, dans l’appli Spotify sur ton téléphone. Le Wrapped complet n’existe ni sur ordinateur ni dans le lecteur web.</p>`],
      ['Que disent les cartes de l’Audio Twin ?', `<ul>
        <li><strong>Où :</strong> un lieu dont ton twin est proche, par exemple « près de Barcelone, Espagne ». C’est une zone approximative, pas forcément sa ville.</li>
        <li><strong>Qui :</strong> son âge, son signe astrologique, le moment de la journée où il écoute le plus et le mois de son inscription sur Spotify.</li>
        <li><strong>Ce qui vous relie :</strong> deux artistes qui vous relient, le nombre d’artistes préférés en commun, un genre en commun et parfois un titre en commun.</li>
        <li><strong>Un titre de sa bibliothèque :</strong> le titre, l’artiste et le nombre d’écoutes de ton twin.</li>
      </ul>
      <p>Toutes les cartes ne montrent pas tous les détails, et la formulation dépend de la langue de ton appli.</p>`],
      ['Peut-on écrire à son Audio Twin sur Spotify ?', `<p>Non. Spotify ne montre ni nom ni profil, et il n’y a aucun moyen de se connecter dans l’appli. Spotify a expliqué à ${press} que la fonction est conçue ainsi pour protéger la vie privée.</p>`],
      ['Comment trouver ton Audio Twin malgré tout ?', `<p>Ton twin a reçu son Wrapped lui aussi. Si vous recopiez tous les deux vos cartes, on peut les comparer.</p>
      <ol>
        <li>Ouvre ton Wrapped et fais des captures d’écran des cartes du twin.</li>
        <li>Choisis les captures : la carte avec le lieu et la carte de connexion avec les deux artistes. Ton navigateur les lit lui-même et les images ne quittent pas ton appareil.</li>
        <li>Vérifie la carte obtenue et touche un seul bouton. On ne te demande rien sur toi. Tu peux toujours la recopier, si tu préfères.</li>
        <li>Garde le lien que tu reçois. Il n’y a ni compte ni mot de passe.</li>
        <li>Quand quelqu’un ajoute une carte qui correspond à la tienne, vous la voyez tous les deux et chacun dit oui ou non. Le chat privé ne s’ouvre qu’après deux oui.</li>
      </ol>
      <p>Pas encore de twin ? L’onglet « Personnes » montre d’autres gens qui écoutent comme toi. Active « Me montrer aux gens comme moi » pour voir tout le monde et pour être vu. Dis salut : si l’on te répond salut, un chat privé s’ouvre.</p>`],
      ['Comment savoir si c’est vraiment ton twin ?', `<p>Des goûts proches ne suffisent pas : beaucoup de gens ont 27 ans et adorent les mêmes artistes. Nous comparons donc des faits dans les deux sens. Ce que ta carte dit de ton twin doit correspondre à l’autre personne, et ce que sa carte dit de son twin doit te correspondre.</p>
      <p>Les détails rares comptent le plus : le mois d’inscription, les deux artistes de la carte de connexion, le titre offert. Tu vois champ par champ ce qui correspond, ce qui correspond presque et ce qui diffère. Ensuite, c’est toi qui décides. Si le résultat n’est pas clair, nous ne montrons personne.</p>
      <p>Spotify n’a pas dit si tu es aussi le twin de ton twin. Si un seul sens correspond, nous te le disons.</p>`],
      ['Et si ton twin n’est pas encore là ?', `<p>Alors ta carte attend. Pas besoin d’être là en même temps : ton twin peut recopier sa carte la semaine prochaine et vous serez quand même réunis. De nouvelles cartes arrivent chaque jour, et ton twin ajoutera peut-être la sienne plus tard. Partage ton image de recherche là où ton twin pourrait la voir. Ta carte est supprimée au plus tard après 180 jours sans visite, ou dès que tu la supprimes.</p>`],
      ['Que deviennent tes données ?', `<p>Nous n’enregistrons que ce que tu saisis. Personne ne peut parcourir les cartes. Il n’y a ni comptes ni publicité. Les seuls cookies gardent ta carte et ta langue sur cet appareil ; rien ne te piste. <a class="textlink" href="{home}#/privacy">Lire les détails</a>.</p>`],
    ],
  },
  it: {
    title: 'Come trovare il tuo Audio Twin di Spotify Wrapped (2026)',
    desc: 'Scopri quali schede di Spotify Wrapped 2026 salvare, come inserire gli indizi e cosa fare se il tuo gemello musicale non ha ancora aggiunto le sue schede.',
    h1: 'Come trovare il tuo Audio Twin di Spotify Wrapped',
    lede: 'Apri Spotify Wrapped 2026 sul telefono e salva la scheda del profilo e quella con i due artisti che vi collegano. Aggiungi le immagini su WrappedAudioTwin oppure trascrivi gli indizi. Se anche il tuo gemello musicale inserisce le sue schede, il sito può confrontare i vostri indizi in entrambe le direzioni.',
    sections: [
      ['Cos’è l’Audio Twin in Spotify Wrapped?', `<p>È una novità di Spotify Wrapped 2026, annunciata nella ${official}. Spotify sceglie un altro ascoltatore il cui anno suona come il tuo, in un altro paese, e ti mostra un breve profilo. Partecipano solo gli ascoltatori dai 18 anni in su.</p>
      <p>Vedi il tuo Audio Twin nel tuo Wrapped personale, nell’app Spotify sul telefono. Il Wrapped completo non è disponibile su desktop né nel web player.</p>
      <p>Non trovi ancora il tuo riepilogo? <a class="textlink" href="{home}spotify-wrapped-2026/">Apri Spotify Wrapped 2026 sul telefono</a>.</p>`],
      ['Cosa dicono le schede dell’Audio Twin?', `<ul>
        <li><strong>Dove:</strong> un luogo vicino a cui si trova il tuo twin, per esempio «vicino a Barcellona, Spagna». È una zona approssimativa, non per forza la sua città.</li>
        <li><strong>Chi:</strong> la sua età, il segno zodiacale, il momento della giornata in cui ascolta di solito e il mese in cui si è iscritto a Spotify.</li>
        <li><strong>Come siete collegati:</strong> due artisti che vi collegano, il numero di artisti top in comune, un genere in comune e a volte una canzone in comune.</li>
        <li><strong>Una canzone dalla sua libreria:</strong> titolo, artista e quante volte il tuo twin l’ha ascoltata.</li>
      </ul>
      <p>Non tutte le schede mostrano ogni dettaglio, e le parole dipendono dalla lingua della tua app.</p>`],
      ['Puoi contattare il tuo Audio Twin su Spotify?', `<p>No. Spotify non mostra né un nome né un profilo, e nell’app non puoi metterti in contatto. Spotify ha detto a ${press} che la funzione è fatta così per proteggere la privacy degli utenti.</p>`],
      ['Come trovi comunque il tuo Audio Twin?', `<p>Anche il tuo twin ha ricevuto il suo Wrapped. Se inserite entrambi le vostre schede del twin, le due possono essere confrontate.</p>
      <ol>
        <li>Apri il tuo Wrapped e fai gli screenshot delle schede del twin.</li>
        <li>Scegli gli screenshot: la scheda con il luogo e la scheda di collegamento con i due artisti. Il tuo browser li legge da solo e le immagini non lasciano mai il tuo dispositivo.</li>
        <li>Controlla la scheda che ne esce e tocca un pulsante. Su di te non viene chiesto nulla. Se preferisci, puoi ancora scriverla a mano.</li>
        <li>Conserva il link che ricevi. Non c’è nessun account e nessuna password.</li>
        <li>Quando qualcuno inserisce una scheda che corrisponde alla tua, la vedete entrambi e ognuno dice sì o no. Una chat privata si apre solo dopo due sì.</li>
      </ol>
      <p>Ancora nessun twin? Nella sezione «Persone» vedi altre persone che ascoltano come te. Attiva «Mostrami alle persone come me» per vederle tutte e per essere visibile a tua volta. Saluta: se ti salutano a loro volta, si apre una chat privata.</p>`],
      ['Come capisci che è davvero il tuo twin?', `<p>Gusti simili non bastano: molte persone hanno 27 anni e amano gli stessi artisti. Per questo confrontiamo i fatti in entrambe le direzioni. Quello che dice la tua scheda sul tuo twin deve corrispondere all’altra persona, e quello che dice la sua scheda sul suo twin deve corrispondere a te.</p>
      <p>I dettagli rari contano di più: il mese di iscrizione, i due artisti della scheda di collegamento, la canzone regalata. Vedi campo per campo cosa coincide, cosa quasi coincide e cosa no. Poi decidi tu. Se il risultato non è chiaro, non mostriamo nessuno.</p>
      <p>Spotify non ha detto se tu sei anche il twin del tuo twin. Se corrisponde una sola direzione, te lo diciamo.</p>`],
      ['E se il tuo twin non è ancora qui?', `<p>Allora la tua scheda aspetta. Non dovete esserci nello stesso momento: il tuo twin può inserire la sua scheda la settimana prossima e potete comunque abbinarvi, se gli indizi coincidono. Ogni giorno arrivano nuove schede, e il tuo twin potrebbe aggiungere la sua più avanti. Condividi l’immagine della tua ricerca dove il tuo twin potrebbe vederla. La tua scheda viene eliminata al più tardi dopo 180 giorni senza una visita, oppure appena la elimini tu.</p>`],
      ['Che fine fanno i tuoi dati?', `<p>Salviamo solo ciò che scrivi tu. Nessuno può sfogliare le schede. Non ci sono account, cookie, pubblicità né tracciamento. <a class="textlink" href="{home}#/privacy">Leggi i dettagli</a>.</p>`],
    ],
  },
  nl: {
    title: 'Audio Twin vinden: zo vind je je Spotify-twin (2026)',
    desc: 'Zo vind je je Audio Twin (muzikale tweeling) uit Spotify Wrapped 2026: geen naam, geen manier om hallo te zeggen. Wat de kaarten tonen en hoe je elkaar toch vindt.',
    h1: 'Zo vind je je Spotify Wrapped Audio Twin',
    lede: 'Open Spotify Wrapped 2026 op je telefoon en bewaar de profielkaart en de verbindingskaart van je Audio Twin. Voeg de screenshots toe aan WrappedAudioTwin of typ de aanwijzingen over. Als je muzikale tweeling ook kaarten toevoegt, kan de site de aanwijzingen van jullie allebei vergelijken.',
    sections: [
      ['Wat is de Audio Twin in Spotify Wrapped?', `<p>Het is een nieuw onderdeel van Spotify Wrapped 2026, aangekondigd in de ${official}. Spotify kiest één andere luisteraar in een ander land wiens jaar klonk als het jouwe, en laat je een kort profiel van die persoon zien. Alleen luisteraars van 18 jaar en ouder doen mee.</p>
      <p>Je ziet je Audio Twin in je persoonlijke Wrapped in de Spotify-app op je telefoon. De volledige Wrapped is er niet op desktop of in de webspeler.</p>
      <p>Zoek je je overzicht nog? <a class="textlink" href="{home}spotify-wrapped-2026/">Open Spotify Wrapped 2026 op je telefoon</a>.</p>`],
      ['Wat vertellen de Audio Twin-kaarten je?', `<ul>
        <li><strong>Waar:</strong> een plek in de buurt van je twin, bijvoorbeeld “in de buurt van Barcelona, Spanje”. Dat is een ruim gebied, niet per se de woonplaats.</li>
        <li><strong>Wie:</strong> leeftijd, sterrenbeeld, het moment van de dag waarop je twin meestal luistert en de maand waarin die persoon zich bij Spotify aanmeldde.</li>
        <li><strong>Hoe jullie verbonden zijn:</strong> twee artiesten die jullie verbinden, het aantal topartiesten dat jullie delen, een gedeeld genre en soms een gedeeld nummer.</li>
        <li><strong>Een nummer uit hun bibliotheek:</strong> titel, artiest en hoe vaak je twin het draaide.</li>
      </ul>
      <p>Niet elke kaart toont alle details, en de formulering hangt af van de taal van je app.</p>`],
      ['Kun je contact opnemen met je Audio Twin op Spotify?', `<p>Nee. Spotify toont geen naam en geen profiel, en je kunt in de app geen contact leggen. Spotify vertelde ${press} dat de functie zo is gebouwd om de privacy van gebruikers te beschermen.</p>`],
      ['Hoe vind je je Audio Twin dan toch?', `<p>Je twin heeft ook een Wrapped gekregen. Voeren jullie allebei jullie twinkaarten in, dan kunnen de twee worden vergeleken.</p>
      <ol>
        <li>Open je Wrapped en maak screenshots van de twinkaarten.</li>
        <li>Kies de screenshots: de kaart met de plaats en de verbindingskaart met de twee artiesten. Je browser leest ze zelf en de afbeeldingen verlaten je apparaat nooit.</li>
        <li>Controleer de kaart die eruit komt en tik op één knop. Over jezelf wordt niets gevraagd. Intypen kan nog steeds, als je dat liever doet.</li>
        <li>Bewaar de link die je krijgt. Er is geen account en geen wachtwoord.</li>
        <li>Vult iemand een kaart in die bij de jouwe past, dan zien jullie dat allebei en zegt ieder ja of nee. Pas na twee keer ja gaat er een privéchat open.</li>
      </ol>
      <p>Nog geen twin? Op het tabblad “Mensen” zie je anderen die net als jij luisteren. Zet “Toon mij aan mensen zoals ik” aan om iedereen te zien en zelf gezien te worden. Zeg hallo: zegt die persoon hallo terug, dan gaat er een privéchat open.</p>`],
      ['Hoe weet je dat het echt je twin is?', `<p>Een vergelijkbare smaak is niet genoeg: veel mensen zijn 27 en houden van dezelfde artiesten. Daarom vergelijken we feiten in beide richtingen. Wat jouw kaart over je twin zegt, moet bij de ander passen, en wat hun kaart over hun twin zegt, moet bij jou passen.</p>
      <p>Zeldzame details tellen het zwaarst: de maand van aanmelden, de twee artiesten op de verbindingskaart, het cadeaunummer. Je ziet per veld wat klopt, wat bijna klopt en wat verschilt. Daarna beslis jij. Is de uitkomst niet duidelijk, dan tonen we niemand.</p>
      <p>Spotify heeft niet gezegd of jij ook de twin van je twin bent. Past maar één richting, dan laten we dat weten.</p>`],
      ['Wat als je twin er nog niet is?', `<p>Dan wacht je kaart. Jullie hoeven niet tegelijk hier te zijn: je twin kan volgende week de kaart invullen en jullie kunnen nog steeds matchen als de aanwijzingen kloppen. Er komen elke dag kaarten bij, en je twin voegt de zijne misschien pas later toe. Deel je zoekafbeelding op een plek waar je twin hem kan zien. Je kaart wordt uiterlijk na 180 dagen zonder bezoek verwijderd, of zodra je hem zelf verwijdert.</p>`],
      ['Wat gebeurt er met je gegevens?', `<p>We slaan alleen op wat je zelf invult. Niemand kan door de kaarten bladeren. Er zijn geen accounts, geen cookies, geen advertenties en geen tracking. <a class="textlink" href="{home}#/privacy">Lees de details</a>.</p>`],
    ],
  },
  pl: {
    title: 'Jak znaleźć swojego Audio Twin ze Spotify Wrapped (2026)',
    desc: 'Jak znaleźć Audio Twin (muzyczny bliźniak) ze Spotify Wrapped 2026: bez imienia i bez możliwości napisania „cześć”. Co mówią karty i jak się odnaleźć.',
    h1: 'Jak znaleźć swojego Audio Twin ze Spotify Wrapped',
    lede: 'Otwórz Spotify Wrapped 2026 w telefonie i zapisz kartę profilu oraz kartę pokazującą, co łączy cię z Audio Twin. Dodaj zrzuty do WrappedAudioTwin albo przepisz wskazówki. Jeśli druga osoba też doda swoje karty, narzędzie może porównać wskazówki z obu stron.',
    sections: [
      ['Czym jest Audio Twin w Spotify Wrapped?', `<p>To nowość w Spotify Wrapped 2026, ogłoszona w ${official}. Spotify wybiera inną osobę z innego kraju, której rok brzmiał podobnie do twojego, i pokazuje ci jej krótki profil. W zabawie biorą udział tylko osoby, które skończyły 18 lat.</p>
      <p>Swojego Audio Twin zobaczysz we własnym Wrapped, w aplikacji Spotify na telefonie. Pełny Wrapped nie jest dostępny na komputerze ani w odtwarzaczu internetowym.</p>
      <p>Wciąż szukasz swojego podsumowania? <a class="textlink" href="{home}spotify-wrapped-2026/">Otwórz Spotify Wrapped 2026 na telefonie</a>.</p>`],
      ['Co mówią karty Audio Twin?', `<ul>
        <li><strong>Gdzie:</strong> miejsce, w pobliżu którego jest twój twin, na przykład „w pobliżu Barcelony, Hiszpania”. To przybliżony obszar, niekoniecznie jego miasto.</li>
        <li><strong>Kto:</strong> wiek, znak zodiaku, pora dnia, o której zwykle słucha, i miesiąc, w którym dołączył do Spotify.</li>
        <li><strong>Co was łączy:</strong> dwóch artystów, którzy was łączą, liczba wspólnych topowych artystów, wspólny gatunek, a czasem wspólny utwór.</li>
        <li><strong>Utwór z jego biblioteki:</strong> tytuł, wykonawca i to, ile razy twój twin go odtworzył.</li>
      </ul>
      <p>Nie każda karta pokazuje wszystkie szczegóły, a sformułowania zależą od języka twojej aplikacji.</p>`],
      ['Czy w Spotify można skontaktować się ze swoim Audio Twin?', `<p>Nie. Spotify nie pokazuje ani imienia, ani profilu i w aplikacji nie da się nawiązać kontaktu. Spotify przekazało serwisowi ${press}, że funkcja jest tak zbudowana, by chronić prywatność użytkowników.</p>`],
      ['Jak mimo to znaleźć swojego Audio Twin?', `<p>Twój twin też dostał swój Wrapped. Jeśli oboje dodacie swoje karty twina, można je porównać.</p>
      <ol>
        <li>Otwórz swój Wrapped i zrób zrzuty ekranu kart twina.</li>
        <li>Wybierz zrzuty ekranu: kartę z miejscem i kartę połączenia z dwoma artystami. Przeglądarka odczyta je sama, a obrazy nie opuszczą twojego urządzenia.</li>
        <li>Sprawdź powstałą kartę i stuknij jeden przycisk. O tobie nic się nie pyta. Wpisanie ręcznie nadal jest możliwe, jeśli wolisz.</li>
        <li>Zachowaj otrzymany link. Nie ma konta ani hasła.</li>
        <li>Gdy ktoś doda kartę, która pasuje do twojej, oboje to zobaczycie i każde z was odpowie „tak” albo „nie”. Prywatny czat otwiera się dopiero po dwóch „tak”.</li>
      </ol>
      <p>Jeszcze bez twina? W zakładce „Ludzie” zobaczysz innych, którzy słuchają podobnie jak ty. Włącz „Pokaż mnie osobom takim jak ja”, żeby widzieć wszystkich i samemu być widocznym. Przywitaj się: jeśli ktoś odpowie „cześć”, otworzy się prywatny czat.</p>`],
      ['Skąd wiadomo, że to naprawdę twój twin?', `<p>Podobny gust to za mało: mnóstwo osób ma 27 lat i uwielbia tych samych artystów. Dlatego porównujemy fakty w obu kierunkach. To, co twoja karta mówi o twoim twinie, musi pasować do tej drugiej osoby, a to, co jej karta mówi o jej twinie, musi pasować do ciebie.</p>
      <p>Największe znaczenie mają rzadkie szczegóły: miesiąc dołączenia, dwaj artyści z karty połączenia, podarowany utwór. Widzisz pole po polu, co pasuje, co prawie pasuje, a co się różni. Potem to ty decydujesz. Jeśli wynik nie jest jednoznaczny, nikogo nie pokazujemy.</p>
      <p>Spotify nie powiedziało, czy ty też jesteś twinem swojego twina. Jeśli pasuje tylko jeden kierunek, mówimy ci o tym.</p>`],
      ['Co, jeśli twojego twina jeszcze tu nie ma?', `<p>Wtedy twoja karta czeka. Nie musicie być tu w tym samym czasie: twój twin może wpisać swoją kartę w przyszłym tygodniu i nadal możecie się dopasować, jeśli wskazówki się zgadzają. Każdego dnia przybywa nowych kart, a twój twin może dodać swoją później. Udostępnij swój obraz wyszukiwania tam, gdzie twój twin może go zobaczyć. Twoja karta zostaje usunięta najpóźniej po 180 dniach bez wizyty albo od razu, gdy ją usuniesz.</p>`],
      ['Co dzieje się z twoimi danymi?', `<p>Zapisujemy tylko to, co wpiszesz. Nikt nie może przeglądać kart. Nie ma kont, plików cookie, reklam ani śledzenia. <a class="textlink" href="{home}#/privacy">Przeczytaj szczegóły</a>.</p>`],
    ],
  },
  tr: {
    title: 'Spotify Wrapped Audio Twin (ses ikizi) nasıl bulunur? (2026)',
    desc: 'Spotify Wrapped 2026 Audio Twin’ini, yani ses ikizini nasıl bulursun? İsim de yok, merhaba demenin yolu da. Kartlar ne söylüyor ve birbirinizi nasıl bulabilirsiniz?',
    h1: 'Spotify Wrapped Audio Twin (ses ikizi) nasıl bulunur?',
    lede: 'Telefonunda Spotify Wrapped 2026’yı açıp Audio Twin profil kartının ve bağlantı kartının ekran görüntülerini al. Görüntüleri WrappedAudioTwin’e ekle veya ipuçlarını yaz. Ses ikizin de kendi kartlarını eklerse site ikinizin ipuçlarını karşılaştırabilir.',
    sections: [
      ['Spotify Wrapped’daki Audio Twin nedir?', `<p>Spotify Wrapped 2026’nın yeni bir parçası, ${official} üzerinden duyuruldu. Spotify, yılı seninkine benzer geçen, başka bir ülkeden bir dinleyici seçiyor ve sana onun kısa bir profilini gösteriyor. Yalnızca 18 yaşında ve daha büyük dinleyiciler katılıyor.</p>
      <p>Audio Twin’ini telefonundaki Spotify uygulamasında, kişisel Wrapped’ında görürsün. Wrapped’ın tamamı masaüstünde ya da web oynatıcıda yok.</p>
      <p>Özetini hâlâ bulamadın mı? <a class="textlink" href="{home}spotify-wrapped-2026/">Spotify Wrapped 2026’yı telefonunda aç</a>.</p>`],
      ['Audio Twin kartları ne söylüyor?', `<ul>
        <li><strong>Nerede:</strong> ikizinin yakınında olduğu bir yer, örneğin “Barselona, İspanya yakınında”. Bu yaklaşık bir bölge, mutlaka yaşadığı şehir değil.</li>
        <li><strong>Kim:</strong> yaşı, burcu, günün hangi saatinde en çok dinlediği ve Spotify’a katıldığı ay.</li>
        <li><strong>Nasıl bağlısınız:</strong> sizi birbirine bağlayan iki sanatçı, ortak en çok dinlenen sanatçıların sayısı, ortak bir tür ve bazen ortak bir şarkı.</li>
        <li><strong>Kitaplığından bir şarkı:</strong> ikizinin şarkısı, sanatçısı ve kaç kez dinlediği.</li>
      </ul>
      <p>Her kart her ayrıntıyı göstermez ve ifadeler uygulamanın diline göre değişir.</p>`],
      ['Spotify’da Audio Twin’inle iletişime geçebilir misin?', `<p>Hayır. Spotify ne isim ne de profil gösteriyor ve uygulamanın içinde bağlanamıyorsun. Spotify, ${press} sitesine özelliğin gizliliği korumak için böyle tasarlandığını söyledi.</p>`],
      ['Peki Audio Twin’ini yine de nasıl bulursun?', `<p>İkizin de bir Wrapped aldı. İkiniz de ikiz kartlarınızı eklerseniz ikisi karşılaştırılabilir.</p>
      <ol>
        <li>Wrapped’ını aç ve ikiz kartlarının ekran görüntüsünü al.</li>
        <li>Ekran görüntülerini seç: yerin yazdığı kart ve iki sanatçının olduğu bağlantı kartı. Tarayıcın bunları kendisi okur ve görseller cihazından çıkmaz.</li>
        <li>Ortaya çıkan kartı kontrol et ve tek bir düğmeye dokun. Senin hakkında hiçbir şey sorulmaz. İstersen yine de elle yazabilirsin.</li>
        <li>Aldığın bağlantıyı sakla. Hesap da şifre de yok.</li>
        <li>Biri seninkine uyan bir kart eklediğinde ikiniz de görürsünüz ve her biriniz evet ya da hayır dersiniz. Özel sohbet ancak iki evetten sonra açılır.</li>
      </ol>
      <p>Henüz ikizin yok mu? “Kişiler” sekmesi senin gibi dinleyen diğer insanları gösterir. Herkesi görmek ve görünür olmak için “Beni benim gibilere göster” seçeneğini aç. Merhaba de: karşındaki de merhaba derse özel bir sohbet açılır.</p>`],
      ['Gerçekten ikizin olduğunu nasıl anlarsın?', `<p>Benzer müzik zevki yetmez: pek çok kişi 27 yaşında ve aynı sanatçıları seviyor. O yüzden gerçekleri iki yönde karşılaştırıyoruz. Kartının ikizin hakkında söylediği karşı kişiye uymalı, onun kartının kendi ikizi hakkında söylediği de sana.</p>
      <p>En çok nadir ayrıntılar sayılır: katıldığı ay, bağlantı kartındaki iki sanatçı, hediye şarkı. Alan alan neyin uyduğunu, neyin neredeyse uyduğunu ve neyin farklı olduğunu görürsün. Sonra karar sen verirsin. Sonuç net değilse kimseyi göstermeyiz.</p>
      <p>Spotify, senin de ikizinin ikizi olup olmadığını söylemedi. Yalnızca bir yön uyuyorsa bunu sana söyleriz.</p>`],
      ['İkizin henüz burada değilse ne olur?', `<p>O zaman kartın bekler. Aynı anda burada olmanız gerekmiyor: ikizin kartını gelecek hafta da girebilir ve ipuçları uyuyorsa yine eşleşebilirsiniz. Her gün yeni kartlar ekleniyor; ikizin de kendininkini daha sonra ekleyebilir. Arama görselini ikizinin görebileceği yerlerde paylaş. Kartın en geç 180 gün ziyaret edilmezse ya da sen sildiğin anda silinir.</p>`],
      ['Verilerine ne olur?', `<p>Yalnızca yazdıklarını saklarız. Kartlara kimse göz atamaz. Hesap, çerez, reklam ve takip yok. <a class="textlink" href="{home}#/privacy">Ayrıntıları oku</a>.</p>`],
    ],
  },
};
