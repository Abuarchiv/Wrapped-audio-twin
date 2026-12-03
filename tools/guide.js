// Die Ratgeber-Seite "So findest du deinen Audio Twin", je Sprache unter <Sprache>/audio-twin/.
// Nur für den Bau (tools/build-pages.js): Der Text steht fertig im HTML, die App lässt ihn stehen.
// {home} wird zur Startadresse der Sprache. Was hier über Spotify steht, ist belegt: Spotifys Newsroom
// (Audio Twin, ab 18, anderes Land), Spotifys Hilfe (Wrapped nur in der mobilen App) und TechCrunch (kein Kontakt).
import { NEWSROOM } from './missing-guide.js';
const official = `<a class="textlink" href="${NEWSROOM}">Spotify Newsroom</a>`;
export const GUIDE_SLUG = 'audio-twin/';
const PRESS = 'https://techcrunch.com/2026/12/02/someone-made-a-website-to-help-you-find-your-spotify-wrapped-audio-twin/';
const press = `<a class="textlink" href="${PRESS}" rel="noopener">TechCrunch</a>`;

// Je Abschnitt: [Frage, HTML]. Abschnitt 4 (Index 3) sind die Schritte; danach folgt der Knopf zum Eintragen.
export const GUIDE = {
  en: {
    title: 'How to find your Spotify Wrapped Audio Twin (2026)',
    desc: 'Spotify Wrapped 2026 shows your Audio Twin, but no name and no way to say hi. What the cards tell you, and how two people can still find each other.',
    h1: 'How to find your Spotify Wrapped Audio Twin',
    lede: 'Wrapped 2026 pairs you with one listener somewhere else in the world. It tells you a few things about them. It doesn’t tell you who they are, and there is no button to say hi. Here is what you can do with your cards.',
    sections: [
      ['What is the Audio Twin in Spotify Wrapped?', `<p>It is a new part of Spotify Wrapped 2026, announced in the ${official}. Spotify picks one other listener whose year sounded like yours, in another country, and shows you a short profile of them. Only listeners aged 18 and over take part.</p>
      <p>You see your Audio Twin in your personal Wrapped in the Spotify app on your phone. The full Wrapped is not available on desktop or in the web player.</p>`],
      ['What do the Audio Twin cards tell you?', `<ul>
        <li><strong>Where:</strong> a place your twin is close to, for example “close to Barcelona, Spain”. That is a rough area, not necessarily their home town.</li>
        <li><strong>Who:</strong> their age, star sign, the time of day they usually listen, and the month they joined Spotify.</li>
        <li><strong>How you are connected:</strong> two artists that link you, the number of top artists you share, a shared genre and sometimes a shared song.</li>
        <li><strong>A song from their library:</strong> title, artist and how often your twin played it.</li>
      </ul>
      <p>Not every card shows every detail, and the wording depends on the language of your app.</p>`],
      ['Can you contact your Audio Twin on Spotify?', `<p>No. Spotify shows no name and no profile, and you cannot connect inside the app. Spotify told ${press} that the feature is built this way to protect user privacy.</p>`],
      ['How do you find your Audio Twin anyway?', `<p>Your twin got a Wrapped too. If you both type in your twin cards, the two can be compared.</p>
      <ol>
        <li>Open your Wrapped and take screenshots of the twin cards.</li>
        <li>Type in what they say about your twin. Or choose the screenshots: your browser reads them itself, and the images never leave your device.</li>
        <li>Describe yourself the way Spotify knows you: country, rough location, age and star sign.</li>
        <li>Keep the link you get. There is no account and no password.</li>
        <li>When someone types in a card that fits yours, you both see it and each say yes or no. Contact details open only after two yeses.</li>
      </ol>`],
      ['How do you know it is really your twin?', `<p>Similar taste is not enough: a lot of people are 27 and love the same artists. So we compare facts in both directions. What your card says about your twin has to fit the other person, and what their card says about their twin has to fit you.</p>
      <p>Rare details count most: the month they joined, the two artists on the connection card, the gifted song. You see field by field what fits, what nearly fits and what differs. Then you decide. If the result is not clear, we show nobody.</p>
      <p>Spotify has not said whether you are also your twin’s twin. If only one direction fits, we tell you so.</p>`],
      ['What if your twin is not here yet?', `<p>Then your card waits. You do not have to be here at the same time: your twin can type in their card next week and you can still match if the clues fit. This site is new, so few cards are in yet. Share your search image where your twin might see it. Your card is deleted 180 days after the last change at the latest, or as soon as you delete it.</p>`],
      ['What happens to your data?', `<p>We store only what you type in. Nobody can browse the cards. There are no accounts, no cookies, no ads and no tracking. <a class="textlink" href="{home}#/datenschutz">Read the details</a>.</p>`],
      ['Is this an official Spotify site?', `<p>No. Wrapped Audio Twin is an independent fan project and is not affiliated with Spotify. Spotify and Wrapped are trademarks of Spotify AB.</p>`],
    ],
  },
  de: {
    title: 'Spotify Wrapped Audio Twin finden: so geht’s (2026)',
    desc: 'Spotify Wrapped 2026 zeigt dir deinen Audio Twin, aber keinen Namen und keinen Weg, Hallo zu sagen. Was die Karten verraten und wie ihr euch trotzdem findet.',
    h1: 'So findest du deinen Spotify Wrapped Audio Twin',
    lede: 'Wrapped 2026 stellt dir einen Menschen vor, der irgendwo anders auf der Welt hört wie du. Du erfährst ein paar Dinge über ihn. Wer es ist, erfährst du nicht, und einen Knopf zum Hallo-Sagen gibt es nicht. Das kannst du mit deinen Karten anfangen.',
    sections: [
      ['Was ist der Audio Twin in Spotify Wrapped?', `<p>Ein neuer Teil von Spotify Wrapped 2026, angekündigt im ${official}. Spotify sucht einen anderen Menschen aus, dessen Jahr so klang wie deins, in einem anderen Land, und zeigt dir ein kurzes Profil. Dabei sind nur Hörerinnen und Hörer ab 18 Jahren.</p>
      <p>Deinen Audio Twin siehst du in deinem persönlichen Wrapped in der Spotify-App auf dem Handy. Am Computer und im Webplayer gibt es das vollständige Wrapped nicht.</p>`],
      ['Was verraten die Audio-Twin-Karten?', `<ul>
        <li><strong>Wo:</strong> ein Ort, in dessen Nähe dein Twin ist, zum Beispiel „in der Nähe von Barcelona, Spanien“. Das ist eine grobe Gegend, nicht unbedingt der Wohnort.</li>
        <li><strong>Wer:</strong> Alter, Sternzeichen, die Tageszeit, zu der dein Twin meistens hört, und der Monat, seit dem er bei Spotify ist.</li>
        <li><strong>Was euch verbindet:</strong> zwei Artists, die euch verknüpfen, die Zahl eurer gemeinsamen Top-Artists, ein gemeinsames Genre und manchmal ein gemeinsamer Song.</li>
        <li><strong>Ein Song aus seiner Bibliothek:</strong> Titel, Artist und wie oft dein Twin ihn gehört hat.</li>
      </ul>
      <p>Nicht jede Karte zeigt jedes Detail, und die Formulierungen hängen von der Sprache deiner App ab.</p>`],
      ['Kann man seinen Audio Twin bei Spotify anschreiben?', `<p>Nein. Spotify zeigt keinen Namen und kein Profil, und in der App könnt ihr euch nicht verbinden. Gegenüber ${press} erklärte Spotify, die Funktion sei so gebaut, um die Privatsphäre zu schützen.</p>`],
      ['Wie findest du deinen Audio Twin trotzdem?', `<p>Dein Twin hat auch ein Wrapped bekommen. Tippt ihr beide eure Twin-Karten ab, lassen sich die zwei Karten vergleichen.</p>
      <ol>
        <li>Öffne dein Wrapped und mach Screenshots von den Twin-Karten.</li>
        <li>Tipp ab, was sie über deinen Twin sagen. Oder wähle die Screenshots aus: Dein Browser liest sie selbst, die Bilder verlassen dein Gerät nicht.</li>
        <li>Beschreib dich so, wie Spotify dich kennt: Land, ungefährer Ort, Alter und Sternzeichen.</li>
        <li>Heb den Link auf, den du bekommst. Es gibt kein Konto und kein Passwort.</li>
        <li>Tippt jemand eine Karte ab, die zu deiner passt, seht ihr sie beide und sagt jeweils Ja oder Nein. Der Kontakt öffnet sich erst nach zwei Ja.</li>
      </ol>`],
      ['Woher weißt du, dass es wirklich dein Twin ist?', `<p>Ein ähnlicher Geschmack reicht nicht: Viele Menschen sind 27 und lieben dieselben Artists. Deshalb vergleichen wir Fakten in beide Richtungen. Was deine Karte über deinen Twin sagt, muss zu der anderen Person passen, und was deren Karte über ihren Twin sagt, muss zu dir passen.</p>
      <p>Seltene Details zählen am meisten: der Beitrittsmonat, die zwei Artists der Verbindungskarte, der geschenkte Song. Du siehst Feld für Feld, was passt, was fast passt und was abweicht. Dann entscheidest du. Ist das Ergebnis nicht eindeutig, zeigen wir niemanden.</p>
      <p>Spotify hat nicht gesagt, ob du auch der Twin deines Twins bist. Passt nur eine Richtung, sagen wir dir das.</p>`],
      ['Was, wenn dein Twin noch nicht hier ist?', `<p>Dann wartet deine Karte. Ihr müsst nicht gleichzeitig hier sein: Dein Twin kann seine Karte nächste Woche abtippen, und ihr könnt euch finden, wenn die Hinweise passen. Die Seite ist neu, es sind also noch wenige Karten da. Teil dein Suchbild dort, wo dein Twin es sehen könnte. Deine Karte wird spätestens 180 Tage nach der letzten Änderung gelöscht, oder sofort, wenn du sie löschst.</p>`],
      ['Was passiert mit deinen Daten?', `<p>Wir speichern nur, was du abtippst. Niemand kann Karten durchsuchen. Es gibt keine Konten, keine Cookies, keine Werbung und kein Tracking. <a class="textlink" href="{home}#/datenschutz">Die Einzelheiten stehen im Datenschutz</a>.</p>`],
      ['Ist das eine offizielle Spotify-Seite?', `<p>Nein. Wrapped Audio Twin ist ein unabhängiges Fan-Projekt und steht in keiner Verbindung zu Spotify. Spotify und Wrapped sind Marken der Spotify AB.</p>`],
    ],
  },
  es: {
    title: 'Cómo encontrar a tu Audio Twin de Spotify Wrapped (2026)',
    desc: 'Spotify Wrapped 2026 te muestra a tu Audio Twin, pero sin nombre y sin forma de saludar. Qué dicen las tarjetas y cómo pueden encontrarse igualmente.',
    h1: 'Cómo encontrar a tu Audio Twin de Spotify Wrapped',
    lede: 'Wrapped 2026 te presenta a una persona que escucha como tú en otro lugar del mundo. Te cuenta algunas cosas sobre ella. No te dice quién es, y no hay ningún botón para saludar. Esto es lo que puedes hacer con tus tarjetas.',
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
        <li>Escribe lo que dicen sobre tu twin. O elige las capturas: tu navegador las lee por sí mismo y las imágenes no salen de tu dispositivo.</li>
        <li>Descríbete como te conoce Spotify: país, lugar aproximado, edad y signo zodiacal.</li>
        <li>Guarda el enlace que recibes. No hay cuenta ni contraseña.</li>
        <li>Cuando alguien escriba una tarjeta que encaje con la tuya, ambos la ven y cada uno dice sí o no. El contacto solo se abre después de dos síes.</li>
      </ol>`],
      ['¿Cómo sabes que de verdad es tu twin?', `<p>Un gusto parecido no basta: mucha gente tiene 27 años y ama a los mismos artistas. Por eso comparamos datos en ambas direcciones. Lo que tu tarjeta dice de tu twin tiene que encajar con la otra persona, y lo que su tarjeta dice de su twin tiene que encajar contigo.</p>
      <p>Los detalles poco comunes pesan más: el mes en que se unió, los dos artistas de la tarjeta de conexión, la canción regalada. Ves campo por campo qué coincide, qué casi coincide y qué no. Luego decides tú. Si el resultado no es claro, no mostramos a nadie.</p>
      <p>Spotify no ha dicho si tú también eres el twin de tu twin. Si solo encaja una dirección, te lo decimos.</p>`],
      ['¿Y si tu twin todavía no está aquí?', `<p>Entonces tu tarjeta espera. No hace falta estar aquí al mismo tiempo: tu twin puede escribir su tarjeta la semana que viene y podrán encontrarse si las pistas coinciden. El sitio es nuevo, así que todavía hay pocas tarjetas. Comparte tu imagen de búsqueda donde tu twin pueda verla. Tu tarjeta se borra como máximo 180 días después del último cambio, o en cuanto la borres tú.</p>`],
      ['¿Qué pasa con tus datos?', `<p>Solo guardamos lo que escribes. Nadie puede explorar las tarjetas. No hay cuentas, ni cookies, ni publicidad, ni rastreo. <a class="textlink" href="{home}#/datenschutz">Lee los detalles</a>.</p>`],
      ['¿Es un sitio oficial de Spotify?', `<p>No. Wrapped Audio Twin es un proyecto de fans independiente y no tiene relación con Spotify. Spotify y Wrapped son marcas de Spotify AB.</p>`],
    ],
  },
  pt: {
    title: 'Como encontrar seu Audio Twin do Spotify Wrapped (2026)',
    desc: 'O Spotify Wrapped 2026 mostra seu Audio Twin, mas sem nome e sem jeito de dar oi. O que os cartões dizem e como vocês ainda podem se encontrar.',
    h1: 'Como encontrar seu Audio Twin do Spotify Wrapped',
    lede: 'O Wrapped 2026 apresenta a você uma pessoa que ouve como você em outro lugar do mundo. Ele conta algumas coisas sobre ela. Não diz quem é, e não existe botão para dar oi. Veja o que dá para fazer com seus cartões.',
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
        <li>Digite o que eles dizem sobre seu twin. Ou escolha as capturas: seu navegador lê tudo sozinho e as imagens não saem do seu aparelho.</li>
        <li>Descreva-se como o Spotify conhece você: país, lugar aproximado, idade e signo.</li>
        <li>Guarde o link que você recebe. Não há conta nem senha.</li>
        <li>Quando alguém digitar um cartão que combine com o seu, vocês dois veem e cada um diz sim ou não. O contato só abre depois de dois sins.</li>
      </ol>`],
      ['Como saber se é mesmo o seu twin?', `<p>Gosto parecido não basta: muita gente tem 27 anos e ama os mesmos artistas. Por isso comparamos dados nas duas direções. O que seu cartão diz sobre seu twin precisa combinar com a outra pessoa, e o que o cartão dela diz sobre o twin dela precisa combinar com você.</p>
      <p>Detalhes raros pesam mais: o mês em que entrou, os dois artistas do cartão de conexão, a música de presente. Você vê campo por campo o que combina, o que quase combina e o que difere. Depois, você decide. Se o resultado não for claro, não mostramos ninguém.</p>
      <p>O Spotify não disse se você também é o twin do seu twin. Se só uma direção combinar, avisamos.</p>`],
      ['E se seu twin ainda não estiver aqui?', `<p>Então seu cartão espera. Vocês não precisam estar aqui ao mesmo tempo: seu twin pode digitar o cartão dele na semana que vem e vocês podem se encontrar se as pistas baterem. O site é novo, então ainda há poucos cartões. Compartilhe sua imagem de busca onde seu twin possa ver. Seu cartão é apagado no máximo 180 dias após a última alteração, ou assim que você apagar.</p>`],
      ['O que acontece com seus dados?', `<p>Só guardamos o que você digita. Ninguém pode navegar pelos cartões. Não há contas, cookies, anúncios nem rastreamento. <a class="textlink" href="{home}#/datenschutz">Veja os detalhes</a>.</p>`],
      ['Este é um site oficial do Spotify?', `<p>Não. O Wrapped Audio Twin é um projeto de fãs independente e não tem relação com o Spotify. Spotify e Wrapped são marcas da Spotify AB.</p>`],
    ],
  },
  fr: {
    title: 'Comment trouver ton Audio Twin Spotify Wrapped (2026)',
    desc: 'Spotify Wrapped 2026 te montre ton Audio Twin, mais ni nom ni moyen de dire bonjour. Ce que disent les cartes, et comment vous retrouver quand même.',
    h1: 'Comment trouver ton Audio Twin Spotify Wrapped',
    lede: 'Wrapped 2026 te présente une personne qui écoute comme toi, ailleurs dans le monde. Il te dit quelques petites choses sur elle. Il ne dit pas qui c’est, et il n’y a aucun bouton pour dire bonjour. Voici ce que tu peux faire de tes cartes.',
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
        <li>Recopie ce qu’elles disent de ton twin. Ou choisis les captures : ton navigateur les lit lui-même et les images ne quittent pas ton appareil.</li>
        <li>Décris-toi comme Spotify te connaît : pays, lieu approximatif, âge et signe astrologique.</li>
        <li>Garde le lien que tu reçois. Il n’y a ni compte ni mot de passe.</li>
        <li>Quand quelqu’un recopie une carte qui correspond à la tienne, vous la voyez tous les deux et chacun dit oui ou non. Le contact ne s’ouvre qu’après deux oui.</li>
      </ol>`],
      ['Comment savoir si c’est vraiment ton twin ?', `<p>Des goûts proches ne suffisent pas : beaucoup de gens ont 27 ans et adorent les mêmes artistes. Nous comparons donc des faits dans les deux sens. Ce que ta carte dit de ton twin doit correspondre à l’autre personne, et ce que sa carte dit de son twin doit te correspondre.</p>
      <p>Les détails rares comptent le plus : le mois d’inscription, les deux artistes de la carte de connexion, le titre offert. Tu vois champ par champ ce qui correspond, ce qui correspond presque et ce qui diffère. Ensuite, c’est toi qui décides. Si le résultat n’est pas clair, nous ne montrons personne.</p>
      <p>Spotify n’a pas dit si tu es aussi le twin de ton twin. Si un seul sens correspond, nous te le disons.</p>`],
      ['Et si ton twin n’est pas encore là ?', `<p>Alors ta carte attend. Pas besoin d’être là en même temps : ton twin peut recopier sa carte la semaine prochaine et vous serez quand même réunis. Le site est tout neuf, il y a donc encore peu de cartes. Partage ton image de recherche là où ton twin pourrait la voir. Ta carte est supprimée au plus tard 180 jours après la dernière modification, ou dès que tu la supprimes.</p>`],
      ['Que deviennent tes données ?', `<p>Nous n’enregistrons que ce que tu saisis. Personne ne peut parcourir les cartes. Il n’y a ni comptes, ni cookies, ni publicité, ni pistage. <a class="textlink" href="{home}#/datenschutz">Lire les détails</a>.</p>`],
      ['Est-ce un site officiel de Spotify ?', `<p>Non. Wrapped Audio Twin est un projet de fans indépendant, sans lien avec Spotify. Spotify et Wrapped sont des marques de Spotify AB.</p>`],
    ],
  },
};
