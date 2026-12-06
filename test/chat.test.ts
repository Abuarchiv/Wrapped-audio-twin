import test from 'node:test';
import assert from 'node:assert/strict';
import { checkMessage, MAX_MESSAGE, pointsElsewhere } from '../src/domain/chat.ts';

test('chat messages: text only, no way to move the conversation elsewhere', () => {
  for (const bad of ['', '   ', 'x'.repeat(MAX_MESSAGE + 1), 'see www.x.com', 'insta @mia_99', 'https://a.b', 'mail me: mia@example.org', 'call +49 151 2345 6789', 'add me on snap.com/mia', 'mia.dev is my site']) {
    assert.equal(checkMessage(bad), null, bad);
  }
  assert.equal(checkMessage('  ok be honest, which NOSTALGIA track gets you 😏 '), 'ok be honest, which NOSTALGIA track gets you 😏');
  assert.equal(checkMessage('since 2016. a 3-hour drive. e.g. that one'), 'since 2016. a 3-hour drive. e.g. that one', 'years and short numbers are fine');
  assert.equal(checkMessage('😏'.repeat(MAX_MESSAGE)), '😏'.repeat(MAX_MESSAGE), 'the limit counts characters, not code units');
  for (const bad of ['youtu.be/abc', 'linktr.ee/mia', 'write me a@b.ch', 'mia.ch', 'call 0151 23456789']) assert.equal(checkMessage(bad), null, bad);
  for (const ok of ['concert on 12.12.2026?', 'doors 2026-12-05 18:00', 'at 9:30 or 21:45', 'top 3, maybe 5']) assert.equal(checkMessage(ok), ok, ok);
  assert.equal(checkMessage('hi\u0000 there\u0007'), 'hi there', 'control characters go, so no database refuses the text');
  assert.equal(checkMessage('line one\nline two'), 'line one\nline two', 'line breaks stay');
});

test('chat messages: the ways around the filter that were found are closed', () => {
  for (const bad of [
    'bea at gmail dot com', 'example dot com slash a', 'my insta is bea_listens', 'discord: bea#1234', 'snap me: bea.listens',
    '0176.3456.7890', '٠١٧٦٣٤٥٦٧٨٩', '０１７６３４５６７８９０', 'example。com/a', 'bea ＠ gmail', 'bea @ gmail', 'ex\u200bample.com', 'wh\u00adatsapp: bea_99',
    'call me on 0151 / 12 34 567', '+49 (151) 234.567.89',
  ]) assert.equal(checkMessage(bad), null, bad);
  for (const ok of ['I found you on Discord, how funny', 'Signal boost for that band', 'since 2016. 2020 was the year', 'version 1.2, top 5', 'family \u{1F468}\u200D\u{1F469}\u200D\u{1F467} night', 'room 12 at 9:30',
    'Put a dot at the end', 'snap 3.5 mix', 'Since 2016-2020', 'Class of 2016\u20132020 and 1999/2003']) assert.equal(checkMessage(ok), ok, ok);
  assert.equal(pointsElsewhere('Dreampop since 2016, 3-hour drives'), false);
  assert.equal(pointsElsewhere('add me @bea'), true);
});

// Ordinary messages with numbers in the nine languages: dates, times, scores, ratings, years, track lengths and counts.
// Every one of them passed before phone numbers split by / * _ , or : were refused, and every one must pass still.
const ORDINARY = [
  // en
  'Track 4 is 3:45 long and I replay it daily', '7/10 for the album, 9/10 for the tour', 'Concert on 12.03.2026, doors at 19:30',
  'Over 10,000 hours of music this year', 'My 2015/2016 era was all emo', 'Top 5: Mitski, Phoebe, Lorde, SZA, Björk', '1,2,3 go',
  'Wrapped said 52,340 minutes, top 1% of fans', 'Spotify says 1,000,000 streams for that song', 'Seen them 3 times: 2019, 2022, 2024',
  'Tracks 1, 2, 3, 7 and 12 are the best', 'Side A 18:42, side B 21:07', 'Times: 3:45, 4:12, 5:01, 3:58', 'tennis was 6:3 6:4 7:5',
  'Ratings 10/10 10/10 9/10', 'Volume 1: 12 songs, 47:12 total', '5* album, 4* tour', 'mix_2024_v3 is the one', 'it was 2024: 52,340 minutes',
  'from 2019,2020,2021 on repeat', 'Played 1,024 times, 3x more than #2', 'The podcast is 1:03:45 long', 'we met on 24/12/2025 at 6:15',
  // de
  'Konzert am 05.12.2026 um 20:00 Uhr', 'Platz 1 bis 3: 120.000 Minuten?', 'Seit 2016/17 höre ich das', 'Note 1,3 im Abi, 2,7 in Mathe',
  'Das Lied hat 128 bpm, der Remix 140', 'Ich war 3x da: 2018, 2021 und 2023', 'Bewertung 8/10, Stimme 10/10', 'Wir haben 12 Songs gemeinsam',
  // es
  'El concierto es el 14/02/2026 a las 21:30', 'Escuché 45.231 minutos, top 2%', 'Mi canción favorita dura 4:20', 'Le doy un 9/10, la gira 10/10',
  'Del 2019 al 2023 sin parar', 'Fuimos 4, 5 o 6 personas',
  // pt
  'Ouvi 87.654 minutos em 2026', 'Show dia 20/11 às 22h, 3 horas', 'Nota 8,5 pro álbum, 7,5 pro single', 'Faixa 3 tem 3:33, a 7 tem 5:55',
  'Tô nessa desde 2014-2018', 'Top 10: 1 a 5 são Anitta',
  // fr
  'Concert le 18/05/2026 à 20h30', 'J’ai écouté 12 345 minutes', 'Note 17/20 pour l’album', 'Les titres 2, 4 et 9 sont les meilleurs',
  'Je suis là depuis 2012 : 14 ans déjà', 'Il est 3h, je réécoute 2:58 de pur bonheur',
  // it
  'Il concerto è il 3.7.2026 alle 21:00', 'Voto 8/10, il tour 9/10', 'Ho ascoltato 33.000 minuti', 'Dal 2017 al 2020, poi basta',
  'Canzoni 1, 2 e 3 in loop', 'Durata 3:12, 4:05 e 2:49',
  // nl
  'Concert op 21-06-2026 om 19:45', 'Cijfer 7,5 voor het album', 'Ik luisterde 23.456 minuten', 'Top 3: nummer 1, 2 en 3 van Froukje',
  'Al fan sinds 2010/2011', 'Score 2-1, daarna 3:1',
  // pl
  'Koncert 10.10.2026 o 19:00', 'Słuchałem 15 000 minut', 'Ocena 9/10, trasa 8/10', 'Od 2018 do 2022 non stop', 'Utwory 1, 5 i 11 są najlepsze',
  'Piosenka trwa 3:58, druga 4:01',
  // tr
  'Konser 15.08.2026 saat 21:00', 'Bu yıl 54.321 dakika dinledim', 'Albüme 10/10 veriyorum', '2019-2022 arası hep onu dinledim',
  'Şarkı 3:21, remiks 4:44', '1, 2, 3 ve 7. şarkılar en iyisi',
  // Prices with a decimal comma, numbered copies, screen sizes, ratios, counts and file names: two groups under nine digits.
  'Bilet kosztował 15000,00 zł', 'Araba 12500,50 TL', 'Ich hab 10000,00 € gespart', 'Gehalt 45000,00', 'my copy is 0042/1000', 'Edition 0001/5000',
  'Screen 1920*1080', 'ratio 16:9 and 1920:1080', '3000/4000 streams', '1500/2000 Minuten bis Platin', 'Elo 2100/2200', 'km 1200/1300',
  'Score 1000:999', 'tour 2024:2025', 'IMG_2024_1205', 'listened 1:23:45:67', 'timestamp 01:02:03:04', 'Fueron 1.234/2.000 entradas',
  'file_2024_12_05.mp3', 'Class of 2015 2016 2017 2018',
];

test('chat messages: phone numbers split by slashes, commas, colons, stars or underscores are refused, ordinary numbers are not', () => {
  for (const bad of [
    '0151,2345,6789', '0151/2345/6789', '+49 151 / 2345 / 6789', '0151*2345*6789', '0151_2345_6789', '0151:2345:6789', '0151,2345/6789',
    '+49_151_2345_6789', '0151:23 45:67 89', '0151:23    45:67    89', '0151/23\n\n\n\n45/67', '612\n   34/56\n   78', 'call me 0151/23     45/67 tonight', '+49 (151) 2345/6789', '030/123/4567', '٠١٥١/٢٣٤٥/٦٧٨٩', '０１５１／２３４５／６７８９', '0151，2345，6789',
    // A date or a time inside the chain is part of the number, also with the dashes and dots that were always counted.
    '0151/2345/67/89', '0532/123/45/67', '+52/55/1234/5678', '0151-23-45-6789', '06.12.34.56.78', '0(532)123/45/67',
    // Groups of two between the marks.
    '0151_23_45_6789', '0151*23*45*6789', '06/12/34/56/78', '06:12:34:56:78', '06*12*34*56*78',
    // Nine digits in three groups, as Spain and Poland write them.
    '612/345/678', '512/345/678', '+48/512/345/678',
    // Look-alike marks that NFKC leaves as they are.
    '0151∕2345∕6789', '0151⁄2345⁄6789', '0151·2345·6789', '٠١٥١،٢٣٤٥،٦٧٨٩', '0151、2345、6789',
  ]) assert.equal(checkMessage(bad), null, bad);
  assert.equal(ORDINARY.length, 93, 'docs/architecture.md names this number');
  for (const ok of ORDINARY) assert.equal(checkMessage(ok), ok, ok);
  // Where a number and ordinary text look the same, one side wins, and docs/architecture.md says which.
  for (const refused of ['128/140/170 bpm', 'Rang 1.000/10.000']) assert.equal(checkMessage(refused), null, `${refused}: nine digits, as a number`);
  for (const open of ['612,345,678', '0151, 2345, 6789', '0151;2345;6789']) assert.equal(checkMessage(open), open, `${open}: written like a count, a list or with a mark not counted`);
});

test('the filter takes time in step with the text: long whitespace beside a letter beyond Latin-1 does not make it slow', () => {
  const fill = (unit: string, n: number): string => unit.repeat(Math.ceil(n / unit.length)).slice(0, n);
  const hostile = [MAX_MESSAGE, 2000].flatMap((n) => [
    `ł${fill(' ', n - 2)}x`, `ş${fill('\t', n - 2)}x`, `ł${fill('\n', n - 2)}x`, fill('　', n), `😏${fill(' ', n - 3)}x`, fill(`1${' '.repeat(60)}`, n), fill(`ł1/1${' '.repeat(40)}`, n),
  ]);
  const median = (text: string): number => {
    pointsElsewhere(text);
    const runs = Array.from({ length: 50 }, () => { const start = performance.now(); pointsElsewhere(text); return performance.now() - start; }).sort((a, b) => a - b);
    return runs[25]!;
  };
  // Measured: medians of 0.06 ms or less, against 14 to 350 ms before the look-arounds were bounded.
  for (const text of hostile) assert.ok(median(text) < 2, `${JSON.stringify(text.slice(0, 12))}… (${text.length} characters)`);
});
