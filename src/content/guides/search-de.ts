// The guides that answer what people search for, in German. Links carry "{home}", which becomes the language root.
import { NEWSROOM } from './not-showing.ts';
import type { CardGuideSlug, SearchGuide } from './types.ts';

const link = (url: string, label: string): string => `<a class="textlink" href="${url}">${label}</a>`;

// The same illustrations as in English, described in German.
const CARD_ART: readonly (readonly [src: string, alt: string])[] = [
  ['/guide-art/audio-twin-profile.svg', 'Beispielprofil mit Angaben zur Region, zum Alter und zum Spotify-Beitrittsmonat.'],
  ['/guide-art/audio-twin-artist-pair.svg', 'Beispiel einer Verbindungskarte mit den beiden fiktiven Künstlern Neon Heron und Paper Orbit.'],
  ['/guide-art/audio-twin-gifted-song.svg', 'Beispiel für einen geschenkten Song aus der Bibliothek des Audio Twins, Afterlight von Neon Heron.'],
];
const card = (i: number): string => {
  const [src, alt] = CARD_ART[i] ?? ['', ''];
  return `<img class="clue-art" src="${src}" width="640" height="244" loading="lazy" decoding="async" alt="${alt}">`;
};

export const SEARCH_DE: Record<CardGuideSlug, SearchGuide> = {
  'contact-audio-twin': {
    link: 'Audio Twin kontaktieren',
    title: 'Spotify Audio Twin kontaktieren: Geht das direkt in Wrapped?',
    desc: 'Direkt in Spotify Wrapped kannst du deinen Audio Twin nicht anschreiben. Erfahre, welche Karten Hinweise liefern und wann ein privater Chat möglich ist.',
    h1: 'Kann ich meinen Spotify Audio Twin kontaktieren?',
    lede: 'Nicht direkt in Spotify Wrapped. Die Audio-Twin-Story zeigt anonyme Hinweise, keinen Namen, kein Profil und keine Nachrichtenfunktion. Ihr könnt eure Karten außerhalb von Spotify vergleichen, wenn ihr beide an der Suche teilnehmt.',
    sections: [
      ['Kann ich den Namen aus dem Spotify-Wrapped-Link herausfinden?', `<p>Der Spotify-Link teilt Wrapped-Inhalte. Er führt dich nicht zum Profil deines Musikzwillings. In der ${link(NEWSROOM, 'offiziellen Ankündigung zu Audio Twin')} erklärt Spotify, welche anonymen Hinweise die Funktion zeigt. Wenn du nur den Link hast, öffne deine Wrapped-Story erneut in der Spotify-App und sichere die Karten, die du noch siehst.</p>`],
      ['Wie finde ich die Person aus meiner Audio-Twin-Karte?', `<ol><li>Sichere die Angaben aus der Profilkarte, der Verbindungskarte und der Karte mit dem geschenkten Song, soweit vorhanden.</li><li>Starte deine Suche mit Screenshots oder trage die Hinweise von Hand ein. Ein Spotify-Login ist nicht nötig.</li><li>Speichere deinen privaten Suchlink. Damit kannst du später wieder nachsehen.</li><li>Prüft einen möglichen Treffer anhand der Hinweise. Ein privater Chat öffnet sich erst, wenn ihr den Treffer beide bestätigt und beide offen für Kontakt seid.</li></ol><p>Die ${link('{home}audio-twin-card-checklist/', 'Checkliste für die Audio-Twin-Karten')} zeigt dir, welche Ausschnitte du brauchst.</p>`],
      ['Wie funktioniert der Chat hier?', `<p>Hier öffnet sich ein privater Chat, sobald ihr beide den Treffer bestätigt und beide offen für Kontakt seid. Er ist nur für Text: Links, Handles und Telefonnummern werden abgelehnt, damit dich niemand woandershin zieht. Jede Seite kann jederzeit blockieren, dann ist der Chat für euch beide gelöscht, und „Blockieren &amp; melden“ schickt ihn zur Prüfung. Deine E-Mail-Adresse sieht niemand.</p>`],
      ['Welchen Link kann ich öffentlich teilen?', '<p>Die öffentliche Einladung aus deiner Suche enthält weder deinen Namen noch deinen Ort noch eine Karte von dir und führt zum Finder. Ihr Link kann die Hinweise tragen, die Wrapped auf die Karte deines Twins gedruckt hat, hinter dem #, nie aber den zweiten Verbindungskünstler. Deinen privaten Suchlink behältst du für dich. Mit ihm kannst du deine gespeicherte Suche öffnen und verwalten.</p>'],
      ['Warum erscheint kein Treffer?', `<p>Vielleicht hat die andere Person ihre Karte noch nicht eingetragen oder die Hinweise passen zu mehreren Leuten. Ein möglicher Treffer muss immer von beiden geprüft werden. Sieh dir im ${link('{home}audio-twin-match/', 'Matching-Beispiel')} an, wie der Finder mit ähnlichen Karten umgeht.</p>`],
    ],
  },
  'audio-twin-card-checklist': {
    link: 'Audio-Twin-Karten und Screenshots',
    title: 'Spotify Audio Twin: Welche Screenshots solltest du sichern?',
    desc: 'Diese Checkliste zeigt, welche Audio-Twin-Karten du für eine Suche sichern solltest: Profil, Verbindung und geschenkter Song. Du kannst auch ohne Ortsangabe starten.',
    h1: 'Welche Spotify-Audio-Twin-Karten solltest du als Screenshot sichern?',
    lede: 'Sichere die Profilkarte, die Verbindungskarte und den Song aus der Bibliothek deines Twins, sofern sie angezeigt werden. Die Abbildungen sind fiktive Beispiele, keine Spotify-Screenshots. Du musst nicht dein ganzes Wrapped übernehmen; deine eigene Wrapped-Zusammenfassung kannst du separat einlesen. Beginne mit sichtbaren Hinweisen und lass Unbekanntes frei.',
    images: CARD_ART.map(([src]) => src),
    sections: [
      ['Wo finde ich die Audio-Twin-Story wieder?', `<p>Öffne Spotify auf dem Handy und rufe deine persönlichen Wrapped-Storys auf. Suche bei Bedarf in der App nach „2026 Wrapped“. Die Top-Songs-Playlist enthält diese Story nicht. Wenn du gar keine Karte siehst, hilft dir ${link('{home}audio-twin-not-showing/', 'Audio Twin wird nicht angezeigt')} weiter.</p>`],
      ['Profilkarte: Ort und weitere Angaben', `<p>Übernimm den Ort so, wie Spotify ihn beschreibt. „In der Nähe von Lissabon“ ist eine ungefähre Region. Übernimm Alter, Sternzeichen und Beitrittsmonat, soweit sie auf dieser Karte stehen. Das Alter auf der Twin-Karte ist nicht Spotifys separat berechnetes Höralter. Mit Hörzeit ist die Tageszeit gemeint, zu der dein Twin meistens hört. Verwende keine Angaben aus einer separaten Wrapped-Story, um Lücken zu füllen.</p>${card(0)}`],
      ['Verbindungskarte: gemeinsame Künstler oder Song', `<p>Schreibe die beiden Künstler aus der Verbindungskarte ab. Wenn ein gemeinsamer Song zu sehen ist, übernimm Titel und Interpret. Trage diesen Song getrennt von dem Track ein, den dir dein Twin geschenkt hat.</p>${card(1)}`],
      ['Geschenkter Song: Titel und Interpret', `<p>Übernimm den vollständigen Titel und den Namen des Künstlers. Wenn die Karte eine Zahl der Wiedergaben nennt, kannst du sie ergänzen.</p>${card(2)}`],
      ['Kann ich ohne den Ort meines Twins suchen?', '<p>Ja. Wenn du Stadt oder Land deines Twins nicht kennst, überspringe die Profilkarte und nutze Hinweise von der Verbindungskarte oder dem geschenkten Song. Zum Speichern brauchst du keine Angaben über dich. Du kannst sie später auf deiner Karte ergänzen. Unbekannte Angaben zu deinem Twin kannst du leer lassen; ein Musikhinweis allein bestätigt keinen Treffer.</p>'],
      ['Kann ich Screenshots und meine eigene Wrapped-Zusammenfassung einlesen?', `<p>Tippe auf „Screenshots wählen“ und wähle die Karten deines Twins. Dein Browser liest sie auf deinem Gerät; die Bilddateien werden nicht gesendet. Erkannte Hinweise erscheinen in bearbeitbaren Feldern. Beim Absenden werden die Formularwerte gespeichert, nicht die Screenshots. Die Erkennung gibt es auf Seiten auf Englisch, Deutsch, Spanisch, Portugiesisch, Französisch, Italienisch, Niederländisch, Polnisch und Türkisch; sie nutzt Englisch plus die Seitensprache. Prüfe alle ausgefüllten Felder vor dem Absenden, besonders mit „Bitte prüfen“ markierte: Manche Angaben werden aus dem Kartenaufbau abgeleitet und Text kann fehlen. Bereits eingetragene Angaben und einen gewählten Ort lässt der Finder bestehen.</p><p>Später kannst du auf deiner Karte ein Bild deiner eigenen Wrapped-Zusammenfassung hinzufügen, um Top-Künstler, Top-Songs und Top-Genre zu übernehmen. Bereits eingetragene Musik bleibt erhalten, doppelte Einträge werden ausgelassen. Das ersetzt nicht die Hinweise von den Karten deines Twins. Im ${link('{home}audio-twin-match/', 'Matching-Ratgeber')} siehst du, wie die Angaben verglichen werden.</p>`],
    ],
  },
};
