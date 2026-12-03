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
