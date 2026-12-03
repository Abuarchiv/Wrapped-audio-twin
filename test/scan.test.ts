// The texts below are the real output of the text recognition for the three official Audio Twin cards
// (Spotify's press image, 275 px wide, enlarged four times), including the noise from covers and icons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWrapped } from '../src/client/scan.ts';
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
