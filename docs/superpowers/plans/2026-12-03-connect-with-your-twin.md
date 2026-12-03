# Connect With Your Twin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Once two twins have found each other, turn the plain "yes / share my contact" form into the moment people
asked for: a connect sheet in the match story, an "It's mutual. Say hi." reveal, the music they share, and a private
chat on the site, with safety built in from the start.

**Architecture:** The match story (`Story.tsx`, `story.ts`) gets three new slides that reuse the existing WebGL stage.
The existing `share` verdict becomes "open to be contacted" and no longer requires a contact detail. A new
`messages` table and two `/api/me/messages` routes carry a text-only chat between the two keys of a pair. The browser
polls it while the chat is open. There are no accounts, no third-party requests and no new runtime dependencies.

**Tech Stack:** Next.js Pages Router, React, strict TypeScript, PostgreSQL and SQLite through `src/server/store.ts`,
`node:test` unit tests, and Playwright e2e.

**Spec:** This plan carries its own spec in the section below. It is derived from the concept video in the X post by
@justalexoki on 2026-12-02 (11.7K views; replies ask for "a confidential DM with our twin" and worry about danger and
grooming) and from the current code.

## Spec (what the video shows, and where we go further)

| Video beat | Ours today | Planned |
|---|---|---|
| "Don't freak out, but you have a twin / Sonically speaking" over the heat-map earth | Story slide 1 (`y1a`) | Keep |
| Zoom through a portal to the twin's place, then "Your audio twin is close to …" with 4 facts | Slides 2–4 | Keep; add the twin badge (two cells in a ring) above the place |
| Sheet with "You · Waiting on you" and "Mia · ✓ Open to be contacted", "Your twin is up for a chat", "Yes, connect us" / "Not now" | Checkbox and button in `LinkCard` | **Connect slide** with live state of both sides |
| "It's mutual. Say hi.", both ticks, "Connected ✓" | `yYes` "Two times yes." text slide | **Mutual slide**: ticks pop in and the cells merge |
| "Your shared top albums" with covers and a ranked list | Nothing | **Shared slide**: the artist pair and song from the connection card, plus the artists both put on their own card. The tiles are drawn by the site, never fetched. |
| Chat drawer with "97% match" and "Go on, initiate the convo" | Contact detail shown as text | **Chat**: text only, with icebreakers built from the shared music. It shows "1 in N" chance-of-coincidence instead of an invented percentage. |

Where we exceed the video, answering the replies:

1. **Confidential**: nobody sees an email, a phone number or a handle unless they choose to add one. The chat is
   the default.
2. **Safe**: only 18+ cards exist (already enforced). Chat is text only with links blocked. There are rate limits,
   "Block" ends the chat for both sides and deletes it, and "Report" also keeps a copy for review.
3. **Honest**: the match strength is the real evidence from `match.ts`, shown as odds of coincidence.
4. **Nothing lingers**: messages go when either card goes, and after 180 days at the latest. Email notifications
   (opt-in, already confirmed) say "your twin wrote" and carry no content.

## Global Constraints

- Runtime dependencies stay `next`, `react`, `react-dom` and `pg`. No new packages.
- CSP stays own-origin only. No album art from Spotify or any other host.
- No sound. The owner removed it on 2026-12-02; the video's now-playing line is not built.
- All interface text goes in all five locales `en`, `de`, `es`, `pt` and `fr` (`src/i18n/*.ts`).
- Wrapped look: lime `#CDED74` text on stage `#1F1F1F`, the Anybody display font, and the existing field shader.
  The owner's own photos are never used; avatars are the initial of the alias in a gradient ring.
- Design first: every new screen is shown to the owner as a local screenshot (390×844 and 1440×900) before it is
  wired. Nothing is pushed, merged or deployed without the owner's explicit yes.
- `npm run check` and `npm run test:e2e` stay green after every task.

## Review Focus

1. **One side deletes the card mid-chat.** The other side sees "This connection has ended" and never sees a 500. The
   test goes in Task 3.
2. **Taking back "open to be contacted"** after chatting closes the chat for both sides at once, and the messages
   are deleted. Task 3.
3. **A message with a URL, `www.` or an `@handle`** is refused with `invalid` before it is stored. Task 3.
4. **Two tabs of the same key send at once.** The order is by server time, nothing is duplicated, and unread counts
   stay right. Task 3.
5. **A legacy verdict** with `share=1` and no contact detail used to be impossible and is now allowed. Old rows with
   `share=1` keep working and open the chat. Task 2.

---

### Task 1: Design preview of the four new screens (no wiring)

**Files:**
- Create: `scripts/preview-connect.html` (static and local, deleted before merge)

- [ ] **Step 1:** Build the connect sheet, mutual reveal, shared slide and chat drawer as static HTML. Use the site's
  CSS (`src/styles`) and real copy in English and German. Match the video's structure: two avatars with gradient
  rings, a state line under each, a lime headline, and a pill CTA plus an outline button.
- [ ] **Step 2:** Take screenshots at 390×844 and 1440×900 with Playwright and show them to the owner.
- [ ] **Step 3:** Stop until the owner approves or changes them. Record the decision in the project memory.

### Task 2: "Open to be contacted" without a contact detail

**Files:**
- Modify: `src/domain/types.ts` (`Link`), `src/domain/match.ts:440-442`, `src/server/api.ts:166-168`
- Test: `test/match.test.ts`, `test/api.test.ts`

**Interfaces:**
- Produces: `Link.them` becomes `{ confirm: 0 | 1 | null; open: boolean }`, and `Link.connected: boolean`, which is
  true when both confirm is 1 and both share is 1. `Link.contact` is unchanged: still only when both opted in **and**
  the other person gave a contact.

- [ ] **Step 1:** Write the failing tests.
  - `statusFor exposes them.open after the twin opted in`: B verdict `{confirm:1, share:1}`, expect
    `linkForA.them.open === true` and `linkForA.connected === false`.
  - `connected when both opted in, contact stays null without a detail`.
  - `POST /api/me/verdict confirm+share works without contact`: expect 200 and not `contact_missing`.
- [ ] **Step 2:** Run `node --test test/match.test.ts test/api.test.ts`. The tests must fail.
- [ ] **Step 3:** Implement the change. Remove the `contact_missing` guard in `POST /api/me/verdict`. Remove the
  block in `PUT /api/me` that resets `share` when the contact is emptied, because `share` no longer depends on the
  contact. `Link.contact` still stays null without a detail. Remove `'contact_missing'` from `ErrorCode`, `errorText`
  and the five locales.
- [ ] **Step 4:** Run `npm run check`. It must pass.
- [ ] **Step 5:** Commit `Let twins open contact without giving a contact detail`.

### Task 3: Messages API with safety rules

**Files:**
- Modify: `src/server/store.ts` (DDL and `Store`), `src/server/api.ts`, `src/domain/types.ts`, `src/client/api.ts`
- Create: `src/domain/chat.ts` (shared validation)
- Test: `test/api.test.ts`, `test/store.test.ts`, `test/chat.test.ts`

**Interfaces:**
- DDL: `CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, pair TEXT NOT NULL, sender TEXT NOT NULL, body TEXT NOT NULL, at BIGINT NOT NULL, seen BIGINT)` and `CREATE INDEX IF NOT EXISTS messages_pair ON messages (pair, at)`.
- DDL: `CREATE TABLE IF NOT EXISTS reports (pair TEXT NOT NULL, reporter TEXT NOT NULL, at BIGINT NOT NULL, copy TEXT NOT NULL)`.
- `Store.messages(pair: string, since: number): Promise<MessageRow[]>`
- `Store.addMessage(row: MessageRow): Promise<void>`
- `Store.markSeen(pair: string, reader: string, upTo: number): Promise<void>`
- `Store.dropMessages(pair: string): Promise<void>`
- `Store.report(pair: string, reporter: string, copy: string, now: number): Promise<void>`
- `remove(id)` and `purge` also delete `messages` and `reports` rows of the id's pairs.
- `domain/chat.ts`: `MAX_MESSAGE = 500`; `checkMessage(text: string): string | null` returns the trimmed text, or
  null when it is empty, too long, or contains a link (`/https?:|www\.|\.[a-z]{2,}\/|@\w{2,}/i`).
- Types: `ChatMessage { id: string; mine: boolean; body: string; at: number; seen: boolean }`,
  `MessagesResponse { messages: ChatMessage[]; open: boolean }`, and `MeResponse.unread: Record<string, number>`
  (pair to count). `GET /api/me` fills it from `Store.unread(person: string): Promise<Record<string, number>>`, a
  single `GROUP BY pair` query; `statusFor` stays pure and in memory.
- `decide()` in `api.ts`: when a verdict leaves the pair no longer `connected`, it calls
  `store.dropMessages(pair)`.
- Routes, all behind the bearer key and only for a `pair` in `status(u).links` with `connected === true`:
  - `GET /api/me/messages?pair=&since=` returns `MessagesResponse` and marks the other side's messages as seen.
  - `POST /api/me/messages {pair, body}` returns `MessagesResponse`. Limit: 30 per hour per person
    (`store.allow('m:'+u.id, 30, HOUR_MS, now)`).
  - `POST /api/me/block {pair, report: boolean}` sets the verdict to `confirm 0, share 0`. When `report` is true it
    first stores the last 50 messages in `reports`, then deletes the messages.
- Client: `api.messages(pair, since)`, `api.send(pair, body)`, `api.block(pair, report)`.

- [ ] **Step 1:** Write the failing tests.
  - `checkMessage`: refuses `''`, 501 characters, `see www.x.com`, `insta @mia_99`, and `https://a.b`. Accepts
    `ok be honest, which NOSTALGIA track gets you 😏`.
  - API: A cannot send before `connected` (404 `link_gone`). After both opt in, A sends and B reads `mine:false`,
    and A then sees `seen:true`. 31 sends give 429. When B sets `share:false`, the pair is no longer connected and the messages are gone. When B
    blocks, A gets `open:false` and an empty list. After the
    card is deleted, the other side gets 404 `link_gone`, not 500. Two parallel sends give two rows in server-time
    order.
  - Store: `remove(id)` leaves no `messages` rows for that id's pairs.
- [ ] **Step 2:** Run `npm test`. The new tests must fail.
- [ ] **Step 3:** Implement the store methods, routes and client calls listed above. Message ids come from
  `randomUUID()`; `at` is the server's `now`.
- [ ] **Step 4:** Add `MailKind 'message'` in `src/server/mail.ts` with texts in five languages and no content. Send
  it only to a confirmed address, and at most once per pair per 6 hours (record `message:<pair>:<6h-bucket>` in
  `told`).
- [ ] **Step 5:** Run `npm run check`. It must pass.
- [ ] **Step 6:** Commit `Add a private text chat between connected twins`.

### Task 4: Connect, mutual and shared slides in the match story

**Files:**
- Modify: `src/client/story.ts`, `src/components/Story.tsx`, `src/client/cards.ts`, `src/i18n/*.ts`, `src/styles/*`
- Create: `src/components/TwinPair.tsx` (two avatars with gradient rings, state lines and a tick pop)
- Test: `test/client.test.ts`, `e2e/site.spec.ts`

**Interfaces:**
- Consumes: `Link.them.open` and `Link.connected` from Task 2.
- Produces: `Slide.kind?: 'connect' | 'mutual' | 'shared'`, rendered by `Story.tsx` in place of the plain
  title/facts. `sharedMusic(entry: Entry, link: Link): { artists: string[]; song: Song | null }` in `cards.ts`. It
  uses the artist pair and song from the connection card, which both sides saw. Self-reported overlaps are added
  only when `link.connected`.
- `coincidence(bits: number, n: number): number = 2 ** bits / Math.max(n, 2)` in `cards.ts`, shown as "1 in 4.2
  million" with `Intl.NumberFormat(locale, { notation: 'compact' })`. Bits reach the client as `Link.bits`
  (rounded to 0.1), added in `statusFor`.

- [ ] **Step 1:** Write the failing tests.
  - `storySlides` for an undecided match ends with a `connect` slide.
  - Stage 3 (connected) gives `mutual`, then `shared`.
  - `coincidence(30, 1000)` equals `1073741.824`.
  - `sharedMusic` never returns the other person's self-reported artists while `connected` is false.
- [ ] **Step 2:** Run `node --test test/client.test.ts`. The tests must fail.
- [ ] **Step 3:** Implement the slides.
  - **Connect** has "Yes, connect us", which calls `api.verdict(pair, true, true)`, and "Not now", which calls
    `onDone`. While `connect` is shown, auto-advance is off.
  - **Mutual** pops the ticks in at 0.6 s. The scene is `cells(0.5, 1)`, so the two cells merge as in `yYes` today.
  - **Shared** shows typographic tiles (artist name on a colour field from the shader palette), a ranked list, and
    "Say hi", which opens the chat from Task 5.
  - Copy in five locales: `cTitle` "Your twin is up for a chat", `cWaiting` "Waiting on you", `cOpen` "Open to be
    contacted", `cYes` "Yes, connect us", `cNot` "Not now", `mTitle` "It's mutual. Say hi.", `sTitle` "What you
    both play", `cFoot` "Only your name and shared music are visible. You can disconnect at any time."
- [ ] **Step 4:** e2e: seed two matching cards, open A's link, step through to the connect slide, click "Yes,
  connect us", then open B's link and confirm; A then sees "It's mutual. Say hi.". Run `npm run test:e2e`. It must
  pass.
- [ ] **Step 5:** Commit `Tell the connection as part of the match story`.

### Task 5: Chat drawer

**Files:**
- Create: `src/components/Chat.tsx`, `src/client/icebreakers.ts`
- Modify: `src/components/Me.tsx` (`LinkCard`: "Open chat" with an unread dot from `MeResponse.unread` instead of
  the contact form when `connected`), `src/i18n/*.ts`
- Test: `test/client.test.ts`, `e2e/site.spec.ts`

**Interfaces:**
- Consumes: `api.messages`, `api.send` and `api.block` from Task 3, and `sharedMusic` and `coincidence` from Task 4.
- `icebreakers(music: { artists: string[]; song: Song | null }, t: Messages): string[]` returns at most 3 lines,
  e.g. `t.ice.song(title)` "ok be honest: which part of {title} gets you?" and `t.ice.artist(name)` "First {name}
  song you ever played?".
- Polling: every 4 s while the drawer is open and the tab is visible; 30 s otherwise. Stop on `open:false`.

- [ ] **Step 1:** Write the failing tests.
  - `icebreakers` returns `[]` for empty music and at most 3 lines.
  - e2e: A and B are connected. A taps an icebreaker chip, it lands in the input, A sends; B opens the chat and sees
    it. A sees "Delivered", then "Seen". When B uses "Block & report", A sees "This connection has ended".
- [ ] **Step 2:** Run the tests. They must fail.
- [ ] **Step 3:** Implement the drawer. The header has the avatar, the alias or "Your twin", "Your audio twin ·
  {place}", and a pill "1 in {odds}". The subline is `t.chatNudge` "Go on, start the conversation". The menu holds
  "Block" and "Block & report", and a contact detail is shown here only if both gave one.
- [ ] **Step 4:** Run `npm run check && npm run test:e2e`. Both must pass. Take screenshots at 390 and 1440 px.
- [ ] **Step 5:** Commit `Add the chat drawer with icebreakers from shared music`.

### Task 6: Privacy texts and documentation

**Files:**
- Modify: `src/content/legal.ts` (five languages), `README.md` ("How it works" step 4), `docs/architecture.md`
  (promises table: "Chat stays between two yeses")

- [ ] **Step 1:** Update the texts. The privacy notice states: chat messages are stored on the server, visible only
  to the two people, deleted on block, on deletion of either card, or after 180 days, and a copy is kept for review
  only when someone reports.
- [ ] **Step 2:** Run `npm run check` (`content.test.ts` checks all locales). It must pass.
- [ ] **Step 3:** Commit `Describe the chat in the privacy notice and docs`.
