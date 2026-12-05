// A count next to a word has to agree with it: "1 pair found", not "1 pairs found".
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCALES } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';

test('the live line says "1 pair found" in the singular, in every language', () => {
  const one: Record<string, string> = { en: 'pair found', de: 'Paar gefunden', es: 'pareja encontrada', pt: 'par encontrado', fr: 'paire trouvée', it: 'coppia trovata', nl: 'paar gevonden', pl: 'odnaleziona para', tr: 'çift bulundu' };
  const many: Record<string, string> = { en: 'pairs found', de: 'Paare gefunden', es: 'parejas encontradas', pt: 'pares encontrados', fr: 'paires trouvées', it: 'coppie trovate', nl: 'paren gevonden', pl: 'odnalezionych par', tr: 'çift bulundu' };
  for (const locale of LOCALES) {
    const { twins } = MESSAGES[locale].state.pill;
    assert.equal(twins(1), one[locale], `${locale}: 1`);
    assert.equal(twins(7), many[locale], `${locale}: 7`);
  }
  // Polish has a third form for 2, 3 and 4.
  assert.equal(MESSAGES.pl.state.pill.twins(3), 'odnalezione pary');
  assert.equal(MESSAGES.pl.state.pill.countries(3), 'kraje');
  assert.equal(MESSAGES.pl.state.pill.countries(9), 'krajów');
});

test('"1 rare clue matches": the comparison counts its clues in the singular too', () => {
  const sentence = (locale: (typeof LOCALES)[number], n: number): string => MESSAGES[locale].cmpRare(n);
  assert.match(sentence('en', 1), /^1 rare clue matches/);
  assert.match(sentence('de', 1), /^1 seltener Hinweis stimmt/);
  assert.match(sentence('es', 1), /^Coincide 1 pista/);
  assert.match(sentence('pt', 1), /^1 pista rara combina/);
  assert.match(sentence('fr', 1), /^1 indice rare correspond/);
  assert.match(sentence('it', 1), /^Coincide 1 indizio/);
  assert.match(sentence('nl', 1), /^1 zeldzame aanwijzing komt/);
  assert.match(sentence('en', 4), /^4 rare clues match/);
});
