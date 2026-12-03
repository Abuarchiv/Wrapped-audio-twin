// "What is Audio Twin?": the meaning, the matching rules and the questions people type next to the name.
// Every statement about Spotify comes from Spotify's own announcement (NEWSROOM). Links carry "{home}", which becomes the language root.
import type { Locale } from '../../domain/locales.ts';
import { NEWSROOM } from './not-showing.ts';
import type { SearchGuide } from './types.ts';

const link = (url: string, label: string): string => `<a class="textlink" href="${url}">${label}</a>`;

export const WHAT_IS: Record<Locale, SearchGuide> = {
  en: {
    link: 'What is Audio Twin?',
    title: 'What Is Spotify Audio Twin? Meaning, Matching & FAQ (2026)',
    desc: 'What does Audio Twin in Spotify Wrapped 2026 mean? How the match works, who gets one, whether it is a real person and what Spotify does and doesn’t show.',
    h1: 'What is Spotify Audio Twin in Wrapped 2026?',
    lede: 'Audio Twin (many people just say their Spotify twin or Wrapped twin) is a Spotify Wrapped 2026 story. It anonymously pairs you with a listener in another country who shares your taste, shows a few facts about them and gifts you one of their songs. It never shows a name.',
    sections: [
      ['What does Audio Twin mean?', `<p>In ${link(NEWSROOM, 'Spotify’s announcement')}, Audio Twin is a new Wrapped story that pairs you with one other listener. The “twin” is about shared music taste, not about sound equipment: it has nothing to do with dual audio, Bluetooth or audio interfaces that share the name.</p>`],
      ['How does Spotify choose your Audio Twin?', '<p>Spotify says it looks at two things: an artist that is core to your usual sound and one that is most distinct from your regular rotation. Spotify has not published more about the matching, such as how many people get a twin or how close two listeners have to be.</p>'],
      ['Is my Audio Twin a real person?', `<p>Spotify describes the Twin as another listener who is paired with you. The story shows their city, age, star sign, the time of day they listen most and when they joined Spotify. It may also show a shared top genre or a song you both play on repeat. Identifying information is not shared, so the cards are all you get. This site has no access to Spotify’s data and cannot confirm who anyone is: to check whether a person really is your twin, ${link('{home}audio-twin-card-checklist/', 'compare the cards')}.</p>`],
      ['Who gets an Audio Twin, and where do I see it?', `<p>Spotify requires you to be 18 or older and to match with a Twin in another country. Open Spotify on your phone, select the Wrapped filter on Home and tap through Your Stories (${link('{home}spotify-wrapped-2026/', 'Wrapped 2026 guide')}). If the story never appears, ${link('{home}audio-twin-not-showing/', 'see why an Audio Twin can be missing')}.</p>`],
      ['Does my Audio Twin see me too, and can I contact them?', `<p>Spotify has not confirmed that both people always see each other. Wrapped has no name, username or message button, so you cannot write to your Twin inside Spotify. ${link('{home}contact-audio-twin/', 'See how two people can compare their cards and chat if both agree')}, or ${link('{home}audio-twin-match/', 'try the match demo')}.</p>`],
      ['Is there an Audio Twin on Apple Music or Deezer?', '<p>Audio Twin is a Spotify Wrapped story. Spotify’s announcement describes it only inside Spotify Wrapped, so it is not a feature you can switch on in another music service.</p>'],
      ['Is Wrapped Audio Twin from Spotify?', '<p>No. This is an independent site that is not affiliated with or endorsed by Spotify. It only compares cards that people choose to enter. Spotify offers no finder of its own.</p>'],
    ],
  },
  de: {
    link: 'Was ist Audio Twin?',
    title: 'Was ist der Spotify Audio Twin? Bedeutung & Ablauf (2026)',
    desc: 'Was bedeutet Audio Twin in Spotify Wrapped 2026? So funktioniert der Audio-Zwilling, wer einen bekommt und ob dahinter ein echter Mensch steckt.',
    h1: 'Was ist der Spotify Audio Twin in Wrapped 2026?',
    lede: 'Der Audio Twin (auch Audio-Zwilling oder Musikzwilling) ist eine Story in Spotify Wrapped 2026. Sie verbindet dich anonym mit einem Menschen aus einem anderen Land, der ähnlich hört, nennt dir ein paar Fakten und schenkt dir einen seiner Songs. Einen Namen zeigt sie nie.',
    sections: [
      ['Was bedeutet Audio Twin?', `<p>Laut ${link(NEWSROOM, 'Spotifys Ankündigung')} ist der Audio Twin eine neue Wrapped-Story, die dich mit einem anderen Menschen zusammenbringt. „Twin“ steht für den gemeinsamen Musikgeschmack. Mit Audiotechnik, Dual Audio oder Audio-Interfaces gleichen Namens hat das nichts zu tun.</p>`],
      ['Wie wählt Spotify den Audio Twin aus?', '<p>Spotify nennt zwei Kriterien: einen Artist, der zu deinem üblichen Sound gehört, und einen, der am weitesten von deiner gewohnten Auswahl abweicht. Mehr zum Abgleich hat Spotify nicht veröffentlicht, etwa wie viele Menschen einen Twin bekommen oder wie nah sich zwei Hörerinnen und Hörer sein müssen.</p>'],
      ['Ist mein Audio Twin ein echter Mensch?', `<p>Spotify beschreibt den Twin als anderen Hörer, der dir zugeordnet wird. Die Story zeigt Stadt, Alter, Sternzeichen, die häufigste Hörzeit und das Datum, an dem die Person Spotify beigetreten ist. Manchmal siehst du auch ein gemeinsames Top-Genre oder einen Song, den ihr beide oft wiederholt. Angaben, die die Person identifizieren, zeigt Spotify nicht. Diese Seite hat keinen Zugriff auf Spotifys Daten und kann niemanden bestätigen. Ob jemand wirklich dein Twin ist, prüft ihr am besten, indem ihr ${link('{home}audio-twin-card-checklist/', 'eure Karten vergleicht')}.</p>`],
      ['Wer bekommt einen Audio Twin, und wo sehe ich ihn?', `<p>Du musst mindestens 18 sein, und Spotify muss einen passenden Twin in einem anderen Land finden. Öffne Spotify auf dem Handy, wähle auf „Start“ den Filter „Wrapped“ und tippe dich durch „Deine Storys“ (${link('{home}spotify-wrapped-2026/', 'Ratgeber zu Wrapped 2026')}). Erscheint die Story nicht, ${link('{home}audio-twin-not-showing/', 'findest du hier mögliche Gründe')}.</p>`],
      ['Sieht mein Audio Twin mich auch, und kann ich ihn kontaktieren?', `<p>Spotify hat nicht bestätigt, dass sich beide immer gegenseitig sehen. In Wrapped gibt es weder Namen noch Nutzernamen noch eine Nachrichtenfunktion, du kannst deinem Twin also nicht in Spotify schreiben. ${link('{home}contact-audio-twin/', 'So vergleichen zwei Menschen ihre Karten und chatten, wenn beide zustimmen')}, oder ${link('{home}audio-twin-match/', 'probier die Matching-Demo aus')}.</p>`],
      ['Gibt es den Audio Twin auch bei Apple Music oder Deezer?', '<p>Der Audio Twin ist eine Story von Spotify Wrapped. Spotify beschreibt ihn nur innerhalb von Spotify Wrapped. Bei anderen Musikdiensten lässt er sich also nicht einschalten.</p>'],
      ['Kommt Wrapped Audio Twin von Spotify?', '<p>Nein. Das ist eine unabhängige Seite ohne Verbindung zu Spotify und ohne Empfehlung durch Spotify. Sie vergleicht nur Karten, die Menschen freiwillig eintragen. Einen eigenen Finder bietet Spotify nicht an.</p>'],
    ],
  },
  es: {
    link: '¿Qué es el Audio Twin?',
    title: 'Qué es el Audio Twin de Spotify Wrapped y cómo funciona (2026)',
    desc: '¿Qué es el Audio Twin (gemelo musical) de Spotify Wrapped 2026? Cómo funciona la coincidencia, quién lo recibe y si detrás hay una persona real.',
    h1: '¿Qué es el Audio Twin de Spotify Wrapped 2026?',
    lede: 'El Audio Twin (gemelo musical) es una historia de Spotify Wrapped 2026. Te empareja de forma anónima con alguien de otro país que comparte tu gusto, te cuenta algunos datos suyos y te regala una de sus canciones. Nunca muestra un nombre.',
    sections: [
      ['¿Qué significa Audio Twin?', `<p>Según el ${link(NEWSROOM, 'anuncio de Spotify')}, Audio Twin es una historia nueva de Wrapped que te empareja con otra persona que escucha. «Twin» se refiere al gusto musical compartido, no a equipos de sonido: no tiene relación con el audio dual, el Bluetooth ni las interfaces de audio que llevan ese nombre.</p>`],
      ['¿Cómo elige Spotify a tu Audio Twin?', '<p>Spotify dice que se fija en dos cosas: un artista esencial en tu sonido habitual y otro que es el más distinto de lo que sueles escuchar. No ha publicado más detalles, como cuánta gente recibe un twin o cuánto deben parecerse dos oyentes.</p>'],
      ['¿Mi Audio Twin es una persona real?', `<p>Spotify describe al Twin como otro oyente que se te asigna. La historia muestra su ciudad, edad, signo, la hora del día en que más escucha y cuándo se unió a Spotify. También puede mostrar un género favorito en común o una canción que ambos repetís. No se comparte información que identifique a la persona, así que las tarjetas son todo lo que tienes. Este sitio no accede a los datos de Spotify y no puede confirmar quién es nadie: para comprobar si alguien es de verdad tu twin, ${link('{home}audio-twin-card-checklist/', 'comparad las tarjetas')}.</p>`],
      ['¿Quién recibe un Audio Twin y dónde lo veo?', `<p>Spotify exige tener 18 años o más y coincidir con un Twin de otro país. Abre Spotify en el móvil, elige el filtro Wrapped en Inicio y avanza por Tus historias (${link('{home}spotify-wrapped-2026/', 'guía de Wrapped 2026')}). Si la historia no aparece, ${link('{home}audio-twin-not-showing/', 'mira por qué puede faltar tu Audio Twin')}.</p>`],
      ['¿Mi Audio Twin también me ve a mí y puedo contactarle?', `<p>Spotify no ha confirmado que ambas personas se vean siempre. Wrapped no tiene nombre, usuario ni botón de mensaje, así que no puedes escribirle a tu Twin dentro de Spotify. ${link('{home}contact-audio-twin/', 'Mira cómo dos personas pueden comparar sus tarjetas y chatear si ambas aceptan')}, o ${link('{home}audio-twin-match/', 'prueba la demo de coincidencias')}.</p>`],
      ['¿Existe Audio Twin en Apple Music o Deezer?', '<p>Audio Twin es una historia de Spotify Wrapped. El anuncio de Spotify la describe solo dentro de Spotify Wrapped, así que no es una función que puedas activar en otro servicio de música.</p>'],
      ['¿Wrapped Audio Twin es de Spotify?', '<p>No. Es un sitio independiente, sin vínculo ni respaldo de Spotify. Solo compara las tarjetas que las personas deciden aportar. Spotify no ofrece un buscador propio.</p>'],
    ],
  },
  pt: {
    link: 'O que é o Audio Twin?',
    title: 'O que é o Audio Twin do Spotify Wrapped? Como funciona (2026)',
    desc: 'O que é o Audio Twin (gêmeo musical) da Retrospectiva Spotify 2026? Como a combinação funciona, quem recebe e se existe uma pessoa de verdade.',
    h1: 'O que é o Audio Twin da Retrospectiva Spotify Wrapped 2026?',
    lede: 'O Audio Twin (gêmeo musical) é uma história da Retrospectiva Spotify Wrapped 2026. Ele junta você, de forma anônima, a alguém de outro país com gosto parecido, mostra alguns dados da pessoa e dá de presente uma música dela. Nunca mostra um nome.',
    sections: [
      ['O que significa Audio Twin?', `<p>No ${link(NEWSROOM, 'anúncio do Spotify')}, Audio Twin é uma nova história do Wrapped que combina você com outra pessoa que ouve música. “Twin” se refere ao gosto musical em comum, não a equipamentos de som: não tem relação com áudio duplo, Bluetooth nem interfaces de áudio de mesmo nome.</p>`],
      ['Como o Spotify escolhe seu Audio Twin?', '<p>O Spotify diz que olha duas coisas: um artista central no seu som de sempre e outro que é o mais diferente do que você costuma ouvir. Ele não publicou mais detalhes, como quantas pessoas recebem um twin ou o quanto dois ouvintes precisam se parecer.</p>'],
      ['Meu Audio Twin é uma pessoa de verdade?', `<p>O Spotify descreve o Twin como outro ouvinte que é combinado com você. A história mostra a cidade, a idade, o signo, o horário em que a pessoa mais ouve e quando entrou no Spotify. Também pode mostrar um gênero favorito em comum ou uma música que vocês dois repetem. Não são compartilhadas informações que identifiquem a pessoa, então os cartões são tudo o que você tem. Este site não acessa os dados do Spotify e não confirma quem é ninguém: para conferir se alguém é mesmo seu twin, ${link('{home}audio-twin-card-checklist/', 'comparem os cartões')}.</p>`],
      ['Quem recebe um Audio Twin e onde eu vejo?', `<p>O Spotify exige ter 18 anos ou mais e combinar com um Twin de outro país. Abra o Spotify no celular, escolha o filtro da Retrospectiva na tela inicial e avance pelas suas histórias (${link('{home}spotify-wrapped-2026/', 'guia da Retrospectiva 2026')}). Se a história não aparecer, ${link('{home}audio-twin-not-showing/', 'veja por que o Audio Twin pode faltar')}.</p>`],
      ['Meu Audio Twin também me vê e dá para falar com ele?', `<p>O Spotify não confirmou que as duas pessoas sempre se veem. O Wrapped não tem nome, usuário nem botão de mensagem, então você não consegue escrever para o seu Twin dentro do Spotify. ${link('{home}contact-audio-twin/', 'Veja como duas pessoas comparam os cartões e conversam se as duas concordarem')}, ou ${link('{home}audio-twin-match/', 'teste a demonstração da busca')}.</p>`],
      ['Existe Audio Twin no Apple Music ou no Deezer?', '<p>O Audio Twin é uma história do Spotify Wrapped. O anúncio do Spotify o descreve só dentro da Retrospectiva do Spotify, então não é um recurso que dê para ativar em outro serviço de música.</p>'],
      ['O Wrapped Audio Twin é do Spotify?', '<p>Não. É um site independente, sem vínculo com o Spotify nem aprovação dele. Ele só compara os cartões que as pessoas escolhem cadastrar. O Spotify não oferece um buscador próprio.</p>'],
    ],
  },
  fr: {
    link: 'C’est quoi l’Audio Twin ?',
    title: 'C’est quoi l’Audio Twin de Spotify Wrapped ? Explications (2026)',
    desc: 'Qu’est-ce que l’Audio Twin (jumeau musical) de Spotify Wrapped 2026 ? Comment le rapprochement fonctionne, qui en reçoit un et si c’est une vraie personne.',
    h1: 'C’est quoi l’Audio Twin de Spotify Wrapped 2026 ?',
    lede: 'L’Audio Twin (jumeau musical) est une story de Spotify Wrapped 2026. Elle te met en relation, de façon anonyme, avec une personne d’un autre pays qui écoute comme toi, te donne quelques infos sur elle et t’offre un de ses titres. Elle n’affiche jamais de nom.',
    sections: [
      ['Que veut dire Audio Twin ?', `<p>Dans l’${link(NEWSROOM, 'annonce de Spotify')}, l’Audio Twin est une nouvelle story de Wrapped qui te rapproche d’un autre auditeur. « Twin » renvoie aux goûts musicaux communs, pas au matériel audio : rien à voir avec le double audio, le Bluetooth ou les interfaces audio du même nom.</p>`],
      ['Comment Spotify choisit-il ton Audio Twin ?', '<p>Spotify explique regarder deux choses : un artiste central dans ton son habituel et un autre, le plus éloigné de ce que tu écoutes d’ordinaire. Spotify n’a pas publié plus de détails, comme le nombre de personnes qui reçoivent un twin ou la proximité exigée entre deux auditeurs.</p>'],
      ['Mon Audio Twin est-il une vraie personne ?', `<p>Spotify décrit le Twin comme un autre auditeur qui t’est associé. La story montre sa ville, son âge, son signe, le moment de la journée où elle écoute le plus et la date de son inscription à Spotify. Elle peut aussi montrer un genre préféré en commun ou un titre que vous repassez tous les deux en boucle. Aucune information permettant de l’identifier n’est partagée : les cartes sont tout ce que tu as. Ce site n’a pas accès aux données de Spotify et ne peut confirmer l’identité de personne : pour vérifier si quelqu’un est vraiment ton twin, ${link('{home}audio-twin-card-checklist/', 'comparez vos cartes')}.</p>`],
      ['Qui reçoit un Audio Twin, et où le voir ?', `<p>Spotify exige d’avoir au moins 18 ans et d’être associé à un Twin dans un autre pays. Ouvre Spotify sur ton téléphone, choisis le filtre Wrapped sur l’accueil et parcours Tes stories (${link('{home}spotify-wrapped-2026/', 'guide du Wrapped 2026')}). Si la story n’apparaît pas, ${link('{home}audio-twin-not-showing/', 'vois pourquoi ton Audio Twin peut manquer')}.</p>`],
      ['Mon Audio Twin me voit-il aussi, et puis-je le contacter ?', `<p>Spotify n’a pas confirmé que les deux personnes se voient toujours. Wrapped n’affiche ni nom, ni pseudo, ni bouton de message : tu ne peux pas écrire à ton Twin dans Spotify. ${link('{home}contact-audio-twin/', 'Découvre comment deux personnes comparent leurs cartes et discutent si les deux sont d’accord')}, ou ${link('{home}audio-twin-match/', 'essaie la démo de comparaison')}.</p>`],
      ['L’Audio Twin existe-t-il sur Apple Music ou Deezer ?', '<p>L’Audio Twin est une story de Spotify Wrapped. L’annonce de Spotify la décrit uniquement dans Spotify Wrapped : ce n’est pas une fonction que tu peux activer dans un autre service de musique.</p>'],
      ['Wrapped Audio Twin vient-il de Spotify ?', '<p>Non. C’est un site indépendant, sans lien avec Spotify ni approbation de sa part. Il compare seulement les cartes que les personnes choisissent de saisir. Spotify ne propose pas de moteur de recherche à lui.</p>'],
    ],
  },
};
