// The texts below are the real output of the text recognition for the three official Audio Twin cards
// (Spotify's press image, 275 px wide, enlarged four times), including the noise from covers and icons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASSET_SIZES, MODEL_BYTES, columnTexts, parseSummary, parseWrapped, scanImages, scanMegabytes, slowConnection, stopLoading, unclearFields } from '../src/client/scan.ts';
import type { OcrLine } from '../src/client/scan.ts';
import { MESSAGES } from '../src/i18n/index.ts';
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

// A city whose name wraps inside itself, a noise row between the rows of one city, a country lost on the way: shapes a long city name
// makes on the card. A wrong city read as certain is worse than none, so what cannot be put together stays marked.
const WRAP_TAIL = '\nAge Star sign\n29 Pisces\nUsually listens Joined Spotify\nAfternoon May 2021';
const twin = (...head: string[]): string => `Your audio twin is close to\n${head.join('\n')}${WRAP_TAIL}`;

test('screenshot import: a city name that wraps inside itself keeps its first line, when the two lines together are a city', async () => {
  const { index } = fileIndex();
  await index.loadAll();
  const place = (text: string): string | undefined => parseWrapped(text, index, 'en').place;
  assert.equal(place(twin('Frankfurt am', 'Main, Germany')), 'Frankfurt, Germany', 'not "Main, Germany"');
  assert.equal(place(twin('Newcastle upon', 'Tyne, United Kingdom')), 'Newcastle, United Kingdom');
  assert.equal(place(twin('Santa Cruz de', 'Tenerife, Spain')), 'Santa Cruz de Tenerife, Spain');
  assert.equal(place(twin('Salt Lake', 'City, United States')), 'Salt Lake City, United States');
  assert.equal(place(twin('Hong', 'Kong')), 'Hong Kong', 'a city-state breaks too');
  assert.equal(place(twin('Barcelona, Spain')), 'Barcelona, Spain', 'the heading above is never part of the city');
  // Not a city together: the first line stays out, and the place is marked, never presented as certain.
  const guessed = new Set<string>();
  assert.equal(parseWrapped(twin('Hinterwald am', 'Kleinbach, Germany'), index, 'en', guessed).place, 'Kleinbach, Germany');
  assert.ok(guessed.has('place'), 'a place that is on no map is marked');
});

test('screenshot import: a noise row inside the city, three rows, a lost country row or a lost city row do not lose the card', async () => {
  const { index } = fileIndex();
  await index.loadAll();
  const all = { age: '29', sign: 'pisces', listen: 'afternoon', jm: '5', jy: '2021' };
  assert.deepEqual(parseWrapped(twin('Kuala Lumpur,', '[]', 'Malaysia'), index, 'en'), { country: 'MY', place: 'Kuala Lumpur, Malaysia', ...all });
  assert.deepEqual(parseWrapped(twin('Rio de', 'Janeiro,', 'Brazil'), index, 'en'), { country: 'BR', place: 'Rio de Janeiro, Brazil', ...all });
  assert.deepEqual(parseWrapped(twin('Ho Chi Minh City,', 'Viet', 'Nam'), index, 'en'), { country: 'VN', place: 'Ho Chi Minh City, Vietnam', ...all });
  // The city row is gone (cropped, or not read): the row with the age and the star sign still carries the rest.
  assert.deepEqual(parseWrapped(twin('Alkmaar,'), index, 'en'), all, 'country row lost');
  assert.deepEqual(parseWrapped(`Age Star sign\n29 Pisces\nUsually listens Joined Spotify\nAfternoon May 2021`, index, 'en'), all, 'city row cropped away');
  assert.deepEqual(parseWrapped('Einkaufsliste\n33 Eier, 5 Brote\n44 Leo anrufen', index, 'de'), {}, 'a number and a name are no card');
});

test('screenshot import: a gifted song whose title or artists wrap onto a second line', () => {
  const { index } = fileIndex();
  const card = (...rows: string[]): string => `From your twin’s library\n/ : J Y/ i - x\n${rows.join('\n')}\nThey’ve played it 27 times. We think you might like it too.`;
  const guessed = new Set<string>();
  assert.deepEqual(
    parseWrapped(card('Where the Streets Have No Name (I Can’t Take My', 'Eyes Off You) (Live)', 'U2, Pet Shop Boys'), index, 'en', guessed),
    { plays: '27', giftT: 'Where the Streets Have No Name (I Can’t Take My Eyes Off You) (Live)', giftA: 'U2, Pet Shop Boys' },
  );
  assert.ok(guessed.has('giftT') && !guessed.has('giftA'), 'a title put together from two rows is marked');
  const artists = new Set<string>();
  assert.deepEqual(
    parseWrapped(card('BBYWOW', 'KAROL G, Judeline, rusowsky, Feid, Bad Bunny,', 'Rauw Alejandro, Peso Pluma'), index, 'en', artists),
    { plays: '27', giftT: 'BBYWOW', giftA: 'KAROL G, Judeline, rusowsky, Feid, Bad Bunny, Rauw Alejandro, Peso Pluma' },
    'the second artist row is not the artists, and the first is not the title',
  );
  assert.ok(artists.has('giftA'));
  const plain = new Set<string>();
  assert.deepEqual(parseWrapped(card('BBYWOW', 'KAROL G, Judeline', 'i'), index, 'en', plain), { plays: '27', giftT: 'BBYWOW', giftA: 'KAROL G, Judeline' }, 'a stray mark between artists and the count');
  assert.equal(plain.size, 0, 'the cover noise above a one-line title is not a title line');
});

test('screenshot import: a month word that means two months is settled by the card’s country, or marked', () => {
  const { index } = fileIndex();
  const hr = new Set<string>(), pl = new Set<string>(), other = new Set<string>();
  assert.equal(parseWrapped('Zagreb, Hrvatska\nDob Znak\n29 Ribe\nPopodne Listopad 2021', index, 'en', hr).jm, '10', 'Croatian "Listopad" is October');
  assert.ok(!hr.has('jm'));
  assert.equal(parseWrapped('Warszawa, Polska\nWiek Znak\n29 Ryby\nListopad 2021', index, 'en', pl).jm, '11', 'Polish "Listopad" is November');
  assert.ok(!pl.has('jm'));
  assert.equal(parseWrapped('Wien, Österreich\nAlter Zeichen\n29 Fische\nListopad 2021', index, 'en', other).jm, '11');
  assert.ok(other.has('jm'), 'a country that speaks neither: the month is a guess');
});

test('screenshot import: "to" inside an artist name makes the pair a guess, not a certainty', () => {
  const { index } = fileIndex();
  const guessed = new Set<string>();
  assert.deepEqual(
    parseWrapped('You two hop from Back to the Future to Tame Impala without missing a beat. 5 of your top artists are the same.', index, 'en', guessed),
    { a1: 'Back', a2: 'the Future to Tame Impala', shared: '5' },
  );
  assert.ok(guessed.has('a1') && guessed.has('a2'));
  const sure = new Set<string>();
  parseWrapped('You two hop from Trueno to Kacey Musgraves without missing a beat.', index, 'en', sure);
  assert.equal(sure.size, 0);
});

test('screenshot import: Turkish "Balık", Polish "Po południu" and Dutch "Middag" are found', () => {
  const { index } = fileIndex();
  assert.equal(parseWrapped('Istanbul, Türkiye\nYaş Burç\n29 Balık\nSabah Mayıs 2021', index, 'tr').sign, 'pisces');
  assert.equal(parseWrapped('Wrocław, Polska\nWiek Znak\n29 Ryby\nPo południu maj 2021', index, 'pl').listen, 'afternoon');
  assert.equal(parseWrapped('Utrecht, Nederland\nLeeftijd Sterrenbeeld\n29 Vissen\nMiddag mei 2021', index, 'nl').listen, 'afternoon');
});

test('own Wrapped summary: names the card cut off are dropped and the list is marked', () => {
  const guessed = new Set<string>();
  const found = parseSummary('Top Artists Top Songs\n1 Bad Bunny 1 Counting on Me\n2 Feid 2 Are You Afraid Y...\n3 KAROL G 3 Nightcall\n4 Rauw 4 Foo\n5 Peso 5 Bar', guessed);
  assert.equal(found.songs, 'Counting on Me\nNightcall\nFoo\nBar', 'half a title is no title');
  assert.equal(found.artists, 'Bad Bunny\nFeid\nKAROL G\nRauw\nPeso');
  assert.deepEqual([...guessed], ['songs']);
  assert.equal(parseSummary('Top Songs\n1 Counting on Me\n2 Are You Afraid Y…\n3 Nightcall\n4 Foo\n5 Bar').songs, 'Counting on Me\nNightcall\nFoo\nBar', 'also with the single character');
});

// Real output of the text recognition (word boxes: text, left, right, top, bottom) for two pictures that hold two cards side by side,
// 2220 x 1980 px: the lines run straight across the gap between the cards.
const BOXED = (lines: readonly (readonly (readonly [string, number, number, number, number])[])[]): OcrLine[] =>
  lines.map((line) => ({ words: line.map(([text, x0, x1, y0, y1]) => ({ text, confidence: 90, bbox: { x0, x1, y0, y1 } })) }));
const TWIN_AND_GIFT = BOXED([
  [['From', 1250, 1416, 198, 248], ['your', 1434, 1595, 209, 262], ['twin’s', 1610, 1822, 193, 248], ['library', 1842, 2069, 193, 262]],
  [['Your', 299, 392, 680, 713], ['audio', 404, 517, 678, 713], ['twin', 529, 612, 680, 713], ['is', 628, 656, 680, 713], ['close', 669, 771, 678, 713], ['to', 783, 823, 684, 713]],
  [['Vicenza,', 254, 638, 762, 844], ['Italy', 666, 871, 766, 854]],
  [['Age', 360, 423, 933, 966], ['Star', 614, 673, 933, 959], ['sign', 683, 744, 934, 966]],
  [['54', 352, 434, 999, 1043], ['Pisces', 587, 775, 993, 1043], ['BBYWOW', 1482, 1837, 1008, 1062]],
  [['Usually', 187, 295, 1142, 1176], ['listens', 306, 400, 1142, 1169], ['Joined', 667, 770, 1142, 1169], ['Spotify', 783, 888, 1141, 1176], ['KAROL', 1453, 1605, 1108, 1180], ['G,', 1619, 1664, 1112, 1155], ['Judeline', 1678, 1864, 1107, 1179]],
  [['Afternoon', 131, 450, 1192, 1285], ['October', 652, 903, 1194, 1284], ['They\'ve', 1258, 1408, 1234, 1279], ['played', 1425, 1555, 1234, 1279], ['it', 1572, 1594, 1237, 1269], ['27', 1607, 1653, 1235, 1268], ['times.', 1667, 1785, 1237, 1269], ['We', 1797, 1861, 1236, 1269], ['think', 1874, 1973, 1234, 1269], ['you', 1984, 2054, 1246, 1279]],
  [['2022', 695, 858, 1265, 1311], ['might', 1500, 1613, 1291, 1336], ['like', 1628, 1691, 1291, 1326], ['it', 1707, 1729, 1294, 1326], ['too.', 1740, 1816, 1298, 1326]],
]);
const CONNECTION_AND_GIFT = BOXED([
  [['How', 179, 337, 198, 248], ['you\'re', 352, 574, 198, 262], ['connected', 593, 947, 195, 248], ['From', 1250, 1416, 198, 248], ['your', 1434, 1595, 209, 262], ['twin’s', 1610, 1822, 193, 248], ['library', 1842, 2069, 193, 262]],
  [['BBYWOW', 1482, 1837, 1008, 1062]],
  [['You', 164, 248, 1082, 1119], ['two', 263, 350, 1086, 1119], ['hop', 367, 454, 1079, 1130], ['from', 467, 573, 1079, 1119], ['Trueno', 587, 746, 1082, 1119], ['to', 759, 806, 1086, 1119], ['Kacey', 823, 960, 1082, 1130], ['KAROL', 1453, 1606, 1112, 1149], ['G.', 1619, 1651, 1112, 1149], ['Judeline', 1678, 1864, 1111, 1149]],
  [['Musgraves', 146, 392, 1146, 1194], ['without', 406, 582, 1143, 1183], ['missing', 598, 768, 1145, 1194], ['a', 785, 808, 1156, 1183], ['beat.', 827, 939, 1143, 1183], ['5', 953, 979, 1146, 1183], ['i', 1656, 1664, 1143, 1155]],
  [['of', 201, 248, 1207, 1247], ['your', 259, 363, 1220, 1258], ['top', 375, 453, 1214, 1258], ['artists', 469, 603, 1214, 1247], ['are', 618, 688, 1220, 1247], ['the', 702, 776, 1207, 1247], ['same.', 790, 924, 1220, 1247], ['They\'ve', 1257, 1408, 1234, 1279], ['played', 1425, 1555, 1234, 1279], ['it', 1572, 1594, 1237, 1269], ['27', 1607, 1653, 1235, 1268], ['times.', 1667, 1785, 1237, 1269], ['We', 1797, 1861, 1236, 1269], ['think', 1874, 1973, 1234, 1269], ['you', 1984, 2054, 1246, 1279]],
  [['And', 180, 274, 1305, 1345], ['you', 289, 372, 1318, 1356], ['share', 387, 511, 1305, 1345], ['Latin', 528, 634, 1307, 1345], ['R&B', 653, 748, 1307, 1345], ['as', 764, 811, 1318, 1345], ['a', 826, 849, 1318, 1345], ['top', 864, 942, 1312, 1356], ['might', 1500, 1613, 1291, 1336], ['like', 1628, 1691, 1291, 1326], ['it', 1707, 1729, 1294, 1326], ['too.', 1740, 1816, 1298, 1326]],
  [['genre.', 410, 555, 1382, 1420], ['Woah.', 567, 714, 1369, 1409]],
]);

test('screenshot import: cards side by side in one picture are cut apart where the words leave a gap, and read one by one', () => {
  const { index } = fileIndex();
  const twinGift = columnTexts(TWIN_AND_GIFT, 2220, 1980);
  assert.equal(twinGift?.length, 2);
  assert.ok(twinGift?.[0]?.includes('Vicenza, Italy') && !twinGift[0].includes('BBYWOW'), 'the twin card keeps only its own words');
  assert.ok(twinGift?.[1]?.includes('BBYWOW') && !twinGift[1].includes('Pisces'), 'the gift card keeps only its own words');
  const found = Object.assign({}, ...(twinGift ?? []).map((text) => parseWrapped(text, index, 'en')));
  assert.equal(found.giftT, 'BBYWOW', 'not "54 Pisces BBYWOW"');
  assert.equal(found.giftA, 'KAROL G, Judeline', 'not "Usually listens Joined Spotify KAROL G, Judeline"');
  assert.deepEqual([found.age, found.sign, found.plays], ['54', 'pisces', '27']);

  const connGift = columnTexts(CONNECTION_AND_GIFT, 2220, 1980) ?? [];
  const merged = Object.assign({}, ...connGift.map((text) => parseWrapped(text, index, 'en')));
  assert.deepEqual([merged.a1, merged.a2, merged.shared, merged.genre], ['Trueno', 'Kacey Musgraves', '5', 'Latin R&B'], 'the second artist does not run on into the gift card');

  assert.equal(columnTexts(TWIN_AND_GIFT, 1000, 2000), null, 'a picture as tall as a phone screenshot is one card');
  const oneCard = TWIN_AND_GIFT.map((line) => ({ words: line.words.filter((word) => (word.bbox?.x1 ?? 0) < 1000) }));
  assert.equal(columnTexts(oneCard, 2220, 1980), null, 'no gap with words on both sides: one card');
});

globalThis.location = { href: 'https://twin.example/' } as Location; // the worker's files are addressed from the page
// A fake text recognition: the text of a picture is its name, so a test can say what each "picture" shows.
const SHOTS: Record<string, string> = {
  'twin.png': 'Your audio twin is close to\nBarcelona, Spain\nAge Star sign\n33 Virgo\nUsually listens Joined Spotify\nLate night June 2020',
  'twin-other.png': 'Your audio twin is close to\nMunich, Germany\nAge Star sign\n41 Leo\nUsually listens Joined Spotify\nMorning May 2019',
  'connection.png': 'How you’re connected\nYou two hop from Trueno to Kacey\nMusgraves without missing a beat. 5 of your\ntop artists are the same.',
};
const recognized: string[] = []; // every picture the fake engine was asked to read
const fakeWorker = {
  recognize: async (image: Blob) => {
      const name = (image as File).name;
      recognized.push(name);
      if (name === 'broken.heic') throw new Error('Error attempting to read image');
      return { data: { text: SHOTS[name] ?? '' } };
  },
};
globalThis.Tesseract = { createWorker: async () => fakeWorker };
const shot = (name: string): File => new File(['x'], name, { type: 'image/png' });
const parseFor = (index: ReturnType<typeof fileIndex>['index']) => (text: string, guessed: Set<string>) => parseWrapped(text, index, 'en', guessed);

test('reading pictures: one that cannot be opened is skipped and named, the others still count', async () => {
  const { index } = fileIndex();
  const steps: number[] = [];
  const scan = await scanImages([shot('twin.png'), shot('broken.heic'), shot('connection.png')], 'en', parseFor(index), { onStep: (i) => steps.push(i) });
  assert.deepEqual(scan.failed, ['broken.heic']);
  assert.equal(scan.fields.age, '33');
  assert.equal(scan.fields.a2, 'Kacey Musgraves');
  assert.deepEqual(steps, [1, 2, 3]);
  const none = await scanImages([shot('broken.heic')], 'en', parseFor(index));
  assert.deepEqual([none.fields, none.failed], [{}, ['broken.heic']], 'nothing readable at all: no fields, the picture is named');
});

test('reading pictures: what each picture read is reported as it comes, so the first card can show at once', async () => {
  const { index } = fileIndex();
  const seen: string[][] = [];
  await scanImages([shot('twin.png'), shot('connection.png')], 'en', parseFor(index), { onRead: (read) => seen.push(Object.keys(read.fields)) });
  assert.ok(seen[0]?.includes('place') && !seen[0].includes('a1'), 'after the first picture: the twin card');
  assert.ok(seen[1]?.includes('a1'), 'after the second: both');
});

test('reading pictures: two twin cards that disagree are both unclear, one card twice is not', async () => {
  const { index } = fileIndex();
  const twice = await scanImages([shot('twin.png'), shot('twin.png')], 'en', parseFor(index));
  assert.deepEqual(twice.unclear, []);
  const two = await scanImages([shot('twin.png'), shot('twin-other.png')], 'en', parseFor(index));
  for (const field of ['place', 'age', 'sign', 'listen']) assert.ok(two.unclear.includes(field), `${field} differs between the two cards`);
});

test('the sizes the download progress counts with stay near the real files', async () => {
  const { readFileSync, statSync } = await import('node:fs');
  const { gzipSync } = await import('node:zlib');
  const dir = new URL('../public/', import.meta.url);
  for (const [name, { size, wire }] of Object.entries(ASSET_SIZES)) {
    const path = new URL(name === 'cities.txt' ? name : `vendor/tesseract/${name}`, dir), bytes = readFileSync(path);
    assert.ok(Math.abs(bytes.length - size) / size < 0.05, `${name}: ${bytes.length} bytes, counted as ${size}`);
    assert.ok(Math.abs(gzipSync(bytes).length - wire) / wire < 0.25, `${name}: compressed size counted as ${wire}`);
  }
  for (const [lang, bytes] of Object.entries(MODEL_BYTES)) {
    const size = statSync(new URL(`vendor/tesseract/lang/${lang}.traineddata.gz`, dir)).size;
    assert.ok(Math.abs(size - bytes) / size < 0.05, `${lang}: ${size} bytes, counted as ${bytes}`);
  }
  assert.ok(scanMegabytes('en') > 4 && scanMegabytes('en') < 8 && scanMegabytes('de') > scanMegabytes('en'), 'the notice names a size of about 6 MB, a little more with a second language');
});

test('reading pictures: once cancelled, no further picture is read', async () => {
  const { index } = fileIndex();
  const stop = new AbortController();
  recognized.length = 0;
  const scan = await scanImages([shot('twin.png'), shot('connection.png'), shot('twin-other.png'), shot('connection.png')], 'en', parseFor(index), { signal: stop.signal, onRead: () => stop.abort() });
  assert.deepEqual(recognized, ['twin.png'], 'the engine was not asked for the pictures after the cancel');
  assert.equal(scan.fields.age, '33', 'what was read before the cancel is returned');
});

test('loading the recognition: cancelling stops the downloads and the engine never starts; the next reading starts clean', async () => {
  const realFetch = globalThis.fetch, realTesseract = globalThis.Tesseract, realDocument = (globalThis as { document?: unknown }).document;
  const signals: AbortSignal[] = [];
  let engines = 0, hang = true;
  // The script tag "loads" at once and defines the library, as the real one does.
  (globalThis as { document?: unknown }).document = { createElement: () => ({} as { src?: string; onload?: () => void }), head: { append: (script: { onload?: () => void }) => { globalThis.Tesseract = { createWorker: async () => { engines++; return fakeWorker; } }; script.onload?.(); } } };
  globalThis.Tesseract = undefined;
  globalThis.fetch = ((_url: string, init?: RequestInit) => {
    if (init?.signal) signals.push(init.signal);
    if (!hang) return Promise.resolve(new Response(new Uint8Array(10)));
    return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
  }) as typeof fetch;
  try {
    const { index } = fileIndex();
    const first = scanImages([shot('twin.png')], 'de', parseFor(index));
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.ok(signals.length >= 5, 'the library, the engine, two models and the cities are being fetched');
    stopLoading();
    const cancelled = signals.slice();
    // A new reading started right after the cancel is not stuck behind the cancelled one.
    hang = false;
    globalThis.Tesseract = undefined;
    const next = scanImages([shot('twin.png')], 'de', parseFor(index));
    await assert.rejects(first, { name: 'AbortError' });
    assert.ok(cancelled.every((signal) => signal.aborted), 'every download was aborted, not just left to finish');
    const second = await next;
    assert.equal(second.fields.age, '33');
    assert.equal(engines, 1, 'one engine: the new reading’s, not the cancelled one’s');
  } finally {
    globalThis.fetch = realFetch;
    globalThis.Tesseract = realTesseract;
    (globalThis as { document?: unknown }).document = realDocument;
  }
});

test('the size hint appears only on a connection where about 6 MB is a burden', () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const as = (connection?: { saveData?: boolean; effectiveType?: string }): void => { Object.defineProperty(globalThis, 'navigator', { value: { connection }, configurable: true }); };
  try {
    as(undefined);
    assert.equal(slowConnection(), false, 'unknown (Safari, Firefox) is not slow');
    as({ effectiveType: '4g' });
    assert.equal(slowConnection(), false);
    as({ effectiveType: '3g' });
    assert.equal(slowConnection(), true);
    as({ saveData: true, effectiveType: '4g' });
    assert.equal(slowConnection(), true, 'data saver on');
  } finally {
    if (real) Object.defineProperty(globalThis, 'navigator', real);
  }
});

test('the note about pictures that could not be opened does not need a verb or noun that agrees with the count', () => {
  for (const locale of Object.keys(MESSAGES) as (keyof typeof MESSAGES)[]) assert.ok(!/\(s\)/.test(MESSAGES[locale].scanSkipped(1, 2)), `${locale}: no "(s)" workaround`);
  // Wordings that agreed with a count and were wrong for 1 (or for 3) before.
  assert.ok(!MESSAGES.it.scanSkipped(1, 2).includes('aprire 1 immagini'));
  assert.ok(!MESSAGES.de.scanSkipped(1, 2).includes('ließen'));
  assert.ok(!MESSAGES.nl.scanSkipped(3, 5).includes('kon niet'));
  assert.ok(!MESSAGES.es.scanSkipped(1, 2).includes('pudieron'));
  assert.ok(!MESSAGES.fr.scanSkipped(1, 2).includes('pas pu'));
});

test('the note about pictures that could not be opened says "this picture" for one of one and "none" for all, not "1 of 1"', () => {
  const tail = { en: ' Screenshots saved as PNG or JPEG always work.', de: ' Screenshots als PNG oder JPEG funktionieren immer.' };
  assert.equal(MESSAGES.en.scanSkipped(1, 1), `This picture could not be opened.${tail.en}`);
  assert.equal(MESSAGES.en.scanSkipped(3, 3), `None of the pictures could be opened.${tail.en}`);
  assert.equal(MESSAGES.en.scanSkipped(2, 5), `2 of 5 pictures could not be opened.${tail.en}`);
  assert.equal(MESSAGES.de.scanSkipped(1, 1), `Das Bild ließ sich nicht öffnen.${tail.de}`);
  assert.equal(MESSAGES.de.scanSkipped(3, 3), `Keines der Bilder ließ sich öffnen.${tail.de}`);
  assert.equal(MESSAGES.de.scanSkipped(2, 5), `2 von 5 Bildern ließen sich nicht öffnen.${tail.de}`);
  assert.equal(MESSAGES.de.scanSkipped(1, 5), `1 von 5 Bildern ließ sich nicht öffnen.${tail.de}`);
  assert.match(MESSAGES.nl.scanSkipped(1, 4), /^1 van de 4 afbeeldingen kon niet/);
  assert.match(MESSAGES.es.scanSkipped(2, 4), /^No se pudieron abrir 2 de 4/);
  assert.match(MESSAGES.it.scanSkipped(1, 4), /aprire 1 immagine su 4/);
  for (const locale of Object.keys(MESSAGES) as (keyof typeof MESSAGES)[]) {
    for (const [n, of] of [[1, 1], [2, 2]] as const) assert.ok(!MESSAGES[locale].scanSkipped(n, of).includes(`${n}`), `${locale}: ${n} of ${of} is said without the numbers`);
  }
});
