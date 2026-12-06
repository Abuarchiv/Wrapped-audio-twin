# Audit: UX und UI (2026-12-05, Commit `e3e28d2`, Quelltext gleich `origin/main` `0132d91`)

## Zusammenfassung

Geprüft wurde der Produktions-Build lokal (`next start`, SQLite mit 73 erfundenen Karten aus `scripts/seed.ts`) auf
1440 × 900, Pixel 7 (412 × 915), iPhone 13 (390 × 844) und 320 px Breite, in Chromium und für das iPhone zusätzlich in
WebKit. Die Seite ist in fast allen Zuständen sorgfältig gebaut: Fehler werden je Art benannt, getippte Eingaben bleiben
bei 400, 429, 500 und offline erhalten, kein View läuft auf 320 px seitlich über, alle neun Sprachen sind vollständig.
Der schwerste Fund ist eine Folge des verlorenen Links: wer neu anfängt, erscheint seinem Twin doppelt.
**Neu: 1 × hoch, 2 × mittel, 3 × niedrig. Zusätzlich 3 Funde, die #121 und #122 abdecken (beide mit #133 nach dem
geprüften Commit auf `main` gemergt).** Kein kritischer Fund.

Schritte bis zur gespeicherten Karte (gemessen auf Pixel 7): getippt 5 Taps und 4 Felder (Startseite → „Type it in
instead“ → Ort und Alter → Weiter → zwei Artists → „Save and start searching“ → Zustimmung → Speichern); mit Screenshots
3 Taps plus Dateiauswahl und 1 Feld (Land wird aus der Verbindung vorgeschlagen, Alter getippt).

## Funde

### UX-01 Wer seinen Link verloren hat und neu anfängt, erscheint seinem Twin zweimal und verliert selbst den direkten Treffer
- Wo: `src/domain/match.ts:409` (`const clear = best !== null && best.r.bits - second >= MARGIN;`) zusammen mit
  `src/components/KeyForm.tsx:38` (der einzige Weg ohne Link ist `href="#/add"`, eine neue Karte) und
  `src/content/guides/faq.ts:29` („If you lost the link, nobody can find your card for you, and it deletes itself after
  180 days without a change.“).
- Problem: Person A speichert eine Karte, verliert den Link (anderer Browser, In-App-Browser aus WhatsApp oder
  Instagram, geleerter Speicher) und tippt dieselbe Karte neu. Die alte Karte bleibt 180 Tage stehen und kann nicht
  gelöscht werden. Ab dann sieht der Twin B **zwei** gleiche Treffer mit zwei „Yes, connect us“-Knöpfen. Die neue Karte
  von A bekommt keinen Treffer mehr, nur noch eine Prüffrage, weil B für A nun nicht mehr eindeutig vorn liegt.
- Warum es zählt: Der Twin kann Ja zu der verlassenen Karte sagen und wartet dann auf jemanden, der nie zurückkommt.
  Die Person, die neu anfängt, bekommt eine schwächere Antwort als beim ersten Mal. Das Szenario ist typisch für eine
  Seite, die man einmal aus einem Chat-Link öffnet. Mails helfen nicht, weil sie den Link nie enthalten
  (`keyMail` in `src/i18n/en.ts:194`).
- Schwere: hoch (falsche Treffer: dieselbe Person doppelt, einer davon tot).
- Beweis: `node dup2.mjs` gegen den laufenden Server (zwei gespiegelte Karten A1 und B, danach A2 = Kopie von A1):
  ```
  before duplicate: A1 { links: 1, cands: 0, detail: [ 50 ] } B { links: 1, ... detail: [ 50 ] }
  after duplicate:  A1 { links: 0, cands: 1 } A2 { links: 0, cands: 1 } B { links: 2, ..., detail: [ 49, 49 ] }
  ```
  Auf der Seite von B stehen danach zwei identische Karten „Someone thinks you are their twin.“ mit je „Yes, connect
  us“: `screenshots/audit-ux/pixel-01-twin-sees-same-card-twice.jpg`.
- Fix: In `src/domain/match.ts` Karten mit gleichem `self` und gleichem `claim` (normalisiert) beim Ranking als eine
  Person zählen und nur die neueste anbieten (in `bestFor` und beim Sammeln der Links in `statusFor`). Test in
  `test/match.test.ts`: „a card typed twice after losing the link is one person: the twin sees one link, the newer card
  is linked“; er ist ohne den Fix rot (B hat 2 Links, A2 hat 0). Nicht geprüft, wie sich das mit dem Ja im Voraus aus
  #119 (jetzt auf `main`) verhält: ein Ja im Voraus von B ginge vermutlich an beide Karten.

### UX-02 Ein Link in die App zeigt auf langsamer Verbindung sekundenlang eine leere dunkle Seite ohne Ladezeichen
- Wo: `public/route.js:14` (`if (view || (home && key)) document.documentElement.setAttribute('data-app', '');`) und
  `src/styles/globals.css:1229` (`html[data-app] main, html[data-app] .legal, … { visibility: hidden; animation: app-late 0s 6s forwards; }`).
- Problem: Für jeden Link mit `#/…` (privater Link, Wiedererkennungs-Link, Mail-Link) und für die Startseite einer
  Person mit Karte wird der Seiteninhalt versteckt, bis die App übernommen hat. In dieser Zeit ist nur der Hintergrund
  und das Logo oben rechts zu sehen. Die Lade-Zeile, die es schon gibt (`.quiet.loading`, Kommentar
  `globals.css:103`: „so the page does not look dead“), erscheint erst danach.
- Warum es zählt: Wer seinen privaten Link aus dem Chat öffnet, sieht auf einem Handy mit schwachem Netz eine schwarze
  Seite und hält die Seite für kaputt. Das Verstecken selbst ist eine dokumentierte Entscheidung (Kommentar in
  `public/route.js:3-5`, gegen einen Sprung), das fehlende Ladezeichen nicht.
- Schwere: mittel.
- Beweis: Playwright, Pixel 7, Netz per CDP auf 400 ms Latenz und 400 kbit/s gedrosselt, `#/me?k=…`
  (`blank2.cjs`): `2945ms hidden` → `13490ms visible: Checking your search…` → `16200ms Your search is running`.
  Etwa 10 Sekunden ohne jedes Zeichen; der 6-Sekunden-Rückfall zeigte in diesem Lauf nichts früher. Der Rechner war
  durch sechs parallele Audits ausgelastet, die absolute Dauer ist deshalb zu hoch; die leere Phase selbst entsteht
  aus dem Code. Bilder bei 1,5 / 4 / 8 / 15 s: `screenshots/audit-ux/pixel-02-key-link-slow3g-1s-4s-8s-15s.jpg`.
- Fix: In `src/styles/globals.css` ein Ladezeichen nur aus CSS für `html[data-app]` zeigen (z. B. `body::after` mit
  den drei Balken von `.quiet.loading`, ohne Text, damit keine Sprache nötig ist), das verschwindet, sobald Shell das
  Attribut entfernt. Test in `e2e/layout.spec.ts`: mit gedrosseltem Netz ist, solange `html[data-app]` gesetzt ist, ein
  sichtbares Ladeelement im Viewport.

### UX-03 Eingabefelder unter 16 px auf dem Hauptweg: iPhone-Safari zoomt beim Antippen in die Seite
- Wo: `src/styles/globals.css:1116` (`.quick-you .input, .peek-form .input { … font-size: 0.95rem; … }`, berechnet
  15,2 px) und `src/styles/globals.css:442` (`.legal select { … font: inherit; … }`, berechnet 12 px).
- Problem: Betroffen sind Land und Alter auf dem Ein-Bildschirm-Weg nach dem Einlesen der Screenshots
  (`src/components/Flow.tsx:443-444`), das Formular „Is a card already describing you?“ auf der Startseite und unter
  `#/peek`, und die Sprachauswahl im Footer. iOS Safari vergrößert die Seite, sobald ein Feld mit weniger als 16 px
  Schrift den Fokus bekommt, und zoomt danach nicht von selbst zurück.
- Warum es zählt: Gerade nach dem Einlesen, direkt vor „Find my twin“, springt die Ansicht auf dem iPhone heran;
  der Knopf und der Zustimmungstext liegen dann teilweise außerhalb des Bildes. Alle anderen Felder der Seite haben
  16 px oder mehr (`.input` 1,18rem, `#key-in` 1rem, Chat 17 px), es sind also nur diese drei Stellen.
- Schwere: mittel.
- Beweis: `inputs.cjs` und `quick.cjs` (iPhone 13, Chromium und WebKit) melden `f-self-country 15.2px`,
  `f-self-age 15.2px` (Ein-Bildschirm-Weg und `#/peek`) und `select#lang 12px`. Bild des Ein-Bildschirm-Wegs in
  WebKit: `screenshots/audit-ux/iphone-04-quick-screen-fields-15px.jpg`. Das Zoomen selbst ist Verhalten von iOS und
  wurde nicht auf einem Gerät beobachtet.
- Fix: In `src/styles/globals.css:1116` `font-size: 1rem` (16 px), die Höhe über `padding` halten; für
  `.legal select` `font-size: max(16px, 1em)` oder die Auswahl optisch klein, aber mit 16 px Schrift. Test in
  `e2e/layout.spec.ts`: auf dem iPhone-Projekt hat jedes sichtbare `input`, `select` und `textarea` auf `/`, `#/peek`
  und dem Ein-Bildschirm-Weg eine berechnete Schriftgröße von mindestens 16 px.

### UX-04 Wer über einen direkten Link kommt, sieht einen dunklen Kasten um die Überschrift
- Wo: `src/styles/globals.css:74` (`:focus-visible { outline: …; box-shadow: var(--focus-halo); }`) und
  `src/styles/globals.css:105` (`h1:focus { outline: none; }`); Fokus kommt aus `useTitleFocus` in
  `src/components/hooks.ts:53`.
- Problem: Jeder View setzt den Fokus auf seine Überschrift. Ohne vorherigen Tap auf der Seite (also bei jedem
  geöffneten Link) gilt das als `:focus-visible`. Die Umrandung wird für `h1` abgeschaltet, der 7-px-Schatten nicht.
  Übrig bleibt ein dunkles, abgerundetes Rechteck hinter dem Titel, das wie ein Darstellungsfehler aussieht
  (`#/add`, `#/me`, `#/key`, `#/mail`, `#/compare`).
- Warum es zählt: Es trifft genau den ersten Eindruck, den jemand aus einem Chat-Link bekommt. Nach einem Tap innerhalb
  der Seite erscheint es nicht.
- Schwere: niedrig.
- Beweis: `halo.cjs`: direkter Aufruf `#/add` → `{"focused":true,"fv":true,"shadow":"rgba(14, 14, 14, 0.75) 0px 0px 0px 7px"}`;
  nach Tap auf „I already have a card“ → `{"focused":true,"fv":false,"shadow":"none"}`. Bild:
  `screenshots/audit-ux/pixel-03-heading-halo-direct-link.jpg`.
- Fix: In `src/styles/globals.css:105` `h1:focus, h1:focus-visible { outline: none; box-shadow: none; }` (gilt nur
  für Überschriften mit `tabIndex={-1}`, Bedienelemente behalten den Ring). Test in `e2e/a11y.spec.ts`: nach direktem
  Aufruf von `/#/add` hat `#flow-title` `box-shadow: none`.

### UX-05 Das Tageslimit für Meldungen sagt „in einer Stunde“
- Wo: `src/server/api.ts:517` (`… error(429, 'rate_limited', 'Too many reports. Try again tomorrow.')`), angezeigt
  über `src/components/Profile.tsx:198` (`else setStatus(errorText(err, t));`) mit `src/i18n/en.ts:492`
  („Too many requests from this connection in a short time. Please try again in an hour.“) und über
  `src/components/PeopleFeed.tsx:106` mit `pplLimit` („That was a lot at once. Try again in an hour.“).
- Problem: Nach zehn Meldungen an einem Tag sagt die Seite „in einer Stunde“ (und „von dieser Verbindung“, obwohl je
  Person gezählt wird). Wer es nach einer Stunde wieder versucht, scheitert erneut.
- Warum es zählt: Wer gerade mehrere unangenehme Profile meldet, ist ohnehin gestresst und bekommt eine falsche
  Auskunft. Für die Prüffrage gibt es bereits den eigenen, ehrlichen Text `candLimit`
  (`src/components/Candidates.tsx:70`).
- Schwere: niedrig.
- Beweis: Codepfad wie oben; der Server unterscheidet „later“, „tomorrow“ und „in an hour“, der Browser mappt in
  `src/client/api.ts:24` jedes `rate_limited` auf denselben Text.
- Fix: Einen eigenen Code `rate_limited_day` (oder ein Feld `retry: 'day'`) in `src/server/api.ts:517` liefern und in
  `src/client/api.ts` auf einen Text „Versuch es morgen wieder“ in allen neun Sprachen abbilden. Test in
  `test/api.test.ts`: die elfte Meldung eines Tages antwortet mit dem Tages-Code; in `test/client.test.ts`: `errorText`
  liefert dafür den Tages-Text.

### UX-06 Ein ungültiger Mail-Link lässt Überschrift und Knopf „Confirm address“ stehen
- Wo: `src/components/MailAction.tsx:35-39` (bei einem Fehler wird nur `status` gesetzt; Überschrift
  `t.mailOkTitle` und Knopf `data-mailgo` bleiben).
- Problem: `#/mail?c=bogus` → Tippen auf „Confirm address“ → darunter „This link is no longer valid.“, darüber weiter
  „Turn on email notifications“ und derselbe Knopf. Es gibt keinen Weg zur Karte oder zur Startseite.
- Warum es zählt: Wer einen alten Bestätigungslink öffnet, tippt erneut und erfährt nicht, dass er eine neue Mail
  über „Send the mail again“ auf seiner Suche anfordern kann. Der Tab-Titel ist nur „Wrapped Audio Twin“.
- Schwere: niedrig.
- Beweis: `meerr.cjs`: `mail bogus Turn on email notifications … Confirm address This link is no longer valid. | title: Wrapped Audio Twin`.
- Fix: In `src/components/MailAction.tsx` bei `mail_link_invalid` den Knopf ersetzen durch einen Link zu `#/me`
  (mit Karte) bzw. `#/` (ohne) und einen Satz, dass eine neue Mail auf der eigenen Suche angefordert wird. Test in
  `e2e/site.spec.ts`: nach einem ungültigen Code ist `[data-mailgo]` nicht mehr sichtbar.

### UX-07 Der getippte Weg beginnt mit Screenshots und hat sechs Schritte (abgedeckt durch #121, mit #133 gemergt)
- Wo: `src/components/Flow.tsx:471` (`{scanBox('claim')}` als erstes Element von Schritt 1).
- Problem: Wer „Type it in instead“ wählt, bekommt zuerst den Block „Faster with screenshots“ mit Knopf; die
  Tippfelder liegen darunter, und es folgen sechs Schritte. Auf `main` ersetzt durch den Ein-Bildschirm-Weg aus #121.
- Schwere: mittel. Abgedeckt durch #121.

### UX-08 Eine abgelehnte Karte nennt das Feld nicht (abgedeckt durch #121, mit #133 gemergt)
- Wo: `src/i18n/en.ts:497` (`invalid: 'Please check your details and try again.'`), angezeigt in
  `src/components/Flow.tsx:219`.
- Problem: Antwortet der Server mit 400, steht nur dieser Satz unter dem Knopf, ohne Feldnamen (getestet mit einer
  abgefangenen 400-Antwort; die Eingaben bleiben erhalten). Bild:
  `screenshots/audit-ux/pixel-05-refused-card-no-field-named.jpg`.
- Schwere: mittel. Abgedeckt durch #121 („every refused field named“).

### UX-09 „Meine Suche“ ohne Twin sieht jeden Tag gleich aus (abgedeckt durch #122, mit #133 gemergt)
- Wo: `src/components/Me.tsx` (Übersicht ohne Twin: Poster, Teilen, Kurzstatistik, Mail).
- Problem: Außer den Zählern ändert sich nichts zwischen zwei Besuchen; es gibt keinen Hinweis, was seit dem letzten
  Besuch passiert ist, und keinen nächsten Schritt außer Teilen.
- Schwere: mittel. Abgedeckt durch #122.

## Geprüft und in Ordnung
- Seitlicher Überlauf: kein View auf 320, 390, 412 und 1440 px breiter als der Bildschirm (`all.cjs`, 26 Views × 4 Größen; nur die absichtlich abgeschnittenen Kacheln der Startseiten-Szene liegen außerhalb).
- Sprachen: alle Texte kommen aus `src/i18n/`; in de, pl, tr und es ist außer „Audio Twin“ kein Text gleich dem englischen. Deutsch, Polnisch und Türkisch auf 320 px ohne Abschneiden (Start, Formular, Suche).
- Fehler beim Speichern: 500, 429, 400 und offline nennen je einen eigenen Satz; Eingaben und Schritt bleiben stehen, nach einem Neuladen ist der Entwurf noch da (nur der Schritt springt auf 1).
- „Meine Suche“ beim Laden: Tabs sofort da, dann „Checking your search…“; bei 500, 503, 429 Überschrift, Grund und „Try again“; ein unbekannter Schlüssel führt zu „Back with your link“ mit Erklärung.
- Verlorener Link im selben Browser: Schlüssel liegt zusätzlich im Cookie `wat_key`, die Startseite führt direkt zur Suche. `#/key` erklärt, warum Mails keinen Link tragen, und bietet eine neue Karte an.
- Privater Link nach dem Speichern: steht direkt nach dem Poster, vor der Frage nach „People like you“; Reihenfolge ist begründet (`src/components/SavedStory.tsx:129`).
- Treffer-Geschichte beider Seiten (Ana und Bea aus dem Seed): Folien, „Yes, connect us“, „It’s mutual“, Chat; „Not now“ führt zur Übersicht mit „Watch again“.
- Chat: ein Text mit Handle und Link wird abgelehnt und bleibt im Feld; ein 500 beim Senden lässt den Text stehen und nennt den Fehler; 320 px ohne Überlappung.
- iPhone-Engine (WebKit): Start, Formular, Suche, `#/key`, `#/peek` rendern; echte Texterkennung eines erzeugten Karten-Bildes liefert in WebKit und Chromium die Karte. WebKit meldet dabei in der Konsole eine CSP-Ablehnung eines `data:`-WASM-Abrufs, der Kern lädt trotzdem.
- Reduzierte Bewegung und „Calm background“: Szene steht still, Text bleibt durch den dunklen Textschatten lesbar (Pixel 7 und 320 × 568).
- `public/offline.html` in allen neun Sprachen; 404-Seite mit einem klaren Weg zurück.
- Prüffrage: eigenes Limit-Text `candLimit`; Nein braucht zwei Klicks.
- Poster: wird etwa 100 ms nach dem Erscheinen der Karte gezeichnet (Chromium und WebKit, `ocr2.cjs`).

## Nicht verifiziert
- iPhone als installierte App: Safari und Home-Bildschirm-Apps teilen auf iOS keinen Speicher. Wer die Seite nach dem Speichern über „Share → Add to Home Screen“ installiert, öffnet die App vermutlich ohne Schlüssel und landet auf der Startseite. `installHint` (`src/i18n/en.ts:419`) sagt nichts davon, den Link vorher zu kopieren. Ohne echtes iPhone nicht prüfbar.
- In-App-Browser (WhatsApp, Instagram): eigener Speicher, deshalb vermutlich der häufigste Weg zu UX-01. Nicht prüfbar ohne Gerät.
- Zeiten der Szene und des ersten Bildes auf echten Handys: headless läuft WebGL über SwiftShader, und der Rechner war durch parallele Audits ausgelastet. Alle Millisekunden oben sind relativ zu lesen.
- Verhalten von UX-01 auf dem heutigen `main` (mit #119 „Ja im Voraus“, #124, #125): dieser Build enthält #133 noch nicht.
- Echte Wrapped-Screenshots (verschiedene Telefone, Sprachen, dunkle Bilder): getestet wurde nur ein erzeugtes Bild.
- Mailversand: lokal ohne `RESEND_API_KEY`, deshalb ist das Mail-Feld nach dem Speichern nicht erschienen und der Bestätigungsweg nur mit einem falschen Code geprüft.
