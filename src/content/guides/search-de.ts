// The guides that answer what people search for, in German. Links carry "{home}", which becomes the language root.
import type { SearchGuideSlug } from '../../domain/locales.ts';
import { NEWSROOM } from './not-showing.ts';
import type { SearchGuide } from './types.ts';

const link = (url: string, label: string): string => `<a class="textlink" href="${url}">${label}</a>`;

// The same illustrations as in English, described in German.
const CARD_ART: readonly (readonly [src: string, alt: string])[] = [
  ['/guide-art/audio-twin-profile.svg', 'Beispielprofil mit Angaben zur Region, zum Alter und zum Spotify-Beitrittsmonat.'],
  ['/guide-art/audio-twin-artist-pair.svg', 'Beispiel einer Verbindungskarte mit den beiden fiktiven Artists Neon Heron und Paper Orbit.'],
  ['/guide-art/audio-twin-gifted-song.svg', 'Beispiel für einen geschenkten Song aus der Bibliothek des Audio Twins, Afterlight von Neon Heron.'],
];
const card = (i: number): string => {
  const [src, alt] = CARD_ART[i] ?? ['', ''];
  return `<img class="clue-art" src="${src}" width="640" height="244" loading="lazy" decoding="async" alt="${alt}">`;
};

export const SEARCH_DE: Record<SearchGuideSlug, SearchGuide> = {
  'contact-audio-twin': {
    link: 'Audio Twin kontaktieren',
    title: 'Spotify Audio Twin kontaktieren: So geht’s (Wrapped 2026)',
    desc: 'Kannst du deinem Spotify Audio Twin schreiben? Erfahre, was der Wrapped-Link zeigt und wie ihr mit euren Karten einen möglichen Treffer prüfen könnt.',
    h1: 'Kann ich meinen Spotify Audio Twin kontaktieren?',
    lede: 'Spotify Wrapped zeigt deinen Musikzwilling anonym. Die Audio-Twin-Story bietet keine Möglichkeit, die Person direkt anzuschreiben. Über Wrapped Audio Twin könnt ihr eure Karten vergleichen, wenn ihr beide an der Suche teilnehmt.',
    sections: [
      ['Kann ich den Namen aus dem Spotify-Wrapped-Link herausfinden?', `<p>Der Spotify-Link teilt Wrapped-Inhalte. Er führt dich nicht zum Profil deines Musikzwillings. In der ${link(NEWSROOM, 'offiziellen Ankündigung zu Audio Twin')} erklärt Spotify, welche anonymen Hinweise die Funktion zeigt. Wenn du nur den Link hast, öffne deine Wrapped-Story erneut in der Spotify-App und sichere die Karten, die du noch siehst.</p>`],
      ['Wie finde ich die Person aus meiner Audio-Twin-Karte?', `<ol><li>Sichere die Angaben aus der Profilkarte, der Verbindungskarte und der Karte mit dem geschenkten Song, soweit vorhanden.</li><li>Starte deine Suche mit Screenshots oder trage die Hinweise von Hand ein. Ein Spotify-Login ist nicht nötig.</li><li>Speichere deinen privaten Suchlink. Damit kannst du später wieder nachsehen.</li><li>Prüft einen möglichen Treffer anhand der Hinweise. Kontakt wird erst freigegeben, wenn ihr ihn beide bestätigt und beide der Kontaktfreigabe zustimmt.</li></ol><p>Die ${link('{home}audio-twin-card-checklist/', 'Checkliste für die Audio-Twin-Karten')} zeigt dir, welche Ausschnitte du brauchst.</p>`],
      ['Welchen Link kann ich öffentlich teilen?', '<p>Die öffentliche Einladung aus deiner Suche enthält keine Kartendaten und führt zum Finder. Deinen privaten Suchlink behältst du für dich. Mit ihm kannst du deine gespeicherte Suche öffnen und verwalten.</p>'],
      ['Warum erscheint kein Treffer?', `<p>Vielleicht hat die andere Person ihre Karte noch nicht eingetragen oder die Hinweise passen zu mehreren Leuten. Ein möglicher Treffer muss immer von beiden geprüft werden. Sieh dir im ${link('{home}audio-twin-match/', 'Matching-Beispiel')} an, wie der Finder mit ähnlichen Karten umgeht.</p>`],
    ],
  },
  'audio-twin-card-checklist': {
    link: 'Audio-Twin-Karten und Screenshots',
    title: 'Spotify Audio Twin: Welche Screenshots brauche ich?',
    desc: 'Checkliste für Spotify Wrapped 2026: Profil, gemeinsame Artists und geschenkten Song sichern. So suchst du auch mit unvollständiger Karte oder ohne Stadt.',
    h1: 'Welche Spotify-Audio-Twin-Karten soll ich als Screenshot sichern?',
    lede: 'Sichere die Profilkarte, die Karte dazu, was euch verbindet, und den Song aus der Bibliothek deines Twins, soweit sie angezeigt werden. Die drei Abbildungen hier sind fiktive Beispiele.',
    images: CARD_ART.map(([src]) => src),
    sections: [
      ['Wo finde ich die Audio-Twin-Story wieder?', `<p>Öffne Spotify auf dem Handy und rufe deine persönlichen Wrapped-Storys auf. Suche bei Bedarf in der App nach „2026 Wrapped“. Die Top-Songs-Playlist enthält diese Story nicht. Wenn du gar keine Karte siehst, hilft dir ${link('{home}audio-twin-not-showing/', 'Audio Twin wird nicht angezeigt')} weiter.</p>`],
      ['Profilkarte: Ort und weitere Angaben', `<p>Übernimm den Ort so, wie Spotify ihn beschreibt. „In der Nähe von Lissabon“ ist eine ungefähre Region. Übernimm Alter, Sternzeichen und Beitrittsmonat, soweit sie auf dieser Karte stehen. Mit Hörzeit ist die Tageszeit gemeint, zu der dein Twin meistens hört. Verwende dafür keine Angaben aus einer separaten Wrapped-Story.</p>${card(0)}`],
      ['Verbindungskarte: gemeinsame Artists oder Song', `<p>Schreibe die beiden Artists aus der Verbindungskarte ab. Wenn ein gemeinsamer Song zu sehen ist, übernimm Titel und Interpret. Trage diesen Song getrennt von dem Track ein, den dir dein Twin geschenkt hat.</p>${card(1)}`],
      ['Geschenkter Song: Titel und Interpret', `<p>Übernimm den vollständigen Titel und den Namen des Artists. Wenn die Karte eine Zahl der Wiedergaben nennt, kannst du sie ergänzen.</p>${card(2)}`],
      ['Kann ich meinen Audio Twin ohne Stadt oder Land finden?', '<p>Ja, du kannst die Suche auch ohne Ort starten. Zwei verschiedene Artists auf der Verbindungskarte oder ein vollständiger Songtitel mit Interpret reichen dafür. Ob wirklich ein Treffer vorliegt, hängt von den Angaben beider Personen ab. Lass fehlende Felder leer.</p>'],
      ['Kann ich Screenshots einlesen lassen?', `<p>Ja. Wähle die Bilder im Finder aus und prüfe vor dem Speichern die erkannten Felder. Dein Browser liest die Bilder auf deinem Gerät. Gespeichert werden die Angaben, die du abschickst. Im ${link('{home}contact-audio-twin/', 'Kontakt-Ratgeber')} steht, wie es bei einem Treffer weitergeht.</p>`],
    ],
  },
};
