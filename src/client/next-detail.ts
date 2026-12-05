// The one thing a card still lacks for being found: matching compares what the twin's card says about a person with
// what the person says about themselves, so each own fact that is missing is a comparison that cannot be made.
import type { Entry, EntryInput, SelfCard } from '../domain/types.ts';
import { fold } from './places.ts';

/** In the order they help: own country and age (what a card with the twin's screenshots alone needs most), then sign, listening time, join date, then music for "people like you". */
export type Detail = 'country' | 'age' | 'sign' | 'listen' | 'joined' | 'artists';

export function nextDetail(self: SelfCard): Detail | null {
  if (!self.country) return 'country';
  if (self.age == null) return 'age';
  if (!self.sign) return 'sign';
  if (!self.listen) return 'listen';
  if (!self.joined) return 'joined';
  if (self.artists.length === 0) return 'artists';
  return null;
}

/** Artists typed one per line, as on the full form (a semicolon works too). A comma stays in the name: "Tyler, The Creator" and "Earth, Wind & Fire" are one artist each. At most ten. */
export function parseArtists(text: string): string[] {
  const names: string[] = [];
  for (const raw of text.split(/[;\n]/)) {
    const name = raw.trim();
    if (name && !names.some((n) => fold(n) === fold(name))) names.push(name);
  }
  return names.slice(0, 10);
}

/** A stored card as the request that saves it again, with one part of the person's own side changed. */
export function detailInput(entry: Entry, patch: Partial<SelfCard>): EntryInput {
  const self = { ...entry.self, ...patch };
  return {
    alias: entry.alias, email: entry.email, lang: entry.lang, consent: { adult: true, store: true },
    visible: entry.visible === true, bio: entry.bio ?? null,
    self: { ...self, songs: self.songs.map((s) => (s.artist ? `${s.title} – ${s.artist}` : s.title)) },
    claim: entry.claim,
  };
}
