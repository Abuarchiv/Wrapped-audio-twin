# Audit: Back end (2026-12-05, Commit e3e28d2 = Quelle von origin/main 0132d91)

## Zusammenfassung

Geprüft wurden alle Routen in `src/server/api.ts` mit `entry.ts`, `mail.ts`, `photo.ts`, `runtime.ts`, `store.ts` und dem Next-Adapter. Jede Aussage unten beruht auf einem Skript, das in-process gegen `createApi` mit SQLite `:memory:` lief (Skripte in `/private/tmp/claude-501/s/958326891779/scratchpad/be/`), oder auf `next start -p 4403`.
Die Eingabeprüfung, die Rate-Limits und der Chat-Filter halten. Die Schwächen liegen fast alle an einer Stelle: Schreibzugriffe lesen einen Stand, warten (auf Resend oder die Datenbank) und schreiben dann den ganzen alten Stand zurück. So kann eine abbestellte Adresse wieder Mails bekommen, und die Adresse einer gelöschten Karte bleibt für immer gespeichert.
Zählung: 1 kritisch, 1 hoch, 4 mittel, 4 niedrig.

## Findings

### BE-01 Abbestellen und Löschen werden von einer Mail, die gerade unterwegs ist, rückgängig gemacht
- Where: `src/server/api.ts:228`, `await store.setMail({ ...row, told: [...kept, mark, ...(maybe ? [day] : [])].join(' ').trim() });` zusammen mit `src/server/store.ts:386`, `INSERT INTO mail VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET email = excluded.email, ...`
- Problem: `tell()` liest die Zeile in `mail` (Zeile 205), wartet auf `send()` (Resend, bis zu 8 s Timeout) und schreibt danach die ganze alte Zeile per Upsert zurück. Hat die Person in dieser Zeit auf „Keine Mails mehr“ geklickt (`POST /api/mail` mit `action: 'stop'`) oder ihre Karte gelöscht (`DELETE /api/me`), legt der Upsert die Zeile mit `ok = 1` und der alten Adresse neu an. Nach dem Abbestellen gehen deshalb weiter Mails raus, denn `tell()` fragt nur `row.ok`, nicht `u.email`. Nach dem Löschen bleibt eine `mail`-Zeile ohne Karte zurück. Die tägliche Löschung findet sie nie, weil `purge()` nur IDs aus `entries` holt (`store.ts:290`). Derselbe Ablauf greift bei `PUT /api/me/email` (die alte Adresse kommt zurück) und beim Bestätigen (`api.ts:346`, `setMail({ ...row, ok: 1 })`).
- Why it matters: Zwei Versprechen sind gebrochen: „Email is opt-in“ (nach dem Abbestellen kommen weiter Mails) und „deleted at once by its owner“ (die Adresse bleibt unbegrenzt in der Datenbank). Das Zeitfenster ist ein Mailversand, also echte Sekunden bei jedem Treffer, Ja, Hallo oder jeder Nachricht.
- Severity: critical
- Proof: `node mailrace.ts` (Resend-Ersatz, der die Mail an Bea anhält, bis Bea abbestellt bzw. gelöscht hat):
  ```
  1) stop answered 200 {"state":"stopped"} ; mail rows now []
  1) after the mail went out, mail rows [{"email":"bea@example.org","ok":1,"told":"…:match"}]
  1) Bea's card says email = null , mail state = ok
  1) mails to Bea after she unsubscribed: [ 'bea@example.org: Wrapped Audio Twin: The other half said yes' ]
  2) delete answered 200 ; rows: entries [{"n":1}] mail [{"n":0}]
  2) after the mail went out: mail rows [{"id":"a7232389-…","email":"bea@example.org","ok":1}] ; entry ids [{"id":"6b0c3b02-…"}]
  ```
  `node purge.ts`: eine `mail`-Zeile ohne Karte übersteht `store.purge(Date.now() + 1e12)` (`purged cards 0`, die Zeile ist noch da).
- Fix: In `src/server/store.ts` eine Methode `markTold(id, code, mark, drop)` einführen, die nur mit `UPDATE mail SET told = ? WHERE id = ? AND code = ? AND ok = 1 RETURNING told` arbeitet und nie einfügt. `tell()` setzt die Marke vor dem Versand und sendet nur, wenn das `UPDATE` eine Zeile traf. Ebenso das Bestätigen per `UPDATE mail SET ok = 1 WHERE code = ?`. Zusätzlich löscht `purge()` Zeilen in `mail`, `verdicts`, `hellos` und `flags`, deren Karte nicht mehr existiert. Test in `test/api.test.ts`: ein Mailer, der bis zum Abbestellen wartet; danach `SELECT COUNT(*) FROM mail` = 0 und kein weiterer Mailversand nach einem neuen Ja. Ohne den Fix ist der Test rot (siehe Ausgabe oben).

### BE-02 Eine Karte, die doppelt gespeichert wird, nimmt beiden Twins den Treffer
- Where: `src/server/api.ts:305-308`, `await store.insert(id, hash(token), entry, now);` … `const u: StoredEntry = { ...entry, id }, mail = await syncMail(u);` `await tellLinks(u);` `return reply(201, { token, mail });`
- Problem: `POST /api/entries` hat keinen Idempotenzschlüssel. Die Karte wird zuerst gespeichert, der Schlüssel kommt aber erst nach `syncMail` und allen Mails zurück. Scheitert danach irgendetwas (Datenbankfehler, Funkloch, Abbruch der Funktion), antwortet der Server 500 oder gar nicht. Die Karte bleibt ohne Schlüssel gespeichert, und die Person speichert erneut. Zwei gleiche Karten sind für den Abgleich zwei gleich gute Kandidaten, also scheitert die Regel „8 Bit Abstand zum Zweitbesten“. Der Twin sieht zwei einseitige Treffer, und beide Kopien sehen keinen.
- Why it matters: Der Hauptablauf scheitert genau bei den Leuten, die es zweimal versucht haben, und keiner kann die verwaiste Kopie löschen. Sie bleibt 180 Tage im Abgleich.
- Severity: high
- Proof: `node dup.ts`:
  ```
  Bea, Ana saved once: links 1 candidates 0          (vorher kind 'mutual')
  Bea, Ana saved twice: links 2 candidates 0
  Ana (first card): links 0 candidates 0
  Ana (second card): links 0 candidates 0
  Bea links kinds [ 'inbound/null', 'inbound/null' ]
  failed save answers 500 {"error":"Internal error","code":"internal"} ; cards before 3 after 4
  ```
  (Der letzte Lauf lässt `SELECT * FROM mail` in `syncMail` scheitern: Antwort 500, kein Schlüssel, die Karte ist trotzdem gespeichert.)
  Der Knopf ist während des Speicherns gesperrt (`src/components/Flow.tsx:449`, `disabled={busy}`), aber nach einem Fehler wird `busy` wieder `false` (`Flow.tsx:219`). Kein offener PR ändert diesen Pfad.
- Fix: In `src/client/api.ts` je Entwurf einen zufälligen `requestId` mitsenden. In `src/server/store.ts` eine Spalte bzw. Tabelle `entry_requests (rid PRIMARY KEY, id, token)` anlegen (additiv), und `POST /api/entries` liefert bei bekanntem `rid` denselben Schlüssel zurück. Außerdem den Schlüssel unabhängig von den Mails liefern (siehe BE-03). Test in `test/api.test.ts`: zweimal derselbe Body mit demselben `requestId` ergibt eine Karte, und Bea behält `links.length === 1` mit `kind === 'mutual'`.

### BE-03 Antworten warten auf jede Mail einzeln, bis zu 8 s pro Mail
- Where: `src/server/api.ts:285` und `:295`, `for (const l of status(u).links) await tell(...)` / `for (const { x } of fits) { … if (await tell(x.id, …)) told++; }`; Timeout in `src/server/mail.ts`, `signal: AbortSignal.timeout(8000)`
- Problem: Neue Karte, Kartenänderung, Bestätigen, Ja, Hallo und Chat-Nachricht senden ihre Mails nacheinander und antworten erst danach. Eine neue Karte kann eine Bestätigung, alle Treffer und bis zu fünf mögliche Twins anschreiben. Bei langsamem Resend sind das mehrfach 8 s, bevor die Person ihren Schlüssel sieht. Auch das Senden einer Chat-Nachricht wartet auf die Mail „du hast eine neue Nachricht“.
- Why it matters: Wer speichert, sieht eine hängende Seite. Läuft die Funktion ab, ist der Schlüssel verloren, und das führt zu BE-02. Die Rechenzeit auf Vercel steigt mit jeder Mail.
- Severity: medium
- Proof: `node slow.ts` (vier bestätigte Bea-ähnliche Karten, Mailversand 2 s): `POST /api/entries 201 after 8036 ms; mails sent before the answer: 4`
- Fix: In `src/server/api.ts` die Mails nach dem Antworten senden: Next 16 bietet dafür `after()`/`waitUntil` (vorher in `node_modules/next/dist/docs/` nachlesen), oder die Mails nach dem Speichern als Zeilen in einer `outbox`-Tabelle ablegen, die eine Anfrage später abarbeitet. Test: ein Mailer, der 5 s wartet, und `POST /api/entries` antwortet in unter 1 s mit `201`.

### BE-04 Gleichzeitige Änderungen derselben Karte überschreiben sich, „Zeig mich“ geht wieder an
- Where: `src/server/api.ts:379`, `const entry = { ...normalizeEntry(req.body), visible: u.visible, bio: u.bio };`, sowie `:395`, `:498`, `:506`, `:343` (alle schreiben `{ ...own, feld }` aus dem Snapshot zurück)
- Problem: Jede Route liest die Karte aus dem Snapshot, wartet (`store.allow`, `store.update`) und schreibt die ganze JSON-Spalte `data` neu. Schaltet die Person „Show me to people like me“ aus, während ein Speichern des Formulars läuft (zweiter Tab, oder Schalter und Speichern kurz nacheinander), schreibt das Formular den alten Wert `visible: true` zurück. Der Kommentar in Zeile 377 will genau das verhindern, deckt aber nur ein veraltetes Formular ab, keine gleichzeitige Anfrage. PR #119 fügt mit `PUT /api/me/advance` (`await store.update(id, { ...own, advance: on }, now)`) eine weitere Route desselben Musters hinzu.
- Why it matters: Jemand, der sich gerade aus der Liste genommen hat, steht wieder darin und wird von Fremden gesehen und angeschrieben.
- Severity: medium
- Proof: `node rmw.ts` (das Speichern wird an seinem Rate-Limit-Statement angehalten, dann wird ausgeschaltet):
  ```
  switch off answered 200 {"visible":false}
  form save answered 200
  card now: alias Ana B , visible true
  ```
- Fix: In `src/server/store.ts` ein `patch(id, fields, now)` mit einem Statement, das nur die betroffenen Felder setzt (Postgres `data = jsonb_set(...)` bzw. SQLite `json_set`), oder eine Versionsspalte `updated` als Bedingung (`UPDATE … WHERE id = ? AND updated = ?`) mit einem erneuten Versuch. `PUT /api/me` liest `visible`/`bio` dann nicht aus dem Snapshot, sondern lässt sie in der Datenbank unberührt. Test: der Ablauf oben endet mit `visible === false`.

### BE-05 Eine Nachricht oder ein Ereignis kann zwei Mails auslösen
- Where: `src/server/api.ts:207`, `if (!u || !row?.ok || row.told.split(' ').includes(mark)) return false;` und `:227-228` (Senden, dann Marke schreiben)
- Problem: Die Marke „schon erzählt“ wird erst nach dem Versand geschrieben. Zwei Anfragen zur selben Zeit lesen beide „noch nicht erzählt“ und senden beide. Zwei verschiedene Ereignisse für dieselbe Person überschreiben sich gegenseitig die Spalte `told`, und die verlorene Marke führt später zu einer zweiten Mail. Auch die Nachricht selbst wird doppelt gespeichert, wenn sie wiederholt wird, denn es gibt keine Nachrichten-ID vom Gerät.
- Why it matters: „Each event is mailed once per pair“ (`docs/architecture.md`) hält nicht. Der Empfänger bekommt doppelte Mails, und jede verbraucht einen der 10 Plätze pro Tag.
- Severity: medium
- Proof: `node chatrace.ts`, Teil A (zwei gleichzeitige `POST /api/me/chat` mit `hola`): `A) messages stored: [ 'hola', 'hola' ] ; "new message" mails to Bea: 2`
- Fix: Dieselbe atomare Marke wie in BE-01: zuerst `UPDATE mail SET told = ? WHERE id = ? AND told = ?` (Compare-and-set auf den gelesenen Wert), und nur wenn das eine Zeile traf, senden. Für Nachrichten eine optionale `cid` vom Client, die als `messages.id` dient (`INSERT … ON CONFLICT(id) DO NOTHING`). Test: zwei gleichzeitige Nachrichten ergeben genau eine Mail.

### BE-06 Eine Nachricht, die während des Löschens geschrieben wird, bleibt bis zu 180 Tage liegen
- Where: `src/server/api.ts:413` (`connected()` prüft den Snapshot) und `:418`, `await store.addMessage({ id: randomUUID(), pair, sender: u.id, body: text, at: now, seen: null });`
- Problem: Zwischen der Prüfung „verbunden“ und dem `INSERT` löscht der Twin seine Karte (`removeMany` löscht `messages` der Paare). Der `INSERT` danach legt die Nachricht für ein Paar an, dessen eine Hälfte es nicht mehr gibt. Sie wird erst gelöscht, wenn `at` älter als 180 Tage ist (`store.ts:292`). Dasselbe gilt für `setVerdict` und `setHello` des Gegenübers, die erst mit dessen eigener Karte verschwinden.
- Why it matters: „Taking back the yes, blocking or deleting a card deletes the chat“ hält in diesem Fenster nicht. Text, den jemand an eine gelöschte Person geschrieben hat, bleibt ein halbes Jahr gespeichert.
- Severity: medium
- Proof: `node chatrace.ts`, Teil B (der `INSERT INTO messages` wird angehalten, Bea löscht, dann läuft er weiter): `B) delete 200 ; send 200 ; message rows left for the deleted pair: [{"pair":"…:…","body":"are you there"}]`
- Fix: In `src/server/store.ts` `addMessage` als `INSERT … SELECT … WHERE EXISTS (SELECT 1 FROM entries WHERE id = ?) AND EXISTS (… other id)` schreiben, und dazu der Aufräumschritt aus BE-01, der in `purge()` Zeilen ohne Karte löscht. Test: der Ablauf oben hinterlässt `SELECT COUNT(*) FROM messages` = 0.

### BE-07 Zwei gleichzeitige Ja auf zwei Instanzen: beide hören „die andere Hälfte hat Ja gesagt“, niemand „Ihr habt euch gefunden“
- Where: `src/server/api.ts:238-242`, `await store.setVerdict(...)` … `const st = status(u);` `if (confirm) await tell(other(pair, u.id), pair, st.links.find((l) => l.pair === pair)?.connected ? 'open' : 'yes');`
- Problem: `status(u)` rechnet mit dem Snapshot der eigenen Instanz. Die gleichzeitige Zusage auf der anderen Instanz fehlt dort. Beide Antworten sagen `connected: false`, beide Mails sind „yes“, und weil die Marke `pair:yes` gesetzt ist, kommt die Mail „open“ nie.
- Why it matters: Beide warten auf etwas, das schon passiert ist, bis sie die Seite neu laden. Der Chat ist offen, aber niemand wird darauf hingewiesen.
- Severity: low
- Proof: `node verdicts.ts` (zwei `openStore` auf einer Datenbank, beide `INSERT INTO verdicts` laufen gemeinsam los):
  ```
  answers: connected for Ana false , for Bea false
  mails: [ 'bea@example.org: … The other half said yes', 'ana@example.org: … Die andere Hälfte hat Ja gesagt' ]
  a moment later, Ana sees connected = true
  ```
- Fix: In `decide()` nach `setVerdict` die Zeile des Gegenübers direkt aus der Datenbank lesen (`SELECT confirm, share FROM verdicts WHERE pair = ? AND person = ?`) statt aus dem Snapshot, und danach „open“ oder „yes“ wählen. Test mit zwei Stores auf einer Datenbank wie oben: mindestens eine Mail „open“.

### BE-08 Kartenschalter haben kein Limit, und jeder Aufruf schreibt die ganze Karte
- Where: `src/server/api.ts:494-508` (`PUT /api/me/visible`, `PUT /api/me/bio`), `:392` (`PUT /api/me/email`), `:399` (`POST /api/me/verdict`): keine `store.allow`-Zeile, anders als `PUT /api/me` (`SAVES_PER_HOUR`)
- Problem: Eine Karte kann diese Routen beliebig oft aufrufen. Jeder Aufruf schreibt `entries.data` neu und erhöht `meta.rev`. Damit liest jede Instanz bei ihrer nächsten Anfrage nach und baut `buildStats` sowie die Peek- und Pulse-Werte neu.
- Why it matters: Mit einem Skript und einer Karte lassen sich Datenbank-Schreibzugriffe und Neuberechnungen auf allen Instanzen auslösen. Das Ausmaß ist begrenzt: lokal etwa 80 ms Neuberechnung bei 3.000 Karten.
- Severity: low
- Proof: `node amp.ts 3000`: `300 x PUT /api/me/visible from one card: 300 answered 200 in 87 ms; rev now 3301`, `100 x PUT /api/me/email: 100 answered 200`, `GET /api/me after one more PUT /visible (stats rebuilt) 431 ms` gegenüber `348 ms` ohne Änderung.
- Fix: In `src/server/api.ts` ein gemeinsames Limit `set:${u.id}` (z. B. 60 pro Stunde) vor `store.update` in `/visible`, `/bio`, `/email` und vor `setVerdict`. Test: der 61. Aufruf antwortet `429 rate_limited`.

### BE-09 Fehlgeschlagene Mails sieht der Betreiber nur im Funktionslog
- Where: `src/server/api.ts:181`, `try { await send(mail); return true; } catch (e) { console.error(e instanceof Error ? e.message : e); return false; }`; `src/server/mail.ts`, `if (!res.ok) throw new Error(\`Sending mail failed: ${res.status}\`);`
- Problem: Ein abgelaufener Resend-Schlüssel oder eine gesperrte Absenderdomain führt zu einer Logzeile pro Mail und sonst nichts. `GET /api/health` meldet `{ok, entries, rev, events}`, aber keinen Mailfehler. `/api/pulse` meldet `mail: send.ready`, also nur, ob ein Schlüssel konfiguriert ist. Positiv: keine Logzeile enthält Adresse, Schlüssel, IP oder Karte (alle `console.*`-Aufrufe in `src/server` geprüft).
- Why it matters: Fällt der Mailversand aus, merkt das niemand, bis sich Leute beschweren. Die Benachrichtigung ist der Weg, über den ein Twin zurückkommt.
- Severity: low
- Proof: `grep -rn "console\." src/server src/pages/api` zeigt nur die fünf Logzeilen. `src/server/api.ts:160` liefert `events` ohne Mailzähler.
- Fix: In `trySend` bei Erfolg bzw. Fehler `store.bump('mail_ok')` / `store.bump('mail_fail')` aufrufen. Die Zähler erscheinen dann in `/api/health` unter `events`, und `uptime.yml` kann bei steigendem `mail_fail` Alarm schlagen. Test: ein Mailer, der wirft, und danach `events.mail_fail === 1`.

### BE-10 Ein Chat-Bericht über dem Limit wird stillschweigend zur Blockierung, und die Doku nennt andere Zahlen
- Where: `src/server/api.ts:436`, `if (written.length && (await store.allow(\`report:${u.id}\`, 5, DAY_MS, now))) {`; `docs/architecture.md:124` „Counted in the `hits` table“ und die Zeile „Hellos, reports | 30 an hour, 10 a day per person“
- Problem: Ab dem sechsten Bericht am Tag speichert die Route keine Kopie mehr, antwortet aber genauso wie mit Bericht (200 mit `status`). Die Doku nennt 10 Berichte am Tag und die Tabelle `hits`. Der Code zählt in `limits` (`store.ts:30`: „Nothing writes here any more“) und erlaubt 5 Chat-Berichte.
- Why it matters: Wer an einem Tag viel Belästigung erlebt, glaubt gemeldet zu haben, aber es liegt nichts zur Prüfung vor. Die Doku führt bei der Prüfung von Limits in die Irre.
- Severity: low
- Proof: Codepfad: `report === true`, `chatOpen`, `written.length > 0`. `allow` liefert ab dem 6. Aufruf `false`, dann wird `store.report` übersprungen, und Zeile 441 antwortet unverändert mit `200`. `grep -n "hits. table" docs/architecture.md` liefert Zeile 124.
- Fix: Im Code `REPORTS_PER_DAY` statt `5` verwenden und bei verweigertem Bericht `429 rate_limited` antworten, bevor blockiert wird. In `docs/architecture.md` „`limits` table“ schreiben. Test: der 11. Bericht an einem Tag antwortet 429 und blockiert noch nicht.

## Checked and fine
- Body-Größe: Next lehnt über 32 KB vor dem Handler ab (`413 Body exceeded 32kb limit`, getestet per curl auf :4403). `api.ts:537` prüft zusätzlich 32.000 Zeichen. Kaputtes JSON ergibt `400 Invalid JSON`. Beides ist Text ohne `code`, der Client zeigt dann die generische Meldung. Mit der Oberfläche ist das nicht erreichbar (Foto maximal 27.000 Zeichen).
- Typen und Werte: falscher Typ, fehlender Wert, `__proto__`-Schlüssel, Text bei `/api/peek` mit `content-type: text/plain` ergeben alle `400 invalid`. Zahlen als Text, `[29]` oder `"0x1d"` werden zu 29 normalisiert und so gespeichert, also harmlos.
- Unicode: Handles, Mailadressen, Telefonnummern und `wa.me` mit Null-Breite-Zeichen, weichen Trennstrichen und Vollbreiten-`＠` werden in Bio, Name und Chat abgelehnt (`uni.ts`). Bidi-Steuerzeichen (U+202E) gehen durch, das ist nur kosmetisch.
- Routing: `/api/ME/`, `/api/Entries/` ergeben 404, `/api/me//verdict/` leitet weiter (308). Kein Limit lässt sich über Schreibweise, Methode oder Schrägstrich umgehen.
- `x-forwarded-for` wird ohne `VERCEL` ignoriert: 31 Abfragen von `/api/peek` mit wechselndem Header ergeben bei der 31. eine `429`.
- `network()`: IPv4, IPv4-mapped, komprimiertes und volles IPv6, Großschreibung und Zone werden richtig auf /64 gebracht. `mailbox()`: `+tag`, Gmail-Punkte und `googlemail.com` werden zusammengeführt.
- `allow()` ist ein einziges Upsert-Statement, das gleichzeitige Anfragen richtig zählt (bestehender `test/store-concurrency.test.ts`).
- Mailinhalt: `mailText(lang, kind, url, code, to)` bekommt keine Kartendaten. Alle neun Sprachen werden über `Record<Locale, Texts>` von TypeScript vollständig erzwungen. Abbestellen geht ohne Schlüssel über den Code (`POST /api/mail`, `action: 'stop'`), also per POST und sicher vor Link-Scannern.
- Löschen (`DELETE /api/me`): `mail`, `photos`, `messages`, `flags`, `hellos`, `verdicts`, `entries` in dieser Reihenfolge. `reports` bleibt 180 Tage, wie dokumentiert. `limits` und `hits` werden nach einem Tag gelöscht.
- Datenbank weg mitten in einer Anfrage: Antwort `500 internal` mit `no-store`. Der Client zeigt „Something went wrong. Try again in a moment.“ und behält den Schlüssel (er verwirft ihn nur bei 401).
- Kaltstart: der erste `sync()` einer frischen Instanz liest lokal 1.500 Karten (891 KB JSON) in 183 ms und 10.000 Karten (5,9 MB) in 581 ms, bei 33 MB Heap (`cold.ts`, SQLite).
- `GET /api/me` braucht bei 3.000 Karten etwa 330 ms, weil `status(u)` pro Anfrage mehrfach läuft. Das ist durch #124 abgedeckt (Status pro Generation gemerkt).
- Fotos: `photoData` prüft JPEG und WebP vollständig, entfernt EXIF, XMP und ICC, Limit 20 pro Stunde. Die Fotos werden mit der Karte gelöscht.

## Not verified
- Ob Vercel `x-forwarded-for` immer selbst setzt (eine Fälschung durch den Client also überschrieben wird). Der Adapter vertraut auf Vercel dem ersten Wert (`src/pages/api/[...route].ts:11`). Prüfbar ist das nur auf Vercel selbst, und ein Test gegen die Live-Seite war nicht erlaubt.
- Die maximale Laufzeit der Funktion auf Vercel: `vercel.json` setzt kein `maxDuration`, der Projektstandard ist aus dem Repository nicht lesbar. Davon hängt ab, ab wie vielen langsamen Mails BE-03 zum Abbruch und damit zu BE-02 führt.
- Ob der Mail-Dienst jede Schreibweise einer Adresse annimmt, die `email()` durchlässt. Eine Schreibweise, die `mailbox()` nicht auf dasselbe Postfach zurückführt, hätte ein eigenes Tageslimit; die Wirkung wäre auf eine Verdopplung der kleinen Grenze pro Postfach beschränkt.
- Kaltstart und Neuladen gegen Postgres in fra1 (Netzwerk, Pooler): gemessen nur mit SQLite.
- Eine Abweichung der Uhren zwischen Instanzen von mehr als `OVERLAP_MS` (120 s): Eine geänderte Karte, deren Anzahl gleich bleibt, würde dann bis zum Neustart nicht nachgeladen (`store.ts:211-218`). Auf Vercel ließ sich keine solche Abweichung herstellen.
