// Rules that a style sheet breaks silently: the browser takes the last of two same-named animations and says nothing.
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const css = readFileSync(new URL('../src/styles/globals.css', import.meta.url), 'utf8');

test('every animation has its own name: a second @keyframes of the same name replaces the first one', () => {
  const names = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
  const twice = names.filter((name, i) => names.indexOf(name) !== i);
  // The ring of "It's mutual" once shared the name "burst" with the melting cells and grew to 2700 px, widening the page.
  assert.deepEqual(twice, [], `animations defined twice: ${twice.join(', ')}`);
});
