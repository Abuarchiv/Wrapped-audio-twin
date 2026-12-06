// Writes the card checklist's three illustrations in every language but English (public/guide-art/<language>/), from
// the English ones in public/guide-art/. Only the words change: shapes, colours and the fictional data stay the same.
//
//   node scripts/guide-art.ts
//
// The labels follow the app's own field names (src/i18n: age, joined) and the guide's own wording for the place
// ("In der Nähe von Lissabon" in German). The pictures use the device's system font, which carries the Polish and
// Turkish letters on every common system; a picture in <img> cannot load the site's fonts anyway.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from '../src/domain/locales.ts';

const ART = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'guide-art');

/** Every visible text of the English pictures. */
const EN = {
  profile: '01 / PROFILE', connection: '02 / CONNECTION', gifted: '03 / GIFTED SONG', example: 'FICTIONAL EXAMPLE',
  place: 'Near Lisbon', age: 'Age: 26', joined: 'Joined: June 2019',
  pair: 'The artist pair', by: 'By Neon Heron', from: 'From your Twin’s top tracks',
};
type Label = keyof typeof EN;
/** A text, or a text with a smaller font size where the English size would run into the drawing. */
type Text = string | readonly [text: string, fontSize: number];

export const LABELS: Record<Exclude<Locale, 'en'>, Record<Label, Text>> = {
  de: {
    profile: '01 / PROFIL', connection: '02 / VERBINDUNG', gifted: '03 / GESCHENKTER SONG', example: 'FIKTIVES BEISPIEL',
    place: ['In der Nähe von Lissabon', 32], age: 'Alter: 26', joined: 'Dabei seit Juni 2019',
    pair: 'Das Künstler-Paar', by: 'Von Neon Heron', from: 'Ein Top-Song deines Twins',
  },
  es: {
    profile: '01 / PERFIL', connection: '02 / CONEXIÓN', gifted: '03 / CANCIÓN REGALADA', example: 'EJEMPLO FICTICIO',
    place: 'Cerca de Lisboa', age: 'Edad: 26', joined: 'Se unió en junio de 2019',
    pair: 'Los dos artistas', by: 'De Neon Heron', from: 'Lo más escuchado de tu Twin',
  },
  pt: {
    profile: '01 / PERFIL', connection: '02 / CONEXÃO', gifted: '03 / MÚSICA PRESENTEADA', example: 'EXEMPLO FICTÍCIO',
    place: 'Perto de Lisboa', age: 'Idade: 26', joined: 'Entrou em junho de 2019',
    pair: 'O par de artistas', by: 'De Neon Heron', from: 'Das mais ouvidas do seu Twin',
  },
  fr: {
    profile: '01 / PROFIL', connection: '02 / CONNEXION', gifted: '03 / MORCEAU OFFERT', example: 'EXEMPLE FICTIF',
    place: 'Près de Lisbonne', age: 'Âge : 26', joined: 'Inscription : juin 2019',
    pair: 'Le duo d’artistes', by: 'De Neon Heron', from: 'Des titres préférés de ton Twin',
  },
  it: {
    profile: '01 / PROFILO', connection: '02 / COLLEGAMENTO', gifted: '03 / CANZONE REGALATA', example: 'ESEMPIO INVENTATO',
    place: 'Vicino a Lisbona', age: 'Età: 26', joined: 'Iscritto da giugno 2019',
    pair: 'Coppia di artisti', by: 'Di Neon Heron', from: 'Dai brani preferiti del tuo Twin',
  },
  nl: {
    profile: '01 / PROFIEL', connection: '02 / VERBINDING', gifted: '03 / CADEAUNUMMER', example: 'FICTIEF VOORBEELD',
    place: ['In de buurt van Lissabon', 33], age: 'Leeftijd: 26', joined: 'Lid sinds juni 2019',
    pair: 'Het artiestenpaar', by: 'Van Neon Heron', from: 'Uit de topnummers van je Twin',
  },
  pl: {
    profile: '01 / PROFIL', connection: '02 / POŁĄCZENIE', gifted: '03 / PODAROWANY UTWÓR', example: 'FIKCYJNY PRZYKŁAD',
    place: ['W pobliżu Lizbony', 42], age: 'Wiek: 26', joined: 'Dołączenie: czerwiec 2019',
    pair: 'Para artystów', by: 'Wykonawca: Neon Heron', from: 'Z topowych utworów Twina',
  },
  tr: {
    profile: '01 / PROFİL', connection: '02 / BAĞLANTI', gifted: '03 / HEDİYE ŞARKI', example: 'UYDURMA ÖRNEK',
    place: 'Lizbon yakınında', age: 'Yaş: 26', joined: 'Katılım: Haziran 2019',
    pair: 'Sanatçı ikilisi', by: 'Neon Heron’dan', from: 'İkizinin en çok dinlediklerinden',
  },
};

const esc = (s: string): string => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] ?? c);

/** The English picture with every label replaced. Fails on a label it cannot find, so a changed English picture is noticed. */
export function localize(svg: string, labels: Record<Label, Text>): string {
  let out = svg;
  for (const [key, english] of Object.entries(EN) as [Label, string][]) {
    const pattern = new RegExp(`(<text[^>]*?font-size=")(\\d+)("[^>]*>)${english.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(</text>)`);
    const label = labels[key], [text, size] = typeof label === 'string' ? [label, null] : label;
    out = out.replace(pattern, (_, start: string, fontSize: string, rest: string, end: string) => `${start}${size ?? fontSize}${rest}${esc(text)}${end}`);
  }
  const left = [...out.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).filter((text) => Object.values(EN).includes(text ?? ''));
  if (left.length) throw new Error(`English label left in a translated picture: ${left.join(', ')}`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = readdirSync(ART).filter((file) => file.endsWith('.svg'));
  for (const [locale, labels] of Object.entries(LABELS)) {
    mkdirSync(path.join(ART, locale), { recursive: true });
    for (const file of files) writeFileSync(path.join(ART, locale, file), localize(readFileSync(path.join(ART, file), 'utf8'), labels));
  }
  console.log(`${files.length} pictures in ${Object.keys(LABELS).join(', ')}`);
}
