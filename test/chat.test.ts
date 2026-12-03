import test from 'node:test';
import assert from 'node:assert/strict';
import { checkMessage, MAX_MESSAGE } from '../src/domain/chat.ts';

test('chat messages: text only, no way to move the conversation elsewhere', () => {
  for (const bad of ['', '   ', 'x'.repeat(MAX_MESSAGE + 1), 'see www.x.com', 'insta @mia_99', 'https://a.b', 'mail me: mia@example.org', 'call +49 151 2345 6789', 'add me on snap.com/mia', 'mia.dev is my site']) {
    assert.equal(checkMessage(bad), null, bad);
  }
  assert.equal(checkMessage('  ok be honest, which NOSTALGIA track gets you 😏 '), 'ok be honest, which NOSTALGIA track gets you 😏');
  assert.equal(checkMessage('since 2016. a 3-hour drive. e.g. that one'), 'since 2016. a 3-hour drive. e.g. that one', 'years and short numbers are fine');
  assert.equal(checkMessage('😏'.repeat(MAX_MESSAGE)), '😏'.repeat(MAX_MESSAGE), 'the limit counts characters, not code units');
});
