# Architecture

How Wrapped Audio Twin is built and why. The [README](../README.md) has the short version.

## What the site promises, and where the code keeps it

| Promise | How | Code |
|---|---|---|
| Screenshots never leave the device | Tesseract.js reads them in the browser. The Content Security Policy allows connections to the site's own origin only. | [`src/client/scan.ts`](../src/client/scan.ts), [`src/server/headers.ts`](../src/server/headers.ts) |
| No accounts | Saving returns a random 32-byte key that the server stores only as a SHA-256 hash; for one day after the save it also keeps the key encrypted with a code only the saving browser holds, so that the same save sent again answers with the same card (see `POST /api/entries`). In the link the key sits after the `#`, so the address itself never reaches a server. The browser does send the key to the site to open the card: in an `Authorization` header, and in a first-party `wat_key` cookie that the server sets (400 days, not `HttpOnly`) so that the card survives a browser that clears its storage. | [`src/server/api.ts`](../src/server/api.ts), [`src/client/session.ts`](../src/client/session.ts) |
| Cards cannot be browsed unless their owner opts in | Only people who switched on “Show me to people like me” appear in the people list, and only people who switched it on see it. Someone who is not listed still gets a first look: up to three listed people who share artists, with name, photo and those artists, nothing else. It never shows a contact before both said hi, never an email, never coordinates (a profile shows a distance rounded to 10, 50 or 100 km, and only for a card that names a place). Of the twin card a profile shows only the first connection artist, never the twin's facts or the rest of the connection card: beside the person's own facts they would be both halves of a card that mirrors theirs. The person's own artists and songs, in the list, the profile and the first look alike, leave out every name that would give away the second connection artist, the connection card's song or the gifted song (compared as the two connection cards are, as the whole name and as any run of its words, with credits such as “feat.”, “with” or a remix in brackets read too, a space too many or too few counted as a slip, letters that print nothing left out and the words of a run taken in any order; not caught: initials such as “K. Musgraves”, another script, and letters spaced out one by one; a short hidden name such as “Air” also hides “Air Supply”, more than needed and accepted), because twins share their taste and those are the check questions and half of a pair beyond doubt ([`givesAway`](../src/domain/people.ts)). The name and the short profile text follow the chat's rule: no links, handles or phone numbers. Photos are re-encoded in the browser; the server checks that a file is a whole JPEG or WebP and keeps only the picture's own segments (a JPEG's EXIF, XMP, ICC profile, vendor and comment segments go), without decoding the picture. The public `/api/pulse` returns totals only: counts, at most 40 centres of a 5° grid, and what the cards name most often (a country from 3 cards, an artist or genre from 5; see [`src/domain/stand.ts`](../src/domain/stand.ts)). The public `/api/artists` lists the 100 artists that at least five cards name most, in the spelling the totals use and with no count, so that the form can suggest them. A name that points elsewhere (a link, a handle, an address, a number to call) gets no votes, in the list and in the totals. What stays: a plain-text name that five cards agree on reaches the list, and the list tells that at least four other cards name each of its artists; that is as much as the totals say. | [`src/domain/people.ts`](../src/domain/people.ts), [`src/server/api.ts`](../src/server/api.ts) |
| A question about yourself shows no card | “Is a card already describing you?” (`POST /api/peek`) takes a country, an age and a star sign and answers with one number: how many stored cards describe a twin with that country, that sign and an age within a year of it, **told only from ten cards on** (`MIN_CROWD` in [`src/domain/stand.ts`](../src/domain/stand.ts), the floor at which the public totals name a star sign, a listening time or an age; the floor of three that a country has would let a person who chooses the country, age and sign ask for a smaller crowd than any total names). Below ten the answer is `null`, the same for none and for nine, so asking around a card (the next ages, the neighbouring years) cannot show that one exists. No card, place, name or list comes back, and the three facts are only compared and never stored. An address gets 30 questions an hour (an IPv6 network of 64 bits counts as one address). What this does not do: the limit is per network, not per person, so a crowd of addresses can still ask more, and anyone who writes cards into a bucket can lift it over the floor, as with every threshold (`/api/pulse` has the same limit); what that reads is a table of country, sign and age of the cards, without a link to any card or person. The count includes cards whose owner is not listed in the people list, like the totals of `/api/pulse`. | [`src/server/api.ts`](../src/server/api.ts), [`src/components/Peek.tsx`](../src/components/Peek.tsx) |
| Your own location stays coarse | It is rounded to 0.1° (about 10 km) before it is stored. | [`src/server/entry.ts`](../src/server/entry.ts) |
| Contact needs two yeses | Both sides confirm the match and both say they are open to be contacted before the chat opens or either sees a name or contact detail. A yes can be given in advance: a person who switched on “If a card mirrors mine without doubt, say yes for me and open the chat” (off by default, in the form when saving and in the card's settings) says yes, open to be contacted, at the moment a pair appears that is found in both directions with the two connection cards naming the same two artists and nothing contradicting (`Link.sure`). Never a possible twin, never a one-way pair, never a pair the matcher merely forgives, and never for a card that is or was listed for people like its owner (`Entry.listedOnce`): its owner's facts and taste were readable, so the other card could be a copy, and a copy saved while the card was listed stays when it is not any more. The chat still opens only when the other person has said yes too, in advance or by hand. An answer already given stands, taking the yes back is a no as ever (the chat and what was written go), and switching the choice off applies to pairs that appear later (switching it on also covers pairs that wait now). An advance yes counts only while the pair still is beyond doubt: it is judged again whenever a pair is read, so a card changed afterwards to something that no longer mirrors keeps nobody's yes and the chat closes until the person says yes by hand. | [`src/domain/match.ts`](../src/domain/match.ts) |
| The chat stays between the two | Text only: links, handles, mail addresses and phone numbers are refused in the browser and on the server (after Unicode normalisation, so full-width and Arabic-Indic digits count, and the division and fraction slashes, the middle dot and the Arabic and ideographic commas count as their plain marks). Digit groups split by spaces, brackets, dashes or dots count as a number from 7 digits, as before; once `/ * _ , :` split them too, from 9 digits in all, which nearly every number with its area code in the nine languages' countries has (a short local number written without its area code has fewer and gets through when such marks split it). A date or time glued to more groups by a mark is part of the number ("0151/2345/67/89"). So prices, ratios, numbered copies and counts under nine digits stay plain text ("15000,00 zł", "1920*1080", "0042/1000", "1,000,000 streams"), and so do scores and ratings of short groups between spaces ("6:3 6:4", "10/10 9/10"), lists and headings with a space after the comma or colon ("2019, 2022", "2024: 52,340 minutes") and runs of years; `test/chat.test.ts` keeps 93 such messages in the nine languages. It is a best-effort filter in both directions. Gets through: a contact spelled out in words nobody foresaw ("insta bealistens", "bea at gmail", "spotify:user:…"), a number written like a count with thousands commas ("612,345,678"), one split by a comma and a space ("0151, 2345, 6789") or by marks that are not counted (`; | # ~ +`). Refused although plain: nine digits or more split by those marks ("128/140/170 bpm", "Rang 1.000/10.000"). 30 messages an hour. Taking back the yes, blocking or deleting a card deletes the chat; "Block & report" keeps one copy for review. Mails say only that the twin wrote. | [`src/domain/chat.ts`](../src/domain/chat.ts), [`src/server/api.ts`](../src/server/api.ts) |
| Nothing is kept forever | A card is deleted after 180 days without a visit, or at once by its owner. Opening it (`GET /api/me`) is a visit and so is a change; a visit is written at most once a day (`entries.updated`, not part of the snapshot), so polling writes nothing. Deleting a card takes its address, photo, verdicts, hellos, flags and chats with it (a copy of a reported chat stays for review until the retention period ends); the daily purge also removes any such row whose card is gone (one written by a request that was still running). The purge runs once a day from the Vercel cron (`GET /api/purge`), never inside a person's request: at most once in 20 hours over all instances, decided by one statement on a row in `meta`. Expired cards go in slices of 2,000 per statement until none is due (a run takes no new slice after 5 s; the rest goes the next day), then one pass per table removes what belonged to them, and the revision moves once if anything was deleted (also when the run broke after deleting cards, so that no instance keeps offering one). At 10,000 cards with 5,500 expired that is one run of 1.6 s on Postgres and 2.6 s on SQLite. `/api/health` tells when the last run finished, and the uptime workflow fails when that is two days ago. `test/api.test.ts` holds the 180 days: 181 days unchanged goes, 179 stays, saved 400 days ago and changed today stays. | [`src/server/api.ts`](../src/server/api.ts), [`src/server/store.ts`](../src/server/store.ts) |
| Email is opt-in | The address is confirmed first, and no card detail appears in a mail. Each event is mailed once per pair (the mark is set before the mail goes out, by one statement that only changes the row as it was read, so two requests at once send one mail, and an address unsubscribed or deleted meanwhile is never written back); a possible twin (a card naming the same two artists, no more than five people per new card, one such mail per person and day) gets the same "someone fits your card" mail as a match. | [`src/server/mail.ts`](../src/server/mail.ts) |
| No tracking | No analytics and no third-party requests. Two first-party cookies: the language picked in the footer, and the card's key (`wat_key`, set by the server so the card survives a browser wiping script storage). Neither is read for anything else. | [`src/server/headers.ts`](../src/server/headers.ts), [`src/proxy.ts`](../src/proxy.ts) |

## Matching

Matching follows the Fellegi-Sunter model of record linkage. A card has two halves: what Wrapped said about your
twin (the *claim*) and what you say about yourself (*self*). Each field of one person's claim is compared with the
other person's self, and adds or removes evidence:

```
bits = log2( P(outcome | same pair) / P(outcome | two random people) )
```

How common a value is among random people is estimated from the stored cards, so “lives in Berlin” counts for less
than “lives in Tromsø”. A missing field adds nothing; it is never a contradiction.

- A pair is shown when its evidence exceeds `max(20, log2(n) + 10)` bits for `n` stored cards **and** leads the
  runner-up by at least 8 bits. A lookalike that is merely the best available is not a match.
- Evidence in one direction only needs 10 bits more. When both cards describe each other, chance is practically
  ruled out.
- Both twins see the same artist pair on their connection card, so the two connection cards are compared with
  each other as well. Two cards that agree on the artist pair are one card: a genre named in another language, a
  count read one off, or an artist name read with one wrong letter (one edit from 4 characters, two from 9, looser
  than the usual rule only for this comparison) weigh nothing against the pair, and with such a card two wrong own
  details (typed from memory) do not hide it when the evidence is 10 bits above the bar and the twins do not live in
  one country.
- Spotify says twins are not necessarily mutual: A's card can describe B while B's card describes somebody else.
  Cards whose artist pairs differ still count against the pair, so B sees A's card as a connection only if B told the
  site enough about themselves (full details: 88 % in the stress test; country and age only: not shown). Letting a
  differing card weigh nothing was measured and refused: it raised false connections (one stranger pair at 5,000
  cards that shares every basic and the genre) and false offers from 0.03 to 0.35 per person. Such a card is offered
  behind a check instead, see the one-way offer below.
- A yes can be given in advance (see the promise “Contact needs two yeses”) only for the strongest class of pair: found
  in both directions (`mutual`), both connection cards naming the same two artists, and no contradicting field in
  either direction. And only by a person whose card has never been listed for people like them: everything a listed
  person's profile shows about themselves is half of such a pair, so the rule does not rest on the other half staying
  secret. Choosing between this and turning the choice off when the card is listed: turning it off would let a copy
  saved while the card was listed get the yes once the owner switches it on again after leaving the list. The matcher also shows pairs where two own details were typed wrongly and the cards agree
  anyway; they stay with the people. The mark that a yes came from the choice
  lives in the `advances` table beside the verdict.
- A yes in advance is a yes only as long as the pair is still the strongest class. The server judges that again each time a
  person's verdicts are read (`verdictsFor` in `src/server/api.ts`: both people's own search, with only the blocks as
  verdicts, so that a pinned link is no evidence) and drops an advance yes that does not stand from the page, the
  connection and the chat alike. Nothing is deleted: if the cards fit again the yes holds again. The one person who
  never looked at a changed card is asked as for any pair, and a yes in advance is written only if the person has no answer
  yet (`setVerdict` with `early` does nothing on a conflict). One more mail, "Your yes is waiting", goes to a person
  whose yes was given in advance when the other card arrives; the usual "you found each other" goes when it opens at once.
- Twins almost never live in the same country, so two people from one country count against a match unless their
  connection cards agree completely.
- A plausible card below the bar is offered behind a check question. The question is the second artist on the
  connection card, which the person's own card shows, whenever that card is the same one: also when they typed only one
  of its two artists, and when they typed none (they may have it in Wrapped). Only when the person's own connection
  card is typed and is another one (twins are not necessarily mutual) is that artist on no card of theirs, and the
  question is the song Wrapped gifted: the card in the app says it is "selected from your Twin's top tracks" (as in the
  card guide, `src/content/guides/search-en.ts`, read from the app's card in December 2026, not from a Spotify
  statement), so only the person described can name it, from their own listening. Should Spotify gift differently,
  real one-way twins fail the check more often; a stranger is not helped by it. The offer shows the person's own basics
  where the card says the same about them (the matcher's "agrees": the same country, sign, listening time, join month or
  year, the exact age, a place within 40 km), in the person's own words, and nothing where it says something else or
  nothing; for the artist question also an artist of the pair, see below; for the song question nothing of the card's music at all. A
  real twin sees their own facts confirmed, anyone else learns nothing they did not type: showing the card's own values
  gave a stranger whose card merely shared a listed person's music the twin's facts, and with them a card that mirrored
  the person's. An offer that agrees on nothing shows only its question. A
  page that carries a song offer reads "a card describes someone like you" and keeps those offers in a panel of their
  own, never under "could this be your twin?". A wrong answer reveals nothing about the other person. Tries are limited to five an hour per person and ten a day per card, whoever asks: a new card costs nothing, so a limit per person alone would not stop a list of names. A real person with a long list of top songs can use up the five tries; the page does not say how long that list is.
- The public artist of a card stays the one it typed first: the profile, the list, the recognition link, the post and
  the poster show it, and `givesAway` hides the second. Two twins can type their pair in different orders, so an offer
  does not take its artist from the offered card. It shows an artist of the pair only where the viewer's own connection
  card names it too, in the viewer's spelling (the one typed first, if theirs names both), and asks for the other one
  (`offeredArtist`). Where the viewer's card names neither, it shows no artist and asks for both, in any order
  (`answersPair`): one of them would be answered from the listed person's profile. Taking the offered card's first artist
  named, to a card that copied a listed person's public artist, the very artist her profile hides whenever her real twin
  typed the pair the other way round.
- Whether the other side's twin search shows a pair is never told to the viewer: a profile opens and a hello is taken
  whatever that search shows, and the hello reaches the other person like any other, with its mail and in their list,
  where they can open the sender and say hi back.
- The one-way offer (`oneWayFits`, `ONE_WAY_OFFERS`): a card with a gifted song whose connection card is not the
  viewer's own is offered when the evidence *without* the comparison of the two connection cards reaches the bar of a
  connection (three matching basics, one rare detail, at most one deviating field), the card points at the viewer
  and at nobody else (the viewer leads every other person by 8 bits on that count), and the viewer has not said no.
  At most two such cards are offered to one person, best fit first, and never as a link: it stays an offer until
  the person has named the gifted song, then the pair continues like every other pair (the card's owner first hears
  of it then, and the chat opens only after both said yes). No mail goes out for an offer. Measured on invented
  populations (`test/stress.test.ts`, and the numbers in the pull request): a person who gave only country and age
  cannot be found this way, because those two facts are worth about 7 bits and no honest bar is below that; the
  answer for them is to add more of their own details. The chance to name the gifted song by luck, with the best
  guesses first, is about 0.8 % a try and 3.4 % over the ten tries one card allows a day (the second artist: 2.1 % and
  8.5 %), measured on a Zipf-shaped list of songs, an assumption, not a fact about real listening. How often a real
  one-way twin names the song is not measured. Only the best eight cards by fit are looked at for the "points at nobody
  else" test (it is the expensive part), so a genuine ninth card is not found; and a person who saved their card
  twice has a rival with the same details, whom no card leads by 8 bits, so neither copy is offered a one-way card.

The rules live in [`src/domain/match.ts`](../src/domain/match.ts) and run unchanged on the server and in the browser.
[`test/stress.test.ts`](../test/stress.test.ts) measures false and missed matches on thousands of invented cards, and
the [interactive demo](https://wrappedaudiotwin.com/audio-twin-match/) lets you change a card and watch the score.
The probabilities for true pairs are assumptions, not values fitted to real pairs; the file says so where it
matters.

## Architecture

Next.js (Pages Router) and React with strict TypeScript. Pages are generated statically; one API route holds all
server logic. PostgreSQL in production and SQLite locally run the same SQL. Runtime dependencies are `next`,
`react`, `react-dom` and `pg`.

```mermaid
flowchart LR
  subgraph Browser
    shots["Wrapped screenshots"] -->|read on the device| form["Card form"]
    form --> key["Private key, kept after the #"]
  end
  form -->|form values only| api["/api (one route)"]
  key -->|Authorization header| api
  api --> match["Matching rules"]
  api --> db[("PostgreSQL / SQLite")]
  api -.->|"opt-in, no card details"| mail["Email"]
```

| Path | Purpose |
|---|---|
| `src/pages/` | Routes: home, guides, licences, 404, and `api/[...route].ts` as the single API entry |
| `src/components/` | Interface: page shell, home story, the card form, “my search”, the match story |
| `src/client/` | Browser logic without React: WebGL scene, places, screenshot import, form draft, private comparison, share poster |
| `src/server/` | API, validation of untrusted input, storage (`pg` / `node:sqlite`), email, security headers |
| `src/domain/` | Shared by browser and server: languages, addresses, card types, matching rules |
| `src/i18n/` | Interface texts in English, German, Spanish, Portuguese, French, Italian, Dutch, Polish and Turkish |
| `src/content/` | Guides and legal texts. The FAQ (`faq.ts`), the safety guide (`safe.ts`) and the dated comparison of finder sites (`finders.ts`) name files of this repository and numbers that live in code; `test/finders.test.ts` opens every file they link and checks those numbers, so a change to a promise fails there until the guide is changed too. Every row of the comparison says on which day its pages were read. |
| `src/proxy.ts` | Picks the language of the bare address `/` |
| `scripts/` | `prebuild.ts` (city files, `robots.txt`, `llms.txt`, sitemap), `seed.ts`, `indexnow.ts`, `build-cities.py` |
| `test/`, `e2e/` | Unit and API tests, end-to-end tests |

### Decisions worth knowing

- **Pages Router and webpack.** The site ships a strict Content Security Policy (`default-src 'self'`, no inline
  scripts or styles). The Pages Router renders static HTML that needs no inline script, so the policy works without
  nonces and every page can be served from the CDN. Each language is its own
  dynamic chunk (`_app` picks one), so a visit downloads only the dictionary it reads.
- **App views live behind the `#`.** The form, “my search” and the legal texts are views of the page you are on
  (`#/add`, `#/me`, `#/compare`, `#/privacy`, …), so the server never learns which one is open. The German names
  the site started with (`#/eintragen`, `#/ich`, …) keep working, because emails with those links are out there.
- **Typing is one screen.** The typed way asks for the twin's place and the two artists of the connection card, which is
  all a card needs to be found; the six-step form stays for changing a card. What else makes a match surer (own country
  and age, the twin's age and join date, ...) is asked after saving, one piece at a time, and each answer is one
  `PUT /api/me` that puts the piece on the card as the server holds it at that moment (the notification address, the
  listing switch and the card's language are kept by routes of their own and must survive an answer). A guess of the person's own country that nobody was shown is not stored. The form checks the server's
  limits itself (`src/client/limits.ts`) and names the field that is wrong.
- **Private comparison.** Two people who already found each other can compare cards at `#/compare`. The card
  travels in the link fragment and is scored in the browser; nothing is sent or stored.
- **Recognition link.** A twin card's clues (place, age, star sign, listening time, join date and the first connection
  artist, never the second one, never anything about the sender) can travel in the fragment of `/#/you?…`. The page
  that opens shows them in the reader's language and asks "Is this you?"; nothing is sent, looked up or stored, so
  there is no row to delete. "That's me" copies the clues into the reader's own draft (`src/client/recognition.ts`);
  they are saved only if the reader saves a card. The join month and the artist are not copied: the link is the
  sender's claim word for word, so what it carries cannot also be what proves the reader is the twin, and a month both
  cards share is what matching counts as a rare detail. Everything read from the fragment is untrusted and checked
  field by field, a place only when it is a city in the place index. The share kit (`src/client/share-kit.ts`) hands
  the post to WhatsApp, Telegram, Reddit and X as plain links, written in the language of the twin's country
  (`twinLocale`), English where it is none of ours. It follows the poster's clue switch (`src/client/poster-pref.ts`):
  with the clues off, text, links, copy and picture carry nothing about the twin, not even its language.
  On "my search", while no twin is connected, "Copy for other finders" (`findersText`) puts the same clues on the
  clipboard as plain text in the person's own language, ending in the recognition link, to paste into another finder
  or a post. It is built from `cluesOfClaim` like the link, so it never carries more (never the second artist, which is
  the check question's answer, nor the song or anything about the owner). It is made in the browser; nothing is sent.
- **Links in emails come from configuration** (`PUBLIC_URL`), never from a request header.
- **Storage under concurrency.** Each instance keeps a snapshot of all cards in memory. It is read once at a time
  (requests that arrive meanwhile wait for that read), built aside and swapped in whole, so no request ever sees a
  half-filled set. Rate limits are one counter row per key, updated by a single statement, which holds across instances
  and behind a transaction-mode pooler. Schema changes are additive (`CREATE ... IF NOT EXISTS`), because old and new
  instances run side by side during a deploy. CI runs the store and API tests on SQLite and on a real Postgres: every test file that opens a store or starts the API, the abuse limits included.
- **Search at scale.** `statusFor` compares a card with every other card, in both directions: that plain version stays the
  reference (`plainScan`). The server runs it through an index (`src/domain/crowd.ts`) that is kept up to date as the
  cards change and skips a card only when the most its fields could add stays below the bars (shown, offered, mailed) and
  it cannot agree with the whole connection card, so the answer is the same card for card. `test/crowd.test.ts` holds the
  two to that on thousands of random populations and the scenarios of the stress test, using only the public functions
  of the matcher, so a new rule that lets in cards with fewer bits (`candidateBar`) fails there until the index knows it.
  What does not depend on who asks (the list of cards, the statistics, the index, the twin search of each person, the people
  list's pool) is built once per change of the data, and a look at one's card runs the twin search once. The page names
  the revision it has (`GET /api/me?rev=`); with the same revision the answer leaves out `entry` and `status`, and the
  client keeps its last full answer per key and fills them in (never replacing a newer one with an older one). That
  saves building and sending them, not every search: the counts and the chats of the answer need the person's twin
  search, which is kept per generation of the data on one server instance, so the first look of a person at a generation
  on an instance (a cold or another serverless instance, or the first look after any card was saved) runs it even when
  the answer is "unchanged" (4 ms median, 13 ms at most at 10,000 cards, against 1 s before). `rev` is only as good as
  the rule that every change of cards or verdicts goes through `bump()` in `store.ts`; a test reads the source for it.
- **One matcher.** Server and browser import the same module, so the demo and the comparison cannot drift from
  what the search does.

### Limits against misuse

New cards are free, so limits sit on what a card can reach as well as on who is asking. Counted in the `hits` table
across instances; connections count by IPv4 address or IPv6 /64.

| What | Limit |
|---|---|
| New cards | 30 an hour per connection. A save sent again with its request id (see `POST /api/entries`) is not a new card and does not count here |
| Saves sent again (`POST /api/entries` with the request id of a stored card) | 120 an hour per connection (`SAVE_REPEATS_PER_HOUR`). A repeat writes nothing, mails nobody and runs no twin search |
| Confirmation mails | 5 an hour per connection, 3 a day per mailbox, one per address and hour while it waits for the click, unless the person presses "Send the mail again" (`again: true` on `PUT /api/me/email`; the other caps still count it). Counted apart from the row below |
| Mails to one mailbox | 10 a day in all (not counting confirmations), 3 a day of them "someone said hi". A hello that the narrow cap refuses uses no slot of the wide one, so a flood of hellos cannot silence "yes", "mutual" or "message"; a mail that fails to send does use its slot, and its mark: that event is not mailed again |
| What a mailbox is | The address in lower case without a `+tag`; at Gmail and Googlemail also without dots. Other providers keep their dots |
| Saving a whole card (`PUT /api/me`) | 10 an hour per card |
| Check-question answers (the second artist or the gifted song) | 5 an hour per person, 10 a day per target card, counted together for every card that asks |
| Artist list (`GET /api/artists`) | 120 an hour per connection; the page asks once per visit |
| Hellos, reports | 30 an hour, 10 a day per person |
| A photo hides after | 3 reports from cards that were a day old when they reported |

Not stopped: someone with free cards can still read the people list and the first look of a card that is not listed
(a card is one request, and listing is one click), and can lock the check question of a card for a day. The limits make
both slow; they do not make them impossible. A listed person's own facts and taste are on their profile, so a card can be
written that describes them as well as any real one-way twin's card does: they see it as a card about them (`inbound`)
and get the mail for it. A list, a profile, a first look or an offer never names the second connection artist or the
twin's facts, and being found from the person's own card too needs those. A yes in advance it never gets (see above).
They decide about it as about any card.

Open, as classes:

- **The echo is an oracle for the twin card's basics.** A card that carries a listed person's public artist and genre is
  offered her card without any guessed fact, and the offer confirms each basic the guessing card states that her card
  states too. One guessed value per card, so her twin card's basics cost on the order of a hundred cards, about an hour
  from one connection under the limits above. (Before, one offer showed all of them at once.)
- **The second artist, one card per guess.** A card that names the public artist with a guess, and says nothing about
  itself that her card contradicts, is treated as her card treats a real twin who typed as little: with the right guess
  it is offered her card or connected, with a wrong one not. With her real twin's card on the site, an offer of that card
  answers a guess too, without a try of the check question: what it shows and asks for changes with whether the artist
  the guessing card names is in the pair. With the right artist and her real twin away, such a copy
  becomes a mutual, sure connection and then sees her full twin card, as before this change. A rule that held such cards
  back from listed people cost real pairs their link or offer on the realistic crowd of `test/stress.test.ts`, so there
  is none; that test fails on a bar of two basics (a bar of one basic happens to stay green on its seeds).
- **Response time.** It still tells a right guess from a wrong one, as long as mails go out before the answer.

### API

All routes are JSON. A card is addressed by its key: `Authorization: Bearer <key>`.

| Route | Purpose |
|---|---|
| `POST /api/entries` | Save a card. Answers 201 with the key and `mail` (`'asked'` when the confirmation went out, `'failed'` when it did not, `'limit'`, `'ok'`, or `null` without an address). Once the card is stored the answer is 201 whatever fails afterwards in the mail or in telling others. The browser sends `request`, 32 random bytes in base64url that name the save of one draft (`draftRequest` in `src/client/draft.ts`, kept with the draft in the tab, gone once the card is saved): the same save sent again within a day (a double tap, a retry after an error or an answer that never came) stores no second card and answers with the same key, without counting against the limit for new cards. Only the request that stored the card sends the confirmation and tells others; a repeat writes nothing and answers `mail` from what that request did. A repeat of a card that was deleted meanwhile is refused with 410 `unauthorized` and never brings the card back. The server keeps per request id only its SHA-256, a hash of the card and the key encrypted (AES-256-GCM) with a key derived from the request id, so whoever reads the database can open nothing. Deleting the card empties the row at once (key and card hash), leaving the mark that refuses a repeat; any row older than a day is deleted by the next save on any instance and by the daily purge (`SAVE_RETRY_MS`). The same request id with another card is refused with 409 `conflict` (the browser then names the draft anew); a `request` that is not 43 base64url characters with 400 `invalid`. Without `request` every save is a new card. |
| `GET` / `PUT` / `DELETE /api/me` | Read, change or delete your card and see its matches. `GET` answers `rev` (the revision of the cards that `entry` and `status` are from); asked with `?rev=` of the current one it answers `unchanged: true` and leaves those two out. Mail, counts, unread and chats are always sent: they come from tables that do not move the revision |
| `PUT /api/me/email` | Set or remove the address for notifications |
| `POST /api/me/verdict` | Confirm or reject a match, and say whether you are open to be contacted |
| `POST /api/me/chat` | Read the chat with a connected twin (marks it read), and send a message if `body` is given |
| `POST /api/me/block` | End a connection for good; `report: true` keeps a copy of the chat for review |
| `POST /api/me/candidate` | Answer the check question of a possible match (its `ask` says which: the second `artist` or the gifted `song`), or dismiss it |
| `POST /api/me/news` | What is new since a time this device remembers (`since`, in milliseconds): how many cards were added since then (exactly: the count of all cards is public), and `inCountry`, a yes or no for whether five or more of the recent ones name the country of the person's twin. The country part counts whole UTC days before today only, so its answer changes at most once a day, at midnight, and is the same for everybody who asks: no card can be told from asking again, from another `since` or from another twin country (which anyone can set on their own card). 60 an hour per card |
| `POST /api/me/people` | People like you: filtered (`by`), searched (`q`, `country`), 20 at a time (`offset`) |
| `PUT /api/me/visible` | Switch “Show me to people like me” on or off |
| `PUT /api/me/advance` | Switch “say yes for me when a card mirrors mine without doubt” on or off. On also covers pairs that wait now; off takes back nothing. It gives no yes for a card that is or was listed |
| `POST /api/me/hello` | Say hi to someone in the list, hide them for good (`hide: true`), or report them (`report: 'photo' \| 'profile'`: hides like `hide` and stores a row in `flags` for review; ten reports a day per card, then 429 `rate_limited_day`, so the page can say “tomorrow”). A hello reaches the other person also where their own twin search holds the pair: they see the sender in their list then |
| `POST /api/me/profile` | One person's profile (`pair`), or one's own as others see it (no `pair`): the list entry plus bio, genres, top songs, join date, a rounded distance and of the twin card only the first connection artist; artists and songs that would give away the rest of the connection card or the gifted song are left out |
| `PUT /api/me/photo` / `DELETE /api/me/photo` | Profile photo: a WebP or JPEG data URL, cropped and re-encoded in the browser (no EXIF), checked to be a whole JPEG or WebP of limited length, every segment but the picture itself and two small colour headers (JFIF, Adobe) cut out of a JPEG, EXIF and XMP out of a WebP; kept in `photos`, outside the card and the snapshot |
| `POST /api/mail` | Confirm an email address or unsubscribe |
| `GET /api/pulse` | Public: number of cards, the centres of 5° grid cells with at least 3 cards (same strength each) and the totals behind the `#/pulse` view |
| `GET /api/artists` | Public: the artists that at least five cards name (the floor of the public totals), one spelling each, the most named first, at most 100; a name that points elsewhere never counts. The form filters the list in the browser, so what a person types is never sent; the CDN may cache it |
| `POST /api/peek` | Public: `{ country, age, sign }` in, `{ count }` out: the cards that describe a twin with that country, that sign and an age within a year of `age` (18 to 110); `count` is `null` below ten cards (`MIN_CROWD`, as for the public totals of an age or a star sign), so none and up to nine read the same. Needs no key, stores nothing, 30 an hour per address (an IPv6 /64 is one address; 429 `rate_limited`), 400 `invalid` for anything else. Behind the `#/peek` view and the home page's “Is a card already describing you?” |
| `GET /api/health` | Public uptime check: `{ok, entries, rev, events, purge, mail}`; reads the database and answers only while it does. `purge.at`: when the last purge run finished (before the first one, when this version first started); `purge.due`: cards past their 180 days that wait for the next run; `mail.failedInARow`: mails that failed to send since the last one that went out (one number in `meta`, no address, code or card) |
| `GET /api/purge` | The daily deletion, called by the Vercel cron. Public and harmless: over all instances it works at most once in 20 hours (`{ran: true, removed}`), every other call answers `{ran: false}` at once; 500 if the run broke |
| `POST /api/count` | Public funnel counter for `start`, `saved`, `match` or `chat`: only the event name is stored, never the caller; the totals appear in `/api/health` |

## Installable app

The site is a Progressive Web App: Chrome, Edge and Android install it from the footer's “Install app” button
([`src/client/install.ts`](../src/client/install.ts)); Safari on iPhone and iPad has no prompt, so the button names
Share, then Add to Home Screen. `public/manifest.webmanifest` and the icons (the chrome mark rendered from the stage shader, `src/client/field-shader.ts`) describe it.
`public/sw.js` runs in production builds only: pages come from the network first with `public/offline.html` as the
fallback, and it never handles `/api/*` or requests with an `Authorization` header. The bare `/` bypasses it while
online, so the server still picks the language (the worker would make the request look like a click inside the site).
Store apps would need a Trusted Web Activity (Play Store) or a native wrapper (App Store), and developer accounts.

## Languages

English, German, Spanish, Portuguese, French, Italian, Dutch, Polish and Turkish. English lives at `/`, the others
under `/de/`, `/es/`, `/pt/`, `/fr/`, `/it/`, `/nl/`, `/pl/` and `/tr/`. Every page exists in all nine and names the
other eight to search engines.

An address with a prefix always shows that language. Only the bare `/` follows the visitor, in this order:

1. a language they picked in the footer (remembered in a cookie),
2. the country the request comes from, where one of the nine languages is clearly the everyday one,
3. the language of their device (`Accept-Language`),
4. English.

Countries with several of the nine languages, such as Switzerland, Belgium or Canada, skip step 2. A request
without a known country and without a language gets English. Invitation, recognition and comparison links name no language:
they open in the language of whoever receives them. The rules are in
[`src/domain/preferred-locale.ts`](../src/domain/preferred-locale.ts).

To add a language:

1. Add the code to `LOCALES` in `src/domain/locales.ts` (and to `OG_LOCALES` and `LOCALE_NAMES`), and its countries
   to `src/domain/preferred-locale.ts`.
2. Add `src/i18n/<code>.ts`, the legal texts in `src/content/legal.ts`, the guides in `src/content/guides/` and the
   mail texts in `src/server/mail.ts`.

TypeScript and the test “every language is complete” report whatever is still missing.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 4173 |
| `npm run build` / `npm start` | Production build and server (needs `DATABASE_URL` or `SQLITE_FILE`) |
| `npm run check` | Typecheck, lint and unit tests in one go |
| `npm run typecheck` | TypeScript, strict |
| `npm run lint` | ESLint with the Next.js rules |
| `npm test` | Unit and API tests on Node's built-in test runner (1.5 minutes in CI, 4 to 9 minutes on a laptop) |
| `npm run test:e2e` | Playwright: builds the site and drives it in a browser, one test at a time (15 to 40 minutes on a laptop; CI runs it as four shards of 2 to 8 minutes each, `-- --shard=1/4`) |

## Configuration

Everything is optional locally. [`.env.example`](../.env.example) has the full list.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. Required in production. |
| `DB_SSL_CA_B64` | Base64 of a CA certificate to pin for the database connection |
| `PUBLIC_URL` | Public origin, used for canonical URLs, the sitemap and links in emails |
| `RESEND_API_KEY`, `MAIL_FROM` | Sending match notifications. Without them the site does not offer email. |
| `IP_SALT` | Salts the hashed addresses behind the rate limit |
| `SQLITE_FILE` | Another SQLite file than `data/twin.db`; `:memory:` works |

## Deployment

The site runs on Vercel with a PostgreSQL database. A production build takes its public address from `PUBLIC_URL`,
or from the Vercel project. Preview builds have none and therefore claim no canonical URL and ship no sitemap.

- **Production.** Vercel builds `main` for [wrappedaudiotwin.com](https://wrappedaudiotwin.com). `vercel.json`
  sets the build command and the Frankfurt region. Production has `DATABASE_URL`, `DB_SSL_CA_B64`, `PUBLIC_URL`,
  `IP_SALT`, `RESEND_API_KEY` and `MAIL_FROM`.
- **Keeping the database awake.** A free Supabase project pauses after a week without requests. A Vercel cron in
  `vercel.json` calls `/api/purge/` once a day (06:17 UTC; Vercel may start it anywhere within that hour), which
  reads the database and runs the daily deletion. The GitHub uptime workflow reads `/api/health/` every 30 minutes,
  but GitHub switches scheduled workflows off after 60 days without a commit; the Vercel cron does not expire. When
  that happens, the check of the deletion below stops with it.
- **The daily deletion** depends on that cron. The uptime workflow fails when `/api/health/` reports a last finished
  purge run (`purge.at`) older than two days. That shows a cron that stopped and a run that breaks every day (a run
  that breaks never sets `purge.at`). It does not show a backlog larger than one run's 5 s: each run still finishes
  and sets `purge.at`, and the backlog shows only as `purge.due` staying high from day to day. `purge.due` above zero
  is normal on its own, since cards pass their 180 days during the day. The cron needs no secret: `/api/purge/` does its work at most once in 20 hours whoever calls
  it. If it must be run by hand, call `https://wrappedaudiotwin.com/api/purge/`.
- **Mail delivery.** A mail that fails to send writes one log line (the mailer's error, which names no address) and
  adds one to `mail.failedInARow` in `/api/health/`; a mail that goes out sets it back to 0. The uptime workflow
  fails at 3 or more, which an expired `RESEND_API_KEY` or a blocked sender domain reaches with the next three mails.
  A quiet day sends no mail and so changes nothing: the number stays where the last mail left it.
- **Preview.** Vercel protects previews with a login. They use a database of their own and a separate `IP_SALT`.
  `PUBLIC_URL` and the mail variables exist in production only, so a preview sends no mail.
- **Country detection** reads the `x-vercel-ip-country` header. On a host that does not set it, the language of
  `/` follows the device alone.
- **After changing environment variables**, redeploy the environment they belong to. A healthy production
  answers 200 on `/`, `/sitemap.xml` and `/api/pulse/`, and `/api/pulse/` reports `"mail": true`. On a 503, check
  the database connection and its TLS settings first.
