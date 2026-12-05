// What a chat message between twins may be: short plain text that stays here. Links, handles, addresses and phone
// numbers are refused, so a stranger cannot pull someone onto another platform with the first message. The same rule
// guards the name and the short text on a profile, which strangers see before anyone has said hi. It is a best-effort
// filter: a person who spells a contact out in a way nobody foresaw gets through, and we say so (docs/architecture.md).
export const MAX_MESSAGE = 500;

// Control characters (but not line breaks or tabs): invisible, and PostgreSQL refuses a NUL in text.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
// Dates and times look like numbers but are fine: they are taken out before looking for phone numbers.
// So are year ranges and pairs ("2016-2020", "2016–20", "2019,2020"): eight digits that nobody reads as a number to call.
const DATE_TIME = /\b\d{1,4}[-./]\d{1,2}[-./]\d{1,4}\b|\b\d{1,2}:\d{2}\b|\b(?:19|20)\d{2}\s?[-\u2013\u2014/,]\s?(?:19|20)?\d{2}\b/g;

// Invisible characters that split a word without showing: zero-width spaces and joiners, the word joiner, the BOM, soft hyphens.
const INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g;
// Full stops that NFKC leaves alone: ideographic (。) and halfwidth ideographic (｡) ones.
const STOPS = /[\u3002\uff61]/g;

const ELSEWHERE = [
  /https?:|www\./i, // links
  /@/, // handles and email addresses, also "bea @ gmail"
  /\b(?:dot|punkt)\s+(?:com|net|org|io|de|ch|nl|be|app|gg|ly|co|dev|xyz|tv|uk|fr|es|br|pt|info)\b/i, // "bea at gmail dot com"; not "dot at" or "dot it", which are plain English
  /\b(?:insta(?:gram)?|snap(?:chat)?|discord|telegram|whatsapp|wechat|tiktok|signal|kik)\b[^\n]{0,15}?\b[a-z_][\w-]*[_.#][\w-]+/i, // "my insta is bea_listens", "discord: bea#1234"
  /\b[\w-]+\.[a-z]{2,}\//i, // any domain with a path: youtu.be/…, linktr.ee/…
  /\b[\w-]+\.(?:com|net|org|io|me|de|at|ch|nl|be|it|se|no|dk|pl|ru|jp|app|gg|ly|co|dev|xyz|link|page|site|tv|uk|fr|es|br|pt|info|ee|fm|to)\b/i, // bare domains
];
// Phone numbers: a run of digits and the usual separators (spaces, dashes, brackets, dots) with seven or more digits.
// \p{Nd} also takes the digits of other scripts (Arabic-Indic, Devanagari), which NFKC leaves as they are.
const NUMBER_RUN = /\+?\p{Nd}[\p{Nd}\s\-().]*\p{Nd}/gu;
// Groups are also split by / * _ , or : ("0151/2345/6789", "0151,2345,6789"). Such a mark joins two groups only where one
// of them has four digits or more, and a comma or colon only with no space after it, so that scores and ratings
// ("6:3 6:4", "10/10 9/10", "128/140/170 bpm"), counts ("1,000,000 streams"), lists ("2019, 2022, 2024") and a heading
// ("2024: 52,340 minutes") stay apart. Left open by this: a number whose groups all have three digits or fewer.
const JOIN = /(?<=\p{Nd}{4}\s*)(?:[/*_]|[,:](?!\s))(?=\s*\p{Nd})|(?<=\p{Nd}\s*)(?:[/*_]|[,:](?!\s))(?=\s*\p{Nd}{4})/gu;
// A full stop before a space ends a sentence, not a group of digits ("since 2016. 2020 was great").
const phoneLike = (text: string): boolean => (text.replace(/\.(?=\s)/g, '|').replace(JOIN, ' ').match(NUMBER_RUN) ?? [])
  .some((run) => (run.match(/\p{Nd}/gu) ?? []).length >= 7);

/** Whether text points somewhere else: a link, a handle, a mail address or a phone number. Looks at what a reader would read, not at the raw characters. */
export function pointsElsewhere(text: string): boolean {
  const seen = text.replace(INVISIBLE, '').normalize('NFKC').replace(STOPS, '.');
  return ELSEWHERE.some((re) => re.test(seen)) || phoneLike(seen.replace(DATE_TIME, ' '));
}

/** The cleaned, trimmed message, or null when it is empty, too long, or points somewhere else. */
export function checkMessage(text: string): string | null {
  const body = text.replace(CONTROL, '').trim();
  if (!body || [...body].length > MAX_MESSAGE || pointsElsewhere(body)) return null;
  return body;
}
