# Audit: Sicherheit und Datenschutz (2026-12-05, Commit e3e28d2 = Quellstand 0132d91)

Geprüft wurde der Checkout `/Users/abu/Spotify/wat-improve` (e3e28d2). Während des Audits wurde #133 nach `main`
gemergt (`origin/main` = 1b15a60, enthält #119, #121, #122, #124, #125). Jeder Befund unten ist deshalb zusätzlich gegen
einen read-only Export von 1b15a60 (`git archive origin/main src test` in das Scratch-Verzeichnis) nachgestellt worden.
Offen ist jetzt nur noch #134 (Vercel-Cron), der keinen der Befunde berührt. Alle Proben liefen lokal (In-Memory-SQLite,
eigener Server auf Port 4405). Gegen die Live-Seite gab es nur ein `curl -sI` auf `/de/`.

## Zusammenfassung

Die Zugriffskontrolle der `/api/me/*`-Routen hält: Eine fremde Karte kann weder Chat noch Verdict, Block, Kandidat,
Profil oder Hallo eines fremden Paars lesen oder ändern. SQL ist durchgehend parametrisiert, Header und CSP sind
streng, es gibt keine Secrets in der Historie und `npm audit --omit=dev` meldet 0 Lücken. Die Schwachstelle liegt im
Profil: Es zeigt beide Hälften einer Karte. Wer selbst gelistet ist, kann daraus eine Karte schreiben, die der Server
als eindeutigen Twin einer gelisteten Person anzeigt. Auf dem aktuellen `main` öffnet das sogar einen Chat ohne einen
Tipp der betroffenen Person.

Zählung: kritisch 1, hoch 1, mittel 1, niedrig 2.

## Befunde

### SEC-01 Mit „Ja im Voraus“ öffnet eine aus dem Profil abgeschriebene Karte einen Chat ohne Zutun (nur `main` 1b15a60)

- Wo: `src/server/api.ts:347` auf `main` (`if (!l.sure || !sureNow(l.pair)) continue;` in `sayYesInAdvance`), zusammen
  mit `src/domain/people.ts:131` (`...person, artists: ordered.slice(0, 10), …`) und `:134` (`twin: twinSummary(x.claim)`).
- Problem: „Ja im Voraus“ sagt automatisch Ja, sobald ein Paar `sure` ist, also beide Verbindungskarten dieselben
  zwei Artists nennen und nichts widerspricht. Das Profil einer gelisteten Person zeigt ihre Zwillingskarte (Land, Ort,
  Alter, Sternzeichen, Hörzeit, Beitrittsmonat, erster Verbindungs-Artist, Genre, Geschenksong) und ihre eigenen Angaben
  (Alter, Land, Stadt, Sternzeichen, Hörzeit, Beitrittsmonat). Dazu zeigt es bis zu zehn eigene Top-Artists. Die
  Verbindungskarte nennt zwei Artists, die beide Twins teilen, deshalb steht der zweite Verbindungs-Artist in aller Regel
  in dieser Liste. Ein Fremder schreibt eine Karte, deren `self` die Zwillingskarte aus dem Profil ist und deren `claim`
  die eigenen Angaben aus dem Profil, und probiert die höchstens neun übrigen Artists als zweiten Verbindungs-Artist durch
  (30 neue Karten pro Stunde und Anschluss reichen). Der richtige Versuch ist `sure`. Das Opfer ist automatisch auf Ja,
  der Fremde sagt Ja, und der Chat ist offen.
- Warum es zählt: Das Versprechen „Kontakt erst nach zwei Ja“ ist gebrochen. Die Person hat nur für Paare „ohne Zweifel“
  im Voraus Ja gesagt. Der Fremde erscheint als ihr Twin, sieht ihren Namen und kann ihr schreiben. Die Mail „Ihr habt
  euch gefunden“ geht ebenfalls raus.
- Schwere: kritisch
- Probe: `/private/tmp/claude-501/s/958326891779/scratchpad/sec/advance-main.ts` (2.000 Füllkarten, ANA aus
  `test/helpers/cards.ts` gelistet, mit acht eigenen Artists und `PUT /api/me/advance {on:true}`):
  ```
  advance on: { advance: true }
  profile artists: Trueno, Rosalía, Bad Bunny, Kacey Musgraves, Feid, Quevedo, Karol G, Mora | twin.artist: Trueno
  try 1 (Rosalía): link sure=false, chat open=false; Ana sees connected=false
  try 3 (Kacey Musgraves): link sure=true, chat open=true; Ana sees connected=true,false
  ```
- Fix: Die Ursache ist SEC-02 und wird dort behoben: Das Profil darf den zweiten Verbindungs-Artist auch nicht als
  eigenen Top-Artist zeigen und darf nicht beide Kartenhälften zugleich herausgeben. Zusätzlich gehört in
  `sayYesInAdvance` (`src/server/api.ts`) eine Bedingung, dass kein automatisches Ja für Paare gilt, deren andere Karte
  jünger ist als die Freigabe der Liste, solange die Person gelistet ist. Alternativ schaltet `PUT /api/me/visible {on:true}`
  „Ja im Voraus“ aus. Test in `test/advance.test.ts`: Eine gelistete Karte mit `advance` und eine Karte, die nur aus
  `POST /api/me/profile` gebaut wird (zweiter Artist aus `profile.artists`), dürfen kein `chat.open === true` ergeben.
  Heute wird dieser Test rot.

### SEC-02 Eine aus einem Profil abgeschriebene Karte wird zum eindeutigen Twin, auch ohne den zweiten Verbindungs-Artist

- Wo: `src/domain/people.ts:134` (`distance: …, twin: twinSummary(x.claim), twinFits: !own && fits,`) und
  `src/domain/people.ts:131` (`artists: ordered.slice(0, 10)`), ausgeliefert von `POST /api/me/profile`
  (`src/server/api.ts:469-479`).
- Problem: Das Profil gibt beide Hälften einer Karte heraus, also das, was die Person über sich sagt, und das, was ihr
  Wrapped über den Twin sagt. Genau aus diesen beiden Hälften rechnet der Abgleich. Eine Karte mit vertauschten Hälften,
  die nur den ersten Verbindungs-Artist nennt, überschreitet bei 5.000 Karten die Schwelle und den Abstand von 8 Bit. Ist
  der echte Twin schon eingetragen, sieht die Person zwei Treffer statt einem, und nichts unterscheidet den echten.
  `docs/architecture.md` sagt, der zweite Artist werde verborgen, damit er „never be learnable“ sei. Er steht aber meist
  in `profile.artists`, und er wird für den Treffer gar nicht gebraucht. Dieselbe Liste beantwortet die Prüffrage eines
  möglichen Treffers (`answersCandidate`, `src/domain/match.ts`) mit höchstens zehn Kandidaten. Die Grenze von fünf
  Versuchen pro Stunde und zehn pro Tag und Karte (`src/server/api.ts:455-457`) reicht dafür.
- Warum es zählt: Ein Fremder mit einer gelisteten Wegwerfkarte kann sich jeder gelisteten Person als Twin vorstellen.
  Sie bekommt „Jemand passt zu deiner Karte“, und ein echter Treffer wird mehrdeutig. Das ist mehr als die Grenze, die
  `docs/architecture.md` zugibt, nämlich „can still read the people list and the first look“.
- Schwere: hoch
- Probe: `/private/tmp/claude-501/s/958326891779/scratchpad/sec/impersonate.ts` und `impersonate2.ts`. Der Ablauf ist
  jeweils gleich: Eine gelistete „Scout“-Karte liest `POST /api/me/profile`, danach wird eine Karte mit vertauschten
  Hälften und nur dem ersten Verbindungs-Artist gespeichert.
  ```
  profile.twin: {"country":"ES","place":"Barcelona","age":33,"sign":"virgo","listen":"latenight","joined":{"y":2020,"m":6},"artist":"Trueno",…,"gift":{"title":"Bby Wow","artist":"Karol G","plays":27}}
  Ana links: [{"alias":null,"connected":false}] candidates: 0
  mails to Ana: [ '…Bitte bestätige deine E-Mail-Adresse', '…Jemand passt zu deiner Karte' ]
  n=5000+, real twin present: false | Ana links before fake: 0 | after: Ana links 1 …; Fake links 1
  n=5000+, real twin present: true  | Ana links before fake: 1 | after: Ana links 2 …; Bea links 1; Fake links 0, cand 1
  ```
  Auf `main` 1b15a60 (`impersonate2-main.ts`) kommt dieselbe Ausgabe heraus.
- Fix: In `profileFor` (`src/domain/people.ts`) gibt es für fremde Betrachter kein `twin` mehr. Höchstens bleibt der
  erste Verbindungs-Artist, der auch im Einladungslink steht. Aus `artists` und `songs` des Profils wird jeder Name
  entfernt, der `sameOnCard` mit `x.claim.link.artists[1]` ist. Dasselbe gilt für `musicOf` in der Personenliste. Test in
  `test/abuse.test.ts`: Eine Karte, die nur aus dem Profil einer gelisteten Person gebaut ist, darf in deren
  `status.links` nicht auftauchen, und `profile.artists` darf den zweiten Verbindungs-Artist nicht enthalten. Beides ist
  heute rot.

### SEC-03 Die Datenschutzerklärung nennt eine Kopie der Karten ohne Löschfrist

- Wo: `src/content/legal.ts:113` (en) und `:92` (de), in allen neun Sprachen (9 Treffer für „Neon“): „The former Neon
  database no longer serves the site and holds a read-only copy to safeguard the migration.“
- Problem: Gelöscht werden Karten laut Text nur „from the active database“. Die Kopie in der alten Datenbank hat weder
  eine Frist noch einen Löschweg. Damit gelten weder „deleted after 180 days“ noch „at once by its owner“
  (`docs/architecture.md`, „Nothing is kept forever“) für die Karten und E-Mail-Adressen aus der Zeit vor dem Umzug.
- Warum es zählt: Speicherbegrenzung (Art. 5 Abs. 1 lit. e DSGVO) und das eigene Versprechen. Wer seine Karte löscht,
  bleibt in der Kopie.
- Schwere: mittel
- Probe: `grep -c Neon src/content/legal.ts` ergibt 9. Der Code kennt keine zweite Datenbank (`src/server/runtime.ts`
  liest nur `DATABASE_URL`/`POSTGRES_URL`), sie wird also auch nicht bereinigt.
- Fix: Die Kopie löschen oder mit einem Datum versehen („wird am … gelöscht“, höchstens 180 Tage nach dem Umzug) und
  den Satz in `src/content/legal.ts` in allen neun Sprachen anpassen. Ein Test in `test/content.test.ts` kann
  verlangen, dass der Satz über die Kopie ein Datum nennt.

### SEC-04 Der Kontaktfilter lässt Telefonnummern mit Komma, Schrägstrich, Stern oder Unterstrich durch, auch in Name und Bio

- Wo: `src/domain/chat.ts:28` (`const NUMBER_RUN = /\+?\p{Nd}[\p{Nd}\s\-().]*\p{Nd}/gu;`)
- Problem: Als Trenner gelten nur Leerraum, `-`, `(`, `)` und `.`. Gruppen mit `,`, `/`, `*`, `_` oder `:` zählen
  einzeln, und jede bleibt unter sieben Ziffern. Weil `plain()` (`src/server/entry.ts:29`) dieselbe Regel nutzt, steht
  eine solche Nummer auch in der Bio, die Fremde vor jedem Hallo lesen.
- Warum es zählt: Die Doku nennt nur ausgeschriebene Kontakte in Worten als Lücke. Das hier sind Ziffern in üblicher
  Schreibweise. Die Regel „Kontakt erst im Chat nach zwei Hallo“ lässt sich damit über die Bio umgehen.
- Schwere: niedrig
- Probe: `chat.ts` und `pulse.ts` im Scratch-Verzeichnis, gleiches Ergebnis auf `main`:
  ```
  ACCEPTED "0151,2345,6789"      ACCEPTED "0151/2345/6789"   ACCEPTED "+49 151 / 2345 / 6789"
  ACCEPTED "0151*2345*6789"      ACCEPTED "0151_2345_6789"   refused  "0151 2345 6789"
  bio accepted: 0151,2345,6789
  ```
- Fix: In `NUMBER_RUN` die Trenner `,/*_:` aufnehmen, also `[\p{Nd}\s\-().,/*_:]`. Die Ausnahmen für Datum und Jahr
  laufen vorher schon über `DATE_TIME`. Test in `test/chat.test.ts`: Die fünf Zeilen oben werden abgelehnt, und die
  vorhandenen erlaubten Texte wie „Class of 2016–2020 and 1999/2003“ bleiben erlaubt.

### SEC-05 `/api/pulse` zeigt einen Kartenpunkt schon ab einer Karte, das Land erst ab drei

- Wo: `src/server/api.ts:572-573` (`const top = [...cells.values()].sort(…).slice(0, 40)` und Intensität
  `0.55 + n * 0.15`)
- Problem: Eine Zelle von 5° erscheint schon bei einer Karte, und die Intensität verrät n genau für 1, 2 und 3 (0,7 /
  0,85 / 1). Für ein Land, das in eine Zelle passt, ist der Punkt genauer als die Länderliste, die erst ab drei Karten
  (`MIN_PLACE = 3`, `src/domain/stand.ts:10`) etwas zeigt. Mit dem CDN-Fenster von 5 Minuten zeigt ein neuer Punkt
  ungefähr an, wann jemand aus einer dünn besiedelten Gegend eine Karte angelegt hat.
- Warum es zählt: Die Datenschutzerklärung begründet die Schwellen damit, dass einzelne Karten nicht lesbar sind. Für
  Punkte gilt keine Schwelle.
- Schwere: niedrig
- Probe: `/private/tmp/claude-501/s/958326891779/scratchpad/sec/pulse.ts`, gleiches Ergebnis auf `main`:
  ```
  cells before: [[12.5,52.5,1]]
  cells after one card: [[12.5,52.5,1],[-22.5,67.5,0.7]]     (eine Karte in Ísafjörður)
  ```
- Fix: In `pulseOf` (`src/server/api.ts`) nur Zellen mit `n >= MIN_PLACE` ausgeben. Test in `test/api.test.ts`: Eine
  einzelne Karte in einer leeren Zelle erzeugt keinen Punkt.

## Geprüft und in Ordnung

- IDOR: Die Karte M nennt fremde Paare (A:B, vertauscht, mit Zusatz, eigene ID doppelt) in `chat`, `verdict`, `block`,
  `candidate`, `profile` und `hello`. Das Ergebnis ist `200 {open:false}` für den Chat und sonst 404. Der Chat von A und
  B bleibt erhalten, es gibt kein Leck (`idor.ts`, auch auf `main` mit den neuen Routen `advance` und `news`).
- Schlüssel: 32 Zufallsbytes, gespeichert als SHA-256 und per Gleichheit in SQL nachgeschlagen (kein Vergleich im Code,
  der sich über die Zeit messen ließe). Bearer-Regex 30 bis 80 Zeichen. Der Schlüssel steht hinter dem `#`, und es gilt
  `referrer-policy: no-referrer`.
- Cookie `wat_key`: `SameSite=Lax`, `Secure` bei https, kein `HttpOnly`, wie in `docs/architecture.md` entschieden. Er
  dient nie zur Anmeldung (nur `Authorization`), deshalb gibt es keine CSRF-Fläche auf schreibenden Routen.
- Der Service Worker behandelt `/api/*` nicht und cacht keine Anfragen mit Header (`public/sw.js:80`). Den Schlüssel
  enthalten weder Teiltexte noch Poster noch Mails.
- SQL: Alle Template-Literale in `src/server/store.ts` setzen nur Konstanten ein (`${table}`, `${marks}`, `${where}`,
  `REPORTER_AGE_MS`). `LIKE`-Muster entstehen nur aus Karten-IDs des Servers, nie aus Eingaben.
- HTML: `dangerouslySetInnerHTML` gibt es nur für eigene Rechtstexte, Ratgeber und JSON-LD (mit `<` escaped). Mails
  escapen alles mit `esc()`. Links in Mails kommen aus `PUBLIC_URL`. `set-cookie` wird nur aus validierten Schlüsseln gebaut.
- Fotos (`src/server/photo.ts`): Erlaubt sind nur JPEG und WebP. Der Container wird bis zum Ende geprüft, Metadaten werden
  entfernt, und die Bilder werden als `data:image/…` in JSON ausgeliefert, nie als eigene Datei mit einem Content-Type
  vom Nutzer.
- Header lokal und live: `default-src 'self'`, kein `unsafe-inline`, `wasm-unsafe-eval` nur für Tesseract,
  `frame-ancestors 'none'`, `base-uri 'none'`, `nosniff`, `no-referrer` und eine Permissions-Policy. HSTS setzt Vercel live
  (`max-age=63072000`).
- Rate-Limits: Ein einziges Upsert-Statement pro Schlüssel. Die IP wird gesalzen gehasht (`IP_SALT`, sonst die
  Datenbank-URL), IPv6 zählt pro /64, und auf Vercel gilt nur `x-forwarded-for`. Zeilen verschwinden nach einem Tag, wie
  der Datenschutztext sagt.
- Mail-Bombing: Pro Postfach (normalisiert mit `+tag` und Gmail-Punkten) höchstens 3 Bestätigungen und 10 Mails am Tag,
  davon 3 Hallo-Mails. Abgedeckt durch `test/abuse.test.ts`.
- Secrets und Lieferkette: `git log -p --all` enthält nur Test-Platzhalter (`u:pw@…`). Die `AKIA…`-Treffer sind
  Base64 im Tesseract-WASM. `.env*` steht in `.gitignore`. `npm audit --omit=dev` meldet 0. Die Actions sind auf SHAs
  gepinnt, mit `permissions: contents: read` und `persist-credentials: false`.
- Löschen und Aufbewahrung: `removeMany` löscht Mail, Foto, Nachrichten, Meldungen (`flags`), Hallos, Verdicts und
  Karte. Die Bereinigung entfernt Karten nach 180 Tagen sowie Nachrichten und Chat-Kopien (`reports`) nach 180 Tagen. Das
  deckt sich mit dem Datenschutztext in allen neun Sprachen. Mindestalter: `consent.adult` ist Pflicht, Alter 18 bis 110.
- Was Fremde lernen: `/api/peek` antwortet unter drei Karten mit `null`. `/api/health` liefert nur Zahlen. Die erste
  Vorschau („first look“) und die Personenliste entsprechen der dokumentierten Grenze.

## Nicht geprüft

- Ob Vercel ein vom Client gesetztes `x-forwarded-for` überschreibt: Laut Vercel-Doku geschieht das. Live geprüft wurde
  es nicht, weil gegen die Live-Seite nur ein GET erlaubt ist.
- Ob die Neon-Kopie aus SEC-03 noch existiert: Aus dem Repository ist das nicht ablesbar.
- Wie Resend ungewöhnliche, aber vom Regex erlaubte Adressen wie `a,b@x.org` oder `<a@x.org>` behandelt: Ohne Resend-Konto
  ließ sich das nicht testen.
- `access-control-allow-origin: *` auf Live-Seiten setzt Vercel für statische Antworten. Ob das auch für `/api/*` gilt,
  wurde nicht geprüft, weil gegen die Live-API nicht getestet werden durfte. Lokal fehlt der Header.
