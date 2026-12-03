// The guide "Audio Twin not showing?", per language at <language>/audio-twin-not-showing/.
// What it says about Spotify is sourced: Spotify's newsroom and Spotify's support pages.
import type { Locale } from '../../domain/locales.ts';
import type { FaqGuide } from './types.ts';

export const NEWSROOM = 'https://newsroom.spotify.com/2026-12-02/wrapped-audio-twin/';

const support = (locale: string, article: string, label: string): string => `<a class="textlink" href="https://support.spotify.com/${locale}/article/${article}/">${label}</a>`;
const spotify = (label: string): string => `<a class="textlink" href="${NEWSROOM}">${label}</a>`;

export const NOT_SHOWING: Record<Locale, FaqGuide & { link: string }> = {
  en: {
    title: 'Spotify Wrapped Audio Twin not showing? What to check',
    desc: 'No Audio Twin in Spotify Wrapped 2026? Check the mobile app, the age requirement and how Spotify matches listeners. Learn what you can actually fix.',
    h1: 'Why isn’t my Spotify Wrapped Audio Twin showing?',
    link: 'Audio Twin not showing?',
    lede: 'If you can see your 2026 Wrapped but there’s no Audio Twin story, you may not have been paired. Spotify requires you to be 18 or older and to match with a listener in another country.',
    sections: [
      ['First: make sure you’re viewing the full Wrapped', `<ol><li>Update Spotify on your phone and open the mobile app. The web player and desktop app don’t show the full story.</li><li>In Home, open the Wrapped feed and choose Your Stories. Your Top Songs playlist isn’t the same thing.</li><li>Check that you’re using the Spotify account you listened on in 2026.</li></ol><p>See ${support('us', 'spotify-wrapped', 'Spotify’s instructions for opening Wrapped')}.</p>`],
      ['Wrapped is there, but the Audio Twin story is missing', `<p>Having Wrapped doesn’t guarantee an Audio Twin. ${spotify('Spotify’s Audio Twin announcement')} says it uses an artist central to your usual listening and a less typical one, and that your match has to be in another country. Spotify doesn’t give you a way to request a new match.</p>`],
      ['What if your whole Wrapped is missing?', `<p>Check ${support('us', 'spotify-wrapped-eligibility', 'Spotify’s Wrapped eligibility and device requirements')}. The general Wrapped rules are separate from the extra Audio Twin requirements. If only the Twin story is missing, reinstalling can’t create a match that Spotify didn’t assign.</p>`],
      ['Can a finder recover a missing card?', '<p>No. We can’t see inside your Spotify account or recover a card. If you did see your Twin, check whether you saved a screenshot. If you have the clues, the guide below explains what you can compare with another person who opts in.</p>'],
    ],
  },
  de: {
    title: 'Spotify Wrapped: Kein Audio Twin? Das kannst du prüfen',
    desc: 'Dein Audio Twin fehlt in Spotify Wrapped 2026? Prüfe die Handy-App und die Voraussetzungen. Erfahre, wann Spotify dir überhaupt einen Twin zeigt.',
    h1: 'Warum wird mein Audio Twin in Spotify Wrapped nicht angezeigt?',
    link: 'Audio Twin fehlt?',
    lede: 'Wenn dein Wrapped 2026 da ist, aber die Audio-Twin-Story fehlt, hat Spotify dir möglicherweise niemanden zugeteilt. Du musst mindestens 18 sein und Spotify muss einen passenden Twin in einem anderen Land finden.',
    sections: [
      ['Prüfe zuerst, ob du das vollständige Wrapped geöffnet hast', `<ol><li>Aktualisiere Spotify und öffne die App auf deinem Handy. Im Webplayer und am Computer läuft die vollständige Story nicht.</li><li>Öffne auf der Startseite den Wrapped-Feed und tippe auf „Deine Storys“. Die Top-Songs-Playlist ist nicht dein Wrapped.</li><li>Prüfe, ob du mit dem Spotify-Konto angemeldet bist, mit dem du 2026 gehört hast.</li></ol><p>Hier erklärt ${support('de', 'spotify-wrapped', 'Spotify, wie du dein Wrapped öffnest')}.</p>`],
      ['Dein Wrapped ist da, aber die Audio-Twin-Story fehlt', `<p>Nicht jedes Wrapped enthält einen Twin. Laut ${spotify('Spotifys Ankündigung zu Audio Twin')} berücksichtigt das Matching einen typischen Künstler aus deinem Hörprofil und einen, der daraus heraussticht. Dazu muss ein passendes Gegenüber in einem anderen Land gefunden werden. Einen neuen Match kannst du in der App nicht anfordern.</p>`],
      ['Was, wenn das ganze Wrapped fehlt?', `<p>Prüfe die ${support('de', 'spotify-wrapped-eligibility', 'Wrapped-Voraussetzungen von Spotify')}. Sie gelten unabhängig von den zusätzlichen Regeln für den Audio Twin. Fehlt nur der Twin, kann eine Neuinstallation keinen neuen Match erzeugen.</p>`],
      ['Kann ein Finder eine fehlende Karte wiederherstellen?', '<p>Nein. Wir haben keinen Zugriff auf dein Spotify-Konto und können keine Karte abrufen. Falls du die Story gesehen hast, suche nach einem gespeicherten Screenshot. Im Ratgeber unten steht, welche Hinweise du mit einem freiwillig eingetragenen Gegenüber vergleichen kannst.</p>'],
    ],
  },
  es: {
    title: 'No aparece tu Audio Twin en Spotify Wrapped: qué revisar',
    desc: '¿No ves tu Audio Twin en Spotify Wrapped 2026? Revisa la app móvil y los requisitos de edad y coincidencia. Descubre qué puedes hacer si falta la historia.',
    h1: '¿Por qué no aparece mi Audio Twin en Spotify Wrapped?',
    link: '¿No aparece tu Audio Twin?',
    lede: 'Si ves tu Wrapped 2026 pero no la historia del Audio Twin, es posible que Spotify no te haya asignado a nadie. Debes tener al menos 18 años y coincidir con alguien de otro país.',
    sections: [
      ['Comprueba que estás viendo el Wrapped completo', `<ol><li>Actualiza Spotify y abre la app en tu móvil. En la web y en el ordenador no aparece la historia completa.</li><li>Desde Inicio, entra en Wrapped y abre tus historias. La playlist de tus canciones más escuchadas no es lo mismo.</li><li>Usa la cuenta con la que escuchaste música en 2026.</li></ol><p>Consulta ${support('us-es', 'spotify-wrapped', 'la guía de Spotify para abrir Wrapped')}.</p>`],
      ['Ves Wrapped, pero falta la historia del Audio Twin', `<p>Tener Wrapped no garantiza un Audio Twin. En ${spotify('su anuncio oficial')}, Spotify explica que combina un artista típico de tu perfil con otro que se sale de lo habitual y busca una coincidencia en otro país. No hay un botón para solicitar otra.</p>`],
      ['¿Y si no ves ningún Wrapped?', `<p>Comprueba ${support('us-es', 'spotify-wrapped-eligibility', 'los requisitos generales de Spotify Wrapped')}. No son lo mismo que los del Audio Twin. Si solo falta esa historia, reinstalar la app no crea una coincidencia nueva.</p>`],
      ['¿Se puede recuperar una tarjeta que no salió?', '<p>No tenemos acceso a tu cuenta ni podemos recuperar una tarjeta. Si llegaste a verla, busca una captura guardada. La guía de abajo explica qué pistas puedes comparar con otra persona que decida participar.</p>'],
    ],
  },
  pt: {
    title: 'Audio Twin não aparece no Spotify Wrapped? Veja por quê',
    desc: 'Seu Audio Twin não apareceu no Spotify Wrapped 2026? Confira o app, a idade mínima e as regras da combinação. Veja o que dá para fazer se ele não aparecer.',
    h1: 'Por que meu Audio Twin não aparece no Spotify Wrapped?',
    link: 'Seu Audio Twin não apareceu?',
    lede: 'Se seu Wrapped 2026 aparece, mas a história do Audio Twin não, talvez o Spotify não tenha encontrado um par. É preciso ter pelo menos 18 anos e combinar com alguém de outro país.',
    sections: [
      ['Confira se você abriu o Wrapped completo', `<ol><li>Atualize o Spotify e abra o app no celular. A história completa não aparece no computador nem no player web.</li><li>Na tela inicial, entre no feed do Wrapped e abra suas histórias. A playlist de mais ouvidas não é a mesma coisa.</li><li>Use a conta com que você ouviu música em 2026.</li></ol><p>Veja ${support('br', 'spotify-wrapped', 'como abrir o Wrapped segundo o Spotify')}.</p>`],
      ['O Wrapped aparece, mas sem Audio Twin', `<p>Ter Wrapped não garante um Audio Twin. No ${spotify('anúncio oficial')}, o Spotify explica que considera um artista típico do seu gosto e outro fora do padrão e precisa achar um par em outro país. Não há como pedir uma nova combinação.</p>`],
      ['E se o Wrapped inteiro não aparece?', `<p>Confira ${support('br', 'spotify-wrapped-eligibility', 'os requisitos gerais do Wrapped do Spotify')}. As regras do Audio Twin são adicionais. Se só essa história ficou de fora, reinstalar o app não cria um par que o Spotify não encontrou.</p>`],
      ['Dá para recuperar um cartão que não apareceu?', '<p>Não temos acesso à sua conta e não conseguimos recuperar cartões. Se você já viu o seu, procure uma captura de tela salva. O guia abaixo ensina a comparar pistas com outra pessoa que também queira participar.</p>'],
    ],
  },
  fr: {
    title: 'Audio Twin absent de Spotify Wrapped : quoi vérifier ?',
    desc: 'Ton Audio Twin manque dans Spotify Wrapped 2026 ? Vérifie l’appli mobile, l’âge requis et les conditions du rapprochement. Voici ce que tu peux faire.',
    h1: 'Pourquoi mon Audio Twin ne s’affiche pas dans Spotify Wrapped ?',
    link: 'Ton Audio Twin ne s’affiche pas ?',
    lede: 'Si ton Wrapped 2026 s’affiche sans la story Audio Twin, Spotify ne t’a peut-être trouvé personne. Tu dois avoir au moins 18 ans et la personne associée doit être dans un autre pays.',
    sections: [
      ['Vérifie que tu consultes le Wrapped complet', `<ol><li>Mets Spotify à jour et ouvre l’appli sur ton téléphone. La story complète n’est pas disponible sur ordinateur ni sur le web.</li><li>Depuis l’accueil, ouvre le fil Wrapped et tes stories. La playlist de tes titres préférés ne contient pas la story complète.</li><li>Connecte-toi au compte avec lequel tu as écouté de la musique en 2026.</li></ol><p>Lis ${support('fr', 'spotify-wrapped', 'les instructions de Spotify pour ouvrir Wrapped')}.</p>`],
      ['Wrapped s’affiche, mais sans la story Audio Twin', `<p>Avoir Wrapped ne garantit pas un Audio Twin. Dans ${spotify('son annonce officielle')}, Spotify explique rechercher un profil dans un autre pays à partir d’un artiste représentatif de tes écoutes et d’un autre qui sort de tes habitudes. Tu ne peux pas demander un autre résultat.</p>`],
      ['Et si tout ton Wrapped est introuvable ?', `<p>Vérifie ${support('fr', 'spotify-wrapped-eligibility', 'les conditions générales de Wrapped')}. Audio Twin a ses propres conditions en plus. Si seule cette story manque, réinstaller l’appli ne crée pas une association.</p>`],
      ['Peut-on retrouver une carte manquante ?', '<p>Nous n’avons pas accès à ton compte Spotify et ne pouvons pas récupérer de carte. Si tu l’as déjà vue, cherche une capture d’écran enregistrée. Le guide ci-dessous explique quels indices comparer avec une personne qui choisit de participer.</p>'],
    ],
  },
};
