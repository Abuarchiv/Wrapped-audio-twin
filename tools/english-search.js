import { NEWSROOM } from './missing-guide.js';

const SPOTIFY_SUPPORT = 'https://support.spotify.com/us/article/spotify-wrapped/';
const SPOTIFY_LISTENING = 'https://newsroom.spotify.com/2026-12-02/wrapped-explained-listening-receipts/';
const PRESS = 'https://techcrunch.com/2026/12/02/someone-made-a-website-to-help-you-find-your-spotify-wrapped-audio-twin/';
const link = (url, label) => `<a class="textlink" href="${url}">${label}</a>`;

const cardArt = [
  ['/guide-art/audio-twin-profile.svg', 'Illustrated profile: near Lisbon, age 26, joined Spotify in June 2019.'],
  ['/guide-art/audio-twin-artist-pair.svg', 'Illustrated artist pair: Neon Heron and Paper Orbit.'],
  ['/guide-art/audio-twin-gifted-song.svg', 'Illustrated gifted song: Afterlight by Neon Heron, from the Twin’s top tracks.'],
];
const card = (i) => {
  const [src, alt] = cardArt[i];
  return `<img class="clue-art" src="${src}" width="640" height="244" loading="lazy" decoding="async" alt="${alt}">`;
};

export const ENGLISH_SEARCH = {
  'contact-audio-twin/': {
    link: 'Can you contact your Audio Twin?',
    title: 'Can You Contact Your Spotify Wrapped Audio Twin? (2026)',
    desc: 'Spotify Wrapped doesn’t show your Audio Twin’s name or profile. See what you can do to find the exact person and what happens before contact is shared.',
    h1: 'Can you contact your Spotify Wrapped Audio Twin?',
    lede: 'Not inside Spotify Wrapped. The Audio Twin story gives you anonymous clues, not a name, username or message button. You may be able to find the exact person outside Spotify if they also choose to search and the cards fit.',
    sections: [
      ['What Spotify does and doesn’t show', `<p>${link(NEWSROOM,'Spotify’s Audio Twin announcement')} says the person is in another country and that the story does not share identifying information. Spotify also told ${link(PRESS,'TechCrunch')} it does not offer a way for twins to contact each other inside the feature. There is no official username lookup.</p>`],
      ['How to meet the person, step by step', `<ol><li>Save the Audio Twin screenshots before closing Wrapped. The two music cards often contain better clues than age or city alone.</li><li>Start a search with the clues from the card and the requested details about yourself. You don’t need to sign in with Spotify.</li><li>Keep the private link. You can reopen it later, even if your Twin hasn’t started searching yet.</li><li>If a candidate appears, compare the clues. Confirm only if the card describes you. On this site, a contact method is only shown after both people confirm and both opt in to sharing it.</li></ol><p>Not sure which details matter? Use the ${link('/audio-twin-card-checklist/','Audio Twin card checklist')}.</p>`],
      ['Can I share my hunt without publishing the clues?', '<p>Yes. After saving, share the public invitation, not your private link. The invitation opens a new search and contains no name, location or card details. Keep the private link to yourself: it can open and manage your search.</p>'],
      ['Why a match might not appear', `<p>The other person may never register, or two entries may fit equally well. Spotify hasn’t published enough detail to guarantee that its assignment is reciprocal in every case. A possible match is not proof of identity. ${link('/audio-twin-match/','See what the checker does with a match, a lookalike or an ambiguous result')}.</p><p>If you never got a Twin card in the app, see ${link('/audio-twin-not-showing/','why an Audio Twin can be missing')}.</p>`],
    ],
  },
  'audio-twin-card-checklist/': {
    link: 'Audio Twin card and screenshot checklist',
    title: 'Spotify Audio Twin Cards: Screenshot & Clue Checklist',
    desc: 'Which Spotify Wrapped Audio Twin screenshots do you need? Learn what to copy from the profile, connection and gifted-song cards, and what you can skip.',
    h1: 'What to screenshot on your Spotify Wrapped Audio Twin cards',
    images: cardArt.map(([path]) => path),
    lede: 'Save the Audio Twin profile, “How you’re connected,” and the song from your Twin’s library if they appear. The illustrations below are fictional examples, not Spotify screenshots. You don’t need to paste your whole Wrapped. Start with the clues you actually see and leave anything uncertain blank.',
    sections: [
      ['Where to open the story again', `<p>Open the Spotify mobile app. Go to Home, open the Wrapped feed and choose Your Stories. The “Your Top Songs” playlist is not the full Wrapped. Here are ${link(SPOTIFY_SUPPORT,'Spotify’s instructions for finding Wrapped')}. If the entire story is missing, ${link('/audio-twin-not-showing/','check eligibility and app access')} first.</p>`],
      ['Card 1: the anonymous profile', `<p>Use the place as Spotify describes it: “near Lisbon” is an approximate area, not someone’s home address. Note the age <em>on this card</em>, star sign, listening time and Spotify join month or year if shown. Do not copy the separate ${link(SPOTIFY_LISTENING,'Listening Age')} result, which Spotify estimates from listening habits.</p>${card(0)}`],
      ['Card 2: how you’re connected', `<p>Copy both artist names in the combination, if shown. Keep any shared song or genre separate from the track your Twin gave you. If only one artist is readable, enter that one rather than guessing the other.</p>${card(1)}`],
      ['Card 3: the gifted track', `<p>This track was selected from your Twin’s top tracks. Copy the full title and artist. If a number of plays is printed on the card, you can record it too, but do not infer a number from your own listening stats. If the card is missing, leave it blank.</p>${card(2)}`],
      ['A filled-out example without real user data', '<p><strong>Illustration, not a real Wrapped card:</strong> near Lisbon; joined June 2019; artist pair Neon Heron and Paper Orbit; gifted track “Afterlight” by Neon Heron. The gift belongs in the gifted-track field, not the shared-song field. A city alone is not enough to identify a person.</p>'],
      ['Can I import images instead of typing?', `<p>Yes. Choose screenshots in the finder and inspect the fields before saving. Your browser reads the images on-device; you submit the form values, not the images. Recognition is not complete in every language, so type anything it misses. Next, see ${link('/contact-audio-twin/','how a match can turn into a conversation')}.</p>`],
    ],
  },
};
