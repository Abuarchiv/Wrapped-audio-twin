// What a chat message between twins may be: short plain text that stays here. Links, handles, addresses and phone
// numbers are refused, so a stranger cannot pull someone onto another platform with the first message.
export const MAX_MESSAGE = 500;

const ELSEWHERE = [
  /https?:|www\./i, // links
  /@\w{2,}/, // handles and email addresses
  /\b[\w-]+\.(?:com|net|org|io|me|de|app|gg|ly|co|dev|xyz|link|page|site|tv|uk|fr|es|br|pt|info)\b/i, // bare domains
  /\+?\d[\d\s\-().]{6,}\d/, // phone numbers: seven or more digits in a row
];

/** The trimmed message, or null when it is empty, too long, or points somewhere else. */
export function checkMessage(text: string): string | null {
  const body = text.trim();
  if (!body || [...body].length > MAX_MESSAGE) return null;
  return ELSEWHERE.some((re) => re.test(body)) ? null : body;
}
