// Der Text unten ist die echte Ausgabe der Texterkennung für die drei offiziellen Audio-Twin-Karten
// (Spotify-Pressebild, 275 px breit, vierfach vergrößert), inklusive der Störzeichen aus Covern und Symbolen.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const CARD1 = `< = ®\nYou audio twin is close to\nBarcelona, Spain\nAge: Star sign: |\n33 Virgo |\nUsually listens: Joined Spotify:\nLate night June 2020\n«<>\nNext ,\nN} Add to Liked Songs`;
const CARD2 = `< tl. Dry Spell + Kacey Musgraves P\nHow you’re connected\n- a -\n~~\n& 3 : Fd v\nre N i\nLis X\nfis: # 4\nYou two hop from Trueno to Kacey\nMusgraves without missing a beat. 5 of your\ntop artists are the same. And you share Latin\nR&B as a top genre. Woah.\nAgh`;
const CARD3 = `< Wl. BBYWOW - KAROLG, Judeline,ruso.. CJ)\nFrom your twin’s library\n/ : J Y/ i - x\n2 J\n; j i roy pak kA 2 “m\nBbY WOW\nKAROL G, Judeline, rusowsky\nThey've played it 27 times. We think you might like it too.\nNext\nJ Add to Liked Songs`;

const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
function boot(lang) {
  const ctx = vm.createContext({ Intl, console, lang });
  // Aus app.js nur die Ortslogik: derselbe Code wie im Browser, ohne DOM.
  const app = src('app.js');
  const places = app.slice(app.indexOf('/* ---------- Orte ---------- */'), app.indexOf('// places.js bringt die großen Städte'));
  for (const code of [src('i18n.js'), src('places.js'), places, app.slice(app.indexOf('// Eindeutig oder gar nicht'), app.indexOf('function nearestPlace')), src('scan.js')]) vm.runInContext(code, ctx);
  return (text) => JSON.parse(JSON.stringify(vm.runInContext('parseWrapped', ctx)(text)));
}

test('Screenshot: alle drei Karten werden zu Formularfeldern', () => {
  const parse = boot('de');
  assert.deepEqual(parse(CARD1), { country: 'ES', place: 'Barcelona, Spanien', age: '33', sign: 'virgo', listen: 'latenight', jm: '6', jy: '2020' });
  assert.deepEqual(parse(CARD2), { a1: 'Trueno', a2: 'Kacey Musgraves', shared: '5', genre: 'Latin R&B' });
  assert.deepEqual(parse(CARD3), { plays: '27', giftT: 'BbY WOW', giftA: 'KAROL G, Judeline, rusowsky' });
  assert.equal(boot('en')(CARD1).place, 'Barcelona, Spain');
});

test('Screenshot: deutsche Karte, unbekannte Stadt, fremdes Bild', () => {
  const parse = boot('de');
  assert.deepEqual(parse('Dein Audio Twin ist in der Nähe von\nMünchen, Deutschland\nAlter: Sternzeichen:\n29 Fische\nHört meistens: Bei Spotify seit:\nAbends September 2016'),
    { country: 'DE', place: 'München, Deutschland', age: '29', sign: 'pisces', listen: 'evening', jm: '9', jy: '2016' });
  assert.deepEqual(parse('Tu gemelo está cerca de\nKleinkleckersdorf, España\nEdad:\n41 Leo\nmarzo 2019'), { country: 'ES', place: 'Kleinkleckersdorf, Spanien', age: '41', sign: 'leo', jm: '3', jy: '2019' }, 'Land bleibt, auch wenn wir die Stadt nicht kennen');
  assert.deepEqual(parse('Einkaufsliste\n33 Eier, 5 Brote\nLeo anrufen'), {}, 'kein Wrapped-Bild: nichts wird ausgefüllt');
  assert.deepEqual(parse(''), {});
});

// Real OCR output (same models the site ships) of rendered Wrapped summary cards in English and Portuguese.
const SUM_EN = "Top Artists Top Songs\n\n1 Bad Bunny 1 Papasito\n\n2 KATSEYE 2 Ain'tIn LA\n\n3 Rauw Alejandro 3 Spend Dat\n\n4 KAROL G 4 REDRED\n\n5 CORTIS 5 Animal\n\nMinutes Listened Top Genre\n525,600 Dance Pop\n";
const SUM_PT = 'Artistas mais ouvidos Músicas mais ouvidas\n\n1 Anitta 1 Ai Ai Ai\n\n2 Jao 2 Coração Partido\n3 Marília Mendonça 3 Sao Paulo\n\n4 Matué 4 llusao\n\n5 Liniker 5 Vicio\n\nMinutos ouvidos Gênero mais ouvido\n525,600 Sertanejo\n';

function bootScan() {
  const ctx = vm.createContext({ Intl, console, lang: 'en' });
  vm.runInContext(src('places.js').match(/^const fold = .*$/m)[0] + src('scan.js'), ctx);
  return (code) => JSON.parse(JSON.stringify(vm.runInContext(code, ctx)));
}

test('Own Wrapped summary: two columns become your artists, songs and genre in any language', () => {
  const run = bootScan();
  const parse = (t) => run(`parseSummary(${JSON.stringify(t)})`);
  assert.deepEqual(parse(SUM_EN), { artists: 'Bad Bunny\nKATSEYE\nRauw Alejandro\nKAROL G\nCORTIS', songs: "Papasito\nAin'tIn LA\nSpend Dat\nREDRED\nAnimal", genres: 'Dance Pop' });
  assert.deepEqual(parse(SUM_PT), { artists: 'Anitta\nJao\nMarília Mendonça\nMatué\nLiniker', songs: 'Ai Ai Ai\nCoração Partido\nSao Paulo\nllusao\nVicio', genres: 'Sertanejo' });
  assert.deepEqual(parse('Top-Songs\n1 Papasito\n2 Animal\n3 Spend Dat\nTop-Artists\n1 Bad Bunny\n2 KATSEYE\n3 CORTIS'), { artists: 'Bad Bunny\nKATSEYE\nCORTIS', songs: 'Papasito\nAnimal\nSpend Dat' }, 'stacked lists: the label decides');
  assert.deepEqual(parse('Einkaufsliste\n1 Eier\n2 Brot'), {}, 'not a summary: nothing is filled in');
});

test('Screenshot fields with low confidence or typical misreadings are marked for a second look', () => {
  const run = bootScan();
  const words = [{ text: 'Coração', confidence: 92 }, { text: 'llusao', confidence: 89 }, { text: "Ain'tIn", confidence: 74 }, { text: 'Animal', confidence: 93 }, { text: '33', confidence: 60 }];
  assert.deepEqual(run(`unclearFields(${JSON.stringify({ songs: 'Coração Partido\nllusao', genres: 'Animal', age: '33', sign: 'virgo' })}, ${JSON.stringify(words)})`), ['songs', 'age']);
});

// Real OCR output (site models, eng + page language) of rendered cards with likely German, Spanish, Portuguese and French
// wording. Spotify's localized card sentences were not public on 2026-12-03, so these fields are read by structure and marked.
const LOCAL = {
  "de": [
    "Dein Audio Twin ist in der Nähe von\nBarcelona, Spanien\nAlter: Sternzeichen:\n\n33 Jungfrau\n\nHort meistens: Bei Spotify seit:\n\nSpät nachts Juni 2020\n",
    "So seid ihr connected\n\nIhr springt von Trueno zu Kacey Musgraves,\nohne einen Beat zu verpassen. 5 eurer Top-\nArtists sind gleich. Und ihr teilt Latin R&B\nals Top-Genre.\n",
    "Aus der Bibliothek deines Twins\n\nBbY WOW\n\nKAROL G, Judeline, rusowsky\n\nDein Twin hat ihn 27 Mal gehört. Vielleicht gefällt er dir auch.\n"
  ],
  "es": [
    "Tu audio twin esta cerca de\nBarcelona, España\nEdad: Signo:\n\n33 Virgo\n\nSuele escuchar: Se unió a Spotify:\n\nDe madrugada junio de 2020\n",
    "Cómo están conectados\n\nPasan de Trueno a Kacey Musgraves sin\nperder el ritmo. 5 de sus artistas top son los\nmismos. Y comparten Latin R&B como\ngénero top.\n",
    "De la biblioteca de tu twin\n\nBbY WOW\n\nKAROL G, Judeline, rusowsky\n\nLo ha escuchado 27 veces. Creemos que también te puede\ngustar.\n"
  ],
  "pt": [
    "Seu audio twin esta perto de\nBarcelona, Espanha\nIdade: Signo:\n\n33 Virgem\n\nCostuma ouvir: Entrou no Spotify:\n\nDe madrugada junho de 2020\n",
    "Como vocês estão conectados\n\nVocês vão de Trueno a Kacey Musgraves\nsem perder o ritmo. 5 dos seus artistas\nfavoritos são os mesmos. E vocês\ncompartilham Latin R&B como gênero\nfavorito.\n",
    "Da biblioteca do seu twin\n\nBbY WOW\n\nKAROL G, Judeline, rusowsky\n\nOuviu 27 vezes. Achamos que você também pode gostar.\n"
  ],
  "fr": [
    "Ton audio twin est prés de\nBarcelone, Espagne\nAge : Signe :\n\n33 Vierge\n\nÉcoute surtout : A rejoint Spotify :\n\nLa nuit juin 2020\n",
    "Comment vous étes connectés\n\nVous passez de Trueno a Kacey Musgraves\nsans perdre le rythme. 5 de vos artistes\npréférés sont les mémes. Et vous partagez\nLatin R&B comme genre préféré.\n",
    "De la bibliothèque de ton twin\n\nBbY WOW\n\nKAROL G, Judeline, rusowsky\n\nIl l’a écouté 27 fois. On pense que ça pourrait te plaire.\n"
  ]
};

test('Twin cards in German, Spanish, Portuguese and French: all three cards fill the form, structural reads are marked', () => {
  const expect = (place) => ({ country: 'ES', place, age: '33', sign: 'virgo', listen: 'latenight', jm: '6', jy: '2020', shared: '5', a1: 'Trueno', a2: 'Kacey Musgraves', genre: 'Latin R&B', plays: '27', giftT: 'BbY WOW', giftA: 'KAROL G, Judeline, rusowsky' });
  const places = { de: 'Barcelona, Spanien', es: 'Barcelona, España', pt: 'Barcelona, Espanha', fr: 'Barcelone, Espagne' };
  for (const [l, cards] of Object.entries(LOCAL)) {
    const ctx = vm.createContext({ Intl, console, lang: l });
    const app = src('app.js');
    const placeCode = app.slice(app.indexOf('/* ---------- Orte ---------- */'), app.indexOf('// places.js bringt die großen Städte'));
    for (const code of [src('i18n.js'), src('places.js'), placeCode, app.slice(app.indexOf('// Eindeutig oder gar nicht'), app.indexOf('function nearestPlace')), src('scan.js')]) vm.runInContext(code, ctx);
    const fields = {}, guessed = new Set();
    for (const text of cards) { Object.assign(ctx, { __t: text, __g: guessed }); Object.assign(fields, JSON.parse(vm.runInContext('JSON.stringify(parseWrapped(__t, __g))', ctx))); }
    assert.deepEqual(fields, expect(places[l]), l);
    for (const k of ['shared', 'a1', 'a2', 'genre', 'plays', 'giftT', 'giftA']) assert.ok(guessed.has(k), `${l}: ${k} is marked for a check`);
    for (const k of ['country', 'age', 'sign', 'jm', 'jy']) assert.ok(!guessed.has(k), `${l}: ${k} is not marked`);
  }
});

test('Structural fallbacks stay quiet on unrelated text and never take a card heading as the song', () => {
  const parse = boot('de');
  assert.deepEqual(parse('Aus der Bibliothek deines Twins\nKAROL G, Judeline, rusowsky\nDein Twin hat ihn 27 Mal gehört.'), {}, 'title missing: heading is not used');
  assert.deepEqual(parse('Wir fahren von Berlin zu Oma. 5 Kinder kommen mit.'), {}, 'no artist word: nothing');
  assert.deepEqual(parse('Ich war 3 Mal in Rom'), {}, 'fewer than two rows above: nothing');
});
