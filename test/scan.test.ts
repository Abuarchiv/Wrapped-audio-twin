// The texts below are the real output of the text recognition for the three official Audio Twin cards
// (Spotify's press image, 275 px wide, enlarged four times), including the noise from covers and icons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSummary, parseWrapped, unclearFields } from '../src/client/scan.ts';
import { fileIndex } from './helpers/places.ts';

const CARD1 = `< = ®\nYou audio twin is close to\nBarcelona, Spain\nAge: Star sign: |\n33 Virgo |\nUsually listens: Joined Spotify:\nLate night June 2020\n«<>\nNext ,\nN} Add to Liked Songs`;
const CARD2 = `< tl. Dry Spell + Kacey Musgraves P\nHow you’re connected\n- a -\n~~\n& 3 : Fd v\nre N i\nLis X\nfis: # 4\nYou two hop from Trueno to Kacey\nMusgraves without missing a beat. 5 of your\ntop artists are the same. And you share Latin\nR&B as a top genre. Woah.\nAgh`;
const CARD3 = `< Wl. BBYWOW - KAROLG, Judeline,ruso.. CJ)\nFrom your twin’s library\n/ : J Y/ i - x\n2 J\n; j i roy pak kA 2 “m\nBbY WOW\nKAROL G, Judeline, rusowsky\nThey've played it 27 times. We think you might like it too.\nNext\nJ Add to Liked Songs`;

test('screenshot import: all three cards become form fields', () => {
  const { index } = fileIndex();
  assert.deepEqual(parseWrapped(CARD1, index, 'de'), { country: 'ES', place: 'Barcelona, Spanien', age: '33', sign: 'virgo', listen: 'latenight', jm: '6', jy: '2020' });
  assert.deepEqual(parseWrapped(CARD2, index, 'de'), { a1: 'Trueno', a2: 'Kacey Musgraves', shared: '5', genre: 'Latin R&B' });
  assert.deepEqual(parseWrapped(CARD3, index, 'de'), { plays: '27', giftT: 'BbY WOW', giftA: 'KAROL G, Judeline, rusowsky' });
  assert.equal(parseWrapped(CARD1, index, 'en').place, 'Barcelona, Spain');
});

test('screenshot import: a German card, an unknown city, an unrelated picture', () => {
  const { index } = fileIndex();
  assert.deepEqual(
    parseWrapped('Dein Audio Twin ist in der Nähe von\nMünchen, Deutschland\nAlter: Sternzeichen:\n29 Fische\nHört meistens: Bei Spotify seit:\nAbends September 2016', index, 'de'),
    { country: 'DE', place: 'München, Deutschland', age: '29', sign: 'pisces', listen: 'evening', jm: '9', jy: '2016' },
  );
  assert.deepEqual(
    parseWrapped('Tu gemelo está cerca de\nKleinkleckersdorf, España\nEdad:\n41 Leo\nmarzo 2019', index, 'de'),
    { country: 'ES', place: 'Kleinkleckersdorf, Spanien', age: '41', sign: 'leo', jm: '3', jy: '2019' },
    'the country stays even when the city is unknown',
  );
  assert.deepEqual(parseWrapped('Einkaufsliste\n33 Eier, 5 Brote\nLeo anrufen', index, 'de'), {}, 'not a Wrapped card: nothing is filled in');
  assert.deepEqual(parseWrapped('', index, 'de'), {});
});

// Real OCR output (same models the site ships) of rendered Wrapped summary cards in English and Portuguese.
const SUM_EN = "Top Artists Top Songs\n\n1 Bad Bunny 1 Papasito\n\n2 KATSEYE 2 Ain'tIn LA\n\n3 Rauw Alejandro 3 Spend Dat\n\n4 KAROL G 4 REDRED\n\n5 CORTIS 5 Animal\n\nMinutes Listened Top Genre\n525,600 Dance Pop\n";
const SUM_PT = 'Artistas mais ouvidos Músicas mais ouvidas\n\n1 Anitta 1 Ai Ai Ai\n\n2 Jao 2 Coração Partido\n3 Marília Mendonça 3 Sao Paulo\n\n4 Matué 4 llusao\n\n5 Liniker 5 Vicio\n\nMinutos ouvidos Gênero mais ouvido\n525,600 Sertanejo\n';

test('own Wrapped summary: two columns become your artists, songs and genre in any language', () => {
  assert.deepEqual(parseSummary(SUM_EN), { artists: 'Bad Bunny\nKATSEYE\nRauw Alejandro\nKAROL G\nCORTIS', songs: "Papasito\nAin'tIn LA\nSpend Dat\nREDRED\nAnimal", genres: 'Dance Pop' });
  assert.deepEqual(parseSummary(SUM_PT), { artists: 'Anitta\nJao\nMarília Mendonça\nMatué\nLiniker', songs: 'Ai Ai Ai\nCoração Partido\nSao Paulo\nllusao\nVicio', genres: 'Sertanejo' });
  assert.deepEqual(parseSummary('Top-Songs\n1 Papasito\n2 Animal\n3 Spend Dat\nTop-Artists\n1 Bad Bunny\n2 KATSEYE\n3 CORTIS'), { artists: 'Bad Bunny\nKATSEYE\nCORTIS', songs: 'Papasito\nAnimal\nSpend Dat' }, 'stacked lists: the label decides');
  assert.deepEqual(parseSummary('Einkaufsliste\n1 Eier\n2 Brot'), {}, 'not a summary: nothing is filled in');
});

test('screenshot fields with low confidence or typical misreadings are marked for a second look', () => {
  const words = [{ text: 'Coração', confidence: 92 }, { text: 'llusao', confidence: 89 }, { text: "Ain'tIn", confidence: 74 }, { text: 'Animal', confidence: 93 }, { text: '33', confidence: 60 }];
  assert.deepEqual(unclearFields({ songs: 'Coração Partido\nllusao', genres: 'Animal', age: '33', sign: 'virgo' }, words), ['songs', 'age']);
});

// Real OCR output (site models, eng + page language) of rendered cards with likely German, Spanish, Portuguese and French
// wording. Spotify's localized card sentences were not public on 2026-12-03, so these fields are read by structure and marked.
const LOCAL: Record<'de' | 'es' | 'pt' | 'fr', string[]> = {
  de: [
    "Dein Audio Twin ist in der Nähe von\nBarcelona, Spanien\nAlter: Sternzeichen:\n\n33 Jungfrau\n\nHort meistens: Bei Spotify seit:\n\nSpät nachts Juni 2020\n",
    "So seid ihr connected\n\nIhr springt von Trueno zu Kacey Musgraves,\nohne einen Beat zu verpassen. 5 eurer Top-\nArtists sind gleich. Und ihr teilt Latin R&B\nals Top-Genre.\n",
    "Aus der Bibliothek deines Twins\n\nBbY WOW\n\nKAROL G, Judeline, rusowsky\n\nDein Twin hat ihn 27 Mal gehört. Vielleicht gefällt er dir auch.\n"
  ],
  es: [
    "Tu audio twin esta cerca de\nBarcelona, España\nEdad: Signo:\n\n33 Virgo\n\nSuele escuchar: Se unió a Spotify:\n\nDe madrugada junio de 2020\n",
    "Cómo están conectados\n\nPasan de Trueno a Kacey Musgraves sin\nperder el ritmo. 5 de sus artistas top son los\nmismos. Y comparten Latin R&B como\ngénero top.\n",
    "De la biblioteca de tu twin\n\nBbY WOW\n\nKAROL G, Judeline, rusowsky\n\nLo ha escuchado 27 veces. Creemos que también te puede\ngustar.\n"
  ],
  pt: [
    "Seu audio twin esta perto de\nBarcelona, Espanha\nIdade: Signo:\n\n33 Virgem\n\nCostuma ouvir: Entrou no Spotify:\n\nDe madrugada junho de 2020\n",
    "Como vocês estão conectados\n\nVocês vão de Trueno a Kacey Musgraves\nsem perder o ritmo. 5 dos seus artistas\nfavoritos são os mesmos. E vocês\ncompartilham Latin R&B como gênero\nfavorito.\n",
    "Da biblioteca do seu twin\n\nBbY WOW\n\nKAROL G, Judeline, rusowsky\n\nOuviu 27 vezes. Achamos que você também pode gostar.\n"
  ],
  fr: [
    "Ton audio twin est prés de\nBarcelone, Espagne\nAge : Signe :\n\n33 Vierge\n\nÉcoute surtout : A rejoint Spotify :\n\nLa nuit juin 2020\n",
    "Comment vous étes connectés\n\nVous passez de Trueno a Kacey Musgraves\nsans perdre le rythme. 5 de vos artistes\npréférés sont les mémes. Et vous partagez\nLatin R&B comme genre préféré.\n",
    "De la bibliothèque de ton twin\n\nBbY WOW\n\nKAROL G, Judeline, rusowsky\n\nIl l’a écouté 27 fois. On pense que ça pourrait te plaire.\n"
  ]
};

test('twin cards in German, Spanish, Portuguese and French: all three cards fill the form, structural reads are marked', () => {
  const { index } = fileIndex();
  const places = { de: 'Barcelona, Spanien', es: 'Barcelona, España', pt: 'Barcelona, Espanha', fr: 'Barcelone, Espagne' };
  for (const [locale, cards] of Object.entries(LOCAL) as [keyof typeof LOCAL, string[]][]) {
    const fields = {}, guessed = new Set<string>();
    for (const text of cards) Object.assign(fields, parseWrapped(text, index, locale, guessed));
    assert.deepEqual(fields, {
      country: 'ES', place: places[locale], age: '33', sign: 'virgo', listen: 'latenight', jm: '6', jy: '2020',
      shared: '5', a1: 'Trueno', a2: 'Kacey Musgraves', genre: 'Latin R&B', plays: '27', giftT: 'BbY WOW', giftA: 'KAROL G, Judeline, rusowsky',
    }, locale);
    for (const field of ['shared', 'a1', 'a2', 'genre', 'plays', 'giftT', 'giftA']) assert.ok(guessed.has(field), `${locale}: ${field} is marked for a check`);
    for (const field of ['country', 'age', 'sign', 'jm', 'jy']) assert.ok(!guessed.has(field), `${locale}: ${field} is not marked`);
  }
});

test('structural fallbacks stay quiet on unrelated text and never take a card heading as the song', () => {
  const { index } = fileIndex();
  assert.deepEqual(parseWrapped('Aus der Bibliothek deines Twins\nKAROL G, Judeline, rusowsky\nDein Twin hat ihn 27 Mal gehört.', index, 'de'), {}, 'title missing: the heading is not used');
  assert.deepEqual(parseWrapped('Wir fahren von Berlin zu Oma. 5 Kinder kommen mit.', index, 'de'), {}, 'no artist word: nothing');
  assert.deepEqual(parseWrapped('Ich war 3 Mal in Rom', index, 'de'), {}, 'fewer than two rows above: nothing');
});

// Shapes seen on cards people posted publicly on 2026-12-04 (names and numbers changed): the second wording of the
// connection card, the song both played, and a city that wraps after its comma.
test('screenshot import: the cards as Wrapped really shows them', () => {
  const { index } = fileIndex();
  assert.deepEqual(
    parseWrapped(`How We’re Connected\n— & V N\n7 SU a\nWe both jump from ADELA to Alligatoah without missing\na beat.\nWe both have K-Pop as a top genre. We each played\nREDRED by CORTIS more than 17 times.\n=) SPOTIFY.COM/WRAPPED`, index, 'en'),
    { a1: 'ADELA', a2: 'Alligatoah', genre: 'K-Pop', songT: 'REDRED', songA: 'CORTIS' },
  );
  assert.deepEqual(
    parseWrapped(`How you’re connected\n©} ;\nYou two hop from Rema to Asake without\nmissing a beat. 36 of your top artists are the same.\nAnd you each played CALM DOWN by Rema more than 54 times. Parallel lives.\n. NN Share this story be`, index, 'en'),
    { a1: 'Rema', a2: 'Asake', shared: '36', songT: 'CALM DOWN', songA: 'Rema' },
  );
  assert.deepEqual(
    parseWrapped(`Your audio twin is close to\nJakarta,\nIndonesia\nAge Star sign\n27 Aquarius\nUsually listens Joined Spotify\nAfternoon October\n2023`, index, 'en'),
    { country: 'ID', place: 'Jakarta, Indonesia', age: '27', sign: 'aquarius', listen: 'afternoon', jm: '10', jy: '2023' },
  );
});

test('screenshot import: an age out of range leaves the field empty, never the clock of the screenshot', () => {
  const { index } = fileIndex();
  const found = parseWrapped('Your audio twin is close to\nJakarta, Indonesia\nAge Star sign\n17 Aquarius\nUsually listens Joined Spotify\nAfternoon October\n2023\n19:55 - 03/12/26 + 1 Views', index, 'en');
  assert.equal(found.age, undefined);
  assert.equal(found.sign, 'aquarius');
});

// The French and Spanish cards as posted on 2026-12-04 (names and numbers changed), with the noise of the picture.
test('screenshot import: French and Spanish cards, both of them', () => {
  const { index } = fileIndex();
  assert.deepEqual(
    parseWrapped(`Mon sosie audio\nRéside vers:\n\nLyon, France\n\nAge Signe astrologique\n\n34 Vierge\nMoment d'écoute favori Date d'inscription\nL'aprées-midi Avril 2014\n4 SPOTIFY.COM/WRAPPED`, index, 'fr'),
    { country: 'FR', place: 'Lyon, France', age: '34', sign: 'virgo', listen: 'afternoon', jm: '4', jy: '2014' },
  );
  const fr = new Set<string>();
  assert.deepEqual(
    parseWrapped(`Ce qui nous lie\nve. i ¿a Je\nNotre point commun : on peut passer de Angèle a\nOrelsan sans transition.\nOn a Pop francais parmi nos genres préférés. On a écouté\nBalance ton quoi par Angèle plus de 19 fois.\n4 - | SPOTIFY.COM/WRAPPED`, index, 'fr', fr),
    { a1: 'Angèle', a2: 'Orelsan', genre: 'Pop francais', songT: 'Balance ton quoi', songA: 'Angèle' },
    'the song both played is never taken for the gifted one',
  );
  assert.equal(fr.size, 0);
  assert.deepEqual(
    parseWrapped(`Mi alma gemela musical\nCerca de:\nAustin,\nEE. UU.\n\nEdad Signo del zodiaco\n31 Escorpio\n\nSuele escuchar contenido Fecha en que se unió a\n\nPor la tarde =D\nMayo de\n2018 |\n=) SPOTIFY.COM/WRAPPED`, index, 'es'),
    { country: 'US', place: 'Austin, Estados Unidos', age: '31', sign: 'scorpio', listen: 'afternoon', jm: '5', jy: '2018' },
  );
  assert.deepEqual(
    parseWrapped(`Nuestra conexión\nEE no\nPÉ, A 7 gy,\nPasamos de Bad Bunny a Rosalía sin perder ni un\ncompás.\nEl Reggaeton esta entre nuestros géneros top.\nCoincidimos en 21 artistas de nuestro top.\n=) SPOTIFY.COM/WRAPPED`, index, 'es'),
    { a1: 'Bad Bunny', a2: 'Rosalía', genre: 'Reggaeton', shared: '21' },
  );
});

// Shapes seen on cards people posted on 2026-12-04 (names, numbers and cities changed): a city-state without a comma, a country
// that wraps inside its name, a part of the United Kingdom, and cards in Czech and Serbian.
test('screenshot import: Hong Kong without a comma, England, "Viet / Nam", Czech and Serbian cards', () => {
  const { index } = fileIndex();
  assert.deepEqual(
    parseWrapped('7:40 TRC 73\nYour audio twin is close to\nSingapore\nAge Star sign\n34 Gemini\nUsually listens Joined Spotify\nEarly evening July 2019\nShare this story', index, 'en'),
    { country: 'SG', place: 'Singapore', age: '34', sign: 'gemini', listen: 'evening', jm: '7', jy: '2019' },
  );
  assert.equal(parseWrapped('Your audio twin is close to\nHong Kong\nAge Star sign\n25 Leo', index, 'en').country, 'HK');
  assert.equal(parseWrapped('Your audio twin is\nclose to\nLeeds,\nEngland\nAge Star sign\n20 Libra\nUsually listens Joined Spotify\nLate night October\n2023', index, 'en').country, 'GB');
  assert.deepEqual(
    parseWrapped('My Audio Twin\nLocated close to:\nDa Nang, Viet\nNam\nAge Star sign\n31 Scorpio\nUsually listens Joined Spotify\nMorning March 2018', index, 'en'),
    { country: 'VN', place: 'Da Nang, Vietnam', age: '31', sign: 'scorpio', listen: 'morning', jm: '3', jy: '2018' },
  );
  const cs = new Set<string>(), sr = new Set<string>();
  assert.deepEqual(
    parseWrapped('Tvoje poslechové dvojce\nje pobliz\nBrno, Kanada\nVék Znameni\n41 Rak\nObvykle posloucha Ve Spotify od\nOdpoledne Brezen 2015\nDalsi', index, 'en', cs),
    { country: 'CA', place: 'Brno, Canada', age: '41', sign: 'cancer', listen: 'afternoon', jm: '3', jy: '2015' },
  );
  assert.deepEqual(
    parseWrapped('Moj audio dvojnik\nLokacija je u blizini:\nSarajevo, Albanija\nUzrast Horoskopskiznak\n33 Ovan\nObicno slusa Pridruzio/la se usluzi Spotify\nKasno uvece Jun 2020.\nry Ty', index, 'en', sr),
    { country: 'AL', place: 'Sarajevo, Albania', age: '33', sign: 'aries', listen: 'latenight', jm: '6', jy: '2020' },
  );
  assert.ok(sr.has('sign') && !sr.has('listen'), 'dictionary star signs are marked, the verified listening time is not');
  assert.deepEqual(parseWrapped('Our Singapore trip\nSingapore Airlines\n5 Leo', index, 'en'), {}, 'a city-state only counts as a whole row');
});

test('screenshot import: two German story pages side by side, noise behind the country, the age is the number that starts a row', () => {
  const { index } = fileIndex();
  const both = 'So seidihr connected\nDein Audio Twin befindet sichin ~ Hy Gy\nder N&he von | / he XK\n. fa 9 = ;\nHamburg, Deutschland PN § -. g\nAlter Sternzeichen 3 22 3 .\n26 Zwillinge : B 129 1\nUbliche Musikhorzeit Nutzt Spotify seit 4\nNachmittag Marz2021\n'
    + 'Ihr beide wechselt nahtlos von Dua Lupo zu\nMax Muster. Ihr habt beide das gleiche\nTop-Genre: Pop Rock. Ihr habt beide den Song\n„Blue Harbor“ von Anna Beispiel mehr\n«<> w— als 21 Mal gehört. Parallele Leben.\nWeiter Weiter';
  const guessed = new Set<string>();
  assert.deepEqual(parseWrapped(both, index, 'en', guessed), {
    country: 'DE', place: 'Hamburg, Germany', age: '26', sign: 'gemini', listen: 'afternoon', jm: '3', jy: '2021',
    a1: 'Dua Lupo', a2: 'Max Muster', genre: 'Pop Rock', songT: 'Blue Harbor', songA: 'Anna Beispiel',
  });
  assert.equal(guessed.size, 0, 'the song both played is never the gift');
});

test('screenshot import: a person\'s own summary list never fills twin fields, a broken month line still finds its month', () => {
  const { index } = fileIndex();
  for (const text of [
    'Top Artists Top Songs\n1 Rita Ora 1 Loser\n2 Tame Roses 2 Fame Gun\n3 A$AP Mocky 3 Rendezvous\n4 Tyler,The Maker 4 E85\n5 Don Toller 5 Brooklyn Baby\nMinutes Listened Top Genre\n46,187 Pop Rap',
    'Top Artists Top Songs Top\n1 Dance Dan 1Strawberry\n2 Polyphia 2 Midnight\n3 DON BROCO 3 Animal\n4 Static Dress 4 Starting Over\n5 Hozier 5 CAN YOU FEEL IT\nMinutes Listened Top Genre\n16,125 Metal',
  ]) assert.deepEqual(parseWrapped(text, index, 'en'), {}, 'nothing twin-like in a summary');
  assert.deepEqual(
    parseWrapped('Your audio twin is close to\nTbilisi, Georgia\nAge Star sign\n30 Taurus\nUsually listens Joined Spotify\nEarly February\nevening 2026', index, 'en', new Set()),
    { country: 'GE', place: 'Tbilisi, Georgia', age: '30', sign: 'taurus', listen: 'evening', jy: '2026', jm: '2' },
  );
});
