// Addressing the text fields of a draft by a path such as "claim.place", as the form does.
import type { ClaimField, Draft, SelfField } from './draft.ts';

export type TextPath = `claim.${ClaimField}` | `self.${SelfField}` | 'alias' | 'contact' | 'email' | 'bio';

export function getText(draft: Draft, path: TextPath): string {
  if (path.startsWith('claim.')) return draft.claim[path.slice(6) as ClaimField];
  if (path.startsWith('self.')) return draft.self[path.slice(5) as SelfField];
  return draft[path as 'alias' | 'contact' | 'email' | 'bio'];
}

/** A copy of the draft with one field changed. Typing over the place drops the coordinates from "use my location". */
export function setText(draft: Draft, path: TextPath, value: string): Draft {
  if (path.startsWith('claim.')) return { ...draft, claim: { ...draft.claim, [path.slice(6)]: value } };
  if (path.startsWith('self.')) return { ...draft, self: { ...draft.self, [path.slice(5)]: value, ...(path === 'self.place' ? { geo: null } : {}) } };
  return { ...draft, [path]: value };
}

/** The id of a field's control: "claim.place" -> "f-claim-place". */
export const fieldId = (path: string): string => `f-${path.replace(/\./g, '-')}`;
