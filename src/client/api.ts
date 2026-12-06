// The browser's typed client for /api/*. Errors carry the server's stable code, so the UI can show them in the
// reader's language instead of the server's English message.
import type { AdvanceResponse, ArtistsResponse, CandidateResponse, CreateEntryResponse, EmailResponse, EntryInput, ErrorCode, MailActionResponse, MeResponse, MeUnchanged, MessagesResponse, NewsResponse, PeekResponse, PeopleQuery, PeopleResponse, PersonProfile, PulseResponse, UpdateEntryResponse, VerdictResponse, VisibleResponse, WeeklyResponse } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import { session } from './session.ts';

export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached. */
  readonly status: number;
  readonly code: ErrorCode | 'network';
  constructor(status: number, code: ErrorCode | 'network', message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** The sentence to show a person for a failed request. */
export function errorText(error: unknown, t: Messages): string {
  if (!(error instanceof ApiError)) return t.errors.generic;
  switch (error.code) {
    case 'network': return t.netError;
    case 'rate_limited': case 'rate_limited_day': case 'unauthorized': case 'mail_link_invalid': case 'link_gone': case 'unavailable': case 'invalid': return t.errors[error.code];
    default: return t.errors.generic;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const key = session.key();
  let res: Response;
  try {
    // The site's addresses end in a slash (next.config.ts); asking for that form directly saves a redirect.
    const [bare, query] = path.split('?');
    res = await fetch(`${bare}/${query ? `?${query}` : ''}`, {
      method,
      headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, 'network', 'network');
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string; code?: ErrorCode };
  if (!res.ok) throw new ApiError(res.status, json.code ?? 'internal', json.error ?? res.statusText);
  return json as T;
}

// The page and its header both look at the card when it opens, in the same moment: one request answers both. A look
// asked for later starts a new one, so nothing stale is handed out after a change.
let looking: { key: string | null; call: Promise<MeResponse> } | null = null;
// The last full answer, for this key. A look names its revision; the server then leaves out `entry` and `status` (and
// skips the twin search) when they cannot have changed, and the copy kept here stands in for them.
let known: { key: string; answer: MeResponse } | null = null;
async function look(key: string | null): Promise<MeResponse> {
  if (known && known.key !== key) known = null; // private data does not outlive the key it was read with
  const had = known && known.answer.rev >= 0 ? known.answer : null;
  const got = await request<MeResponse | MeUnchanged>('GET', had ? `/api/me?rev=${had.rev}` : '/api/me');
  if ('unchanged' in got && !had) throw new ApiError(500, 'internal', 'unexpected answer'); // only a look that named a revision can be told this
  const answer: MeResponse = 'unchanged' in got && had ? { ...got, entry: had.entry, status: had.status } : (got as MeResponse);
  // A key that was replaced while the look was under way owns neither answer. Looks overtake each other: one that asked
  // about revision 3 may be told "unchanged" after a later look has stored revision 4, and must not put 3 back.
  if (key !== null && session.key() === key && !(known?.key === key && known.answer.rev > answer.rev)) known = { key, answer };
  return answer;
}
function me(): Promise<MeResponse> {
  const key = session.key();
  if (looking?.key === key) return looking.call;
  const mine = { key, call: look(key) };
  looking = mine;
  setTimeout(() => { if (looking === mine) looking = null; }, 0);
  return mine.call;
}

export const api = {
  pulse: () => request<PulseResponse>('GET', '/api/pulse'),
  /** What is new since a time this device remembers: totals only. */
  news: (since: number) => request<NewsResponse>('POST', '/api/me/news', { since }),
  /** The artists the cards name often enough to suggest. */
  artists: () => request<ArtistsResponse>('GET', '/api/artists'),
  /** How many cards describe someone with this country, age and star sign. Stores nothing. */
  peek: (country: string, age: number, sign: string) => request<PeekResponse>('POST', '/api/peek', { country, age, sign }),
  where: () => request<{ country: string | null }>('GET', '/api/where'),
  /** Cookieless funnel step: only the name is sent. */
  count: (event: 'start' | 'saved' | 'match' | 'chat' | 'back1' | 'back7' | 'back30' | 'far') => request<{ ok: true }>('POST', '/api/count', { event }),
  /** `request`: the draft's request id (`draftRequest`), the same for every try of one draft: the same save sent twice stores one card. */
  createEntry: (entry: EntryInput, id: string) => request<CreateEntryResponse>('POST', '/api/entries', { ...entry, request: id }),
  me,
  updateEntry: (entry: EntryInput) => request<UpdateEntryResponse>('PUT', '/api/me', entry),
  deleteEntry: () => request<{ ok: true }>('DELETE', '/api/me'),
  /** `again`: the person asked for the mail once more ("Send the mail again"), so a link that is already on its way does not stop it. */
  setEmail: (email: string, again = false, weekly?: boolean) => request<EmailResponse>('PUT', '/api/me/email', { email, ...(again ? { again } : {}), ...(weekly === undefined ? {} : { weekly }) }),
  /** The quiet weekly note, on or off. It needs an address and is sent only once that address is confirmed. */
  setWeekly: (on: boolean) => request<WeeklyResponse>('PUT', '/api/me/weekly', { on }),
  verdict: (pair: string, confirm: boolean, share: boolean) => request<VerdictResponse>('POST', '/api/me/verdict', { pair, confirm, share }),
  /** "That's me", proven by the hidden second artist of the connection card. */
  answerCandidate: (pair: string, answer: string) => request<CandidateResponse>('POST', '/api/me/candidate', { pair, answer }),
  /** "Not me": hides the card for good. */
  rejectCandidate: (pair: string) => request<CandidateResponse>('POST', '/api/me/candidate', { pair, notMe: true }),
  /** People like you: filtered, searched, one page at a time. */
  people: (query: PeopleQuery) => request<PeopleResponse>('POST', '/api/me/people', query),
  /** "Show me to people like me". */
  setVisible: (on: boolean) => request<VisibleResponse>('PUT', '/api/me/visible', { on }),
  setAdvance: (on: boolean) => request<AdvanceResponse>('PUT', '/api/me/advance', { on }),
  /** One person's profile; without a pair, one's own as others see it. */
  profile: (pair?: string) => request<PersonProfile>('POST', '/api/me/profile', pair === undefined ? {} : { pair }),
  sayHi: (pair: string) => request<PeopleResponse>('POST', '/api/me/hello', { pair }),
  /** Hides two people from each other's lists for good, and keeps a note for review. */
  report: (pair: string, reason: 'photo' | 'profile') => request<PeopleResponse>('POST', '/api/me/hello', { pair, report: reason }),
  setPhoto: (photo: { thumb: string; full: string }) => request<{ ok: true }>('PUT', '/api/me/photo', photo),
  setBio: (bio: string | null) => request<{ ok: true }>('PUT', '/api/me/bio', { bio }),
  deletePhoto: () => request<{ ok: true }>('DELETE', '/api/me/photo'),
  /** Hides two people from each other's lists for good. */
  hidePerson: (pair: string) => request<PeopleResponse>('POST', '/api/me/hello', { pair, hide: true }),
  /** Reads the chat with a connected twin, and sends `body` first if given. */
  chat: (pair: string, body?: string) => request<MessagesResponse>('POST', '/api/me/chat', body === undefined ? { pair } : { pair, body }),
  /** Ends the connection for good; `report` keeps a copy of the chat for review. */
  block: (pair: string, report: boolean) => request<VerdictResponse>('POST', '/api/me/block', { pair, report }),
  mail: (code: string, action: 'ok' | 'stop' | 'stopweekly') => request<MailActionResponse>('POST', '/api/mail', { code, action }),
};
