# Audit: Tests (2026-12-05, Commit e3e28d2 = Quelle von origin/main 0132d91)

## Zusammenfassung

Geprüft wurden der Coverage-Bericht aus der Baseline, alle 29 Unit-Testdateien und 5 E2E-Specs, jede Route in
`src/server/api.ts`, jedes Versprechen in `docs/architecture.md`, der Workflow `.github/workflows/test.yml` und die
letzten 200 CI-Läufe. Für die Lücken bei den Versprechen wurde der Quellcode in einer Kopie unter
`/private/tmp/claude-501/s/958326891779/scratchpad/qa/mut/` gezielt kaputt gemacht (Mutation). Bleibt die Suite dabei
grün, schützt kein Test das Verhalten. Am Checkout wurde nichts geändert.
Die Suite ist gut: 291 Unit-Tests und 120 E2E-Tests waren in allen Läufen grün, kein Test hat sein Ergebnis gewechselt.
Die Schwächen liegen an vier Stellen. Die Löschfrist von 180 Tagen ist nicht durch Verhalten geschützt. Der E2E-Job in
der CI nähert sich seinem Zeitlimit. Die echte Texterkennung der Screenshots läuft in keinem Test. Viele Zustände der
Oberfläche und sieben der neun Sprachen werden nie interaktiv geöffnet.
Zählung: 0 kritisch, 3 hoch, 5 mittel, 6 niedrig.

### Läufe zur Flakiness

| Lauf | Ergebnis | Dauer | Last |
|---|---|---|---|
| `npm test` 1 (Baseline, `test.log`) | 290 bestanden, 0 rot, 1 übersprungen | 221 s | normal |
| `npm test` 2 | 290 bestanden, 0 rot, 1 übersprungen | 553 s | unter Last (Load average 40 bis 85) |
| `npm test` 3 | 290 bestanden, 0 rot, 1 übersprungen | 306 s | unter Last |
| E2E 1 (Baseline, `e2e.log`) | 120 bestanden | 15,4 min | normal |
| E2E 2 (`qa/e2e-run2.log`, eigener Server auf 4407) | 120 bestanden | 22,8 min | unter Last, parallel zu `npm test` 3 |

Lokal hat kein Test sein Ergebnis gewechselt. Unter Last brauchten einzelne Tests bis zu sechsmal so lange
(`a11y.spec.ts:75` 1,3 s → 7,7 s, `site.spec.ts:16` 2,0 s → 11,5 s), keiner kam aber an sein Zeitlimit.
In der CI gab es auf `main` und in PRs echte Flakes; sie stehen bei QA-02 und QA-10.

## Findings

### QA-01 Die Löschfrist „180 Tage ohne Änderung“ schützt kein Test: 18 Tage statt 180 bleiben grün
- Where: `src/server/api.ts:164`, `try { await store.purge(now - RETENTION_DAYS * DAY_MS); } catch (e) { … }`, und `src/server/store.ts:290`, `'SELECT id FROM entries WHERE updated < ? ORDER BY updated LIMIT ?'`
- Problem: Der einzige Test, der die 180 Tage nennt, ist `test/finders.test.ts:125`. Er prüft per Regex den Quelltext `const RETENTION_DAYS = 180;`, nicht das Verhalten. Der API-Test „the daily purge runs once …“ ersetzt `purge` durch eine Attrappe und prüft nur, wie oft sie gerufen wird, nicht mit welcher Grenze. Die Store-Tests rufen `purge()` mit einer selbst gewählten Grenze. Ob die API die richtige Grenze übergibt und ob nach der letzten Änderung statt nach dem Anlegen gelöscht wird, prüft auf `origin/main` niemand.
- Why it matters: Das ist das Versprechen „Nothing is kept forever“ in die eine Richtung und ein Datenverlust in die andere: Eine Änderung, die Karten nach 18 Tagen oder nach dem Anlegedatum löscht, nimmt Leuten ihre Karte und ihren Twin, und die Suite meldet nichts.
- Severity: high
- Proof: Zwei Mutationen in der Kopie, jeweils alle Unit-Tests ohne `stress.test.ts`:
  ```
  api.ts:164  now - RETENTION_DAYS * DAY_MS  ->  now - (RETENTION_DAYS / 10) * DAY_MS
  ℹ tests 282   ℹ pass 281   ℹ fail 0   (1 übersprungen)
  store.ts:290  WHERE updated < ? ORDER BY updated  ->  WHERE created < ? ORDER BY created
  node --test test/store.test.ts test/store-concurrency.test.ts test/api.test.ts test/abuse.test.ts
  ℹ tests 76   ℹ pass 75   ℹ fail 0
  ```
  Gegenprobe, dass die Methode trägt: Das Entfernen der Rundung des eigenen Orts auf 0,1° (`entry.ts:68`) fiel sofort auf (`match.test.ts:130`, „a person's own place is rounded“).
  Der gemergte PR #133 bringt einen Store-Test „a visit keeps a card out of the purge“; er deckt die zweite Mutation ab, sobald `main` eingeholt ist. Die Grenze in `api.ts` bleibt auch danach ungeprüft.
- Fix: In `test/api.test.ts` einen Test mit einem echten SQLite-Store: zwei Karten über die API anlegen, die `updated`-Spalte der einen auf `Date.now() - 181 Tage`, der anderen auf `- 179 Tage` setzen (eine dritte mit `created` vor 400 Tagen und `updated` von heute), dann eine neue `createApi`-Instanz mit einer Anfrage starten. Erwartet: nur die 181 Tage alte Karte ist weg. Der Test fällt bei beiden Mutationen oben.

### QA-02 Der E2E-Job der CI braucht 88 % seines Zeitlimits, und die Suite wächst jeden Tag
- Where: `.github/workflows/test.yml`, `e2e:` mit `timeout-minutes: 25`; `playwright.config.ts:10-12`, `workers: 1`, `retries: process.env.CI ? 1 : 0`
- Problem: Der Job baut die Seite und fährt alle Tests nacheinander mit einem Worker. Die Dauer stieg in zwei Tagen von 101 Tests in 11,9 min auf 138 Tests in 20,3 bis 21,4 min reiner Testzeit. Der ganze Job lief zuletzt 1.256 s und 1.319 s von 1.500 s. Ein einziger Retry eines langen Tests (der Hauptablauf `site.spec.ts:459` hat 480 s Limit, mehrere andere 240 s) oder ein langsamerer Runner reicht, damit GitHub den Job abbricht. Dann ist der Lauf rot, ohne dass ein Test rot war. Lokal stieg die Dauer derselben 120 Tests unter Last von 15,1 auf 22,7 min (+51 %).
- Why it matters: Ein abgebrochener E2E-Job blockiert jeden PR und jeden Merge, und er sagt nicht, welcher Test schuld ist. Der Retry versteckt dazu echte Flakes: Ein Test, der nur im zweiten Versuch grün wird, zählt als bestanden.
- Severity: high
- Proof: `gh run view <id> --json jobs`: Lauf 47528759306 (Merge von #133) `e2e success 1256 s`, Lauf 47526699893 (`team/train-3`) `e2e success 1319 s`. Zusammenfassungen aus den Logs: `101 passed (11.9m)`, `101 passed (14.9m)`, `120 passed (14.3m)`, `120 passed (17.1m)`, `120 passed (18.9m)`, `138 passed (20.3m)`, `138 passed (21.4m)`. Lokal: `120 passed (15.4m)` (Baseline) und `120 passed (22.8m)` (Lauf 2 unter Last). Frühere Abbrüche durch Zeit: Lauf 47222628327 auf `main`, „"Install app" appears only where it can work“, `Error: locator.click: Test ended.` in beiden Versuchen (seitdem mit `test.slow()`).
- Fix: In `test.yml` den Build einmal ausführen und `.next` als Artefakt weitergeben, die Tests per `matrix: shard: [1/3, 2/3, 3/3]` und `npx playwright test --shard=${{ matrix.shard }}` auf drei Jobs mit je eigenem Server verteilen (die Rate-Limits gelten je Server, also bleibt `workers: 1` pro Shard richtig). Zusätzlich die Schleifen über neun Sprachen in einem Test (`site.spec.ts:71`, `:241`, `:257`, `guides.spec.ts:49`) in je einen Test pro Sprache teilen, damit kein einzelner Test mit jeder neuen Sprache länger wird. Im Job einen Schritt ergänzen, der `flaky` aus dem JSON-Reporter liest und als Warnung ausgibt.

### QA-03 Die echte Texterkennung der Screenshots läuft in keinem Test
- Where: `e2e/site.spec.ts:1056`, `:1216`, `:1308`, `:1367`, `:1385`, `:1408` und `e2e/share.spec.ts`; `src/client/scan.ts`; `public/vendor/tesseract/`
- Problem: Alle sechs E2E-Tests, die ein Bild in das Formular geben, ersetzen `globalThis.Tesseract` durch eine Attrappe, die vorbereiteten Text zurückgibt, oder halten den Download an, bis er abgebrochen wird. Die Unit-Tests in `test/scan.test.ts` arbeiten mit fertigen Wortkästen. Nie geladen und ausgeführt werden im Browser: `tesseract.min.js`, der Worker, der WebAssembly-Kern unter der CSP (`'wasm-unsafe-eval'`, `worker-src 'self'`) und die Sprachmodelle `lang/*.traineddata.gz`.
- Why it matters: Die Screenshots sind der Hauptweg in das Produkt („screenshots read on the device“). Ein verschobener Vendor-Pfad, ein Update von Tesseract, ein kaputtes Modell oder eine Änderung der CSP, die den Worker blockiert, wären auf allen Geräten kaputt, und die Suite bliebe grün. Die Header-Tests prüfen nur, dass die CSP-Zeilen da sind, nicht, dass die Erkennung mit ihnen läuft.
- Severity: high
- Proof: `grep -n "globalThis.Tesseract" e2e/*.ts` ergibt sechs Treffer, die alle die Attrappe setzen. `grep -rn "traineddata\|worker.min.js" e2e/` trifft nur `site.spec.ts:1429`, und dort wird geprüft, dass sie **nicht** geladen werden. Es gibt kein Bild-Fixture im Repository (`ls test/fixtures e2e/fixtures`: beide fehlen). Das einzige Bild in den E2E-Tests ist ein PNG mit 1 × 1 Pixel (`site.spec.ts:1365`).
- Fix: Ein erfundener Twin-Screenshot (synthetisch gerendert, keine echten Personen) als `e2e/fixtures/twin-card.png`. Dazu ein Test in `e2e/site.spec.ts` ohne Attrappe: Bild wählen, auf das Ende der Erkennung warten, prüfen, dass Alter, Sternzeichen und erster Künstler im Formular stehen, dass keine Anfrage an einen fremden Ursprung ging und dass die Konsole keine CSP-Verletzung meldet. Der Test läuft in der CI einmal (Projekt `desktop`) und darf langsam sein (`test.slow()`).

### QA-04 Die CI prüft die Missbrauchsgrenzen nie auf Postgres
- Where: `.github/workflows/test.yml`, Job `postgres`, `- run: node --test test/store.test.ts test/store-concurrency.test.ts test/api.test.ts`
- Problem: Der Postgres-Job nimmt nur drei Dateien mit. `test/abuse.test.ts` startet die API aber über denselben Helfer `startApi` (`test/helpers/api-server.ts:24`), der bei gesetztem `TEST_DATABASE_URL` Postgres nimmt. Die 18 Tests dieser Datei (Karten pro Stunde, Mails pro Postfach, Prüffragen pro Karte, Meldungen pro Tag, Foto-Meldungen erst ab einem Tag Kartenalter) laufen in der CI deshalb nur auf SQLite. Auch die E2E-Tests laufen nur auf SQLite.
- Why it matters: `docs/architecture.md` sagt: „Rate limits are one counter row per key, updated by a single statement, which holds across instances“, und „CI runs the store and API tests on SQLite and on a real Postgres“. Genau die Grenzen gegen Missbrauch hängen an SQL, das sich zwischen den Dialekten unterscheiden kann (Upsert, Zeitvergleich mit `BIGINT`). Ein Fehler dort öffnet eine Grenze nur in Produktion.
- Severity: medium
- Proof: `grep -lE "startApi|openStore|helpers/database" test/*.ts` ergibt `abuse.test.ts api.test.ts store-concurrency.test.ts store.test.ts`; die Workflow-Zeile nennt nur drei davon.
- Fix: In `test.yml` die Zeile auf `node --test test/store.test.ts test/store-concurrency.test.ts test/api.test.ts test/abuse.test.ts` erweitern. Besser: Die Liste aus den Dateien ableiten, die `helpers/api-server.ts` oder `helpers/database.ts` importieren, damit eine neue Datei nicht wieder fehlt.

### QA-05 Dass das Schlüssel-Cookie nur über HTTPS geht, prüft kein Test
- Where: `src/server/api.ts:116`, `` const cookie = `${KEY_COOKIE}=${key}; Path=/; Max-Age=…; SameSite=Lax${secure ? '; Secure' : ''}`; `` mit `api.ts:538`, `publicUrl.startsWith('https:')`
- Problem: Alle API-Tests starten mit `publicUrl = 'http://localhost:4173'` (`test/helpers/api-server.ts:30`). Der Zweig mit `; Secure` läuft also nie. Der Cookie-Test `api.test.ts:1053` prüft mit `new RegExp(`^wat_key=${key}; Path=/; Max-Age=34560000; SameSite=Lax`)` nur den Anfang und würde ein fehlendes `Secure` nicht bemerken. Die E2E-Tests laufen über `http://localhost` und prüfen das Cookie nicht.
- Why it matters: Das Cookie trägt den privaten Schlüssel der Karte (400 Tage, nicht `HttpOnly`). Ohne `Secure` würde der Browser ihn auch über eine unverschlüsselte Verbindung schicken. `src/server/headers.ts` setzt kein `Strict-Transport-Security`, also hängt der Schutz an diesem einen Attribut.
- Severity: medium
- Proof: Mutation in der Kopie: `; Secure` aus `api.ts:116` entfernt, dann `node --test test/api.test.ts test/abuse.test.ts test/session.test.ts`: `ℹ tests 68  ℹ pass 68  ℹ fail 0`.
- Fix: In `test/api.test.ts` einen Server mit `startApi({ publicUrl: 'https://twin.example' })` starten, eine Karte anlegen und `set-cookie` exakt prüfen: `/^wat_key=[\w-]+; Path=\/; Max-Age=34560000; SameSite=Lax; Secure$/`. Für `http://` ebenso exakt ohne `Secure`.

### QA-06 Viele Zustände der Oberfläche öffnet kein Test
- Where: `src/components/*.tsx` (keine Coverage-Messung, siehe `01-baseline.md`); Abgleich der `data-*`-Attribute jeder Komponente mit `e2e/*.ts`
- Problem: Jede Ansicht hinter dem `#` wird mindestens einmal geöffnet (`#/me` 41-mal, `#/add` 21-mal, bis `#/peek`, `#/mail` und `#/edit` je einmal), auch die alten deutschen Adressen (Unit-Test `client.test.ts:226`). Innerhalb der Ansichten bleiben aber diese Zustände ohne E2E-Test:
  - `Candidates.tsx`: „Nicht ich“ (`data-cand-no`), die getippte Antwort auf die Prüffrage, eine falsche Antwort und die Sperre nach fünf Versuchen (429). Getestet ist nur der Fall, in dem die Antwort schon auf der eigenen Karte steht.
  - `MailAction.tsx`: Bestätigen und Abbestellen mit gültigem Code. Getestet ist nur ein ungültiger Code (`site.spec.ts:990`).
  - `ErrorBoundary.tsx`: Der Ersatzbildschirm nach einem Renderfehler wird nie ausgelöst. Er ist zudem fest auf Englisch („Something went wrong.“), auch unter `/de/` und den anderen Sprachen.
  - `CardAdmin.tsx`: Foto entfernen (`data-photo-remove`), ein durch Meldungen verstecktes Foto (`data-photo-hidden`), „Wer sieht das“ (`data-who-sees`), Karte auf anderem Gerät (`data-other-device`, `data-signed-in`).
  - `Flow.tsx`: „Standort verwenden“ (`data-locate`, Geolocation im Browser), der Hinweis auf fehlende Hinweise (`data-need-clue`), der schnelle Weg zu den eigenen Angaben (`data-quick-you`), zu große Bilder (`data-scan-size`).
  - `SavedStory.tsx`: „Nicht jetzt“ bei den Leuten (`data-people-no`), `data-need-both`, `data-way-back`, `data-ask-people`.
  - Weitere: Chat schließen (`Chat.tsx`, `data-chat-close`), Vergleich teilen (`Compare.tsx`, `data-cmpshare`), Geschichte erneut abspielen und sofort teilen (`Me.tsx`, `data-replay`, `data-sharenow`), ein Profil, das nicht mehr gelistet ist (`Profile.tsx`, `data-gone`), der Punkt „wartet“ an den Tabs (`HomeTabs.tsx`, `data-tab-waiting`; `Shell.tsx`, `data-waiting-count`), die Kurzansicht des Pulses (`Pulse.tsx`, `data-pulse-glance`).
- Why it matters: Das sind die Wege, auf denen Leute nein sagen, sich korrigieren oder nach einem Fehler weitermachen. Gehen sie kaputt, bleibt die Person stecken, und niemand merkt es vor der Rückmeldung.
- Severity: medium
- Proof: Skript über alle Komponenten (`grep -oE "data-[a-z-]+" <Komponente>` gegen `grep -q -- <attr> e2e/*.ts`), Ausgabe zum Beispiel `Candidates 1/ 2 ohne: data-cand-no`, `CardAdmin 9/14 ohne: data-other-device data-photo-hidden data-photo-remove data-signed-in data-who-sees`, `Flow 14/20 ohne: data-flow data-locate data-need-clue data-quick-you data-scan-size data-who`, `SavedStory 2/ 6 ohne: data-ask-people data-need-both data-people-no data-way-back`. `grep -n "ErrorBoundary\|went wrong" e2e/*.ts`: kein Treffer.
- Fix: Je ein E2E-Test für die drei wichtigsten Lücken: (1) Prüffrage mit getippter falscher, dann richtiger Antwort und „Nicht ich“; (2) Mail-Link mit gültigem Code für `do=ok` und `do=stop` (Code per API aus dem Outbox-Log oder über einen Test-Mailer holen); (3) Renderfehler per `page.addInitScript` erzwingen und den Ersatzbildschirm mit Reload-Knopf prüfen. Die Übersetzung des Ersatzbildschirms gehört zum Frontend-Audit. Für die Oberfläche eine Messung einführen: `page.coverage.startJSCoverage()` in einem Playwright-Fixture (Chromium, ohne neue Abhängigkeit) und die Byte-Abdeckung je Chunk als Artefakt ablegen.

### QA-07 Sieben der neun Sprachen werden nie interaktiv geöffnet
- Where: `e2e/*.ts`; `src/i18n/it.ts`, `nl.ts`, `pl.ts`, `tr.ts`
- Problem: Die Schleifen über alle Sprachen prüfen statische Seiten, die 404-Seite, die typische Karte der Startseite, die Fakten einer Twin-Karte auf 320 px, den Link zum Quellcode, „Calm background“ und die Ratgeber. Das Formular `#/add` öffnet nur Englisch, Deutsch (`/de/#/add?type`, Hauptablauf mit Person B) und Französisch (Klick aus dem Ratgeber). Leute, Nachrichten, Chat, Profil, Peek, Puls, Vergleich und Mail-Links laufen nur auf Englisch. Spanisch, Portugiesisch, Italienisch, Niederländisch, Polnisch und Türkisch sehen nie ein Formular, einen Chat oder eine Fehlermeldung. In den Unit-Tests werden 84 bis 87 % der Textfunktionen von `it`, `nl`, `pl` und `tr` nie aufgerufen (Coverage „funcs“: `tr.ts` 12,70 %, `it.ts` 14,29 %, `nl.ts` 14,29 %, `pl.ts` 15,63 %). `test/plurals.test.ts` prüft nur die Einzahl; die polnischen Formen für 2 bis 4 („few“) und ab 5 („many“) aus `pl.ts:6-9` prüft niemand.
- Why it matters: Eine Textfunktion, die bei bestimmten Zahlen falsch beugt, ein Platzhalter, der leer bleibt, oder ein Knopf, dessen Text das Layout sprengt, fällt nur in diesen Sprachen auf. Das sind die Sprachen, die erst am 4.12. dazukamen (#95, mit Typecheck-Bruch auf `main`, Lauf 47390282177).
- Severity: medium
- Proof: `grep -oE "['\`\"]/(de|es|pt|fr|it|nl|pl|tr)/" e2e/*.ts | wc -l` je Sprache: de 17, fr 10, es 3, pt 3, it 1, nl 1, pl 1, tr 1 (die einzelnen Treffer bei it/nl/pl/tr sind Weiterleitungs- oder Font-Prüfungen). Coverage-Tabelle in `test.log`.
- Fix: (1) Einen Unit-Test, der jede Textfunktion jeder Sprache mit den Zahlen 0, 1, 2, 5, 12, 22 und 101 aufruft und prüft, dass kein `undefined`, `NaN`, `{` oder leerer Text entsteht, und für Polnisch die erwartete Form bei 2, 5 und 22 festhält. (2) Den Hauptablauf „two people type in their cards …“ für eine zweite Person in einer wechselnden Sprache laufen lassen (zum Beispiel `pl`), statt nur `de`.

### QA-08 Kein Browser außer Chromium, und die CI prüft keine bekannten Lücken in Abhängigkeiten
- Where: `playwright.config.ts:18-21`, `projects: [{ name: 'desktop', … 'Desktop Chrome' }, { name: 'phone', … 'Pixel 7', grep: /@phone/ }]`; `.github/workflows/test.yml`
- Problem: Beide Projekte sind Chromium. Das Projekt `phone` führt nur die sieben mit `@phone` markierten Tests aus. Safari auf dem iPhone, der wichtigste Browser für Leute, die Spotify-Wrapped-Screenshots machen, wird nie gestartet; der Installationshinweis für iOS wird nur über einen geänderten User-Agent in Chromium geprüft (`site.spec.ts:273`). Firefox fehlt ebenso. `npm audit` läuft in keinem Job; `.github/dependabot.yml` schlägt nur wöchentliche Versionsupdates vor.
- Why it matters: WebGL-Szene, `createImageBitmap` und Zwischenablage für das Poster, `navigator.share`, Service Worker und WebAssembly verhalten sich in WebKit anders. Ein Fehler dort trifft vermutlich die Mehrheit der Telefone und fällt in keinem Test auf.
- Severity: medium
- Proof: `grep -c "@phone" e2e/*.ts`: `layout.spec.ts:4`, `site.spec.ts:3`, sonst 0. `grep -n "audit" .github/workflows/*.yml`: kein Treffer.
- Fix: In `playwright.config.ts` ein Projekt `{ name: 'iphone', use: { ...devices['iPhone 15'] }, grep: /@phone/ }` (WebKit), in der CI `npx playwright install --with-deps chromium webkit`. In `test.yml` einen Schritt `npm audit --audit-level=high --omit=dev` im Job `test`.

### QA-09 Der Mailversand über Resend und der Fehlerpfad 500 laufen in keinem Test
- Where: `src/server/mail.ts:226-233` (`fetch('https://api.resend.com/emails', …)`, `if (!res.ok) throw …`), `src/server/api.ts:541-543` (`console.error(e); return error(500, 'internal', 'Internal error');`)
- Problem: Alle Tests übergeben einen eigenen `send`. Wie der echte Mailer die Anfrage an Resend baut (Absender, Empfänger als Liste, HTML, Timeout von 8 s) und dass eine Antwort ohne `ok` als Fehler zählt, prüft niemand. Ebenso wenig, dass eine unerwartete Ausnahme als `500 internal` ohne Fehlertext beim Aufrufer ankommt.
- Why it matters: Mails sind der Weg, auf dem ein Twin zurückkommt, und „a mail that fails to send does use its slot“ hängt am Wurf in Zeile 231. Ein Fehler hier zeigt sich nur in Produktion, wo es keine Vorschau mit Mailversand gibt. Ein Fehlerpfad, der `e.message` zurückgibt, würde interne Details an Fremde geben.
- Severity: low
- Proof: Coverage `mail.ts | 95.42 | 92.68 | 78.57 | 226-233 235-237`, `api.ts | 99.48 | 94.51 | 95.08 | 541-543`.
- Fix: In `test/api.test.ts` (oder einer neuen `test/mail.test.ts`) `globalThis.fetch` ersetzen, `mailer({ key: 'k', from: 'Twin <a@example.com>' })` senden lassen und Adresse, Header und Body prüfen; eine Antwort 500 muss `Sending mail failed: 500` werfen. Für den 500-Pfad einen Store übergeben, dessen `sync` wirft, und `{ status: 500, code: 'internal', error: 'Internal error' }` erwarten.

### QA-10 Negative Prüfungen nach festen Wartezeiten und Zweige, die vom Zufall des Servers abhängen
- Where: `e2e/site.spec.ts:943`, `:969`, `:1402`, `:1428`, `:1626`; `e2e/share.spec.ts:92`, `:312`; `e2e/site.spec.ts:440` und `:449-451` (Helfer `addCard`); `test/scan.test.ts:427`
- Problem: Sieben Tests warten 500 bis 2.000 ms mit `waitForTimeout` und prüfen dann, dass etwas **nicht** passiert ist (keine zweite Anfrage, kein weiteres Bild gelesen, kein Modell geladen, keine fremde Anfrage). Unter Last kann das Unerwünschte erst nach der Wartezeit kommen; dann ist der Test grün, obwohl der Fehler da ist. `addCard` klickt „überspringen“ mit `click({ timeout: 1500 }).catch(() => {})` und entscheidet mit dem sofortigen `isVisible()`, ob es danach weitergeht oder schon zurückkehrt: Je nach Last und je nachdem, welche Karten andere Tests auf dem gemeinsamen Server hinterlassen haben (viele Tests nutzen „Sigur Rós“), prüft der Hauptablauf mehr oder weniger. `layout.spec.ts` und `a11y.spec.ts` löschen ihre Karten wieder, `site.spec.ts` und `share.spec.ts` nicht. `scan.test.ts:427` wartet 10 ms und verlangt dann mindestens fünf gestartete Downloads.
- Why it matters: Solche Tests werden nicht rot, wenn sie sollten, und das Verhalten hängt von der Reihenfolge der Specs ab. Belegt ist das in der CI: Lauf 47204329678 auf `main` („two people type in their cards …“, `element(s) not found` in beiden Versuchen) und PR #81 („one timing flake that passed alone on a fresh server“).
- Severity: low
- Proof: `grep -n "waitForTimeout" e2e/*.ts` (11 Treffer, davon die sieben oben vor einer Negativprüfung). In meinen Läufen blieben alle grün, auch unter Load average 85; der Fehler ist also ein fehlender Schutz, kein beobachteter Wechsel.
- Fix: Negativprüfungen an ein Ereignis binden statt an eine Zeit: zum Beispiel bei `:1402` auf das Ende des laufenden Bildes warten (`expect.poll(readCalls)` stabil über zwei Abfragen) und dann prüfen. In `addCard` explizit auf einen der beiden Zustände warten (`await expect(page.locator('[data-people-yes], [data-story="done"]').first()).toBeVisible()`) und jedem Test eigene Künstlernamen geben (wie `soloCard` in `share.spec.ts` mit `tag`). `site.spec.ts` und `share.spec.ts` räumen ihre Karten in `afterEach` auf wie `layout.spec.ts:36-40`.

### QA-11 Zufällige Mail-Codes können noch vier Prüfungen auf „keine Kartendaten“ rot machen
- Where: `test/api.test.ts:513`, `:846`, `:991`, `:1097`
- Problem: PR #127 reparierte einen Flake auf `main` (Lauf 47512795957): Der Unsubscribe-Code `6XtZgByEePM6m_bEaIFiIy286pxJZb7J` enthielt `bEa`, und `/Bea/i` schlug an. Repariert wurde nur `:210`. Vier andere Prüfungen durchsuchen weiter die ganze Mail samt Code (24 Zufallsbytes, Base64url, steht in Text und HTML), etwa `assert.doesNotMatch(JSON.stringify(mails), /secret|Trueno|Bea/)` (`:846`) oder `/Xavi|Neon Heron|Paper Orbit|Lyon|Berlin|Genre|321/` (`:1097`).
- Why it matters: Grob einer von tausend Läufen wird rot, ohne dass etwas kaputt ist. Wer das sieht, lernt, rote Läufe neu zu starten.
- Severity: low
- Proof: Rechnung: drei Zeichen in 64 möglichen pro Stelle, etwa 30 Stellen, Code dreimal in der Mail: `3 × 30 / 64³ ≈ 3,4 × 10⁻⁴` je Prüfung für `Bea` und `321`; die anderen Muster sind länger. Der echte Treffer steht im Log von Lauf 47512795957.
- Fix: Einen Helfer `withoutCodes(mail)` in `test/helpers/` anlegen, der `c=[\w-]+` ersetzt, und ihn in allen fünf Prüfungen benutzen.

### QA-12 Zwei der Versprechen sind nur durch Prüfungen auf den Quelltext abgesichert
- Where: `test/finders.test.ts:125-126`
- Problem: `assert.match(source('src/server/api.ts'), /const RETENTION_DAYS = 180;/ …)` und `assert.match(source('src/server/api.ts'), /createHash\('sha256'\)/ …)` lesen den Quellcode als Text. Sie sollen verhindern, dass der Ratgeber und der Code auseinanderlaufen, und das tun sie. Wer sie in der Tabelle „welcher Test schützt welches Versprechen“ zählt, überschätzt aber den Schutz: QA-01 zeigt, dass das Verhalten sich ändern kann, während der Text bleibt. Für den Hash gibt es indirekten Schutz (`api.test.ts:462`, `store.idByToken(hashOf(token))`), für die Frist nicht.
- Why it matters: Siehe QA-01.
- Severity: low
- Proof: Mutation aus QA-01, `finders.test.ts` blieb grün.
- Fix: Keine Änderung an diesen Tests; den Verhaltenstest aus QA-01 ergänzen. Zusätzlich in `test/store.test.ts` prüfen, dass die Spalte `token_hash` nach dem Speichern nicht den Schlüssel selbst enthält.

### QA-13 Die Zeitangaben für die Tests in `docs/architecture.md` stimmen nicht mehr
- Where: `docs/architecture.md`, Tabelle „Commands“: „`npm test` … (about a minute)“, „`npm run test:e2e` … (about 3 minutes)“
- Problem: Gemessen sind 3,7 bis 9,2 min für `npm test` (davon über 200 s allein `test/stress.test.ts`) und 15 bis 23 min für die E2E-Suite, in der CI über 20 min.
- Why it matters: Wer nach der Doku plant, bricht Läufe für hängend ab oder führt die E2E-Suite gar nicht aus.
- Severity: low
- Proof: Tabelle „Läufe zur Flakiness“ oben.
- Fix: Die Zeilen auf „about 4 minutes, most of it the stress test“ und „15 to 20 minutes“ ändern und `node --test $(ls test/*.test.ts | grep -v stress)` als schnellen Lauf nennen.

### QA-14 Kleinere ungetestete Logik
- Where: `scripts/prebuild.ts:85-95`; `src/client/invite.ts:33-55`; `src/client/recognition.ts:149-167`; `src/client/story.ts:27-40`; `src/client/hash-route.ts:40-56`; `src/client/scenes.ts` (28 % der Funktionen)
- Problem: Diese Teile laufen nur im Browser oder beim Build und haben keinen Unit-Test. Bis auf einen deckt sie ein E2E-Test mit ab. Ungeschützt ist: Ein Build ohne `PUBLIC_URL` (Vorschau) muss eine alte `sitemap.xml` löschen (`prebuild.ts:88`); die E2E-Tests bauen immer mit Adresse. Für den Rest gilt: Das Poster als PNG in die Zwischenablage (`invite.ts`) läuft nur in `share.spec.ts` und nur in Chromium, und der Hinweis „That's me hat übernommen“ (`recognition.ts`) und „Geschichte schon gesehen“ (`story.ts`) laufen nur indirekt.
- Why it matters: Eine Vorschau mit Sitemap meldet Suchmaschinen Adressen einer geschützten Vorschau. Der Rest ist Komfort.
- Severity: low
- Proof: Coverage-Tabelle in `test.log`.
- Fix: In `test/content.test.ts` den Hauptteil von `prebuild.ts` als Funktion aufrufen, einmal mit und einmal ohne Adresse, und prüfen, dass `sitemap.xml` im zweiten Fall fehlt.

## Routen der API und welcher Test bricht

| Route | Test, der bei einem Fehler rot wird |
|---|---|
| `GET /api/health` | `api.test.ts` „Health: answers only while the database answers …“ |
| `GET /api/where` | `api.test.ts:1066` „where: hands the connection's country back …“ |
| `POST /api/entries` | `api.test.ts` „API: add a card, get matched …“, `abuse.test.ts` (30 pro Stunde), viele E2E |
| `POST /api/peek` | `api.test.ts` (drei Tests: Schwelle, Ununterscheidbarkeit, 30 pro Stunde), `site.spec.ts:1724` |
| `GET /api/pulse` | `api.test.ts` „Pulse: public data is only a count and coarse 5° cells …“, `layout.spec.ts:128` |
| `POST /api/count` | `api.test.ts` „Counters: only the three funnel steps …“. Der Code nimmt vier Ereignisse an (`EVENTS = ['start', 'saved', 'match', 'chat']`, `api.ts:33`), der Test schickt nur drei; dass `chat` gezählt wird, prüft niemand. |
| `POST /api/mail` | `api.test.ts` „Email notifications …“; im Browser nur mit ungültigem Code (QA-06) |
| `GET`/`PUT`/`DELETE /api/me` | `api.test.ts`, `abuse.test.ts` (10 Speicherungen pro Stunde), `site.spec.ts:582`, `:1580` |
| `PUT /api/me/email` | `api.test.ts`, `abuse.test.ts` (Mail-Grenzen), `site.spec.ts:1485`, `:1521` |
| `POST /api/me/verdict` | `api.test.ts` „the chat only after two yeses“, `site.spec.ts:459` |
| `POST /api/me/chat` | `api.test.ts` „Chat: only between connected twins …“, `chat.test.ts`, `a11y.spec.ts:155` |
| `POST /api/me/block` | `api.test.ts`, `site.spec.ts:564` |
| `POST /api/me/candidate` | `api.test.ts`, `abuse.test.ts` (Grenze je Karte), `site.spec.ts:1192` |
| `POST /api/me/people` | `api.test.ts:470ff`, `abuse.test.ts:22`, `site.spec.ts:611`, `:699` |
| `POST /api/me/profile` | `api.test.ts`, `site.spec.ts:699` |
| `PUT`/`DELETE /api/me/photo` | `abuse.test.ts` „photo: only a whole JPEG or WebP …“, `site.spec.ts:776`; `DELETE` nur per API, nicht über den Knopf (QA-06) |
| `PUT /api/me/visible` | `api.test.ts` „people: … switching off and on“ |
| `PUT /api/me/bio` | `api.test.ts:89`, `abuse.test.ts:251`, `site.spec.ts:764`. Fehlt wie `GET /api/where` in der API-Tabelle von `docs/architecture.md`. |
| `POST /api/me/hello` | `api.test.ts`, `abuse.test.ts`, `site.spec.ts:611` |

Jede Route hat einen Test. `api.ts` hat 99,48 % Zeilen; offen ist nur der 500-Pfad (QA-09).

## Versprechen aus `docs/architecture.md` und welcher Test bricht

| Versprechen | Schutz |
|---|---|
| Screenshots verlassen das Gerät nicht | `site.spec.ts:1048` (keine POST-Anfrage mit Bild), CSP in `site.spec.ts:93` und `content.test.ts:270`. Die echte Erkennung läuft nie (QA-03). |
| Keine Konten, Schlüssel nur als SHA-256 | indirekt `api.test.ts:462` (`idByToken(hashOf(token))`); Cookie `api.test.ts:1053`, ohne `Secure` (QA-05) |
| Karten nur sichtbar mit Zustimmung | `people.test.ts`, `api.test.ts` „people: both directions …“, `site.spec.ts:611` |
| Peek zeigt keine Karte | `api.test.ts` (drei Peek-Tests), `site.spec.ts:1724` |
| Eigener Ort grob (0,1°) | `match.test.ts:130` (per Mutation bestätigt) |
| Kontakt erst nach zwei Ja | `api.test.ts` „the chat only after two yeses“, `site.spec.ts:459` |
| Chat bleibt zwischen den beiden | `chat.test.ts`, `api.test.ts` „Chat: … gone on block or deletion“ |
| Nichts bleibt für immer (180 Tage) | **kein Verhaltenstest** (QA-01) |
| E-Mail nur nach Zustimmung, ohne Kartendaten | `api.test.ts` „Email notifications …“, „Email: a later card …“, `abuse.test.ts` (Grenzen) |
| Kein Tracking, zwei Cookies | `site.spec.ts:93` (Header), `share.spec.ts` (keine fremde Anfrage), `api.test.ts:1053` |
| Sprachwahl für `/` | `language.test.ts`, `site.spec.ts:297` (Proxy mit Land, Sprache, Cookie, Crawler) |
| Limits gegen Missbrauch (Tabelle) | `abuse.test.ts` für jede Zeile; in der CI nur auf SQLite (QA-04) |

## Checked and fine
- Kein `test.only`, `test.skip`, `fixme` oder `todo` in `test/` und `e2e/`. Der eine übersprungene Test (`Postgres: the server dropping an idle connection …`) ist an `TEST_DATABASE_URL` gebunden und läuft im CI-Job `postgres`. `forbidOnly` ist in der CI an.
- Unit-Tests: keine Abhängigkeit von der Reihenfolge gefunden. Jede Datei, die einen Store öffnet, nimmt `:memory:` oder ein eigenes Postgres-Schema (`test/helpers/database.ts`). Die festen Wartezeiten in `store-concurrency.test.ts` variieren nur den Zeitpunkt und verlangen in jedem Fall dasselbe Ergebnis.
- Die Prüfungen auf Datenschutz in Antworten der API sind scharf: Sie suchen konkrete Werte (`'"lat"'`, `'174.76'`, `'Kira Twin Two'`) im ganzen JSON (`api.test.ts:712`, `people.test.ts:48`, `:153`).
- Die Rundung des eigenen Orts, die Schwelle von drei Karten bei Peek und `/api/pulse`, die Verteilung des Mail-Limits auf Postfächer und IPv6-/64 sind per Test geschützt; die Rundung zusätzlich per Mutation geprüft.
- Das Poster: Dass nichts über den Besitzer darauf landet, prüft `poster.test.ts:48` an den Daten, aus denen es gezeichnet wird, und `share.spec.ts:268` an den gezeichneten Texten bei ausgeschalteten Hinweisen.
- Die Unit-Suite lief dreimal grün, auch unter starker Last. Kein Test brauchte unter Last mehr als die Hälfte seines Limits (am knappsten `guides.spec.ts:41` mit 46 von 120 s).
- In acht erfolgreichen CI-Läufen vom 5.12. (`main` und PRs) meldete Playwright keinen Test als `flaky` (keiner wurde erst im Retry grün).

## Not verified
- Die Tests auf Postgres: `TEST_DATABASE_URL` ist lokal nicht gesetzt. Laut CI (Job `postgres`, 37 bis 45 s) sind `store`, `store-concurrency` und `api` dort grün; `abuse.test.ts` auf Postgres hat niemand laufen lassen (QA-04).
- Ob `test/scan.test.ts:427` (10 ms Wartezeit) auf einem langsamen Runner rot wird: In drei Läufen, zwei davon unter Last, blieb er grün.
- Die Wirkung der PRs #119, #121, #122, #124, #125 und #133 auf die Lücken: Laut `gh pr view` sind #119, #121, #122, #124 und #125 inzwischen geschlossen und #133 gemergt. Ihre Diffs wurden nur nach Stichworten durchsucht (`RETENTION`, `purge`, `Secure`, `abuse.test`, `Tesseract`, `shard`, `data-cand-no`, `ErrorBoundary`, `data-photo-remove`, `data-locate`, `mailgo`); getroffen haben nur #122 und #133 (Store-Test zum Besuch, siehe QA-01). Keiner ändert `test.yml` oder `playwright.config.ts`.
- Ein zweiter E2E-Lauf ohne Last: Der zweite Lauf lief unter Load average 40 bis 85 neben `npm test`; der erste (Baseline) ohne Last.
