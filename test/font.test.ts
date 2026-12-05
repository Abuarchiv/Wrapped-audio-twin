// The headline font (Anybody) must draw every letter the nine languages use, or a word breaks mid-way into a fallback face.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MESSAGES } from '../src/i18n/index.ts';
import { woff2Codepoints } from './helpers/woff2.ts';

const css = readFileSync(new URL('../src/styles/globals.css', import.meta.url), 'utf8');
const font = (file: string): Set<number> => woff2Codepoints(readFileSync(new URL(`../public/fonts/${file}`, import.meta.url)));

/** The code points a family is used for: every @font-face of it, its file's characters limited by its unicode-range. */
function coverage(family: string): Set<number> {
  const covered = new Set<number>();
  for (const [, block] of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    if (!new RegExp(`font-family:\\s*${family}\\s*;`).test(block ?? '')) continue;
    const file = /url\(\/fonts\/([^)]+)\)/.exec(block ?? '')?.[1] ?? '';
    const ranges = [...(/unicode-range:\s*([^;]+);/.exec(block ?? '')?.[1] ?? 'U+0-10FFFF').matchAll(/U\+([0-9a-f]+)(?:-([0-9a-f]+))?/gi)]
      .map(([, from = '0', to]) => [parseInt(from, 16), parseInt(to ?? from, 16)] as const);
    for (const c of font(file)) if (ranges.some(([from, to]) => c >= from && c <= to)) covered.add(c);
  }
  return covered;
}

const letters = (value: unknown, found = new Set<string>()): Set<string> => {
  if (typeof value === 'string') for (const c of value.match(/\p{Script=Latin}/gu) ?? []) found.add(c);
  else if (value && typeof value === 'object') for (const inner of Object.values(value)) letters(inner, found);
  return found;
};

test('headline font: every Latin letter of every language has a glyph in Anybody, so headings never fall back mid-word', () => {
  const anybody = coverage('Anybody');
  for (const [locale, messages] of Object.entries(MESSAGES)) {
    const missing = [...letters(messages)].filter((c) => !anybody.has(c.codePointAt(0) ?? 0));
    assert.deepEqual(missing, [], `${locale}: letters Anybody cannot draw`);
  }
});

test('headline font: the extra Latin file adds only what the base file lacks, and has what it promises', () => {
  const base = font('anybody.woff2'), extra = font('anybody-ext.woff2');
  for (const c of extra) assert.ok(c >= 0x100, 'the base file keeps Latin-1; the extra file starts after it');
  assert.ok(![...extra].some((c) => base.has(c)), 'one face per letter: the two files never overlap');
  for (const c of 'ąćęłńśźżĄĆĘŁŃŚŹŻğşİĞŞ') assert.ok(extra.has(c.codePointAt(0) ?? 0), `${c} is in the extra file`);
});
