import { NEWSROOM } from './missing-guide.js';

export const WRAPPED_SLUG = 'spotify-wrapped-2026/';
const ANNOUNCEMENT = 'https://newsroom.spotify.com/2026-12-02/2026-wrapped-user-experience/';
const link = (url, label) => `<a class="textlink" href="${url}">${label}</a>`;

export const WRAPPED_2026 = {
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
};
