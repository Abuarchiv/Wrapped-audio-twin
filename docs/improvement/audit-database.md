# Audit: Datenbank (2026-12-05, Commit e3e28d2, Quelltext gleich `origin/main` 0132d91)

Geprüft wurde der Stand 0132d91. Während des Audits wurde #133 (Merge-Zug mit #119, #121, #122, #124, #125) nach
`main` gemergt (1b15a60). Jeder Befund unten wurde zusätzlich gegen 1b15a60 geprüft (mit `git archive origin/main` in
das Scratch-Verzeichnis entpackt, nichts im Checkout geändert); wo sich dort etwas ändert, steht es dabei.
Alle Beweisskripte liegen in `/private/tmp/claude-501/s/958326891779/scratchpad/db/`. Postgres-Messungen liefen
gegen ein lokales PostgreSQL 17.12 (Homebrew-Binärdateien, Datenverzeichnis im Scratch-Verzeichnis, Locale
`en_US.UTF-8`, Unix-Socket, keine Netzwerklatenz). Andere Auditoren nutzten die CPU gleichzeitig: Zeiten sind als
Größenordnung zu lesen, jede wurde dreimal gemessen.

## Zusammenfassung

Die Datenbank verliert keine Karten, aber an drei Stellen verletzt sie Zusagen oder den Hauptablauf: Eine E-Mail-Adresse
überlebt das Löschen ihrer Karte und eine Abmeldung wird rückgängig gemacht, wenn gleichzeitig eine Mail an sie
unterwegs ist (DB-01). Der tägliche Purge läuft innerhalb einer Nutzeranfrage und dauert bei 10.000 Karten 17 bis 80
Sekunden (DB-02), und Schreibvorgänge mit dem alten Zeitstempel einer so lange wartenden Anfrage sehen andere Instanzen
nie (DB-03). Ein Fehler nach dem INSERT einer neuen Karte hinterlässt eine Karte ohne Schlüssel, die nach dem erneuten
Speichern den Twin der Person verdeckt (DB-04).
Zählung: 1 kritisch, 3 hoch, 1 mittel, 3 niedrig.

## Befunde

### DB-01 Eine Mail im Versand schreibt die ganze `mail`-Zeile zurück: Adresse überlebt das Löschen, Abmeldung wird aufgehoben
- Wo: `src/server/api.ts:228` `await store.setMail({ ...row, told: [...kept, mark, ...(maybe ? [day] : [])].join(' ').trim() });`
  nach `src/server/api.ts:227` `if (!(await trySend(mailText(u.lang, kind, publicUrl, row.code, row.email)))) return false;`,
  und `src/server/store.ts:386` `'INSERT INTO mail VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET email = excluded.email, code = excluded.code, ok = excluded.ok, asked = excluded.asked, told = excluded.told'`.
  Dasselbe Muster in `syncMail`: `src/server/api.ts:199` `await store.setMail({ ...m, asked: now });` nach dem Versand.
- Problem: `tell()` liest die Zeile, wartet auf den Mailversand (eine HTTP-Anfrage an den Mail-Anbieter) und schreibt
  danach die zuvor gelesene Zeile als Upsert vollständig zurück. Was in dieser Zeit passiert, wird überschrieben:
  1. Die Person löscht ihre Karte (`DELETE /api/me`): `removeMany` löscht `mail`, der Upsert legt die Zeile mit
     Adresse und `ok = 1` neu an. Keine Karte verweist mehr darauf, der Purge wählt nur Karten aus `entries`
     (`src/server/store.ts:290`), also wird die Adresse nie mehr gelöscht.
  2. Die Person klickt „Abmelden“ (`POST /api/mail` mit `action: 'stop'`): `delMail` und `email: null` auf der Karte,
     dann stellt der Upsert die bestätigte Anmeldung wieder her. `tell()` prüft nur `row.ok`, nicht `u.email`
     (`src/server/api.ts:207`), also gehen weitere Mails an die abgemeldete Adresse, bis die Person ihre Karte
     selbst wieder speichert.
  Auslöser ist jede Aktion eines anderen Menschen, die der Person eine Mail schickt (neue passende Karte, Ja, Hallo,
  Chatnachricht), zeitgleich mit Löschen oder Abmelden. Das Fenster ist die Versanddauer der Mail.
- Warum es zählt: „Nothing is kept forever … or at once by its owner“ und „Email is opt-in“ (`docs/architecture.md`,
  Tabelle der Zusagen) sind gebrochen. Die gespeicherte Adresse ist das einzige direkt identifizierende Datum im System.
- Schweregrad: kritisch
- Beweis: `node unsubscribe-race.ts` (Mailer hält die Mail an Ana an, währenddessen meldet sie sich ab):
  ```
  stop -> { state: 'stopped' }
  after stop: card email = null | mail row = null
  after the held mail went out: mail row = {"id":"4f5f…","email":"ana@example.org","code":"sm5s…","ok":1,…}
  mails to ana@example.org after the stop: [ 'Wrapped Audio Twin: Die andere Hälfte hat Ja gesagt' ]
  ```
  `node delete-race.ts` (dasselbe mit `DELETE /api/me`, danach ein Purge aller Karten):
  ```
  DELETE /api/me -> 200
  after the held mail went out: {"entries":0,"mail":[{"id":"abff…","email":"ana@example.org","ok":1}]}
  after a purge of every card: {"entries":0,"mail":[{"id":"abff…","email":"ana@example.org","ok":1}]} | cards left: 0
  ```
  Beide Skripte zeigen auf 1b15a60 dieselbe Ausgabe.
- Fix: In `src/server/store.ts` zwei schmale Methoden statt `setMail` nach dem Versand:
  `UPDATE mail SET told = ? WHERE id = ? AND code = ? AND ok = 1` für `tell()` und
  `UPDATE mail SET asked = ? WHERE id = ? AND code = ?` für `syncMail()`. Ohne INSERT kann keine gelöschte Zeile
  zurückkommen, und eine geänderte Adresse hat einen neuen Code, sodass das UPDATE dann nichts trifft. `setMail`
  bleibt nur für das Anlegen in `syncMail` vor dem Versand. Test in `test/api.test.ts`: ein Mailer, der die Mail an
  Ana bis zu einem Signal festhält (wie in `unsubscribe-race.ts`); währenddessen `DELETE /api/me` bzw. „stop“;
  danach muss `SELECT COUNT(*) FROM mail WHERE id = ?` 0 sein und nach einem weiteren Ja keine Mail an die Adresse
  gehen. Heute schlägt der Test fehl.

### DB-02 Der tägliche Purge läuft in einer Nutzeranfrage und braucht bei 10.000 Karten 17 bis 80 Sekunden
- Wo: `src/server/api.ts:162-165`
  `if (now - lastPurge > DAY_MS) { lastPurge = now; try { await store.purge(now - RETENTION_DAYS * DAY_MS); } …`
  (vor dem Routing, also in jeder Route außer `/api/health`), `src/server/api.ts:154` `let lastPurge = 0;`,
  `src/server/store.ts:261` `const pairs = batch.map(() => 'pair LIKE ? OR pair LIKE ?').join(' OR ')` und
  `src/server/store.ts:264` `for (const table of ['messages', 'flags', 'hellos', 'verdicts']) await db.all(\`DELETE FROM ${table} WHERE ${pairs}\`, like);`
- Problem: Ein Purge-Lauf nimmt bis zu 2.000 Karten (`PURGE_SLICE`) in Stapeln zu 100. Jeder Stapel löscht in vier
  Tabellen (auf 1b15a60 fünf, `advances` kam dazu) mit 200 `LIKE`-Mustern, davon 100 mit führendem `%`. Kein Index
  kann das bedienen; auf Postgres mit `en_US`-Collation nicht einmal die Präfix-Hälfte. Jede Tabelle wird pro Stapel
  komplett gelesen und jede Zeile gegen 200 Muster geprüft. Die Anfrage, die zufällig den Purge auslöst, wartet auf den
  ganzen Lauf. `lastPurge` gilt pro Prozess und startet bei 0: jede kalte Serverless-Instanz purgt bei ihrer ersten
  Anfrage, mehrere Instanzen nehmen sich dieselben 2.000 ältesten Karten gleichzeitig vor. Jeder Stapel ruft außerdem
  `bump()` auf (20 neue Revisionen pro Lauf), sodass alle anderen Instanzen 20-mal neu synchronisieren.
- Warum es zählt: Heute gibt es keinen Rückstand (1.531 Karten, alle aus den ersten Dezembertagen,
  `docs/improvement/01-baseline.md`). Diese Kohorte läuft aber im Juni 2027 am selben Tag ab (auf 1b15a60 zählt ein
  Besuch als Änderung, das verschiebt nur die Karten, die noch geöffnet werden). Ab dann wartet die erste Anfrage jeder
  Instanz und jedes Tages Dutzende Sekunden auf ihre Karte, und auf Vercel kann die Funktion vorher abbrechen (siehe
  „Nicht verifiziert“). Ein abgebrochener Lauf setzt `lastPurge` nicht zurück, er hinterlässt nur halbe Stapel.
- Schweregrad: hoch
- Beweis: `node purge.ts pg 10000` und `node purge.ts sqlite 10000` (10.000 Karten über 400 Tage verteilt, also etwa
  5.500 älter als 180 Tage; 50.000 hellos, 20.000 Nachrichten, 5.000 flags; jeder Lauf ist ein `store.purge`):
  ```
  pg:     run 1: removed 2000 cards in 79816 ms, 163 statements, 20 rev reads/bumps
          run 2: removed 2000 cards in 34418 ms
          run 3: removed 1506 cards in 17503 ms
  sqlite: run 1: removed 2000 cards in 81099 ms
          run 2: removed 2000 cards in 47770 ms
          run 3: removed 1488 cards in 18863 ms
  ```
  Plan eines Stapels auf Postgres (`node plans.ts pg 10000`): `Parallel Index Only Scan using hellos_pkey on hellos …
  Filter: ((pair ~~ '…:%'::text) OR (pair ~~ '%:…'::text) OR …)`, 680 bis 860 ms für eine Tabelle; SQLite: `SCAN hellos`,
  2,0 bis 4,0 s.
- Fix: (1) Den Purge aus dem Anfragepfad nehmen: eine eigene Route, die der tägliche Vercel-Cron aufruft. #134 legt
  einen täglichen Cron an, ruft aber `/api/health` auf, das vor dem Purge antwortet (`src/server/api.ts:160`), und
  löscht deshalb nichts. (2) Die Paar-Suche indexierbar machen, in beiden Dialekten mit demselben SQL:
  `CREATE INDEX IF NOT EXISTS hellos_a ON hellos (substr(pair, 1, 36))` und `… hellos_b ON hellos (substr(pair, 38))`
  (ebenso für `messages`, `flags`, `verdicts`, `advances`) und `WHERE substr(pair, 1, 36) IN (…) OR substr(pair, 38) IN (…)`.
  Gemessen (`node exprindex.ts`, 100 Karten-IDs gegen 50.000 hellos): Postgres 2 bis 3 ms statt 580 bis 840 ms, SQLite
  0,7 ms statt 1,4 bis 2,4 s, beide Pläne nutzen den Index (`BitmapOr` / `MULTI-INDEX OR`). Voraussetzung: IDs sind
  36 Zeichen lange UUIDs (`randomUUID()`, `src/server/api.ts:304`); die Tests in `test/store.test.ts` verwenden kurze
  IDs und müssten UUIDs bekommen. (3) Ein `bump()` pro Lauf statt pro Stapel. Test in `test/store.test.ts`:
  `EXPLAIN QUERY PLAN` der Löschanweisung muss `USING INDEX` enthalten; Test in `test/api.test.ts`: `GET /api/me`
  ruft `store.purge` nicht auf (Spion auf dem Store). Beide schlagen heute fehl.

### DB-03 Schreibzeitpunkt ist der Beginn der Anfrage: eine Änderung nach langer Wartezeit sehen andere Instanzen nie
- Wo: `src/server/api.ts:157` `const now = Date.now();`, verwendet in `store.update(…, now)` und
  `store.setVerdict(…, now)`; `src/server/store.ts:211`
  `await pull(cache, marks, marks.cards - OVERLAP_MS, marks.verdicts - OVERLAP_MS);` mit `src/server/store.ts:58`
  `const OVERLAP_MS = 120_000;` und `src/server/store.ts:212-218` (ein voller Neuladen wird nur ausgelöst, wenn die
  Zahl der Karten nicht stimmt).
- Problem: Der inkrementelle Abgleich liest nur Zeilen mit `updated` (bzw. `at`) ab „neuester gesehener Wert minus
  120 s“. Der Kommentar an `OVERLAP_MS` begründet die 120 s mit abweichenden Uhren. Der Zeitstempel einer Änderung ist
  aber `now` vom Beginn der Anfrage, und zwischen Beginn und Schreiben liegt der Purge aus DB-02. Dauert er länger als
  120 s und hat eine andere Instanz inzwischen eine neuere Karte gesehen, liest sie die Änderung nie: Ein `update`
  ändert die Zahl der Karten nicht, also folgt auch kein voller Neuladen. Für Verdicts gibt es überhaupt keine
  Gegenprüfung. Der Stand bleibt falsch, bis die Instanz kalt neu startet. Mit #124 (auf 1b15a60) meldet die Instanz
  dazu dieselbe `rev` wie alle anderen, also auch „unchanged“.
- Warum es zählt: „Show me to people like me“ aus (`PUT /api/me/visible`) oder ein Block (`confirm 0`) gilt dann auf
  den anderen Instanzen nicht, die Person bleibt dort gelistet bzw. verbunden. Ab wann der Purge 120 s überschreitet,
  ist nicht gemessen: bei 10.000 Karten waren es bis zu 80 s, die Dauer wächst mit der Größe von `hellos` und
  `messages`.
- Schweregrad: hoch
- Beweis: `node stale-now.ts` (zwei Stores auf einer SQLite-Datei; X schreibt mit einem `now`, das 150 s hinter einer
  zwischenzeitlich gespeicherten Karte liegt):
  ```
  X sees ana visible = false
  Y sees ana visible = true (rev 3 )
  X has the block: 0 | Y has it: no | Y cards 5 (all seen), Y still thinks ana visible = true
  ```
  Gleiche Ausgabe auf 1b15a60.
- Fix: In `src/server/store.ts` den Zeitstempel für `entries.updated` und `verdicts.at` beim Schreiben selbst nehmen
  (`Date.now()` in `update`, `insert` und `setVerdict`), nicht den der Anfrage; zusammen mit DB-02 (Purge aus der
  Anfrage) schließt das die Lücke. Test in `test/store-concurrency.test.ts`: das Szenario von `stale-now.ts` über die
  API-Schicht (eine Anfrage, deren Store-Aufrufe 150 s „später“ erfolgen, simuliert über `mock.timers`); die zweite
  Instanz muss `visible: false` und den Block sehen.

### DB-04 Ein Fehler nach dem INSERT einer neuen Karte: 500 ohne Schlüssel, die Karte bleibt und verdeckt nach dem zweiten Versuch den Twin
- Wo: `src/server/api.ts:305-308`
  `await store.insert(id, hash(token), entry, now);` dann `const u: StoredEntry = { ...entry, id }, mail = await syncMail(u);`
  dann `await tellLinks(u);` dann `return reply(201, { token, mail });`
- Problem: Zwischen INSERT und Antwort laufen noch mehrere Anweisungen (`bump`, `mail`-Lesen, `allow`, `setMail`, je
  Mail in `tellLinks` weitere `mail`- und `limits`-Zugriffe). Scheitert eine davon (z. B. der Pool-Timeout von 6 s,
  `src/server/store.ts:100`), antwortet die API mit 500, und der Schlüssel geht verloren. Die Karte bleibt 180 Tage
  gespeichert und wird gefunden. Wer es erneut versucht, legt eine zweite, gleiche Karte an. Mit zwei gleichen Karten
  ist der Treffer für die Person nicht mehr eindeutig.
- Warum es zählt: Die Person sieht ihren Twin nicht, obwohl er da ist, und der Twin sieht zwei Verbindungen, von denen
  eine nie antworten kann.
- Schweregrad: hoch
- Beweis: `node orphan-card.ts` (Treiber, der einmal bei `SELECT * FROM mail` mit einem Verbindungsfehler abbricht):
  ```
  POST /api/entries -> 500 {"error":"Internal error","code":"internal"} | cards stored: 1
  Bea's links: 1 (to the card nobody holds a key for)
  after the retry: cards 3 | Ana's links: 0 candidates: 0 | Bea's links: 2 candidates: 0
  ```
  Gleiche Ausgabe auf 1b15a60.
- Fix: In `src/server/api.ts` nach dem INSERT nichts mehr die Antwort verhindern lassen: `syncMail` und `tellLinks` in
  `try/catch`, bei Fehler `reply(201, { token, mail: 'failed' })`. Test in `test/api.test.ts`: derselbe Treiber wie im
  Skript; erwartet 201, und `GET /api/me` mit dem Schlüssel liefert 200.

### DB-05 Jede Abfrage „Paare einer Person“ liest die ganze Tabelle, `GET /api/me` macht das fünfmal, zwei davon doppelt
- Wo: `src/server/store.ts:302` (`hellos`), `:322` (`flags`), `:375` (`unread`), `:379` (`lastMessages`) mit
  `pair LIKE ? OR pair LIKE ?`; `src/server/store.ts:23` (`REPORTS`: `f.pair LIKE p.id || ':%' OR f.pair LIKE '%:' || p.id`,
  die Tabelle `flags` hat keinen einzigen Index); doppelte Aufrufe in `src/server/api.ts:374`
  (`unread: await store.unread(id), chats: await chats(u)`) und `src/server/api.ts:264`
  (`await Promise.all([store.unread(u.id), store.lastMessages(u.id), store.hellos(u.id)])`), dazu `people()` mit
  `store.hellos` (`src/server/api.ts:256`). Auf 1b15a60 ebenso: `api.ts:478` und `api.ts:319`.
- Problem: `GET /api/me` schickt 8 Anweisungen; fünf davon sind vollständige Scans über `hellos` oder `messages`,
  `unread` und `hellos` laufen je zweimal mit denselben Parametern. Die Seite fragt alle 20 bzw. 60 s erneut
  (`LIVE_MS`/`ALONE_MS` in `src/components/Me.tsx`), auch #124s Antwort „unchanged“ führt alle fünf aus.
  `thumbs()` prüft für jedes angezeigte Foto mit einem korrelierten Unterabfrage-Scan über `flags`.
  #124 beschleunigt nur die Suche im Speicher, kein SQL.
- Warum es zählt: Die Kosten wachsen mit der Größe der Tabellen mal der Zahl offener Seiten. Bei 50.000 hellos und
  20.000 Nachrichten kostet ein Scan auf Postgres 5 bis 15 ms, eine Personenliste mit 30 Fotos und 5.000 flags 43 bis
  160 ms.
- Schweregrad: mittel
- Beweis: `node count.ts` (Treiber zählt Anweisungen, wie `test/store-concurrency.test.ts` ihn einwickelt):
  ```
  GET /api/me  -> 200: 8 statements
    SELECT v FROM meta WHERE k = 'rev'
    SELECT id FROM entries WHERE token_hash = ?
    SELECT * FROM mail WHERE id = ?
    SELECT pair, person, state FROM hellos WHERE pair LIKE ? OR pair LIKE ?
    SELECT pair, COUNT(*) AS n FROM messages WHERE (pair LIKE ? OR pair LIKE ?) AND sender <> ? AND seen IS NULL …
    SELECT pair, COUNT(*) AS n FROM messages WHERE (pair LIKE ? OR pair LIKE ?) AND sender <> ? AND seen IS NULL …
    SELECT m.* FROM messages m WHERE (m.pair LIKE ? OR m.pair LIKE ?) AND m.at = (SELECT MAX(l.at) …
    SELECT pair, person, state FROM hellos WHERE pair LIKE ? OR pair LIKE ?
  POST /api/me/people {} -> 200: 4 statements
  POST /api/me/chat (lesen) -> 200: 4 statements; (senden) -> 8 statements
  ```
  Pläne (`node plans.ts pg 10000`): `Seq Scan on hellos … Filter: ((pair ~~ '…:%'::text) OR (pair ~~ '%:…'::text))`,
  `Seq Scan on messages`, `Seq Scan on flags f` in `SubPlan 1` von `thumbs`. Zeiten Postgres: hellos 9 bis 16 ms,
  unread 7 bis 14 ms, thumbs(30) 96 bis 160 ms. Mit Index auf beiden Hälften von `flags.pair` (`node reports.ts`)
  sinkt `thumbs` auf Postgres von 43 bis 62 ms auf 2,2 bis 2,7 ms. Auf SQLite bringt derselbe Index dort nichts
  (112 bis 263 ms), dort baut der Planer für jede Abfrage einen automatischen Index (`AUTOMATIC PARTIAL COVERING INDEX`).
- Fix: Die Ausdrucksindizes aus DB-02 auf `hellos`, `messages` und `flags` und die Abfragen auf
  `substr(pair, 1, 36) = ? OR substr(pair, 38) = ?` umstellen; in `src/server/api.ts` `chats(u, unread, said)` die
  schon gelesenen Werte übergeben statt sie erneut zu lesen. Test in `test/api.test.ts`: Anweisungszähler wie in
  `count.ts`, `GET /api/me` höchstens 6 Anweisungen und keine mehrfach; schlägt heute mit 8 fehl.

### DB-06 Der inkrementelle Abgleich liest `verdicts` nach `at`, dafür gibt es keinen Index
- Wo: `src/server/store.ts:199` `'SELECT pair, person, confirm, share, at FROM verdicts WHERE at >= ?'`; die DDL
  (`src/server/store.ts:25-54`) hat keinen Index auf `verdicts (at)`. Auf 1b15a60 kommt
  `SELECT a.pair, a.person FROM advances a JOIN verdicts v … WHERE v.at >= ?` dazu.
- Problem: Jede Instanz führt das bei jeder Anfrage nach einer fremden Änderung aus, also als vollständigen Scan.
- Warum es zählt: Kosten pro Abgleich wachsen mit allen je abgegebenen Entscheidungen statt mit den neuen.
- Schweregrad: niedrig
- Beweis: Postgres, 200.000 Verdicts, Abfrage der letzten 120 s: ohne Index 28 bis 45 ms (`Gather`, paralleler
  Seq Scan), mit `CREATE INDEX … ON verdicts (at)` 1,1 bis 4,1 ms (`Index Scan using tmp_v_at`).
- Fix: `'CREATE INDEX IF NOT EXISTS verdicts_at ON verdicts (at)'` in der DDL von `src/server/store.ts`. Test in
  `test/store.test.ts`: `EXPLAIN QUERY PLAN` der Abfrage enthält `USING INDEX verdicts_at`.

### DB-07 Es gibt keinen Weg, eine Spalte hinzuzufügen, und die Dialekte verhalten sich danach verschieden
- Wo: `src/server/store.ts:185` `for (const s of DDL) await db.all(s);` (nur `CREATE … IF NOT EXISTS`) und die
  positionsbasierten Inserts ohne Spaltenliste, z. B. `src/server/store.ts:279` `'INSERT INTO entries VALUES (?, ?, ?, ?, ?)'`,
  `:297`, `:306`, `:309`, `:321`, `:367`, `:383`, `:386`.
- Problem: Eine geänderte `CREATE TABLE`-Zeile wirkt auf eine bestehende Tabelle nicht. `ALTER TABLE … ADD COLUMN IF
  NOT EXISTS` gibt es nur in Postgres, SQLite meldet einen Syntaxfehler; ohne `IF NOT EXISTS` scheitert der zweite
  Start in beiden Dialekten. Nach einer neuen Spalte schreiben die alten Instanzen, die während eines Deploys
  weiterlaufen, mit den alten positionsbasierten Inserts: Postgres füllt die fehlende Spalte still mit dem Default,
  SQLite bricht ab. Bisher wurde nie eine Spalte ergänzt (`git log -L25,54:src/server/store.ts` zeigt nur neue
  Tabellen, #133 fügte `advances` als eigene Tabelle hinzu), deshalb fehlt heute keiner alten Produktionstabelle eine
  Spalte.
- Warum es zählt: Die erste Spalte, die jemand braucht, führt entweder zu Dialektverzweigungen oder zu einem Fehler,
  den die CI nur auf einem der beiden Treiber sieht.
- Schweregrad: niedrig
- Beweis: `node migrate.ts`:
  ```
  sqlite ADD COLUMN IF NOT EXISTS: ERROR near "EXISTS": syntax error
  sqlite old positional INSERT (2 values, 3 columns): ERROR table mig has 3 columns but 2 values were supplied
  pg ADD COLUMN IF NOT EXISTS: ok
  pg old positional INSERT (2 values, 3 columns): ok
  ```
- Fix: In `src/server/store.ts` alle INSERTs mit Spaltenliste schreiben und in `docs/architecture.md` (Abschnitt
  „Storage under concurrency“) festhalten, dass neue Daten eine neue Tabelle bekommen (wie `advances`). Test in
  `test/store.test.ts`: jede `INSERT INTO`-Anweisung in `store.ts` enthält eine Spaltenliste (Textprüfung wie der
  `change(`/`bump()`-Test aus #124).

### DB-08 `hits` ist tot, wird jede Minute gelöscht, und sein Index passt nicht zu dieser Löschung
- Wo: `src/server/store.ts:30` `// Rate limits before \`limits\`. Nothing writes here any more`,
  `src/server/store.ts:37-38` `// allow() still deletes old hits (at most once a minute): without this index that is a full scan.`
  `'CREATE INDEX IF NOT EXISTS hits_k_at ON hits (k, at)'`, `src/server/store.ts:329`
  `await db.all('DELETE FROM hits WHERE at < ?', [now - DAY_MS]);`; `docs/architecture.md` („Limits against misuse“):
  „Counted in the `hits` table across instances“.
- Problem: Ein Index auf `(k, at)` bedient `WHERE at < ?` ohne `k` nicht; beide Pläne zeigen einen Scan. Seit #112
  schreibt niemand mehr in `hits`, die Zeilen sind nach einem Tag weg, die Anweisung läuft trotzdem jede Minute auf
  jeder Instanz. Die Doku nennt noch `hits` als Zähler.
- Warum es zählt: Eine überflüssige Anweisung pro Minute und Instanz und ein Kommentar sowie ein Doku-Satz, die
  Falsches behaupten.
- Schweregrad: niedrig
- Beweis: `node plans.ts sqlite 10000`: `SCAN hits`; `node plans.ts pg 10000`: `Seq Scan on hits … Filter: (at < …)`.
- Fix: Die Zeile `DELETE FROM hits` und den Index aus `src/server/store.ts` entfernen (die Tabelle ist seit über einem
  Tag leer), in `docs/architecture.md` „`hits`“ durch „`limits`“ ersetzen. Kein neuer Test nötig; `npm run check`
  muss grün bleiben.

## Geprüft und in Ordnung

- Kaltstart des Snapshots (`node --expose-gc cold.ts`, je dreimal): 1.500 Karten 23 bis 41 ms (SQLite) bzw. 65 bis 128 ms
  (Postgres), 2 MiB Heap; 10.000 Karten 0,5 bis 0,7 s bzw. 0,45 bis 1,4 s, 12 bis 13 MiB Heap, 50 MiB RSS;
  100.000 Karten 4,4 bis 5,8 s bzw. 4,7 bis 5,5 s, 120 MiB Heap, 270 bis 290 MiB RSS (64 MiB Karten-JSON). Das ist die
  dokumentierte Entscheidung in `src/server/store.ts:4` („fine up to about 10,000“); #124 ändert das Laden nicht.
- Inkrementeller Abgleich: doppelt gelesene Zeilen im Überlappungsfenster sind idempotent (`Map.set`); Schreibvorgänge
  während eines vollen Neuladens werden über `journal` nachgespielt; ein lokales Schreiben während eines
  inkrementellen Abgleichs kann kurz einen älteren Stand zeigen, heilt aber, weil `refresh` danach die ältere `rev`
  setzt und die nächste Anfrage erneut abgleicht. Löschungen anderer Instanzen werden über `COUNT(*)` erkannt
  (10 ms bei 100.000 Karten auf Postgres, `Index Only Scan using entries_updated`).
- Abweichende Uhren über 120 s hinaus sind im Kommentar an `OVERLAP_MS` als Grenze genannt (nicht als Befund gezählt).
- Indizes, die greifen: `idByToken` (UNIQUE auf `token_hash`), `messages(pair)`-Abfragen (`messages_pair` in
  `messages`, `markSeen`, Trimmen in `addMessage`, Unterabfrage in `lastMessages`), Purge-Auswahl
  (`entries_updated`), Alterslöschungen (`messages_at`, `reports_at`, `limits_since`).
- Migrationen: seit dem ersten Commit (d58090a) wurde keine `CREATE TABLE`-Zeile geändert, auch der Prototyp auf
  Postgres nutzte schon `BIGINT`; keiner alten Produktionstabelle fehlt eine Spalte, die der Code liest.
- Dialekte: `BIGINT` wird als Zahl gelesen (`setTypeParser(20, Number)`), auch `COUNT(*)`; `"full"` ist gequotet;
  `ON CONFLICT … DO UPDATE … WHERE … RETURNING` läuft in beiden (CI auf Postgres 17); `LIKE` ist in SQLite
  unabhängig von Groß-/Kleinschreibung, in Postgres nicht, die IDs sind aber klein geschriebene UUIDs ohne `_` oder `%`.
- Transaktionen: der Code benutzt keine; jede Zählung (`allow`, `allowCandidateAnswer`, `bump`) ist eine einzelne
  Anweisung und hält hinter dem Transaction-Pooler. Das halbe Löschen in `removeMany` ist im Kommentar
  `src/server/store.ts:255-257` als Entscheidung begründet.
- Zeilen, die ihre Karte überleben (außer DB-01): `hellos`, `verdicts`, `flags`, `messages` gehen mit jeder der beiden
  Karten; ein Hallo, das genau beim Löschen der anderen Karte geschrieben wird, verschwindet mit der Karte des
  Schreibenden. `reports` bleibt 180 Tage (dokumentiert). `limits` und `meta`-Schlüssel `candidate-guess:*` höchstens
  etwa einen Tag.
- Wachstum: ein Foto belegt auf Postgres rund 29 KB (`pg_total_relation_size`, 2.000 Fotos an der Obergrenze
  `THUMB_MAX` 5.000 + `FULL_MAX` 22.000 Zeichen = 56 MB), eine Karte rund 1 KB, ein Hallo 344 B, eine Nachricht
  442 B. Fotos gehen mit der Karte.
- Abfragezahl ohne N+1: keine Schleife liest pro Zeile, `thumbs` holt alle Fotos einer Seite mit einer Anweisung.

## Nicht verifiziert

- Produktionsdaten: Anbieter, Collation, Kontingent und Netzwerklatenz der Produktionsdatenbank sind aus dem
  Repository nicht ablesbar. Lokal lief Postgres 17 mit `en_US.UTF-8` ohne Netzwerk; mit `C`-Collation könnte Postgres
  die Präfix-Hälfte von `pair LIKE 'id:%'` über den Primärschlüssel bedienen, die `%:id`-Hälfte nicht.
- Ob eine Vercel-Funktion den Purge aus DB-02 zu Ende bringt: `vercel.json` setzt kein `maxDuration`, die gültige
  Obergrenze des Projekts ist ohne Vercel-Zugang nicht prüfbar.
- Ab welcher Größe der Purge 120 s überschreitet (DB-03): gemessen sind nur 10.000 Karten (bis 80 s).
- Reihenfolge bei gleichem `at` in `messages`: `ORDER BY at DESC, id DESC` sortiert die IDs unter einer
  Nicht-`C`-Collation anders als SQLite; das betrifft nur zwei Nachrichten derselben Millisekunde und wurde nicht
  gegen die Produktions-Collation geprüft.
- Ob zwei gleichzeitige `tell()`-Aufrufe für dasselbe Ereignis doppelte Mails schicken (gleiches Lese-dann-schreibe-
  Muster wie DB-01): nicht ausgeführt.
