// The browser's typed client for /api/*. Errors carry the server's stable code, so the UI can show them in the
// reader's language instead of the server's English message.
import type { CandidateResponse, CreateEntryResponse, EmailResponse, EntryInput, ErrorCode, MailActionResponse, MeResponse, MessagesResponse, NewsResponse, PeekResponse, PeopleQuery, PeopleResponse, PersonProfile, PulseResponse, UpdateEntryResponse, VerdictResponse, VisibleResponse } from '../domain/types.ts';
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
    case 'rate_limited': case 'unauthorized': case 'mail_link_invalid': case 'link_gone': case 'unavailable': case 'invalid': return t.errors[error.code];
    default: return t.errors.generic;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const key = session.key();
  let res: Response;
  try {
    // The site's addresses end in a slash (next.config.ts); asking for that form directly saves a redirect.
    res = await fetch(`${path}/`, {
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
function me(): Promise<MeResponse> {
  const key = session.key();
  if (looking?.key === key) return looking.call;
  const mine = { key, call: request<MeResponse>('GET', '/api/me') };
  looking = mine;
  setTimeout(() => { if (looking === mine) looking = null; }, 0);
  return mine.call;
}

export const api = {
  pulse: () => request<PulseResponse>('GET', '/api/pulse'),
  /** What is new since a time this device remembers: totals only. */
  news: (since: number) => request<NewsResponse>('POST', '/api/me/news', { since }),
  /** How many cards describe someone with this country, age and star sign. Stores nothing. */
  peek: (country: string, age: number, sign: string) => request<PeekResponse>('POST', '/api/peek', { country, age, sign }),
  where: () => request<{ country: string | null }>('GET', '/api/where'),
  /** Cookieless funnel step: only the name is sent. */
  count: (event: 'start' | 'saved' | 'match' | 'chat') => request<{ ok: true }>('POST', '/api/count', { event }),
  createEntry: (entry: EntryInput) => request<CreateEntryResponse>('POST', '/api/entries', entry),
  me,
  updateEntry: (entry: EntryInput) => request<UpdateEntryResponse>('PUT', '/api/me', entry),
  deleteEntry: () => request<{ ok: true }>('DELETE', '/api/me'),
  /** `again`: the person asked for the mail once more ("Send the mail again"), so a link that is already on its way does not stop it. */
  setEmail: (email: string, again = false) => request<EmailResponse>('PUT', '/api/me/email', again ? { email, again } : { email }),
  verdict: (pair: string, confirm: boolean, share: boolean) => request<VerdictResponse>('POST', '/api/me/verdict', { pair, confirm, share }),
  /** "That's me", proven by the hidden second artist of the connection card. */
  answerCandidate: (pair: string, answer: string) => request<CandidateResponse>('POST', '/api/me/candidate', { pair, answer }),
  /** "Not me": hides the card for good. */
  rejectCandidate: (pair: string) => request<CandidateResponse>('POST', '/api/me/candidate', { pair, notMe: true }),
  /** People like you: filtered, searched, one page at a time. */
  people: (query: PeopleQuery) => request<PeopleResponse>('POST', '/api/me/people', query),
  /** "Show me to people like me". */
  setVisible: (on: boolean) => request<VisibleResponse>('PUT', '/api/me/visible', { on }),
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
  mail: (code: string, action: 'ok' | 'stop') => request<MailActionResponse>('POST', '/api/mail', { code, action }),
};
