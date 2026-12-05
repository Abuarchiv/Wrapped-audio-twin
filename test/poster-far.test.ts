// The distance picture: its blocks (places, sentence, question) end above the bottom row in every language, with and without
// the line that names the two places. The canvas is not needed: the layout takes the fitting of text as a function.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCALES } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';
import { fitText } from '../src/client/poster-fit.ts';
import { FAR_LINE, layoutFar } from '../src/client/poster-far.ts';
import type { FarBlock } from '../src/client/poster-far.ts';

// The numbers of the poster: where the text starts (below the disc), where it must end (the foot of the foil strip), and the width of the column.
const TOP = 892, LIMIT = 1612, BODY = 1080 - 2 * 68 - 122 - 34;
// How wide a character is, as a part of the font size, for the three styles: the sentence is narrow capitals, the question wide.
const EM: Record<FarBlock, number> = { places: 0.55, title: 0.42, call: 0.78 };
const PLACES = ['Berlin, Germany – Lisbon, Portugal', 'Thiruvananthapuram, Indien – Villa Carlos Paz, Argentinien'];

const layout = (locale: (typeof LOCALES)[number], places: string | null, widen = 1, km = '17,700', rough = true) => {
  const t = MESSAGES[locale];
  const fit = (block: FarBlock, text: string, maxSize: number, minSize: number, maxLines: number) =>
    fitText(block === 'title' ? text.toLocaleUpperCase(locale) : text, (str, size) => str.length * size * EM[block] * widen, { maxWidth: BODY, maxSize, minSize, maxLines });
  return layoutFar(fit, { title: t.farPoster(km, rough), call: t.farCall, places }, TOP, LIMIT);
};

test('distance picture: the question ends above the bottom row in every language, with and without the places', () => {
  for (const locale of LOCALES) {
    for (const places of [null, ...PLACES]) {
      for (const widen of [0.8, 1, 1.25, 1.5]) {
        const laid = layout(locale, places, widen);
        assert.ok(laid.bottom <= LIMIT, `${locale} places=${places !== null} width x${widen}: ends at ${Math.round(laid.bottom)}`);
        // The blocks do not run into each other: each one starts below where the one above ended.
        const sentenceTop = laid.title.y - laid.title.fitted.size * 0.8, sentenceEnd = laid.title.y + (laid.title.fitted.lines.length - 1) * laid.title.fitted.size * FAR_LINE.title + laid.title.fitted.size * 0.25;
        assert.ok(laid.call.y - laid.call.fitted.size * 0.8 > sentenceEnd, `${locale}: the question starts below the sentence`);
        if (laid.places) assert.ok(sentenceTop >= laid.places.y + (laid.places.fitted.lines.length - 1) * laid.places.fitted.size * FAR_LINE.places, `${locale}: the sentence starts below the places`);
      }
    }
  }
});

test('distance picture: with the places the sentence gives way, and without them it keeps its size', () => {
  const plain = layout('en', null), named = layout('en', PLACES[0] ?? null);
  assert.ok(plain.title.fitted.size >= named.title.fitted.size);
  // The same sentence at full size would end below the limit once the place line is above it: the layout had to shrink it.
  const wide = layout('en', PLACES[1] ?? null, 1.5);
  assert.ok(wide.title.fitted.size < 164, 'a long place line and a wide face make the sentence smaller');
  assert.ok(wide.bottom <= LIMIT);
});
