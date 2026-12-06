// What a chat message between twins may be: short plain text that stays here. Links, handles, addresses and phone
// numbers are refused, so a stranger cannot pull someone onto another platform with the first message. The same rule
// guards the name and the short text on a profile, which strangers see before anyone has said hi. It is a best-effort
// filter: a person who spells a contact out in a way nobody foresaw gets through, and we say so (docs/architecture.md).
export const MAX_MESSAGE = 500;

// Control characters (but not line breaks or tabs): invisible, and PostgreSQL refuses a NUL in text.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
// The marks that split the groups of a phone number, besides spaces and brackets: "0151-2345", "0151/2345", "0151_2345".
const MARK = '[-./,:*_]';
// Dates and times look like numbers but are fine: they are taken out before looking for phone numbers. So are year ranges
// and pairs ("2016-2020", "2016–20", "2019, 2020"): eight digits that nobody reads as a number to call. Only one that stands
// apart, though: a date glued to more groups by a mark ("0151/23/45/6789", "06.12.34.56.78") is part of a number.
const DATE_TIME = new RegExp(`(?<!\\p{Nd}${MARK}|\\p{Nd}\\))(?:\\b\\d{1,4}[-./]\\d{1,2}[-./]\\d{1,4}\\b|\\b(?:[01]?\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?\\b|\\b(?:19|20)\\d{2}\\s?[-\\u2013\\u2014/,]\\s?(?:19|20)?\\d{2}\\b)(?!${MARK}\\p{Nd})`, 'gu');

// Invisible characters that split a word without showing: zero-width spaces and joiners, the word joiner, the BOM, soft hyphens.
const INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g;
// Full stops that NFKC leaves alone: ideographic (。) and halfwidth ideographic (｡) ones, and the middle dot.
const STOPS = /[\u3002\uff61\u00b7]/g;
// Slashes and commas that NFKC leaves alone: the division and fraction slashes, the Arabic and the ideographic comma.
const SLASHES = /[\u2215\u2044]/g, COMMAS = /[\u060c\u3001]/g;

const ELSEWHERE = [
  /https?:|www\./i, // links
  /@/, // handles and email addresses, also "bea @ gmail"
  /\b(?:dot|punkt)\s+(?:com|net|org|io|de|ch|nl|be|app|gg|ly|co|dev|xyz|tv|uk|fr|es|br|pt|info)\b/i, // "bea at gmail dot com"; not "dot at" or "dot it", which are plain English
  /\b(?:insta(?:gram)?|snap(?:chat)?|discord|telegram|whatsapp|wechat|tiktok|signal|kik)\b[^\n]{0,15}?\b[a-z_][\w-]*[_.#][\w-]+/i, // "my insta is bea_listens", "discord: bea#1234"
  /\b[\w-]+\.[a-z]{2,}\//i, // any domain with a path: youtu.be/…, linktr.ee/…
  /\b[\w-]+\.(?:com|net|org|io|me|de|at|ch|nl|be|it|se|no|dk|pl|ru|jp|app|gg|ly|co|dev|xyz|link|page|site|tv|uk|fr|es|br|pt|info|ee|fm|to)\b/i, // bare domains
];
// Phone numbers: a run of digit groups split by spaces, brackets or marks. \p{Nd} also takes the digits of other
// scripts (Arabic-Indic, Devanagari), which NFKC leaves as they are.
const NUMBER_RUN = /\+?\p{Nd}[\p{Nd}\s()\-./,:*_]*\p{Nd}/gu;
// A full stop, comma or colon before a space ends a sentence, a list item or a heading, not a group of digits
// ("since 2016. 2020 was great", "2019, 2022, 2024", "2024: 52,340 minutes").
const BREAK = /[.,:](?=\s)/g;
// A score or rating of two short groups between spaces ("6:3 6:4", "10/10 9/10") is not a group of a longer number,
// unless a group of three digits or more stands right next to it ("0151:23 45:67 89"). The look around it reaches at
// most three spaces: it starts only at a digit and never walks back over a long run of whitespace, which took time that
// grew with the square of the message (any text with one letter beyond Latin-1, such as "ł", and many spaces).
const SCORE = new RegExp(`(?=\\p{Nd})(?<!\\p{Nd}|\\p{Nd}\\s{0,3}${MARK}\\s{0,3}|\\p{Nd}{3}(?:${MARK}\\p{Nd}{1,4})?\\s{1,3})\\p{Nd}{1,2}[/:]\\p{Nd}{1,2}(?!\\p{Nd}|\\s{0,3}${MARK}\\s{0,3}\\p{Nd}|\\s{1,3}(?:\\p{Nd}{1,4}${MARK})?\\p{Nd}{3})`, 'gu');
// Commas that group thousands ("1,000,000 streams") split nothing, so a number written like a big count stays open.
const THOUSANDS = new RegExp(`(?<!\\p{Nd}${MARK}?)[1-9]\\p{Nd}{0,2}(?:,\\p{Nd}{3})+(?![\\p{Nd}]|[-/,:*_]\\p{Nd})`, 'gu');
const YEAR = /^(?:19|20)\d{2}$/;
const digitsIn = (text: string): number => (text.match(/\p{Nd}/gu) ?? []).length;
/**
 * Whether a run of digit groups reads as a number to call: seven digits split only by spaces, brackets, dashes or dots,
 * or nine digits in all once / * _ , or : split them too. Nearly every number with its area code has nine digits or more
 * in the countries of the nine languages (a short local number without one has fewer); below that the same marks write
 * a price, a ratio or a numbered copy ("15000,00", "1920*1080", "0042/1000"). A run of years is a run of years.
 */
function callable(run: string): boolean {
  if ((run.match(/\p{Nd}+/gu) ?? []).every((group) => YEAR.test(group))) return false;
  return digitsIn(run) >= 9 || run.split(/[,/*_:]/).some((part) => digitsIn(part) >= 7);
}
// Runs of whitespace count as one space first, so the three spaces SCORE looks across are all there ever are: without
// that, four spaces or a line break between two groups hid the group next to a score-shaped pair.
const phoneLike = (text: string): boolean =>
  (text.replace(/\s+/g, ' ').replace(BREAK, '|').replace(SCORE, '|').replace(THOUSANDS, (n) => n.replaceAll(',', '|')).match(NUMBER_RUN) ?? []).some(callable);

/** Whether text points somewhere else: a link, a handle, a mail address or a phone number. Looks at what a reader would read, not at the raw characters. */
export function pointsElsewhere(text: string): boolean {
  const seen = text.replace(INVISIBLE, '').normalize('NFKC').replace(STOPS, '.').replace(SLASHES, '/').replace(COMMAS, ',');
  return ELSEWHERE.some((re) => re.test(seen)) || phoneLike(seen.replace(DATE_TIME, ' '));
}

/** The cleaned, trimmed message, or null when it is empty, too long, or points somewhere else. */
export function checkMessage(text: string): string | null {
  const body = text.replace(CONTROL, '').trim();
  if (!body || [...body].length > MAX_MESSAGE || pointsElsewhere(body)) return null;
  return body;
}
