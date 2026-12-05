// The guides that answer what people search for, in English.
import { NEWSROOM } from './not-showing.ts';
import type { CardGuideSlug, SearchGuide } from './types.ts';

const SPOTIFY_SUPPORT = 'https://support.spotify.com/us/article/spotify-wrapped/';
const SPOTIFY_LISTENING = 'https://newsroom.spotify.com/2026-12-02/wrapped-explained-listening-receipts/';
const PRESS = 'https://techcrunch.com/2026/12/02/someone-made-a-website-to-help-you-find-your-spotify-wrapped-audio-twin/';
const link = (url: string, label: string): string => `<a class="textlink" href="${url}">${label}</a>`;

// Our own illustrations of what the three cards say. Each one is marked as a fictional example.
const CARD_ART: readonly (readonly [src: string, alt: string])[] = [
  ['/guide-art/audio-twin-profile.svg', 'Illustrated profile: approximate location and Spotify join month.'],
  ['/guide-art/audio-twin-artist-pair.svg', 'Illustrated artist pair: Neon Heron and Paper Orbit.'],
  ['/guide-art/audio-twin-gifted-song.svg', 'Illustrated gifted song: Afterlight by Neon Heron, from the Twin’s top tracks.'],
];
const card = (i: number): string => {
  const [src, alt] = CARD_ART[i] ?? ['', ''];
  return `<img class="clue-art" src="${src}" width="640" height="244" loading="lazy" decoding="async" alt="${alt}">`;
};

export const SEARCH_EN: Record<CardGuideSlug, SearchGuide> = {
  'contact-audio-twin': {
    link: 'Can you contact your Audio Twin?',
    title: 'Can You Contact Your Spotify Wrapped Audio Twin? (2026)',
    desc: 'Spotify Wrapped doesn’t show your Audio Twin’s name or profile. See how to find the exact person and how a private chat opens once you both say yes.',
    h1: 'Can you contact your Spotify Wrapped Audio Twin?',
    lede: 'Not inside Spotify Wrapped. The Audio Twin story gives you anonymous clues, not a name, username or message button. You may be able to find the exact person outside Spotify if they also choose to search and the cards fit.',
    sections: [
      ['What Spotify does and doesn’t show', `<p>${link(NEWSROOM, 'Spotify’s Audio Twin announcement')} says the person is in another country and that the story does not share identifying information. Spotify also told ${link(PRESS, 'TechCrunch')} it does not offer a way for twins to contact each other inside the feature. There is no official username lookup.</p>`],
      ['Can a Spotify Wrapped share link reveal who your Audio Twin is?', `<p><strong>No. Spotify’s Audio Twin story is anonymous. A share link is not a way to open the other listener’s Spotify profile.</strong> If you only have the link, return to your own Audio Twin story in the Spotify mobile app and save the cards you can still see. If the story is gone, use screenshots you’ve already saved. Don’t enter a Spotify password into an unofficial finder.</p><p><strong>This finder takes screenshots or clues you type, not Spotify share links.</strong> Start with the clues you actually have. The ${link('/audio-twin-card-checklist/', 'illustrated screenshot checklist')} shows what to look for.</p>`],
      ['How to meet the person, step by step', `<ol><li>Save the Audio Twin screenshots before closing Wrapped. The two music cards often contain better clues than age or city alone.</li><li>Start a search with the clues from the card and the requested details about yourself. You don’t need to sign in with Spotify.</li><li>Keep the private link. You can reopen it later, even if your Twin hasn’t started searching yet.</li><li>If a candidate appears, compare the clues. Confirm only if the card describes you. On this site, a private chat opens only after both people confirm and both say they are open to be contacted.</li></ol><p>Not sure which details matter? Use the ${link('/audio-twin-card-checklist/', 'Audio Twin card checklist')}.</p>`],
      ['Can you message your Audio Twin?', `<p>Not in Spotify. On this site, once you both confirm the match and both say you are open to be contacted, a private chat opens. It is text only: links, handles and phone numbers are refused, so nobody can pull you elsewhere. Either of you can block at any time, which deletes the chat for both of you, and “Block &amp; report” sends it for review. Nobody sees your email address.</p>`],
      ['Which link is safe to share?', '<ul><li><strong>Spotify’s Wrapped share link:</strong> shares Wrapped content, not the Twin’s identity.</li><li><strong>This finder’s public invitation:</strong> opens a new search and contains no name or location of yours. Its link can carry the clues Wrapped printed on your twin’s card, after the #, but never the second connection artist.</li><li><strong>Your private search link:</strong> opens and manages your saved search. Keep this link to yourself.</li></ul>'],
      ['Why a match might not appear', `<p>The other person may never register, or two entries may fit equally well. Spotify hasn’t published enough detail to guarantee that its assignment is reciprocal in every case. A possible match is not proof of identity. ${link('/audio-twin-match/', 'See what the checker does with a match, a lookalike or an ambiguous result')}.</p><p>If you never got a Twin card in the app, see ${link('/audio-twin-not-showing/', 'why an Audio Twin can be missing')}.</p>`],
    ],
  },
  'audio-twin-card-checklist': {
    link: 'Audio Twin card and screenshot checklist',
    title: 'Spotify Audio Twin Cards: Screenshot & Clue Checklist',
    desc: 'Which Spotify Wrapped Audio Twin screenshots do you need? Learn what to copy from the profile, connection and gifted-song cards, and what you can skip.',
    h1: 'What to screenshot on your Spotify Wrapped Audio Twin cards',
    images: CARD_ART.map(([src]) => src),
    lede: 'Save the Audio Twin profile, “How you’re connected,” and the song from your Twin’s library if they appear. The illustrations below are fictional examples, not Spotify screenshots. You don’t need to paste your whole Wrapped; your own music summary can be imported separately. Start with the clues you actually see and leave anything uncertain blank.',
    sections: [
      ['Where to open the story again', `<p>Open the Spotify mobile app. Go to Home, open the Wrapped feed and choose Your Stories. The “Your Top Songs” playlist is not the full Wrapped. Here are ${link(SPOTIFY_SUPPORT, 'Spotify’s instructions for finding Wrapped')}. If the entire story is missing, ${link('/audio-twin-not-showing/', 'check eligibility and app access')} first. If you only have a Spotify share link, ${link('/contact-audio-twin/', 'see what it can and can’t tell you')}.</p>`],
      ['Card 1: the anonymous profile', `<p>Use the place as Spotify describes it: “near Lisbon” is an approximate area, not someone’s home address. Note the age <em>on this card</em>, star sign, listening time and Spotify join month or year if shown. Do not copy the separate ${link(SPOTIFY_LISTENING, 'Listening Age')} result, which Spotify estimates from listening habits.</p>${card(0)}`],
      ['Card 2: how you’re connected', `<p>Copy both artist names in the combination, if shown. Keep any shared song or genre separate from the track your Twin gave you. If only one artist is readable, enter that one rather than guessing the other.</p>${card(1)}`],
      ['Card 3: the gifted track', `<p>This track was selected from your Twin’s top tracks. Copy the full title and artist. If a number of plays is printed on the card, you can record it too, but do not infer a number from your own listening stats. If the card is missing, leave it blank.</p>${card(2)}`],
      ['A filled-out example without real user data', '<p><strong>Illustration, not a real Wrapped card:</strong> near Lisbon; joined June 2019; artist pair Neon Heron and Paper Orbit; gifted track “Afterlight” by Neon Heron. The gift belongs in the gifted-track field, not the shared-song field. A city alone is not enough to identify a person.</p>'],
      ['Can I search if my Twin’s location is missing?', '<p>Yes. If you don’t know your Twin’s city or country, skip the profile card and use clues from the connection or gifted-song cards. The form still requires your own country and age before you can submit a search. Leave unknown Twin details blank; a music clue alone does not confirm a match.</p>'],
      ['Can I import screenshots and my own Wrapped summary?', `<p>Choose your Twin’s screenshots in step 1. Your browser reads them on your device; the image files are not sent. Recognized clues appear in editable fields. When you submit the search, the form values are saved, not the screenshots. Scanning is available on pages in English, German, Spanish, Portuguese, French, Italian, Dutch, Polish and Turkish; it uses English plus the page’s language. Review every filled field before submitting, especially any marked “Please check”: some fields are inferred from card layout and text can be missed. Details you already typed and a location you chose stay in place.</p><p>In step 5, select an image of your own Wrapped summary separately to import your top artists, top songs and top genre. It keeps entries you typed and skips duplicates; it does not replace the Twin-card clues. See ${link('/audio-twin-match/', 'how the matching guide compares your details')}.</p>`],
    ],
  },
};
