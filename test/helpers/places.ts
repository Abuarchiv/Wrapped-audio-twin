import { readFileSync } from 'node:fs';
import { cityShards } from '../../scripts/prebuild.ts';
import { PlaceIndex } from '../../src/client/places.ts';

const ALL = readFileSync(new URL('../../public/cities.txt', import.meta.url), 'utf8');
export const FILES: Record<string, string> = { '/cities.txt': ALL, ...Object.fromEntries(Object.entries(cityShards(ALL)).map(([file, text]) => [`/${file}`, text])) };

/** A place index that reads the city files from disk the way the browser fetches them, and records what was asked for. */
export function fileIndex(): { index: PlaceIndex; fetched: string[] } {
  const fetched: string[] = [];
  const index = new PlaceIndex(async (path) => {
    const text = FILES[path];
    if (text === undefined) throw new Error(`unexpected request: ${path}`);
    fetched.push(path);
    return text;
  });
  return { index, fetched };
}

export const ALL_CITY_LINES: string[] = ALL.split('\n').filter(Boolean);
