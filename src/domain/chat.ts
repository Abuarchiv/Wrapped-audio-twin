// What a chat message between twins may be: short plain text that stays here. Links, handles, addresses and phone
// numbers are refused, so a stranger cannot pull someone onto another platform with the first message.
export const MAX_MESSAGE = 500;

// Control characters (but not line breaks or tabs): invisible, and PostgreSQL refuses a NUL in text.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
// Dates and times look like numbers but are fine: they are taken out before looking for phone numbers.
const DATE_TIME = /\b\d{1,4}[-./]\d{1,2}[-./]\d{1,4}\b|\b\d{1,2}:\d{2}\b/g;

const ELSEWHERE = [
  /https?:|www\./i, // links
  /@\w/, // handles and email addresses
  /\b[\w-]+\.[a-z]{2,}\//i, // any domain with a path: youtu.be/…, linktr.ee/…
  /\b[\w-]+\.(?:com|net|org|io|me|de|at|ch|nl|be|it|se|no|dk|pl|ru|jp|app|gg|ly|co|dev|xyz|link|page|site|tv|uk|fr|es|br|pt|info|ee|fm|to)\b/i, // bare domains
];
// Phone numbers: seven or more digits in a row, with the usual separators.
const PHONE = /\+?\d[\d\s\-()]{6,}\d/;

/** The cleaned, trimmed message, or null when it is empty, too long, or points somewhere else. */
export function checkMessage(text: string): string | null {
  const body = text.replace(CONTROL, '').trim();
  if (!body || [...body].length > MAX_MESSAGE) return null;
  if (ELSEWHERE.some((re) => re.test(body)) || PHONE.test(body.replace(DATE_TIME, ' '))) return null;
  return body;
}
