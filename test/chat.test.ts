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
