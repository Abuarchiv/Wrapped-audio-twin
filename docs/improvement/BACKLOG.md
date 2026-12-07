# Backlog der Verbesserungs-Mission

Stand 2026-12-05, `main` = `b443357` (enthält #133 mit #119, #121, #122, #124, #125 und #134). Kein Pull Request
einer anderen Session ist offen.

**Eingaben:** `00-context.md`, `01-baseline.md`, die sieben Audits `audit-ux-ui.md`, `audit-frontend.md`,
`audit-backend.md`, `audit-database.md`, `audit-security-privacy.md`, `audit-a11y.md`, `audit-tests.md` (gemessen auf
`0132d91`; Sicherheit und Datenbank zusätzlich auf `1b15a60` nachgeprüft), `competitors.md`, `scorecard.md`,
`seo-todo-fuer-mich.md`, `docs/architecture.md` und der Quellcode, wo ein Befund zu beurteilen war.

**Zählung der Befunde:** Die Audits enthalten 64 nummerierte Befunde: 61 neue und 3, die #133 schon erledigt hat
(UX-07, UX-08, UX-09). Der Commit `545f6cd` und der Auftrag nennen 58; gezählt nach Nummern sind es 64, und alle 64
stehen in der Tabelle am Ende. Dazu kommt ein Befund ohne Nummer aus `audit-a11y.md`, ebenfalls von #133 erledigt.
Schwere der 61 offenen: 3 kritisch, 10 hoch, 17 mittel, 31 niedrig.

**Score:** Impact (1 bis 5, Wirkung auf die Kette „Twin ist da“ × „die Seite verbindet die Richtigen“ × „die Person
kommt zurück“, oder auf ein Versprechen der Seite) × Confidence (0,5 / 0,8 / 1) / Effort (S = unter 2 h = 1,
M = ein halber Tag = 2, L = über einen Tag = 4). Kritische und hohe Befunde zu Sicherheit, Datenschutz und
Datenintegrität stehen vorn, egal wie teuer sie sind; danach gilt der Score. Bei gleichem Score steht Datenschutz vor
Rückkehr vor Komfort.

**Stand:** 3 in Arbeit, 38 offen (B-004 bis B-041), 4 Befunde erledigt durch #133, 17 Einträge nicht geplant,
14 Aufgaben für den Betreiber.

## Der größte Rückstand ist Reichweite, und den löst kein Code

Wir haben 1.535 Karten (`/api/health/`, 2026-12-05). Die anderen nennen 17.425 (spotifytwin.fly.dev) bis 981.745
(findmyaudiotwin.com), jeweils eigene, ungeprüfte Angaben (`competitors.md`, Abschnitt 4). Ein Twin wird nur
gefunden, wenn beide auf derselben Seite sind; nach den Zählern der anderen findet unter etwa 20.000 Karten fast
niemand seinen Twin. Kein Punkt dieses Backlogs ändert das allein. Die Hebel dafür sind Presse, Links und Erwähnungen
(Abschnitt „Braucht den Betreiber“). Im Code zählt deshalb vor allem dreierlei: dass die wenigen vorhandenen Paare
richtig verbunden werden (B-001 bis B-004), dass Leute zurückkommen, wenn etwas passiert (B-007, B-008, B-011, B-012,
B-026, B-034), und dass eine Karte ihrem Besitzer auch auf anderen Seiten hilft (B-025). Danach sind diese Punkte
gewichtet.

## Dateien, die mehrere Punkte ändern (nicht parallel laufen lassen)

| Datei | Punkte |
|---|---|
| `src/server/api.ts` | B-001, B-002, B-003, B-005, B-008, B-011, B-015, B-016, B-018, B-023, B-034 |
| `src/server/store.ts` | B-002, B-003, B-005, B-006, B-007, B-008, B-023, B-030, B-036 |
| `src/styles/globals.css` | B-012, B-013, B-019, B-020, B-024, B-032 |
| `src/components/Shell.tsx` | B-026, B-027, B-031 |
| `src/domain/match.ts` | B-004 |
| `src/i18n/*.ts` (alle neun) | B-017, B-018, B-025, B-039, B-041 |
| `e2e/site.spec.ts` | B-009, B-017, B-021, B-022, B-037, B-038, B-041 |
| `.github/workflows/test.yml`, `playwright.config.ts` | B-021, B-028 |
| `test/api.test.ts` | B-002, B-003, B-005, B-007, B-008, B-011, B-015, B-018, B-029, B-036 |
| `docs/architecture.md` | B-005, B-008, B-015, B-016, B-018, B-030, B-033 (je eine Zeile, Konflikte sind trivial) |

## In Arbeit

### B-001 Eine aus dem Profil abgeschriebene Karte wird kein Twin und löst kein Ja im Voraus aus    [x] done
- Sources: SEC-01, SEC-02
- Problem: `POST /api/me/profile` gibt mit `profileFor` (`src/domain/people.ts:131`, `:134`) beide Hälften einer Karte und meist den zweiten Verbindungs-Artist heraus; daraus lässt sich eine Karte bauen, die als eindeutiger Twin gilt und auf `main` über `sayYesInAdvance` (`src/server/api.ts`) ohne Zutun einen Chat öffnet.
- Change: Fremde Betrachter bekommen kein `twin` mehr (höchstens den ersten Verbindungs-Artist, der ohnehin im Einladungslink steht); aus `artists` und `songs` des Profils und aus `musicOf` der Personenliste fällt jeder Name, der `sameOnCard` mit dem zweiten Verbindungs-Artist ist; das automatische Ja greift nicht für Paare, deren andere Karte nach dem Einschalten der Liste entstand.
- Acceptance: SEC-01: `test/advance.test.ts` „a card built only from a listed person's profile never opens a chat through a yes in advance“ (heute rot). SEC-02: `test/abuse.test.ts` „a card built from a profile is not in the person's links“ und „profile.artists never holds the second connection artist“ (beide heute rot).
- Impact 5 x Confidence 1 / Effort M = 2.5
- Needs the owner's decision: no
- Depends on: –
- Branch: `improve/profile-leak`. Files: `src/domain/people.ts`, `src/server/api.ts`, `test/advance.test.ts`, `test/abuse.test.ts`
- Stand 2026-12-05: PR #139 nach zwei Review-Runden mit „changes needed“; die Nachbesserung 7ead259 (Schreibweisen ohne Leerzeichen, unsichtbare Zeichen, umgedrehte Namen, Cache je Karte) ist gepusht, aber **noch nicht nachgeprüft**. Nicht mergen, bevor ein dritter Review durch ist.
- Erledigt 2026-12-06: PR #139 (`improve/profile-leak`) nach drei Review-Runden freigegeben. Ein Profil zeigt nur den ersten Artist der Twin-Karte; Songs und Artists, die den zweiten nennen (feat., with, Remix, zwei Namen in einem Eintrag, ohne Leerzeichen, mit unsichtbaren Zeichen, umgedreht), bleiben überall weg, wo ein Fremder die Person liest; eine gelistete Karte sagt nie im Voraus Ja. Verifiziert: `npm run check` 372 von 373 grün (1 nur auf Postgres), der Abschreibe-Ablauf des Reviewers liefert keinen zweiten Artist mehr, 300.000 Zufallsfälle ohne Abweichung zwischen schnellem und vollem Vergleich, Stress-Zahlen für echte Paare unverändert, Filterkosten je People-Anfrage bei 2.000 Karten warm 0,3 ms (typische Listen). Bleibt sichtbar, steht in `docs/architecture.md`: Initialen („K. Musgraves“), andere Schrift, gesperrte Buchstaben. Was danach noch offen ist, steht in B-042 (#154). Wartet auf den Merge.

### B-002 Eine Mail im Versand macht Abbestellen und Löschen nicht mehr rückgängig    [x] done
- Sources: BE-01, DB-01, BE-05
- Problem: `tell()` (`src/server/api.ts:205-228`) liest die `mail`-Zeile, wartet auf den Versand und schreibt sie per Upsert (`src/server/store.ts:386`) ganz zurück; so kommt eine gelöschte oder abbestellte Adresse wieder, ein Ereignis kann zweimal gemailt werden, und `purge()` findet Zeilen ohne Karte nie.
- Change: Die Marke „schon erzählt“ wird vor dem Versand atomar gesetzt (`UPDATE mail SET told = ? WHERE id = ? AND code = ? AND ok = 1 AND told = ?`), gesendet wird nur, wenn das eine Zeile traf; Bestätigen und `asked` nur per `UPDATE`; Nachrichten bekommen eine optionale `cid` vom Gerät (`ON CONFLICT DO NOTHING`); `purge()` löscht Zeilen in `mail`, `verdicts`, `hellos`, `flags`, `advances` ohne Karte.
- Acceptance: BE-01 und DB-01: `test/api.test.ts` mit einem Mailer, der bis zum Abbestellen bzw. `DELETE /api/me` wartet: danach `SELECT COUNT(*) FROM mail WHERE id = ?` = 0 und keine Mail nach einem weiteren Ja; eine verwaiste `mail`-Zeile übersteht `store.purge` nicht. BE-05: zwei gleichzeitige `POST /api/me/chat` mit derselben `cid` ergeben eine Nachricht und genau eine Mail.
- Impact 5 x Confidence 1 / Effort M = 2.5
- Needs the owner's decision: no
- Depends on: –
- Branch: `improve/mail-race`. Files: `src/server/api.ts`, `src/server/store.ts`, `src/client/api.ts`, `test/api.test.ts`
- Erledigt 2026-12-05: PR #135 (`improve/mail-race`). `setMail` ist ersetzt durch vier Einzelanweisungen (`askMail`, `markAsked`, `confirmMail`, `markTold`) und `stopMail`; die Marke wird vor dem Versand gesetzt, der Purge löscht verwaiste Zeilen. Verifiziert: `npm run check` 377 von 378 grün (1 übersprungen), Store- und API-Tests auf Postgres 17 85 von 85, unabhängiger Review in zwei Runden, 20 von 20 Mutationen von Tests gefangen. Wartet auf den Merge durch den Betreiber.

### B-003 Eine Karte wird nur einmal gespeichert, und der Schlüssel kommt immer an    [x] done
- Sources: BE-02, DB-04
- Problem: `POST /api/entries` (`src/server/api.ts:305-308`) speichert die Karte, bevor `syncMail` und `tellLinks` laufen; scheitert danach etwas, gibt es 500 ohne Schlüssel, und der zweite Versuch legt eine zweite, gleiche Karte an, die den Twin für beide Seiten mehrdeutig macht.
- Change: Der Browser schickt je Entwurf eine zufällige `requestId`; eine additive Tabelle `entry_requests` liefert bei bekannter `requestId` dieselbe Karte zurück; nach dem `INSERT` kann nichts mehr die Antwort 201 verhindern (`mail: 'failed'` statt 500).
- Acceptance: BE-02: `test/api.test.ts` „the same body twice with the same requestId is one card, and Bea keeps one mutual link“. DB-04: derselbe Treiber wie `orphan-card.ts`, der bei `SELECT * FROM mail` abbricht: Antwort 201, und `GET /api/me` mit dem Schlüssel antwortet 200.
- Impact 5 x Confidence 1 / Effort M = 2.5
- Needs the owner's decision: no
- Depends on: –
- Branch: `improve/save-once`. Files: `src/client/api.ts`, `src/server/api.ts`, `src/server/store.ts`, `test/api.test.ts`

## Offen
- Erledigt 2026-12-05: PR #138 (`improve/save-once`). Jeder Entwurf trägt eine zufällige Anfrage-Kennung (32 Bytes, nur im Browser); der Server legt dazu in der neuen Tabelle `saves` (nur additiv) den Hash der Kennung, den Hash der Karte und den mit der Kennung verschlüsselten Schlüssel für einen Tag ab. Ein wiederholtes Speichern liefert dieselbe Karte und denselben Schlüssel, schreibt nichts, sucht nicht neu und mailt nicht; Wiederholungen haben ein eigenes Limit von 120 pro Stunde je Verbindung; eine gelöschte Karte kommt durch eine Wiederholung nicht zurück (410). **Für den Betreiber sichtbar machen: Das ändert, was über den Schlüssel gespeichert wird (bisher nur der Hash, jetzt zusätzlich einen Tag lang der verschlüsselte Schlüssel); Datenschutzerklärung und Sicherheits-Ratgeber sagen das in neun Sprachen.** Verifiziert: `npm run check` 376 von 377 grün (1 übersprungen), API-, Store-, Concurrency- und Finders-Tests auf Postgres 17 94 von 94, CI grün, Review in zwei Runden freigegeben, 4 Mutationen je von genau einem Test gefangen, 12 gleichzeitige Versuche auf 3 Instanzen ergeben eine Karte. Bleibt offen: Wer nach einer verlorenen Antwort den Entwurf ändert und neu speichert, hat zwei Karten (deckt B-004 der Session team/* ab). Drei Textkonflikte mit #147, alle „beide behalten“ (stehen im Review). Wartet auf den Merge.

### B-042 Ein Angebot „möglicher Twin“ zeigt nur, was die Person selbst getippt hat    [x] done
- Sources: Review von PR #139 (Rest-Wege a und b), Folge von SEC-02
- Problem: `statusFor` baut `Candidate.card` aus der Zwillingskarte der angebotenen Person (`src/domain/match.ts:619`: Land, Ort, Alter, Sternzeichen, Hörzeit, Beitritt). Eine aus dem Profil abgeschriebene Karte bekommt die Person als möglichen Twin angeboten und liest dort diese sechs Angaben. Mit ihnen wird eine zweite Kopie `mutual`, und der verborgene zweite Artist lässt sich mit einer Karte je Versuch erraten, ohne die Prüffrage und ihr Limit von zehn Antworten am Tag zu berühren. Lokal gemessen: 13 Karten, etwa 20 Anfragen, bei 2.000 Karten `mutual/sure` mit 54,4 Bit, wenn der echte Twin fehlt. Ein Chat öffnet sich dadurch nicht von selbst (PR #139).
- Change: Ein Angebot trägt nur noch die Angaben, die mit dem übereinstimmen, was die betrachtende Person über sich selbst getippt hat (Echo). Ein echter Twin sieht seine eigenen Angaben bestätigt, ein Fremder erfährt nichts Neues. Das Tageslimit der Prüffrage zählt je Zielkarte, egal welche Karte fragt, und eine Karte, die beide Verbindungs-Artists einer anderen nennt, verschwindet für Dritte nicht mehr erkennbar aus der Personenliste.
- Acceptance: `test/abuse.test.ts` „an offer shows a stranger nothing they did not type“ und „a copy built from an offer never becomes mutual or sure, at 2,000 and 5,000 cards“ (heute rot); „guessing the pair with one card per guess learns nothing: neither that card's own status nor the people list tells a right guess from a wrong one before the person answered“; `test/stress.test.ts` zeigt für echte Paare dieselben Zahlen wie vorher (beide Werte im PR).
- Impact 5 x Confidence 0.8 / Effort M = 2.0 (hoch: Sicherheit, steht vor dem Score)
- Needs the owner's decision: no
- Depends on: B-001 (PR #139). Abstimmung mit der Session team/* (Paket match3 ändert `src/domain/match.ts`).
- Files: `src/domain/match.ts`, `src/components/Candidates.tsx`, `src/server/api.ts`, `test/abuse.test.ts`, `docs/architecture.md`
- Gebaut 2026-12-05: PR #154 (`improve/offer-echo`, gestapelt auf #139). Ein Angebot zeigt nur noch, was die lesende Person selbst getippt hat und was die angebotene Karte gleich sagt; eine gelistete Karte zählt nur als Beschreibung einer Person, wenn die getroffenen Fakten zusammen so schwer zu raten sind wie Land und Alter (etwa 1 zu 1.800). Laut Implementierer: Kopien aus allem, was ein Fremder lesen kann, werden bei 2.000 und 5.000 Karten nie `mutual` oder `sure`; richtiges und falsches Raten des zweiten Artists liefern bytegleiche Antworten; Stress-Zahlen unverändert; `npm run check` 377 von 378 grün. Kosten der gewählten Regel: Sind beide Karten eines Paars gelistet und sagen nichts über ihre Besitzer, fällt das Angebot weg (27 von 30 solcher Paare auf 0), jede Verbindung bleibt. **Offen für den Betreiber:** Ein Rest bleibt (ist der echte, nie gelistete Twin auf der Seite, zeigt sich ein richtiger Tipp des zweiten Artists als Angebot); ihn zu schließen kostet 27 von 30 Paaren ohne Angaben über sich ihr einziges Angebot, gelistet oder nicht. Nicht gewählt, steht im PR und in `docs/architecture.md`. **Noch nicht unabhängig geprüft, und #139 darunter wartet auf den dritten Review: nicht mergen.**
- Review 2026-12-06: „changes needed“, in Nacharbeit. Vier Punkte: (1) Die Regel für gelistete Karten kostet echte Paare: auf der realistischen Testpopulation mit gelisteten Karten (5 Seeds × 20 Paare) verlieren 8 von 80 gefundenen Paaren alles und 6 weitere eine Seite; die Aussage „jede Verbindung bleibt“ war falsch, weil der Stress-Test keine gelistete Karte enthält. (2) Das Angebot zeigt den ersten Artist der Karte des Twins; nennt die das Paar in umgekehrter Reihenfolge, ist das der versteckte zweite. (3) Ein richtiger Tipp ist an der Antwortzeit ablesbar, solange die Mail vor der Antwort verschickt wird (#144 der Session team/* verschiebt das). (4) Ein Teil des Unterscheidbarkeits-Tests lief nie. **Entscheidung des Orchestrators für die Nacharbeit: Echte Paare verlieren nichts; eine Regel mit gemessenem Verlust wird nicht ausgeliefert, lieber bleibt der Rate-Weg offen und dokumentiert.** Nicht mergen.
- Nacharbeit 2026-12-06 (829bfe6, CI grün, zweiter Review läuft): Die Regel für gelistete Karten ist ganz entfernt, weil nur das echte Paare nichts kostet (gemessen auf 80 Paaren: Regel wie zuerst gebaut 14 verändert, mildere Fassung 3, ohne Regel 0; neuer Test in `test/stress.test.ts`). Eine Funktion (`pairSides`) legt überall fest, welcher Artist eines Paares öffentlich ist und welcher die Prüffrage beantwortet, gleich in welcher Reihenfolge eine Karte ihn nennt; die Prüffrage fragt nach „dem anderen Artist“. Ein Hallo kommt wieder immer an. Offen und so dokumentiert: Den versteckten Artist zu erraten kostet eine Karte je Versuch; die Antwortzeit verrät einen richtigen Tipp, bis Mails nach der Antwort gehen (#144).
- Zweiter Review 2026-12-06: „changes needed“. Bestätigt: echte Paare lesen wie auf der Basis, das Hallo kommt an, das Reihenfolge-Leck ist für neue Karten zu. **Aber:** Die alphabetische Wahl des öffentlichen Artists dreht ohne Migration bei etwa der Hälfte der schon gespeicherten Karten um, welcher Artist öffentlich ist; wer das Profil vorher und nachher liest, hat das ganze Paar, und schon geteilte Links und Poster nennen dann die Prüfantwort. **Entscheidung des Orchestrators:** Öffentlich bleibt der zuerst getippte Artist jeder Karte, wie bisher; das Leck wird im Angebot selbst geschlossen (ein Angebot zeigt einen Artist nur, wenn die lesende Karte ihn selbst nennt; nennt sie keinen, wird nach beiden gefragt). Dritte Runde läuft. Nicht mergen.
- Erledigt 2026-12-06: PR #154 nach drei Review-Runden freigegeben (02f9631, dazu d2bcc63 mit einem Test und einem Doku-Satz; CI grün; `npm run check` 379 von 380). Was jetzt gilt: Ein Angebot „möglicher Twin“ zeigt von der fremden Karte nur, was die lesende Person selbst getippt hat, auch beim Artist: gezeigt wird ein Artist des Paares nur, wenn die eigene Karte ihn nennt, gefragt wird nach dem anderen; nennt die eigene Karte keinen, wird nach beiden gefragt. Öffentlich bleibt bei jeder Karte der zuerst getippte Artist, wie bisher. Ein Hallo kommt immer an. Echte Paare: 0 von 219 gefundenen Paaren (Seeds 7–21) anders als auf der Basis. **Bleibt offen und steht so in `docs/architecture.md`:** Das Echo bestätigt je Karte einen geratenen Wert (Größenordnung hundert Karten für die Basisfakten einer Twin-Karte; vorher zeigte eine Karte alle auf einmal); den versteckten Artist zu erraten kostet eine Karte je Versuch; mit dem richtigen Artist und abwesendem echtem Twin wird eine Kopie zur bestätigten Verbindung, wie vor der Änderung; die Antwortzeit verrät einen richtigen Tipp, bis Mails nach der Antwort gehen (#144). Nicht geprüft: Postgres, ein echtes 320-px-Bild der zwei Felder.

### B-004 Eine Person, die ihre Karte zweimal getippt hat, zählt als eine    [>] übernimmt Session team/* (Paket match3, Zug-PR)
- Sources: UX-01
- Problem: Wer seinen Link verliert und dieselbe Karte neu tippt, erscheint seinem Twin doppelt, und die neue Karte bekommt keinen Treffer mehr, weil `src/domain/match.ts:409` die alte Kopie als gleich guten Zweitbesten zählt.
- Change: Karten mit gleichem `self` und gleichem `claim` (normalisiert) zählen in `bestFor` und beim Sammeln der Links in `statusFor` als eine Person. Angeboten wird die neueste; hat der Twin zu einer älteren Kopie schon Ja gesagt, bleibt diese verbunden (Annahme: ein gegebenes Ja wiegt mehr als das Alter der Karte). Das heilt auch Doppelkarten, die vor B-003 entstanden sind.
- Acceptance: `test/match.test.ts` „a card typed twice after losing the link is one person: the twin sees one link, the newer card is linked“ (heute rot: B hat 2 Links, A2 hat 0) und „an older copy the twin already said yes to keeps the link“; `test/advance.test.ts` „a yes in advance reaches one card of a person who typed it twice“; `test/stress.test.ts` meldet keine höhere Rate falscher Treffer als vorher (beide Werte im PR).
- Impact 5 x Confidence 0.8 / Effort M = 2.0
- Needs the owner's decision: no
- Depends on: B-001 (sonst könnte eine aus einem Profil abgeschriebene Fälschung als „neueste Kopie“ den echten Twin verdrängen), B-003
- Files: `src/domain/match.ts`, `test/match.test.ts`, `test/advance.test.ts`

### B-005 Die tägliche Löschung läuft im Cron, nicht in einer Nutzeranfrage, und ihre 180 Tage sind getestet    [x] done
- Sources: DB-02, QA-01
- Problem: `src/server/api.ts:162-165` startet den Purge in irgendeiner Nutzeranfrage, jede kalte Instanz purgt bei ihrer ersten Anfrage, jeder Stapel ruft `bump()`, und bei 10.000 Karten wartet die Anfrage 17 bis 80 s; zugleich prüft kein Test, dass die API nach 180 Tagen ohne Änderung löscht (eine Mutation auf 18 Tage blieb grün).
- Change: Eine neue Route `GET /api/purge/` ohne Schlüssel läuft über alle Instanzen höchstens einmal am Tag (eine Zeile in `meta`, gesetzt mit einem einzigen Upsert wie `allow()`), löscht bis `PURGE_SLICE` Karten und ruft `bump()` einmal pro Lauf. `vercel.json` ruft den Cron auf `/api/purge/` statt `/api/health/`; die Route liest die Datenbank und hält sie so wach wie #134. Der Purge im Anfragepfad entfällt. Annahmen: Ein `CRON_SECRET` ist nicht nötig, weil die Tagessperre die Route harmlos macht; `after()` scheidet aus, weil es laut `node_modules/next/dist/docs/app/api-reference/functions/after.md` nur im App Router gilt. Die Indizes aus DB-02 (Teil 2 des Fixes) stehen in B-036.
- Acceptance: DB-02: `test/api.test.ts` „GET /api/me never calls store.purge“ (Spion, heute rot), „a purge run bumps the revision once“, „two instances: the second purge call on the same day does nothing“. QA-01: `test/api.test.ts` „cards go 180 days after their last change, not before and not by creation date“ mit echtem SQLite-Store (181 Tage unverändert: weg; 179 Tage: bleibt; vor 400 Tagen angelegt, heute geändert: bleibt); der Test fällt bei beiden Mutationen aus `audit-tests.md`. `docs/architecture.md` nennt die Route in der API-Tabelle.
- Impact 4 x Confidence 1 / Effort M = 2.0
- Needs the owner's decision: no
- Depends on: B-002 (dieselbe `purge()` löscht dort die verwaisten Zeilen)
- Files: `src/server/api.ts`, `src/server/store.ts`, `vercel.json`, `test/api.test.ts`, `docs/architecture.md`
- Erledigt 2026-12-05: PR #147 (`improve/purge-cron`, gestapelt auf #135). Die Löschung läuft nur noch über `GET /api/purge/`, das der tägliche Vercel-Cron aufruft, höchstens einmal je 20 Stunden über alle Instanzen; `/api/health` zeigt `purge: {at, due}`, `uptime.yml` schlägt an, wenn der letzte Lauf älter als zwei Tage ist. Gemessen vom Reviewer bei 10.000 Karten, 5.505 davon abgelaufen: SQLite 1,5 s, Postgres 17 lokal 0,3 s, je ein `bump()`; vorher laut Implementierer 69 s und 114 s für den ersten Lauf. Verifiziert: `npm run check` 384 von 386 grün (2 nur auf Postgres), Store-, Concurrency- und API-Tests auf Postgres 17 93 von 93, Grenzprobe (genau 180 Tage bleibt, eine Sekunde älter geht), 8 Mutationen, alle von Tests gefangen (eine davon nur auf Postgres, das die CI fährt), Review in zwei Runden freigegeben. Nicht geprüft: das Zeitlimit der Funktion auf Vercel und wie Vercel den Cron aufruft (steht nicht im Repo). Offener Hinweis des Reviewers, nicht umgesetzt: Wirft im Fehlerfall auch `bump()`, nennt das Log diesen statt des ersten Fehlers. Beim Mergen mit #138 und #144 siehe Abschnitt im PR. Wartet auf den Merge.

### B-006 Eine Änderung trägt die Zeit, zu der sie geschrieben wurde    [x] done
- Sources: DB-03
- Problem: `store.update`, `insert` und `setVerdict` bekommen `now` vom Beginn der Anfrage (`src/server/api.ts:157`); liegen zwischen Beginn und Schreiben mehr als `OVERLAP_MS` (120 s), lesen andere Instanzen die Änderung nie, etwa „Zeig mich“ aus oder einen Block.
- Change: `src/server/store.ts` nimmt für `entries.updated` und `verdicts.at` die Zeit beim Schreiben.
- Acceptance: `test/store-concurrency.test.ts` „a write that lands 150 s after its request started is seen by the other instance“ (über `mock.timers`; die zweite Instanz sieht `visible: false` und den Block; heute rot).
- Impact 3 x Confidence 0.5 / Effort S = 1.5 (Confidence 0,5: tritt erst auf, wenn eine Anfrage über 120 s hängt; nach B-005 fast nie)
- Needs the owner's decision: no
- Depends on: –
- Files: `src/server/store.ts`, `test/store-concurrency.test.ts`
- Gebaut 2026-12-05: PR #152 (`improve/server-rest`, gestapelt auf #147 und #135), je Item ein Commit mit einem Test, der auf der Basis rot ist. Laut Implementierer: `npm run check` 389 von 391 grün (2 nur auf Postgres), Postgres 17 147 von 147. **Noch nicht unabhängig geprüft: nicht mergen vor einem Review.**
- Erledigt 2026-12-06: PR #152 freigegeben (ein Review, 9 Mutationen von Tests gefangen, zwei Lücken benannt: „schreibt nur, wenn nicht schon 0“ und sieben der neun Schreibzeiten sind ungetestet). `npm run check` 389 von 391 grün (2 nur auf Postgres), Postgres 17 116 von 116. Nach dem Review ergänzt: Ein Fehler beim Zählen der Mails lässt kein Speichern mehr scheitern (Test „a count of mails that cannot be written…“, ohne den Fix rot). Wartet auf den Merge nach #135 und #147.

### B-007 Eine Nachricht an eine gerade gelöschte Karte bleibt nicht liegen    [x] done
- Sources: BE-06
- Problem: Zwischen der Prüfung „verbunden“ (`src/server/api.ts:413`) und `store.addMessage` kann der Twin seine Karte löschen; die Nachricht bleibt dann bis zu 180 Tage gespeichert, ebenso `setVerdict` und `setHello` des Gegenübers.
- Change: `addMessage`, `setHello` und `setVerdict` in `src/server/store.ts` schreiben als `INSERT … SELECT … WHERE EXISTS` für beide Karten des Paars.
- Acceptance: `test/api.test.ts` „a message sent while the twin deletes the card leaves no row“ (Ablauf `chatrace.ts` Teil B: `SELECT COUNT(*) FROM messages` = 0, heute 1) und „a hello written while the other card is deleted leaves no row“.
- Impact 3 x Confidence 1 / Effort S = 3.0
- Needs the owner's decision: no
- Depends on: B-002 (räumt Reste aus der Zeit davor auf)
- Files: `src/server/store.ts`, `test/api.test.ts`
- Hinweis 2026-12-05: `addMessage` schreibt seit PR #135 (B-002) nur noch, solange beide Karten existieren. Für B-007 bleiben `setVerdict`, `setHello` und die Meldungen in `flags`.
- Gebaut 2026-12-05: PR #152 (`improve/server-rest`, gestapelt auf #147 und #135), je Item ein Commit mit einem Test, der auf der Basis rot ist. Laut Implementierer: `npm run check` 389 von 391 grün (2 nur auf Postgres), Postgres 17 147 von 147. **Noch nicht unabhängig geprüft: nicht mergen vor einem Review.**
- Erledigt 2026-12-06: PR #152 freigegeben (ein Review, 9 Mutationen von Tests gefangen, zwei Lücken benannt: „schreibt nur, wenn nicht schon 0“ und sieben der neun Schreibzeiten sind ungetestet). `npm run check` 389 von 391 grün (2 nur auf Postgres), Postgres 17 116 von 116. Nach dem Review ergänzt: Ein Fehler beim Zählen der Mails lässt kein Speichern mehr scheitern (Test „a count of mails that cannot be written…“, ohne den Fix rot). Wartet auf den Merge nach #135 und #147.

### B-008 Der Betreiber sieht, wenn Mails nicht mehr ankommen    [x] done
- Sources: BE-09
- Problem: Ein Fehler beim Versand (`src/server/api.ts:181`, `src/server/mail.ts`) erzeugt nur eine Logzeile; `/api/health` und `uptime.yml` merken nichts, und die Mail ist der Weg, auf dem ein Twin zurückkommt.
- Change: `trySend` zählt Erfolge und Fehler (`mail_ok`, `mail_fail` in `events`) und führt eine Zahl „Fehler seit dem letzten Erfolg“, die ein Erfolg auf 0 setzt; `/api/health` zeigt beides; `.github/workflows/uptime.yml` schlägt an, wenn diese Zahl 3 oder mehr ist (Annahme: drei Fehlschläge hintereinander sind kein Zufall).
- Acceptance: `test/api.test.ts` „a mailer that throws is counted: events.mail_fail === 1“ und „three failed sends in a row show in /api/health, one success resets it“; `uptime.yml` enthält den Schritt (im PR mit einem Lauf gegen einen lokalen Server gezeigt); `docs/architecture.md` nennt die neuen Felder.
- Impact 3 x Confidence 1 / Effort S = 3.0
- Needs the owner's decision: no
- Depends on: B-002 (gleiche Funktion `tell`)
- Files: `src/server/api.ts`, `.github/workflows/uptime.yml`, `test/api.test.ts`, `docs/architecture.md`
- Gebaut 2026-12-05: PR #152 (`improve/server-rest`, gestapelt auf #147 und #135), je Item ein Commit mit einem Test, der auf der Basis rot ist. Laut Implementierer: `npm run check` 389 von 391 grün (2 nur auf Postgres), Postgres 17 147 von 147. **Noch nicht unabhängig geprüft: nicht mergen vor einem Review.**
- Erledigt 2026-12-06: PR #152 freigegeben (ein Review, 9 Mutationen von Tests gefangen, zwei Lücken benannt: „schreibt nur, wenn nicht schon 0“ und sieben der neun Schreibzeiten sind ungetestet). `npm run check` 389 von 391 grün (2 nur auf Postgres), Postgres 17 116 von 116. Nach dem Review ergänzt: Ein Fehler beim Zählen der Mails lässt kein Speichern mehr scheitern (Test „a count of mails that cannot be written…“, ohne den Fix rot). Wartet auf den Merge nach #135 und #147. Die Mail-Stufe im Uptime-Check kann in den Minuten eines Deploys einmal grundlos anschlagen (altes `/api/health` ohne Feld `mail`).

### B-009 Wer seine Karte von Hand tippt, lädt keine Texterkennung    [x] done
- Sources: FE-01
- Problem: Der Effekt in `src/components/Flow.tsx:348-354` wärmt die Texterkennung auch auf `#/add?type` vor; das kostet 4,9 MB (Englisch) bis 6,3 MB (Deutsch) Datenvolumen und einen WebAssembly-Worker, obwohl kein Bild gewählt wird.
- Change: Die Bedingung lautet `if (mode !== 'new' || typing || slowConnection()) return;`, mit `typing` in den Abhängigkeiten.
- Acceptance: `e2e/site.spec.ts` „typing a card by hand loads no text recognition“: `/#/add?type` öffnen, auf das Formular warten, und bis zum Speichern geht keine Anfrage an `/vendor/tesseract/` (an das Ereignis „gespeichert“ gebunden, nicht an eine Wartezeit; heute rot). Gemessen im PR mit dem Skript aus `audit-frontend.md`: 0 Bytes aus `/vendor/`.
- Impact 3 x Confidence 1 / Effort S = 3.0
- Needs the owner's decision: no
- Depends on: –
- Files: `src/components/Flow.tsx`, `e2e/site.spec.ts`
- Gebaut 2026-12-05: PR #149 (`improve/typed-no-ocr`), eine Bedingung in `Flow.tsx` und ein E2E-Test. Gemessen vom Implementierer: `/vendor/` auf dem Tipp-Weg 4.453.731 B (en) und 5.784.647 B (de) vorher, 0 B nachher; Screenshot-Weg unverändert. `npm run check` 364 von 365 grün. Review durch den Orchestrator (Diff gelesen, 3 Zeilen), kein eigener Review-Agent. CI am 2026-12-06 grün (e2e, postgres, test).

### B-010 Die Datenschutzerklärung nennt keine Kopie ohne Löschfrist mehr    [ ] open
- Sources: SEC-03
- Problem: `src/content/legal.ts` sagt in allen neun Sprachen, die frühere Neon-Datenbank halte eine Kopie „to safeguard the migration“, ohne Frist und ohne Löschweg; damit gelten weder 180 Tage noch „sofort durch den Besitzer“ für Karten und Adressen aus der Zeit vor dem Umzug.
- Change: Nach der Entscheidung des Betreibers wird der Satz entfernt (Kopie gelöscht) oder nennt das Löschdatum (höchstens 180 Tage nach dem Umzug), in allen neun Sprachen.
- Acceptance: `test/content.test.ts` „the privacy text names no copy of the cards without a deletion date“ (heute rot); `grep -c Neon src/content/legal.ts` ist 0 oder jeder Treffer steht in einem Satz mit Datum.
- Impact 3 x Confidence 1 / Effort S = 3.0
- Needs the owner's decision: yes: Gibt es die alte Neon-Datenbank noch, und wird sie gelöscht (bevorzugt) oder an welchem Tag? Das hängt an Tatsachen außerhalb des Repositorys und ist eine rechtliche Aussage.
- Depends on: Betreiber (siehe „Braucht den Betreiber“)
- Files: `src/content/legal.ts`, `test/content.test.ts`

### B-011 Zwei gleichzeitige Ja führen zur Mail „Ihr habt euch gefunden“    [x] done
- Sources: BE-07
- Problem: `decide()` (`src/server/api.ts:238-242`) wählt die Mail aus dem Snapshot der eigenen Instanz; sagen beide gleichzeitig auf zwei Instanzen Ja, hören beide „die andere Hälfte hat Ja gesagt“, und die Mail „open“ kommt nie.
- Change: Nach `setVerdict` liest `decide()` die Zeile des Gegenübers direkt aus der Datenbank und wählt danach „open“ oder „yes“.
- Acceptance: `test/api.test.ts` mit zwei Stores auf einer Datenbank wie `verdicts.ts`: „two simultaneous yeses on two instances send at least one 'open' mail“ (heute rot).
- Impact 3 x Confidence 0.8 / Effort S = 2.4
- Needs the owner's decision: no
- Depends on: B-002 (gleiche Funktion `tell`)
- Files: `src/server/api.ts`, `test/api.test.ts`
- Gebaut 2026-12-05: PR #152 (`improve/server-rest`, gestapelt auf #147 und #135), je Item ein Commit mit einem Test, der auf der Basis rot ist. Laut Implementierer: `npm run check` 389 von 391 grün (2 nur auf Postgres), Postgres 17 147 von 147. **Noch nicht unabhängig geprüft: nicht mergen vor einem Review.**
- Erledigt 2026-12-06: PR #152 freigegeben (ein Review, 9 Mutationen von Tests gefangen, zwei Lücken benannt: „schreibt nur, wenn nicht schon 0“ und sieben der neun Schreibzeiten sind ungetestet). `npm run check` 389 von 391 grün (2 nur auf Postgres), Postgres 17 116 von 116. Nach dem Review ergänzt: Ein Fehler beim Zählen der Mails lässt kein Speichern mehr scheitern (Test „a count of mails that cannot be written…“, ohne den Fix rot). Wartet auf den Merge nach #135 und #147. Belastungsprobe des Reviewers: 50 Runden auf zwei Instanzen, jede mit mindestens einer „open“-Mail, niemand bekam beide; auf der Basis 49 von 50 ohne „open“. `PUT /api/me/advance` hat dasselbe Rennen noch.

### B-012 Ein Link in die App zeigt sofort ein Ladezeichen statt einer leeren Seite    [x] done
- Sources: UX-02
- Problem: `public/route.js:14` versteckt bei jedem `#/…`-Link den Inhalt, bis die App übernimmt (`src/styles/globals.css:1229`); auf schwachem Netz sieht man etwa 10 s eine dunkle Seite ohne Zeichen und hält den privaten Link für kaputt.
- Change: Ein Ladezeichen nur aus CSS (`body::after` mit den drei Balken von `.quiet.loading`, ohne Text) erscheint, solange `html[data-app]` gesetzt ist. Das Verstecken selbst bleibt, wie in `public/route.js:3-5` begründet.
- Acceptance: `e2e/layout.spec.ts` „a key link on a throttled network shows a loading mark while the app starts“: mit gedrosseltem Netz ist, solange `html[data-app]` gesetzt ist, ein sichtbares Ladeelement im Viewport (heute rot).
- Impact 3 x Confidence 0.8 / Effort S = 2.4
- Needs the owner's decision: no
- Depends on: –
- Files: `src/styles/globals.css`, `e2e/layout.spec.ts`
- Gebaut 2026-12-05: PR #150 (`improve/deep-link-mark`), ein CSS-Block und ein E2E-Test. Vorher 3,3 s bis 7,6 s dunkle Seite ohne Zeichen (gedrosselt auf 400 kbit/s), jetzt drei Balken in der Mitte, die mit der App-Ansicht verschwinden; CLS unverändert. Bilder in `screenshots/B-012/`. `npm run check` 364 von 365 grün, `e2e/layout.spec.ts` 58 von 58 lokal. Review durch den Orchestrator (Diff und Bild gelesen), kein eigener Review-Agent. CI am 2026-12-06 grün (e2e, postgres, test).

### B-013 Auf dem iPhone zoomt kein Feld, und eine Überschrift bekommt keinen dunklen Kasten    [x] done (UX-03), UX-04 übernimmt Session team/*
- Sources: UX-03, UX-04
- Problem: Drei Felder haben unter 16 px Schrift (`src/styles/globals.css:1116`, `:442`), sodass iOS Safari direkt vor „Find my twin“ heranzoomt; und `h1:focus` (`globals.css:105`) schaltet bei einem direkt geöffneten Link nur die Umrandung ab, nicht den 7-px-Schatten.
- Change: UX-03: `font-size: 1rem` für `.quick-you .input, .peek-form .input`, `max(16px, 1em)` für `.legal select`, Höhe über `padding`. UX-04: `h1:focus, h1:focus-visible { outline: none; box-shadow: none; }`.
- Acceptance: UX-03: `e2e/layout.spec.ts` „no field on the main path is smaller than 16 px on an iPhone“ (jedes sichtbare `input`, `select`, `textarea` auf `/`, `#/peek` und dem Ein-Bildschirm-Weg). UX-04: `e2e/a11y.spec.ts` „a heading opened by a direct link has no halo“ (`#flow-title` nach direktem Aufruf von `/#/add` hat `box-shadow: none`). Beide heute rot.
- Impact 3 x Confidence 0.8 / Effort S = 2.4
- Needs the owner's decision: no
- Depends on: B-012 (gleiche Datei)
- Files: `src/styles/globals.css`, `e2e/layout.spec.ts`, `e2e/a11y.spec.ts`
- Erledigt 2026-12-05: PR #146 (`improve/ux-small`). Alle Felder und die Sprachwahl im Fuß haben 16 px Schrift; der neue Test `e2e/layout.spec.ts` „every field to type or pick…“ fand vorher 18 Felder unter 16 px. Die Sprachwahl bleibt 72 x 44 px groß und sieht gleich aus. UX-04 (dunkler Kasten um die Überschrift) ist aus dem Branch genommen: Die Session team/* behebt es im Paket layout. Nicht geprüft: echtes iOS-Safari, nur berechnete Schriftgrößen in Chromium. Verifiziert: `npm run check` 366 von 367 grün (1 übersprungen), CI des PR grün (e2e, postgres, test), unabhängiger Review freigegeben, jede Rücknahme des Fixes lässt den genannten Test rot werden. Wartet auf den Merge.

### B-014 Der Kontaktfilter erkennt Telefonnummern mit Komma, Schrägstrich, Stern, Unterstrich und Doppelpunkt    [x] done
- Sources: SEC-04
- Problem: `NUMBER_RUN` in `src/domain/chat.ts:28` kennt nur Leerraum, `-`, `(`, `)` und `.` als Trenner; „0151/2345/6789“ geht deshalb durch, auch in Name und Bio, die Fremde vor jedem Hallo lesen.
- Change: `NUMBER_RUN` nimmt `,/*_:` als Trenner auf: `[\p{Nd}\s\-().,/*_:]`.
- Acceptance: `test/chat.test.ts` „phone numbers split by , / * _ : are refused in chat, name and bio“ (die fünf Zeilen aus `audit-security-privacy.md`, heute rot) und die vorhandenen erlaubten Texte, darunter „Class of 2016–2020 and 1999/2003“, bleiben erlaubt.
- Impact 2 x Confidence 1 / Effort S = 2.0
- Needs the owner's decision: no
- Depends on: –
- Files: `src/domain/chat.ts`, `test/chat.test.ts`
- Stand 2026-12-05: PR #137 nach drei Review-Runden. Runde 3 fand eine Lücke (4 oder mehr Leerzeichen zwischen Zifferngruppen); behoben in c88d773 durch den Orchestrator nach Vorgabe des Reviewers, dessen 90 Leerzeichen-Varianten danach gleich antworten wie vor dem Tempo-Fix, 30 ungesehene Nummern 0 durchgelassen, 30 gewöhnliche Sätze 0 abgelehnt, Median unter 0,1 ms bei 2.000 Zeichen. `npm run check` 368 von 369 grün. Der letzte Commit hat keine vierte Review-Runde und die CI lief beim letzten Blick noch: vor dem Merge `gh pr checks 137` ansehen.
- Erledigt 2026-12-06: PR #137 nach vier Review-Runden freigegeben, CI grün (e2e, postgres, test). Der Filter lehnt jetzt Nummern mit Komma, Schrägstrich, Stern, Unterstrich, Doppelpunkt und beliebig vielen Leerzeichen oder Zeilenumbrüchen ab; 30 ungesehene Nummern in 12 Ländern: 0 durchgelassen (main: 26), 30 gewöhnliche Sätze in neun Sprachen: 0 abgelehnt; Median 0,01 ms bei 2.000 Zeichen. Die öffentliche Karte zeigt eine Zelle erst ab drei Karten, die Zellen stehen von West nach Ost. Bleibt offen, wie auf main (Hinweis des Reviewers): zwei Schreibweisen einer Nummer gehen durch; die genauen Formen stehen außerhalb des Repos in `~/Spotify/research/improve-residual-gaps.md`. Wartet auf den Merge.

### B-015 Die öffentliche Karte zeigt einen Punkt erst ab drei Karten    [x] done
- Sources: SEC-05
- Problem: `pulseOf` (`src/server/api.ts:562-575`) gibt eine 5°-Zelle schon ab einer Karte aus, und die Helligkeit verrät die Zahl 1, 2 oder 3; ein Land mit einer Zelle ist so genauer lesbar als die Länderliste, die erst ab drei Karten etwas zeigt.
- Change: Nur Zellen mit `n >= MIN_PLACE` werden ausgegeben; `docs/architecture.md` nennt die Schwelle auch für die Zellen.
- Acceptance: `test/api.test.ts` „a single card in an empty cell shows no point on /api/pulse“ (heute rot).
- Impact 2 x Confidence 1 / Effort S = 2.0
- Needs the owner's decision: no
- Depends on: –
- Files: `src/server/api.ts`, `test/api.test.ts`, `docs/architecture.md`
- Stand 2026-12-05: PR #137 nach drei Review-Runden. Runde 3 fand eine Lücke (4 oder mehr Leerzeichen zwischen Zifferngruppen); behoben in c88d773 durch den Orchestrator nach Vorgabe des Reviewers, dessen 90 Leerzeichen-Varianten danach gleich antworten wie vor dem Tempo-Fix, 30 ungesehene Nummern 0 durchgelassen, 30 gewöhnliche Sätze 0 abgelehnt, Median unter 0,1 ms bei 2.000 Zeichen. `npm run check` 368 von 369 grün. Der letzte Commit hat keine vierte Review-Runde und die CI lief beim letzten Blick noch: vor dem Merge `gh pr checks 137` ansehen.
- Erledigt 2026-12-06: PR #137 nach vier Review-Runden freigegeben, CI grün (e2e, postgres, test). Der Filter lehnt jetzt Nummern mit Komma, Schrägstrich, Stern, Unterstrich, Doppelpunkt und beliebig vielen Leerzeichen oder Zeilenumbrüchen ab; 30 ungesehene Nummern in 12 Ländern: 0 durchgelassen (main: 26), 30 gewöhnliche Sätze in neun Sprachen: 0 abgelehnt; Median 0,01 ms bei 2.000 Zeichen. Die öffentliche Karte zeigt eine Zelle erst ab drei Karten, die Zellen stehen von West nach Ost. Bleibt offen, wie auf main (Hinweis des Reviewers): zwei Schreibweisen einer Nummer gehen durch; die genauen Formen stehen außerhalb des Repos in `~/Spotify/research/improve-residual-gaps.md`. Wartet auf den Merge.

### B-016 Kartenschalter haben ein Limit    [>] übernimmt Session team/* (PR #144)
- Sources: BE-08
- Problem: `PUT /api/me/visible`, `/bio`, `/email`, `/advance` und `POST /api/me/verdict` (`src/server/api.ts:392`, `:399`, `:494-508`) haben kein Limit; jeder Aufruf schreibt die ganze Karte neu und lässt alle Instanzen nachladen.
- Change: Ein gemeinsames Limit `set:${u.id}` von 60 Aufrufen pro Stunde vor dem Schreiben; `docs/architecture.md` nennt es in der Tabelle der Limits.
- Acceptance: `test/abuse.test.ts` „the 61st card switch within an hour answers 429 rate_limited“.
- Impact 2 x Confidence 1 / Effort S = 2.0
- Needs the owner's decision: no
- Depends on: B-001 (gleiche Datei, Route `advance`)
- Files: `src/server/api.ts`, `test/abuse.test.ts`, `docs/architecture.md`

### B-017 Ein abgelaufener Mail-Link zeigt einen Weg zurück    [x] done
- Sources: UX-06
- Problem: `src/components/MailAction.tsx:35-39` setzt bei einem ungültigen Code nur den Status; Überschrift „Turn on email notifications“ und Knopf „Confirm address“ bleiben, ohne Weg zur Karte oder zur Startseite.
- Change: Bei `mail_link_invalid` ersetzt ein Link zu `#/me` (mit Karte) bzw. `#/` (ohne) den Knopf, dazu ein Satz, dass eine neue Mail auf der eigenen Suche angefordert wird, in allen neun Sprachen; der Tab-Titel nennt den Zustand.
- Acceptance: `e2e/site.spec.ts` „an invalid mail link offers the way back instead of the button“: nach einem ungültigen Code ist `[data-mailgo]` nicht sichtbar und ein Link nach `#/` sichtbar (heute rot).
- Impact 2 x Confidence 1 / Effort S = 2.0
- Needs the owner's decision: no
- Depends on: –
- Files: `src/components/MailAction.tsx`, `src/i18n/*.ts`, `e2e/site.spec.ts`
- Erledigt 2026-12-05: PR #146. Ein ungültiger Mail-Link zeigt „This link no longer works“ mit einem Satz passend zur Art des Links und einem Knopf, der weiterführt; ein Netzfehler behält den Knopf zum Wiederholen. Jeder unbekannte Code bekommt denselben Text, die Seite verrät also nicht, ob es eine Adresse gibt. Neun Sprachen. Verifiziert: `npm run check` 366 von 367 grün (1 übersprungen), CI des PR grün (e2e, postgres, test), unabhängiger Review freigegeben, jede Rücknahme des Fixes lässt den genannten Test rot werden. Wartet auf den Merge.

### B-018 Meldelimits sagen die Wahrheit    [x] done
- Sources: UX-05, BE-10
- Problem: Nach zehn Meldungen am Tag sagt die Seite „in einer Stunde“ (`src/server/api.ts:517`, `src/client/api.ts:24`), und ein Chat-Bericht über dem Limit wird stillschweigend zur Blockierung ohne Kopie (`src/server/api.ts:436`, fest `5` statt `REPORTS_PER_DAY`).
- Change: UX-05: der Server liefert `rate_limited_day`, der Browser zeigt „Versuch es morgen wieder“ in allen neun Sprachen. BE-10: der Chat-Bericht nutzt `REPORTS_PER_DAY` und antwortet über dem Limit mit `429 rate_limited_day`, bevor blockiert wird; die Zeile „Hellos, reports“ in `docs/architecture.md` nennt die echten Zahlen. (Das Wort `hits` in der Doku ändert B-030.)
- Acceptance: UX-05: `test/api.test.ts` „the 11th report of a day answers rate_limited_day“ und `test/client.test.ts` „errorText names tomorrow for rate_limited_day“. BE-10: `test/api.test.ts` „a chat report over the daily limit answers 429 and blocks nothing“.
- Impact 2 x Confidence 1 / Effort S = 2.0
- Needs the owner's decision: no
- Depends on: B-016 (gleiche Datei)
- Files: `src/server/api.ts`, `src/client/api.ts`, `src/i18n/*.ts`, `test/api.test.ts`, `test/client.test.ts`, `docs/architecture.md`
- Erledigt 2026-12-05: PR #146. Das Tageslimit für Meldungen antwortet mit dem neuen Code `rate_limited_day`, die Seite sagt „morgen“ statt „in einer Stunde“ in neun Sprachen. Kein Limit, das eine Person in der Oberfläche erreichen kann, nennt mehr die falsche Wartezeit. Verifiziert: `npm run check` 366 von 367 grün (1 übersprungen), CI des PR grün (e2e, postgres, test), unabhängiger Review freigegeben, jede Rücknahme des Fixes lässt den genannten Test rot werden. Wartet auf den Merge.

### B-019 Die Infopille hält mit „Ruhiger Hintergrund“ an, und Zahlen gehören zu ihren Überschriften    [x] done
- Sources: A11Y-03, A11Y-09
- Problem: `NowPill` (`src/components/Pulse.tsx:30-34`) und das Equalizer-Symbol (`globals.css:123`) laufen trotz „Calm background“ weiter (WCAG 2.2.2), und die Regionen auf Startseite und `#/pulse` heißen „countries are in.“ ohne Zahl (`Pulse.tsx:110-114`).
- Change: A11Y-03: `NowPill` liest `calmStore` und startet keinen Timer; eine Klasse auf `<html>` hält `.eq i` an. A11Y-09: die Zahl bekommt eine `id`, `aria-labelledby` nennt Zahl und Überschrift, die sichtbare `CountUp` bleibt `aria-hidden`.
- Acceptance: A11Y-03: `e2e/a11y.spec.ts` „calm background stops the pill and the equalizer“ (Uhr 10 s vor, Text von `.nowp` gleich, keine unendliche Animation in `document.getAnimations()`). A11Y-09: `e2e/a11y.spec.ts` „the places region is named with its number“.
- Impact 2 x Confidence 1 / Effort S = 2.0
- Needs the owner's decision: no
- Depends on: B-013 (gleiche CSS-Datei)
- Files: `src/components/Pulse.tsx`, `src/styles/globals.css`, `e2e/a11y.spec.ts`
- Gebaut 2026-12-05: PR #156 (`improve/a11y-small`), je Fix ein Commit mit einem Test, der auf main rot ist. Laut Implementierer: `npm run check` 364 von 365 grün, `e2e/a11y.spec.ts` und `e2e/layout.spec.ts` 70 von 70, übrige E2E-Specs 74 von 74. **Noch nicht unabhängig geprüft: nicht mergen vor einem Review.** A11Y-03: Mit „Calm background“ startet die Infopille keinen Timer und der Equalizer steht. A11Y-09: Die Region heißt jetzt „4 countries are in.“ statt „countries are in.“.
- Erledigt 2026-12-06: PR #156 freigegeben (ein Review, CI grün, `npm run check` 364 von 365, jede Rücknahme eines Fixes lässt seinen Test rot werden). Nicht geprüft: echte Screenreader, nur Chromiums Accessibility-Baum. Wartet auf den Merge. Die Region heißt während des Hochzählens durchgehend „4 countries are in.“; die Pille hält sofort an, wenn „Calm background“ eingeschaltet wird.

### B-020 Drei CSS-Korrekturen für Lesbarkeit: Guide-Menü, Kontrast im Vergleich, Linie leerer Felder    [~] in Arbeit (Linie leerer Felder); Guide-Menü und Kontrast übernimmt Session team/* (Paket layout)
- Sources: A11Y-04, A11Y-06, A11Y-11
- Problem: Das Guide-Menü im Fuß verdeckt die letzte FAQ-Antwort und schließt nicht mit Escape (`globals.css:414-417`); grauer Text in der eigenen Zeile des Finder-Vergleichs hat 4,16:1 (`globals.css:517`, `:525`); die Linie leerer Felder hat 1,45:1 (`globals.css:211`).
- Change: A11Y-04: `main[data-view='home']` bekommt unten so viel Platz wie das Menü hoch ist. A11Y-06: `var(--dim)` statt `var(--mute)` in beiden Regeln. A11Y-11: die ruhende Linie von `.input` wird mindestens `#6e6e6e` (3,23:1); im Fokus bleibt die 2-px-Linie.
- Acceptance: A11Y-04: `e2e/layout.spec.ts` „the footer guide menu covers nothing of main“ (`document.elementsFromPoint` im Kasten von `.legal-guides` liefert kein Element aus `main`). A11Y-06: `e2e/layout.spec.ts` „the highlighted finder row has at least 4.5:1“ auf `/audio-twin-finders-compared/`. A11Y-11: `e2e/layout.spec.ts` „an empty field's line has at least 3:1“ für `#f-claim-age`. Alle drei heute rot.
- Impact 2 x Confidence 1 / Effort S = 2.0
- Needs the owner's decision: no
- Depends on: B-019 (gleiche CSS-Datei)
- Files: `src/styles/globals.css`, `e2e/layout.spec.ts`
- Gebaut 2026-12-05: PR #156 (`improve/a11y-small`), je Fix ein Commit mit einem Test, der auf main rot ist. Laut Implementierer: `npm run check` 364 von 365 grün, `e2e/a11y.spec.ts` und `e2e/layout.spec.ts` 70 von 70, übrige E2E-Specs 74 von 74. **Noch nicht unabhängig geprüft: nicht mergen vor einem Review.** Nur A11Y-11: Die ruhende Linie leerer Felder nutzt `--mute` (#8a8a8a), 4,77:1 statt 1,45:1; Fokus bleibt 2 px Lavendel (7,09:1). Bilder in `screenshots/a11y-small/`. Guide-Menü (A11Y-04) und Kontrast im Vergleich (A11Y-06) bleiben bei der Session team/*.
- Erledigt 2026-12-06: PR #156 freigegeben (ein Review, CI grün, `npm run check` 364 von 365, jede Rücknahme eines Fixes lässt seinen Test rot werden). Nicht geprüft: echte Screenreader, nur Chromiums Accessibility-Baum. Wartet auf den Merge. A11Y-11 ist damit für die Felder des Hauptformulars erledigt (4,77:1). **Rest, vom Reviewer gemessen:** Die runden Felder in `.quick-you` und `.peek-form` (`globals.css:1123`) haben weiter 1,78:1, und die Linie „vom Scan gelesen“ (4,37:1) unterscheidet sich von der neuen Ruhelinie nur noch durch die Farbe. Beides offen.

### B-021 Der E2E-Job läuft in drei Teilen und weit unter seinem Zeitlimit    [x] done
- Sources: QA-02
- Problem: Der E2E-Job in `.github/workflows/test.yml` braucht 1.256 bis 1.319 s seiner 1.500 s mit einem Worker; ein einziger Retry oder ein langsamer Runner bricht ihn ab und blockiert jeden Merge, auch die aller anderen Punkte hier.
- Change: Der Build läuft einmal und gibt `.next` als Artefakt weiter; `matrix: shard: [1/3, 2/3, 3/3]` mit `--shard`, je eigener Server und `workers: 1`; die Sprachschleifen (`site.spec.ts:71`, `:241`, `:257`, `guides.spec.ts:49`) werden je ein Test pro Sprache; ein Schritt gibt als `flaky` gemeldete Tests als Warnung aus.
- Acceptance: Ein CI-Lauf des PR zeigt drei E2E-Jobs, jeder unter 750 s (die Hälfte des Limits), und dieselbe Zahl Tests wie vorher plus die geteilten Sprachtests; die Warnung erscheint, wenn ein Test erst im Retry grün wird (einmal mit einem absichtlich wackligen Test im PR gezeigt und wieder entfernt).
- Impact 4 x Confidence 0.8 / Effort M = 1.6
- Needs the owner's decision: no
- Depends on: –
- Files: `.github/workflows/test.yml`, `playwright.config.ts`, `e2e/site.spec.ts`, `e2e/guides.spec.ts`
- Erledigt 2026-12-05: PR #141 (`improve/ci-time`). E2E läuft in vier Shards, längster Job 403 s statt 1.340 s von 1.500 s; jeder der 138 Tests läuft genau einmal (Vereinigung der Shard-Listen gleich der Gesamtliste). Verifiziert: drei grüne CI-Läufe des PR, unabhängiger Review freigegeben. Wartet auf den Merge.
- Nachtrag 2026-12-06: In vier von acht Läufen mit Shards (zwei auf #141, zwei auf #158) bestand der Test „Is a card already describing you?“ erst im zweiten Versuch. Ursache belegt: Der Test setzte seine Datei auf das erste Datei-Feld im Dokument, sobald die Adresse `#/add` zeigte; in diesem Augenblick ist das noch das Feld der Startseite. Erzwungen scheitert der alte Selektor jedes Mal, der neue (`input[data-scan="claim"]`) besteht. Commit 403bb38 in #141, vom Orchestrator, ohne zweiten Review. Die Seite selbst hat keinen Fehler. Nicht geklärt: warum die Shards das Fenster häufiger treffen als der ungeteilte Lauf.

### B-022 Die echte Texterkennung läuft in einem Test    [ ] open
- Sources: QA-03
- Problem: Alle E2E-Tests mit Bild ersetzen `globalThis.Tesseract` durch eine Attrappe; `tesseract.min.js`, der Worker, der WebAssembly-Kern unter der CSP und die Sprachmodelle laufen nie, obwohl Screenshots der Hauptweg sind.
- Change: Ein erfundener, synthetisch gerenderter Twin-Screenshot (keine echten Personen) unter `e2e/fixtures/twin-card.png` und ein Test ohne Attrappe im Projekt `desktop`, markiert mit `test.slow()`.
- Acceptance: `e2e/site.spec.ts` „a real screenshot is read on the device“: Alter, Sternzeichen und erster Artist stehen im Formular, keine Anfrage ging an einen fremden Ursprung, die Konsole meldet keine CSP-Verletzung. Der Test wird rot, wenn `public/vendor/tesseract/` umbenannt wird (einmal im PR gezeigt).
- Impact 4 x Confidence 0.8 / Effort M = 1.6
- Needs the owner's decision: no
- Depends on: B-021 (Laufzeit)
- Files: `e2e/site.spec.ts`, `e2e/fixtures/twin-card.png`

### B-023 Gleichzeitige Änderungen einer Karte überschreiben „Zeig mich“ nicht mehr    [x] done
- Sources: BE-04
- Problem: `PUT /api/me` (`src/server/api.ts:379`) und die Schalter-Routen lesen die Karte aus dem Snapshot, warten und schreiben die ganze JSON-Spalte zurück; wer „Show me to people like me“ ausschaltet, während ein Speichern läuft, steht danach wieder in der Liste.
- Change: `src/server/store.ts` bekommt `patch(id, fields, now)`, das nur die genannten Felder setzt (`jsonb_set` in Postgres, `json_set` in SQLite, in einem Statement); `PUT /api/me` lässt `visible`, `bio` und `advance` in der Datenbank unberührt.
- Acceptance: `test/api.test.ts` „switching off while a form save is in flight ends with visible === false“ (Ablauf `rmw.ts`, heute rot), auf SQLite und im CI-Job auf Postgres.
- Impact 3 x Confidence 1 / Effort M = 1.5
- Needs the owner's decision: no
- Depends on: B-016 (gleiche Routen)
- Erledigt 2026-12-07 in PR #171, anders als geplant: `patch` liest den Text der Karte, setzt die genannten Felder und schreibt mit `UPDATE … WHERE id = ? AND data = ?` (bei Konflikt erneut, bis zu zehnmal mit kurzer Zufallspause), weil Postgres Karten mit einem einzelnen Surrogat nicht als jsonb liest; `str()` macht Text seitdem mit `toWellFormed()` gültig.
- Files: `src/server/store.ts`, `src/server/api.ts`, `test/api.test.ts`

### B-024 Die Personenliste funktioniert bei 400 % Zoom und für Screenreader    [>] übernimmt Session team/* (Paket layout, Zug-PR)
- Sources: A11Y-01, A11Y-05, A11Y-08
- Problem: Jede Person in `#/people` ist genau eine Fensterhöhe hoch und schneidet Name, Grund und gemeinsame Artists ab (`globals.css:845`, `:865`); die versteckte Rückseite wird bei niedrigen Fenstern fokussierbar (`PeopleFeed.tsx:364`); der Rang „#1“ wird als „Nummernzeichen 1“ gelesen (`PeopleFeed.tsx:332`).
- Change: A11Y-01: `@media (max-height: 34rem)` hebt Einrasten und feste Höhe auf, wie `.screen.tall`. A11Y-05: `inert={!flipped}` auf `div.flipcard`. A11Y-08: sichtbares `#1` `aria-hidden`, daneben `t.topPlace(rank)` als `sr`-Text.
- Acceptance: A11Y-01: `e2e/layout.spec.ts` „a person's name and shared artists fit at 320×256 and 844×390“ (heute rot mit `bottom 309 > 256`). A11Y-05: `e2e/a11y.spec.ts` „twenty tabs through the people list at 320×256 never land inside aria-hidden“. A11Y-08: `e2e/a11y.spec.ts` „the rank is read as a place“ (Aria-Snapshot von `[data-person]` enthält `en.topPlace(1)`).
- Impact 3 x Confidence 1 / Effort M = 1.5
- Needs the owner's decision: no
- Depends on: B-020 (gleiche CSS-Datei)
- Files: `src/styles/globals.css`, `src/components/PeopleFeed.tsx`, `e2e/layout.spec.ts`, `e2e/a11y.spec.ts`

### B-025 Die eigene Twin-Karte lässt sich für andere Finder kopieren    [x] done
- Sources: competitors.md Z. 196–200 und 209–210 (niemand findet seinen Twin), Z. 282–284 (Rat „trag dich überall ein“)
- Problem: Bei 1.535 Karten ist der Twin selten bei uns; der Vergleich der Finder (`src/content/guides/finders.ts`) rät ehrlich, sich auch anderswo einzutragen, aber jede Person muss ihre Karte dafür auf jeder Seite neu abschreiben.
- Change: Auf „Meine Suche“ ohne Twin kopiert ein Knopf die Hinweise der Twin-Karte als Klartext in der Sprache der Person (dieselben Felder wie der Wiedererkennungs-Link: Ort, Alter, Sternzeichen, Hörzeit, Beitritt, erster Verbindungs-Artist; nie der zweite, nie etwas über die Person selbst) und verlinkt den Vergleich der Finder. Nichts geht an den Server. Annahme: Ein Twin, der woanders gefunden wird, ist für die Person besser als keiner, und genau das verspricht der Ratgeber schon.
- Acceptance: `test/share-kit.test.ts` „the copy for other finders carries the twin's clues and never the second artist or anything about the owner“; `e2e/share.spec.ts` „copying for other finders sends no request“ (Netzwerk-Log leer zwischen Klick und Zwischenablage).
- Impact 3 x Confidence 0.5 / Effort S = 1.5
- Needs the owner's decision: no
- Depends on: –
- Files: `src/components/Me.tsx`, `src/client/share-kit.ts`, `src/i18n/*.ts`, `test/share-kit.test.ts`, `e2e/share.spec.ts`
- Gebaut 2026-12-05: PR #155 (`improve/copy-clues`). Ein Knopf „Copy for other finders“ in der Teilen-Leiste von „Meine Suche“ (nur solange kein Twin verbunden ist) kopiert Ort, Alter, Sternzeichen, Hörzeit, Beitritt und den ersten Artist als Klartext in der Sprache der Person, dazu den Wiedererkennungs-Link; die Felder kommen aus derselben Funktion wie dieser Link, nie der zweite Artist, nichts über die Person. Nichts geht an den Server (E2E prüft ein leeres Netzwerk-Log). Laut Implementierer: `npm run check` 365 von 366 grün, `e2e/share.spec.ts` und die Tests zu „Meine Suche“ 18 von 18. Bilder in `screenshots/B-025/`. Beim Mergen mit #140 braucht `findersText` das neue Argument `locale` (Typecheck meldet es). **Noch nicht unabhängig geprüft: nicht mergen vor einem Review.**
- Review 2026-12-06: PR #155 freigegeben (1.152 Texte aus 128 Kombinationen × 9 Sprachen ohne leere Zeile, ohne zweiten Artist; Mutationen rot; 0 Requests beim Kopieren). Drei kleine Punkte in Nacharbeit: Zeilenumbrüche im Ersatztext ohne Clipboard-API, Wortlaut pl/tr/it. **Folgepunkt nach #139:** Ein Feld „erster Artist“, das selbst den zweiten nennt („X feat. Y“), geht wie auf `main` unverändert in Link, Poster, Post und diesen Text; der Filter `givesAway` aus #139 gehört in `cluesOfClaim`.
- Erledigt 2026-12-06: Die drei Punkte sind behoben (Commits 3eaaf4c, a394e0b; vom Orchestrator gelesen: der Ersatztext behält seine Zeilen, der E2E-Test vergleicht jetzt Zeile für Zeile; `npm run check` 365 von 366, `e2e/share.spec.ts` 8 von 8). Wartet auf den Merge.

### B-026 Ein Reiterwechsel holt `/api/me` nicht doppelt, und eine neue Nachricht wird angesagt    [~] FE-03 erledigt in PR #173, A11Y-02 offen
- Sources: FE-03, A11Y-02
- Problem: Der Effekt in `src/components/Shell.tsx:120-136` hängt an `route.view` und holt bei jedem Wechsel zwischen `#/me`, `#/people`, `#/messages`, `#/card` den teuersten Endpunkt erneut; die Statuszeile (`Shell.tsx:202`) spricht nur außerhalb dieser Ansichten, sodass ein Screenreader stumm bleibt, wenn der Twin in der offenen Nachrichtenliste schreibt.
- Change: FE-03: der Effekt läuft nur für `away`; die Initialen liefert `Me` über einen Setter im `AppContext`. A11Y-02: eine `role="status"` neben den Tabs (`HomeTabs.tsx`) zeigt `t.chat.unread(unread)`, sobald `unread` steigt, gespeist aus den Daten, die `Me` beim Polling ohnehin lädt.
- Acceptance: FE-03: `e2e/site.spec.ts` „switching between the search tabs asks /api/me no extra time“ (erwartet 0, heute 3). A11Y-02: `e2e/a11y.spec.ts` „a new message is announced while the messages list is open“ (Twin schreibt per API, Uhr 20 s vor, eine `[role=status]` enthält `en.chat.unread(1)`).
- Impact 3 x Confidence 0.8 / Effort M = 1.2
- Needs the owner's decision: no
- Depends on: –
- Files: `src/components/Shell.tsx`, `src/components/HomeTabs.tsx`, `src/components/Me.tsx`, `e2e/site.spec.ts`, `e2e/a11y.spec.ts`
- Teilweise erledigt 2026-12-07 in PR #173 (mit B-027): FE-03. Der Kopf schaut nur noch außerhalb von „Meine Suche“ nach (`away`), dort weiter bei jedem Ansichtswechsel, weil `e2e/a11y.spec.ts` das für die gesprochene Zahl verlangt; die Initialen liefert `Me` über `setOwnMark` im `AppContext`. Test „switching between the search tabs asks /api/me no extra time“: auf main 5 Abrufe (der erste und je einer pro Wechsel), mit dem PR 1. Offen bleibt A11Y-02.

### B-027 Ratgeber und Startseite laden nur, was ihre erste Ansicht braucht    [x] done
- Sources: FE-02
- Problem: `src/components/Shell.tsx:22-33` importiert Formular, Suche, Chat, Profil und gespeicherte Geschichte statisch, und `HomeDrop.tsx:5` zieht die ganze OCR-Auswertung nach; jede Seite lädt so rund 80 KB gzip JavaScript, das Lighthouse zu 84 bis 90 KiB als ungenutzt zählt, und das ist der Hauptgrund für das simulierte LCP von 3 s.
- Change: Flow, EditFlow, Me, ProfilePage, SavedStory, KeyForm, MailAction, Pulse und Peek kommen per `dynamic(…, { ssr: false })` wie `LegalPage`; `warmScan` zieht in ein kleines Modul, das `scan.ts` erst per `import()` holt.
- Acceptance: `test/content.test.ts` „the guide and home chunks hold no app view“ (in den Chunks aus `build-manifest.json` für `/[guide]` und `/` fehlt `data-ppl-empty`, heute rot); Lighthouse-Median aus fünf Läufen mit `--lang=en-US` auf `/` und `/audio-twin/`: ungenutztes JavaScript unter 40 KiB, Werte in `scorecard.md` eingetragen.
- Impact 3 x Confidence 0.8 / Effort M = 1.2
- Needs the owner's decision: no
- Depends on: B-026 (gleiche Datei)
- Files: `src/components/Shell.tsx`, `src/components/HomeDrop.tsx`, `src/client/scan.ts`, `test/content.test.ts`
- Erledigt 2026-12-07: PR #173 (`fix/b-027-lean-guides`), Ratgeber und Startseite zusammen (home3, #148, war geschlossen, ohne die Startseite zu ändern). Neun Ansichten per `dynamic(…, { ssr: false })`, `warmScan` der Startseite in `src/client/warm-scan.ts`; `NowPill` und `initialsOf` zogen aus den Ansichts-Dateien, weil ihr statischer Import die ganze Ansicht zurück in den ersten Chunk holte. Der Build-Test liest neben `build-manifest.json` auch die Skripte im vorgerenderten HTML (der Sprach-Shell steht nur dort) und läuft in der CI im E2E-Shard 1/4 nach dessen Build. Lighthouse (Median aus 5, mobil, `--lang=en-US`, lokal): ungenutztes JavaScript `/` 93,5 → 29,6 KiB, `/audio-twin/` 98,3 → 31,3 KiB, nur noch React selbst; Werte in `scorecard.md`. Verifiziert: `npm run check` 541 von 544 (3 nur Postgres), E2E ohne GPU 258 von 258, mit GPU 254 von 258 unter Last (die vier einzeln und dreimal wiederholt grün), Ratgebertext per `curl` vollständig im HTML, Screenshots vorher/nachher pixelgleich. Brachte FE-03 aus B-026 mit: Ohne es holte ein nachgeladenes `Me` `/api/me` beim Öffnen der eigenen Karte zweimal. Wartet auf den Merge.
- Nach dem ersten Review dazu: alle 13 nachgeladenen Ansichten teilen `src/components/lazy-view.tsx`; schlägt das Laden fehl (nach einem Deploy, Skew Protection ist im Hobby-Plan aus), lädt die Seite einmal neu, sonst zeigt sie `t.netError` mit „Erneut versuchen“; die Wartemarke fällt erst, wenn die Ansicht gerendert ist; das Formular wird im Leerlauf vorgeladen (nicht bei Save-Data). `npm run check` danach 547 von 550, 3 nur auf Postgres; E2E 260 von 260.

### B-028 Die CI prüft Missbrauchsgrenzen auf Postgres, Safari-Technik und bekannte Lücken    [ ] open
- Sources: QA-04, QA-08
- Problem: Der Postgres-Job in `.github/workflows/test.yml` lässt `test/abuse.test.ts` aus; Playwright startet nur Chromium (`playwright.config.ts:18-21`); `npm audit` läuft in keinem Job.
- Change: QA-04: der Postgres-Job nimmt jede Testdatei, die `helpers/api-server.ts` oder `helpers/database.ts` importiert. QA-08: ein Projekt `iphone` (WebKit, `devices['iPhone 15']`, `grep: /@phone/`), `npx playwright install --with-deps chromium webkit`, und `npm audit --audit-level=high --omit=dev` im Job `test`.
- Acceptance: QA-04: der Log des Postgres-Jobs nennt `abuse.test.ts` mit allen 18 Tests grün. QA-08: der E2E-Log zeigt das Projekt `iphone` mit den `@phone`-Tests grün; der Schritt `npm audit` erscheint im Job `test`.
- Impact 3 x Confidence 0.8 / Effort M = 1.2
- Needs the owner's decision: no
- Depends on: B-021 (gleiche Dateien, und WebKit verlängert die Laufzeit)
- Files: `.github/workflows/test.yml`, `playwright.config.ts`
- Teilweise erledigt 2026-12-05 in PR #141: QA-04 (der Postgres-Job findet seine Dateien per grep und fährt 7 statt 3, darunter `abuse`; 114 von 114 grün) und QA-08 zweite Hälfte (`npm audit --omit=dev --audit-level=high` als eigener Schritt). Offen bleibt die erste Hälfte von QA-08 (ein zweiter Browser).

### B-029 Vier Versprechen bekommen Verhaltenstests statt Textprüfungen    [ ] open
- Sources: QA-05, QA-09, QA-11, QA-12
- Problem: Das `Secure`-Attribut des Schlüssel-Cookies (`src/server/api.ts:116`), der echte Resend-Aufruf und der 500-Pfad (`src/server/mail.ts:226-233`, `api.ts:541-543`) laufen in keinem Test; vier Prüfungen „keine Kartendaten in der Mail“ können an zufälligen Codes rot werden; der Schlüssel-Hash ist nur per Quelltext-Regex geschützt (`test/finders.test.ts:125-126`).
- Change: Nur Tests: QA-05: Server mit `publicUrl: 'https://twin.example'` und exakter Prüfung von `set-cookie` mit und ohne `Secure`. QA-09: `globalThis.fetch` ersetzt, `mailer()` geprüft (Adresse, Header, Body, Wurf bei 500), ein Store mit werfendem `sync` ergibt `{ status: 500, code: 'internal', error: 'Internal error' }`. QA-11: Helfer `withoutCodes(mail)` in `test/helpers/`, in allen fünf Prüfungen benutzt. QA-12: `test/store.test.ts` prüft, dass `token_hash` nach dem Speichern nicht den Schlüssel enthält.
- Acceptance: QA-05: `test/api.test.ts` „the key cookie is Secure over https and only there“ fällt, wenn `; Secure` entfernt wird (Mutation im PR gezeigt). QA-09: `test/mail.test.ts` „the mailer posts to Resend and throws on 500“ und `test/api.test.ts` „an unexpected error answers 500 internal without details“. QA-11: `grep -c withoutCodes test/api.test.ts` ist mindestens 5. QA-12: `test/store.test.ts` „the stored hash is not the key“.
- Impact 2 x Confidence 1 / Effort M = 1.0
- Needs the owner's decision: no
- Depends on: B-002 (gleiche Testdatei)
- Files: `test/api.test.ts`, `test/mail.test.ts`, `test/store.test.ts`, `test/helpers/`

### B-030 Inserts nennen ihre Spalten, und die tote Tabelle `hits` wird nicht mehr gepflegt    [x] done
- Sources: DB-07, DB-08
- Problem: Alle Inserts in `src/server/store.ts` sind positionsbasiert, sodass die erste neue Spalte in SQLite abbricht und in Postgres still einen Default schreibt; `DELETE FROM hits` (`store.ts:329`) läuft jede Minute auf einer Tabelle, in die seit #112 niemand schreibt, und `docs/architecture.md` nennt `hits` als Zähler.
- Change: DB-07: jedes `INSERT INTO` bekommt eine Spaltenliste; `docs/architecture.md` („Storage under concurrency“) hält fest, dass neue Daten eine neue Tabelle bekommen. DB-08: `DELETE FROM hits` und der Index `hits_k_at` entfallen; die Doku sagt `limits`.
- Acceptance: DB-07: `test/store.test.ts` „every INSERT in store.ts names its columns“ (Textprüfung, heute rot). DB-08: `grep -n "hits" src/server/store.ts docs/architecture.md` trifft nur noch die `CREATE TABLE`-Zeile; `npm run check` grün.
- Impact 1 x Confidence 1 / Effort S = 1.0
- Needs the owner's decision: no
- Depends on: B-002, B-003, B-023 (gleiche Datei)
- Files: `src/server/store.ts`, `test/store.test.ts`, `docs/architecture.md`
- Erledigt 2026-12-07 in PR #174 (`fix/b-030-insert-columns`). Alle 13 `INSERT INTO` in `store.ts` nennen ihre Spalten; eine neue Spalte lässt alte Instanzen während eines Deploys nicht mehr abbrechen (SQLite) oder still einen Default schreiben (Postgres). `allow()` löscht nicht mehr jede Minute aus `hits`, der Index `hits_k_at` wird nicht mehr angelegt; die Tabelle bleibt (Schema nur additiv). Die Doku nennt `limits` und hält fest: neue Daten bekommen eine neue Tabelle, jedes `INSERT` nennt seine Spalten. Zwei Test-Treiber in `test/api.test.ts` erkannten die SQL am alten Text und sind angepasst. Verifiziert: neuer Test vorher rot (13 Inserts), nachher grün; `grep -n "hits"` trifft nur die `CREATE TABLE`-Zeile; `npm run check` 546 von 549 grün (3 übersprungen, nur Postgres); DB-Testdateien auf Postgres 17 lokal 221 von 221. Wartet auf den Merge.

### B-031 Keine leere Navigation, und nach „Zurück“ liegt der Fokus auf der Überschrift    [x] done
- Sources: A11Y-07, A11Y-10
- Problem: `<nav aria-label="Wrapped Audio Twin">` in `src/components/Shell.tsx:187-189` ist in fast jeder Ansicht leer und heißt wie der Marken-Link; wer zur Startseite zurückkehrt, hat den Fokus auf `body` (`Shell.tsx:153-158`).
- Change: A11Y-07: das `<nav>` erscheint nur mit Link, sonst ein `<div>` ohne Rolle. A11Y-10: beim Wechsel zu `home` nach einer offenen Ansicht bekommt die h1 der Startseite den Fokus (`tabIndex={-1}`, `preventScroll`).
- Acceptance: A11Y-07: `e2e/a11y.spec.ts` „every navigation landmark in #/me holds a link“. A11Y-10: `e2e/a11y.spec.ts` „going back home puts focus on the heading“ (`#/key` öffnen, „Back“, `main h1` hat den Fokus).
- Impact 1 x Confidence 1 / Effort S = 1.0
- Needs the owner's decision: no
- Depends on: B-027 (gleiche Datei)
- Files: `src/components/Shell.tsx`, `src/components/HomeStory.tsx`, `e2e/a11y.spec.ts`
- Gebaut 2026-12-05: PR #156 (`improve/a11y-small`), je Fix ein Commit mit einem Test, der auf main rot ist. Laut Implementierer: `npm run check` 364 von 365 grün, `e2e/a11y.spec.ts` und `e2e/layout.spec.ts` 70 von 70, übrige E2E-Specs 74 von 74. **Noch nicht unabhängig geprüft: nicht mergen vor einem Review.** A11Y-07: Das `<nav>` erscheint nur noch mit Link. A11Y-10: Nach „Zurück“ zur Startseite liegt der Fokus auf der h1, beim ersten Laden nicht.
- Erledigt 2026-12-06: PR #156 freigegeben (ein Review, CI grün, `npm run check` 364 von 365, jede Rücknahme eines Fixes lässt seinen Test rot werden). Nicht geprüft: echte Screenreader, nur Chromiums Accessibility-Baum. Wartet auf den Merge. Sehende Tastaturnutzer sehen nach „Zurück“ keinen Fokusring auf der (unsichtbaren) h1; das ist wie in den anderen Ansichten. Das verbliebene `<nav>` der Startseite heißt weiter wie der Marken-Link.

### B-032 Aufräumen im Frontend: Schriften-Cache, tote CSS-Klassen, Listener der Startseite    [ ] open
- Sources: FE-05, FE-06, FE-07
- Problem: Schriften ohne Hash im Namen sind ein Jahr `immutable` (`next.config.ts:24`); neun CSS-Klassen kommen nirgends mehr vor (`globals.css:491` bis `:928`); `HomeDrop` meldet fünf Fenster-Listener bei jedem Rendern neu an (`HomeDrop.tsx:33-58`).
- Change: FE-05: `/fonts/` bekommt `ONE_WEEK` statt `IMMUTABLE` (Annahme: einfacher als Hash-Namen, und eine Woche Verzug bei einer neuen Glyphe ist hinnehmbar). FE-06: die neun Regeln werden gelöscht. FE-07: `open` per `useEffectEvent`, Effekt mit `[]`, wie in `Flow.tsx:339-345`.
- Acceptance: FE-05: `test/headers.test.ts` „no file without a hash in its name is immutable“. FE-06: `test/content.test.ts` „every class in globals.css is used in src/ or public/“ (mit der Liste zusammengesetzter Präfixe; heute rot). FE-07: der bestehende E2E-Test für das Ablegen auf der Startseite bleibt grün.
- Impact 1 x Confidence 1 / Effort S = 1.0
- Needs the owner's decision: no
- Depends on: B-024 (gleiche CSS-Datei)
- Files: `next.config.ts`, `src/styles/globals.css`, `src/components/HomeDrop.tsx`, `test/headers.test.ts`, `test/content.test.ts`

### B-033 Die Doku nennt echte Testzeiten, und eine Vorschau ohne Adresse liefert keine Sitemap    [ ] open
- Sources: QA-13, QA-14
- Problem: `docs/architecture.md` nennt „about a minute“ und „about 3 minutes“, gemessen sind 3,7 bis 9,2 bzw. 15 bis 23 min; dass ein Build ohne `PUBLIC_URL` eine alte `sitemap.xml` löscht (`scripts/prebuild.ts:88`), prüft kein Test.
- Change: QA-13: die Zeilen sagen „about 4 minutes, most of it the stress test“ und „15 to 20 minutes“ und nennen `node --test $(ls test/*.test.ts | grep -v stress)` als schnellen Lauf. QA-14: der Hauptteil von `prebuild.ts` wird als Funktion aufrufbar.
- Acceptance: QA-13: die Tabelle „Commands“ zeigt die neuen Zeiten. QA-14: `test/content.test.ts` „a build without PUBLIC_URL leaves no sitemap.xml“ (einmal mit, einmal ohne Adresse).
- Impact 1 x Confidence 1 / Effort S = 1.0
- Needs the owner's decision: no
- Depends on: B-021 (danach stimmen die Zeiten)
- Files: `docs/architecture.md`, `scripts/prebuild.ts`, `test/content.test.ts`
- Teilweise erledigt 2026-12-05 in PR #141: QA-13 (gemessene Testzeiten und funktionierende Befehle in `CONTRIBUTING.md` und `docs/architecture.md`). Offen bleibt der Sitemap-Teil.

### B-034 Speichern, Ja und Nachrichten warten nicht mehr auf Mails    [>] übernimmt Session team/* (Paket server3, Zug-PR)
- Sources: BE-03
- Problem: `src/server/api.ts:285` und `:295` senden Mails nacheinander vor der Antwort, je bis zu 8 s (`src/server/mail.ts`); eine neue Karte mit vier Mails antwortete nach 8.036 ms.
- Change: Mails werden als Zeilen in einer additiven Tabelle `outbox` abgelegt und sofort parallel mit einem Gesamtbudget von 1 s versucht; was danach noch offen ist, schickt die nächste Anfrage einer beliebigen Instanz (höchstens 5 pro Anfrage) und der tägliche Lauf aus B-005. Annahme: `after()` gibt es im Pages Router nicht (siehe B-005), und `@vercel/functions` wäre eine neue Abhängigkeit für etwas, das eine Tabelle löst.
- Acceptance: `test/api.test.ts` „with a mailer that waits 5 s, POST /api/entries answers 201 within 1 s“ und „a mail left in the outbox goes out with the next request, once“.
- Impact 4 x Confidence 0.8 / Effort L = 0.8
- Needs the owner's decision: no
- Depends on: B-002 (atomare Marke), B-003 (Antwort nach dem Insert), B-005 (täglicher Lauf)
- Files: `src/server/api.ts`, `src/server/store.ts`, `src/server/mail.ts`, `test/api.test.ts`

### B-035 `route.js` bekommt einen Hash im Namen und wird lange gecacht    [x] done
- Sources: FE-04
- Problem: `/route.js` blockiert das Rendern und ist `no-cache` (`next.config.ts:28-29`); vor jedem ersten Bild steht eine Rückfrage an den Server (Lighthouse: 306 ms auf `/`).
- Change: `scripts/prebuild.ts` schreibt die Datei zusätzlich als `/route.<sha256-8>.js` mit einer Konstante für den Namen, `_document.tsx` bindet diesen ein, `next.config.ts` gibt ihm `IMMUTABLE`. Die Absicht des Kommentars („must reach returning visitors at once“) gilt weiter, weil ein neuer Inhalt einen neuen Namen bekommt.
- Acceptance: `test/content.test.ts` „the render-blocking script carries the hash of its content in its name“; `curl -sD - http://localhost:4173/route.<hash>.js` zeigt `immutable`.
- Impact 2 x Confidence 0.8 / Effort M = 0.8
- Needs the owner's decision: no
- Depends on: B-033 (gleiche Datei `prebuild.ts`)
- Files: `scripts/prebuild.ts`, `src/pages/_document.tsx`, `next.config.ts`, `test/content.test.ts`

### B-036 Abfragen nach den Paaren einer Person nutzen einen Index    [x] done
- Sources: DB-05, DB-06 (dazu Teil 2 des Fixes von DB-02, dessen Quelle bei B-005 steht)
- Problem: `pair LIKE ? OR pair LIKE ?` in `src/server/store.ts:302`, `:322`, `:375`, `:379` und im Purge liest jedes Mal die ganze Tabelle, `GET /api/me` macht das fünfmal und zwei davon doppelt (`api.ts:374`, `:264`); `verdicts (at)` hat keinen Index für den inkrementellen Abgleich (`store.ts:199`).
- Change: DB-05: Ausdrucksindizes `substr(pair, 1, 36)` und `substr(pair, 38)` auf `hellos`, `messages`, `flags`, `verdicts`, `advances`, Abfragen und Purge auf diese Ausdrücke umgestellt; `chats(u, unread, said)` bekommt die schon gelesenen Werte. DB-06: `CREATE INDEX IF NOT EXISTS verdicts_at ON verdicts (at)`. Die Tests in `test/store.test.ts` bekommen UUIDs als IDs.
- Acceptance: DB-05: `test/api.test.ts` „GET /api/me sends at most 6 statements and none twice“ (Anweisungszähler wie `count.ts`, heute 8); `test/store.test.ts` „the pair lookups use an index“ (`EXPLAIN QUERY PLAN` enthält `USING INDEX`). DB-06: `test/store.test.ts` „the incremental verdict read uses verdicts_at“.
- Impact 2 x Confidence 0.8 / Effort M = 0.8
- Needs the owner's decision: no
- Depends on: B-005, B-030 (gleiche Datei)
- Files: `src/server/store.ts`, `src/server/api.ts`, `test/store.test.ts`, `test/api.test.ts`
- Erledigt 2026-12-07 in PR #175 (`fix/b-036-pair-index`): Ausdrucksindizes `<tabelle>_a (substr(pair, 1, 36))` und `<tabelle>_b (substr(pair, 38))` auf `hellos`, `messages`, `flags`, `verdicts`, `advances` sowie `verdicts_at`, alle `CREATE INDEX IF NOT EXISTS`. `hellos()`, `flags()`, die Zählung der Foto-Meldungen und das Löschen einer Karte fragen mit genau diesen Ausdrücken. `unread` und `lastMessages` sind eine Anweisung (`inbox`). `GET /api/me` schickt jetzt 6 statt 7 Anweisungen, keine doppelt; die Doppelten aus dem Audit (8) hatte schon ein früherer PR entfernt. Abweichung: `REPORTS` vergleicht mit `p.id || ''`, weil SQLite beim Vergleich mit einer TEXT-Spalte den Ausdrucksindex nicht nimmt (`SCAN f`, Mutation rot). Die Pläne sind auf beiden Datenbanken geprüft, auf Postgres 17 mit 10.000 Zeilen je Tabelle und `ANALYZE`: Bitmap Index Scan auf `_a`/`_b`, `verdicts_at`. Das tägliche Aufräumen (`orphaned`) liest weiterhin jede Tabelle einmal pro Lauf, wie in #147 entschieden. `npm run check` 549 von 552 (3 nur auf Postgres), Postgres 17 lokal 224 von 224.

### B-037 Alle neun Sprachen werden interaktiv und mit Zahlen geprüft    [ ] open
- Sources: QA-07
- Problem: Formular, Chat und Fehler laufen in E2E nur auf Englisch, Deutsch und Französisch; 84 bis 87 % der Textfunktionen von `it`, `nl`, `pl`, `tr` ruft kein Test auf, und die polnischen Formen für 2 bis 4 und ab 5 prüft niemand.
- Change: Ein Unit-Test ruft jede Textfunktion jeder Sprache mit 0, 1, 2, 5, 12, 22 und 101 auf; der Hauptablauf „two people type in their cards …“ lässt die zweite Person in einer wechselnden Sprache laufen (zuerst `pl`).
- Acceptance: `test/plurals.test.ts` „every text function of every language gives a full sentence for 0, 1, 2, 5, 12, 22, 101“ (kein `undefined`, `NaN`, `{`, kein leerer Text) und „Polish uses the few and many forms at 2, 5 and 22“; der Hauptablauf läuft mit Person B auf `/pl/`; die Coverage „funcs“ von `pl.ts`, `tr.ts`, `it.ts`, `nl.ts` liegt über 90 %.
- Impact 2 x Confidence 0.8 / Effort M = 0.8
- Needs the owner's decision: no
- Depends on: B-021 (Laufzeit)
- Files: `test/plurals.test.ts`, `e2e/site.spec.ts`

### B-038 Negative Prüfungen warten auf ein Ereignis statt auf eine Zeit    [ ] open
- Sources: QA-10
- Problem: Sieben E2E-Tests warten 500 bis 2.000 ms und prüfen dann, dass etwas nicht passiert ist (`e2e/site.spec.ts:943`, `:969`, `:1402`, `:1428`, `:1626`, `e2e/share.spec.ts:92`, `:312`); `addCard` (`site.spec.ts:440-451`) entscheidet je nach Last verschieden; `site.spec.ts` und `share.spec.ts` räumen ihre Karten nicht auf; `test/scan.test.ts:427` wartet 10 ms.
- Change: Die Prüfungen binden an ein Ereignis (`expect.poll` stabil über zwei Abfragen); `addCard` wartet explizit auf `[data-people-yes], [data-story="done"]`; jeder Test bekommt eigene Artistnamen; beide Specs räumen in `afterEach` auf wie `layout.spec.ts:36-40`; `scan.test.ts:427` wartet auf die gestarteten Downloads statt auf 10 ms.
- Acceptance: `grep -c waitForTimeout e2e/*.ts` sinkt um sieben; drei E2E-Läufe hintereinander, einer unter Last, sind grün und melden keinen Test als `flaky`.
- Impact 2 x Confidence 0.8 / Effort M = 0.8
- Needs the owner's decision: no
- Depends on: B-021
- Files: `e2e/site.spec.ts`, `e2e/share.spec.ts`, `test/scan.test.ts`

### B-039 Eine freiwillige Wand gesuchter Twins mit „Das bin ich“    [ ] open
- Sources: competitors.md Z. 52 (fünf Seiten haben eine Wand oder einen Check mit Ergebnis), Z. 77 (findmyaudiotwin.com: Wand und „That's me“), Z. 291–293 (unser `#/peek` gibt keinen Weg zum eigenen Sucher)
- Problem: Wer nach seinem Sucher schaut, erfährt bei uns nur eine Zahl ab drei Karten; die größte Seite wächst über eine öffentliche Wand, auf der Besucher sich wiedererkennen.
- Change: Ein Schalter „Meine Twin-Karte an die Wand hängen“ (aus, solange die Person ihn nicht einschaltet). Die Wand `#/wall` zeigt nur die Felder, die der Wiedererkennungs-Link schon trägt (Ort, Alter, Sternzeichen, Hörzeit, Beitritt, erster Verbindungs-Artist; nie der zweite, nie etwas über die Person selbst), gefiltert nach Land, mindestens drei Karten je Filter wie bei `#/peek`. „Das bin ich“ öffnet den vorhandenen Weg `#/you?…`. Die Wand liegt hinter dem `#` und wird nicht indexiert. Annahme: Das ist dieselbe Freigabe wie das Teilen des Posters, nur auf unserer Seite, und widerspricht `docs/architecture.md` nicht, weil nur freiwillig gelistete Karten erscheinen.
- Acceptance: `test/api.test.ts` „only cards whose owner pinned them appear on the wall, without the second artist or anything about the owner“ und „a filter with fewer than three cards answers null“; `e2e/site.spec.ts` „'That's me' on the wall copies the clues into the reader's draft“; `docs/architecture.md` nennt die Wand in der Tabelle der Versprechen.
- Impact 4 x Confidence 0.5 / Effort L = 0.5
- Needs the owner's decision: no
- Depends on: B-001 (dieselbe Frage, welche Kartenhälfte Fremde sehen dürfen)
- Files: `src/server/api.ts`, `src/domain/people.ts`, neue Ansicht `src/components/Wall.tsx`, `src/i18n/*.ts`, `test/api.test.ts`, `e2e/site.spec.ts`, `docs/architecture.md`

### B-040 Ein Abschnitt „Selbst prüfen“ im Sicherheits-Ratgeber    [x] done
- Sources: competitors.md Z. 202–205 (t3n, „is this legit“, „scam“), Z. 180 (keine Betreiber genannt), Z. 294–296 (unsere prüfbaren Versprechen sind die Geschichte)
- Problem: Die Kritik an allen Findern betrifft Vertrauen; unsere Versprechen sind prüfbar, aber nirgends steht, wie ein Laie das in zwei Minuten selbst nachsieht.
- Change: `src/content/guides/safe.ts` bekommt in allen neun Sprachen einen Abschnitt: Netzwerk-Tab öffnen und sehen, dass beim Einlesen kein Bild hinausgeht; die CSP-Zeile im Header; die Zeilen im Quellcode, die Schlüssel-Hash und 180 Tage halten; wer die Seite betreibt (Verweis auf das Impressum).
- Acceptance: `test/finders.test.ts` öffnet jede Datei, die der neue Abschnitt nennt, und prüft die genannten Zahlen (wie für die übrigen Ratgeber); `test/content.test.ts` „every language has the self-check section“.
- Impact 2 x Confidence 0.5 / Effort M = 0.5
- Needs the owner's decision: no
- Depends on: B-005 (die 180 Tage sind dann durch Verhalten getestet)
- Files: `src/content/guides/safe.ts`, `test/finders.test.ts`, `test/content.test.ts`
- Gebaut 2026-12-05: PR #157 (`improve/self-check`). Der Sicherheits-Ratgeber endet in neun Sprachen mit „How can you check all this yourself?“: Netzwerk-Tab beim Einlesen (gemessen: 0 POST, kein fremder Host), Flugmodus am Handy, CSP-Header, die Quelldateien für Schlüssel-Hash, 180 Tage und Chat-Filter, Verweis aufs Impressum. `test/finders.test.ts` bindet jede Zahl und jede Datei an den Code (Mutation 180 auf 18 und zwei Umbenennungen werden rot). Abweichung vom Auftrag, weil gemessen: Flugmodus direkt nach dem Laden liest keinen Screenshot (das Lesewerkzeug lädt erst beim ersten Gebrauch, der Service Worker hält es nicht); der Text sagt deshalb „erst einen online einlesen, dann Flugmodus“. Laut Implementierer: `npm run check` 366 von 367 grün, `e2e/guides.spec.ts` 11 von 11. Bilder in `screenshots/B-040/`. Beim Mergen mit #138 eine doppelte Import-Zeile in `test/finders.test.ts` zusammenführen; nach #143 braucht der Ratgeber ein neues Datum in `updated.ts`. Vom Implementierer gesehen, nicht angefasst: Abschnitt 5 des Ratgebers rät, auf „a legal notice with a real address“ zu achten, das eigene Impressum nennt aber nur Name und E-Mail. **Noch nicht unabhängig geprüft: nicht mergen vor einem Review.**
- Review 2026-12-06: PR #157 „changes needed“, in Nacharbeit. Zwei Sätze stimmen nicht: (1) „Im Flugmodus vor dem ersten Screenshot startet das Lesen nicht“ gilt nur beim allerersten Mal auf einem Gerät, danach liegt die Texterkennung im Browser-Cache; (2) die Liste der Requests wirkt vollständig, nennt aber vier eigene Seitendateien nicht. Die Aussagen zum Datenschutz selbst hielten (kein fremder Host, alle Bodies 0 Bytes, CSP wie beschrieben, 180 Tage). Nach oder mit #143 mergen (Abschnitt 5 sagt auf `main` noch „niemand geändert“).
- Erledigt 2026-12-06: PR #157 nach zwei Review-Runden und einer Korrektur freigegeben (Commits 87a93cc, 61b9aba). Der Flugmodus-Satz sagt jetzt, was gemessen ist: Nur beim allerersten Mal in einem Browser verhindert der Flugmodus das Lesen; später klappt es, sobald die Seite offen ist. Die Liste nennt auch die eigenen Seitendateien und das Logo. Der Test bindet den Satz an den Cache-Header von `/vendor/` (Mutation rot). Die letzte Korrektur (ein Halbsatz in neun Sprachen, Wortlaut vom Reviewer) hat der Orchestrator gegengelesen, kein dritter Review. `npm run check` 366 von 367. Nach oder mit #143 mergen. Nicht geprüft: echtes Handy im Flugmodus, die Namen der DevTools-Reiter in sieben Sprachen.

### B-041 Die Wege, auf denen Leute nein sagen oder sich korrigieren, bekommen E2E-Tests    [ ] open
- Sources: QA-06
- Problem: Viele Zustände öffnet kein Test: „Nicht ich“ und falsche Antworten der Prüffrage (`Candidates.tsx`), gültige Mail-Links (`MailAction.tsx`), der Ersatzbildschirm nach einem Renderfehler (`ErrorBoundary.tsx`, zudem fest auf Englisch), Foto entfernen (`CardAdmin.tsx`) und weitere; die Oberfläche hat keine Coverage-Messung.
- Change: Drei E2E-Tests für die wichtigsten Lücken; der Text von `ErrorBoundary.tsx` kommt aus `src/i18n/` in allen neun Sprachen; ein Playwright-Fixture misst mit `page.coverage.startJSCoverage()` (Chromium, ohne neue Abhängigkeit) die Byte-Abdeckung je Chunk und legt sie als CI-Artefakt ab.
- Acceptance: `e2e/site.spec.ts` „the check question takes a wrong, then the right answer, and 'not me' hides it“, „a valid mail link confirms and unsubscribes“, „a render error shows the fallback in the page's language with a reload button“ (unter `/de/` deutscher Text); das Artefakt erscheint im CI-Lauf, sein Wert steht in `scorecard.md`.
- Impact 2 x Confidence 0.8 / Effort L = 0.4
- Needs the owner's decision: no
- Depends on: B-017 (gleiche Komponente `MailAction`), B-021
- Files: `e2e/site.spec.ts`, `src/components/ErrorBoundary.tsx`, `src/i18n/*.ts`, `playwright.config.ts`

## Aus der Konkurrenzanalyse

Jede Zeile nennt die Stelle in `competitors.md` und wohin sie geht.

### Gaps (andere haben es, wir nicht)

| Eintrag | Quelle | Wohin |
|---|---|---|
| Wand gesuchter Twins mit „That's me“, Check mit sichtbarem Ergebnis | Z. 52, Z. 77, Z. 291–293 | B-039 |
| Nichts über sich selbst angeben müssen | Z. 49, Z. 75–76 | Nicht geplant |
| Rangliste mehrerer möglicher Twins statt nur eindeutiger Treffer | Z. 50, Z. 129, Z. 136 | Nicht geplant |
| Browser-Benachrichtigung | Z. 166–167 | Nicht geplant |
| Kurzer Geschmacks-Weg ohne Twin-Karte („~30 Sek.“) | Z. 160 | Nicht geplant |
| Regeln je Merkmal sichtbar (✓/≈/✗) | Z. 171 | Nicht geplant |
| Öffentliche Zahl gefundener Paare | Z. 62, Z. 93, Z. 105 | Nicht geplant (schon vorhanden) |

### Besser machen (andere haben es, und Leute beklagen sich)

| Eintrag | Quelle | Wohin |
|---|---|---|
| „Niemand findet seinen Twin“ | Z. 196–197, Z. 198–199, Z. 200, Z. 209–210 | B-025 |
| Vertrauen: wer betreibt das, ist es echt, „scam“ | Z. 180, Z. 202–205 | B-040 |
| Kleine Stadt, Alter, Sternzeichen und Beitrittsjahr grenzen Personen ein | Z. 202–203 | B-015 (SEC-05) |
| „The database nearly melted“ | Z. 83 | B-005 und B-036 |

### Differenzierung (hat niemand, folgt aus unseren Versprechen)

| Eintrag | Quelle | Wohin |
|---|---|---|
| Chat ohne Austausch von Handles, mit Filter, Blockieren und Melden, ohne Konto und ohne E-Mail-Pflicht | Z. 288–290 | B-014 (der Filter muss halten, was das verspricht) |
| Prüfbare Versprechen: Open Source, keine Fremd-Requests, kein Konto | Z. 294–296 | B-040 (im Code); die Presse-Seite davon steht unter „Braucht den Betreiber“ |
| Ehrlicher Rat, sich überall einzutragen, mit Hilfe dazu | Z. 282–284 | B-025 |

## Erledigt durch #133

| Befund | Was | Erledigt durch |
|---|---|---|
| UX-07 | Der getippte Weg begann mit Screenshots und hatte sechs Schritte | #121 (ein Bildschirm), mit #133 auf `main` |
| UX-08 | Eine abgelehnte Karte nannte das Feld nicht | #121 („every refused field named“), mit #133 auf `main` |
| UX-09 | „Meine Suche“ ohne Twin sah jeden Tag gleich aus | #122 (Warten, Gründe zurückzukommen), mit #133 auf `main` |
| A11Y ohne Nummer | Deaktivierte Knöpfe im letzten Schritt von `#/add` waren nicht fokussierbar, der Hinweis hing an keinem Feld | #121 (abgelehntes Feld wird benannt und fokussiert), mit #133 auf `main` |

Teilweise: #133 brachte den Store-Test „a visit keeps a card out of the purge“, der die zweite Mutation aus QA-01
abdeckt. Die Grenze in `src/server/api.ts` bleibt ungeprüft; QA-01 steht deshalb in B-005.

## Nicht geplant

| Eintrag | Quelle | Grund |
|---|---|---|
| Spotify-Login | `competitors.md` Z. 46 | Vom Betreiber ausgeschlossen. |
| Konten und Login über die Seite oder über Google | Z. 46 (audiotwin.app), Z. 165, Z. 170, Z. 179 | Vom Betreiber ausgeschlossen; der Schlüssel im Link ersetzt das Konto. |
| Werbung und Sponsorzeilen | Z. 60, Z. 103 | Vom Betreiber ausgeschlossen. |
| Tracker und Analytics-Cookies | Z. 103–104 | Vom Betreiber ausgeschlossen; „keine Analytics, keine Fremd-Requests“ ist ein Versprechen. |
| Bezahlte Boosts, VIP, bezahlte Stufen | Z. 60, Z. 137–138, Z. 181–182 | Vom Betreiber ausgeschlossen. |
| Nichts über sich selbst angeben müssen | Z. 49, Z. 75–76 | Land und Alter sind seit #98 Pflicht, weil sie die andere Richtung des Abgleichs tragen; ohne sie findet der Twin die Karte nicht. |
| Rangliste mehrerer möglicher Twins | Z. 50, Z. 129, Z. 136 | Bewusste Entscheidung in `docs/architecture.md` („A lookalike that is merely the best available is not a match“); eine Liste würde falsche Kontakte erzeugen und machte das Fälschen aus SEC-02 leichter. Unsichere Treffer gibt es schon hinter der Prüffrage. |
| Browser-Benachrichtigung (Web Push) | Z. 166–167 | Push läuft über die Dienste der Browserhersteller, also über Dritte, und braucht Schlüssel und einen Versanddienst; die bestätigte Mail deckt den Zweck ohne das. |
| Kurzer Geschmacks-Weg ohne Twin-Karte | Z. 160 | „People like you“ gibt es nach dem Speichern; ein eigener Weg ohne Karte bringt keinen Twin näher und teilt die wenigen Besucher auf. |
| Regeln je Merkmal sichtbar (✓/≈/✗) | Z. 171 | `#/compare` und die Demo `/audio-twin-match/` zeigen das schon; vor zwei Ja würde es Angaben der anderen Person offenlegen. |
| Öffentliche Zahl gefundener Paare | Z. 62, Z. 93, Z. 105 | Schon vorhanden: `standOf` zählt `twins` (beide sagten Ja) für `#/pulse`. |
| Sofortkontakt bei exakt gleicher Verbindungskarte | Z. 78–79 | Bricht „Kontakt erst nach zwei Ja“. |
| Handle-Austausch statt Chat | Z. 55 | Bewusst: der Chat auf der Seite gibt keinen Kontakt preis, bevor beide wollen. |
| Altersgrenze 16 | Z. 74 | Unsere Grenze ist 18 (`consent.adult`); Kontakt unter Fremden mit Minderjährigen ist ein Risiko, kein Gewinn. |
| E-Mail als Pflicht | Z. 47 | Mail bleibt freiwillig mit Double-Opt-in; Pflicht senkt die Zahl gespeicherter Karten. |
| Gruppenchats, „Lounge“, „Games“ | Z. 161, Z. 179 | Moderation ohne Konten ist mit einer Person nicht zu leisten, und es bringt keinen Twin näher. |
| Kontakt ohne zweiseitige Zustimmung (Stadt und Alter tippen genügt) | Z. 139–140 | Bricht „Kontakt erst nach zwei Ja“. |

## Braucht den Betreiber

1. SEC-03 / B-010: Prüfen, ob die alte Neon-Datenbank noch existiert, sie löschen oder ein Löschdatum höchstens 180 Tage nach dem Umzug festlegen und das Ergebnis nennen; danach setzt B-010 den Text in allen neun Sprachen um.
2. Presse: Bei den rund 30 Redaktionen vom 3. und 4.12. frühestens ab dem 10. bzw. 11.12. einmal nachfassen, vorher in Gmail → Gesendet nach Autor und Domain prüfen, keine Doppel-Pitches.
3. Antworten auf die Link-Anfragen vom 05.12. (nacionale.com, audiotwin.co, Android Authority und die weiteren vom Nachmittag) beobachten und den Listeneintrag nachhalten; `seo-todo-fuer-mich.md` führt nacionale.com und audiotwin.co noch als offen, laut Gedächtnis sind beide am 05.12. gesendet.
4. Bing Webmaster Tools: mit dem Google-Konto anmelden und „Aus Google Search Console importieren“ wählen.
5. Search Console am 12.12. öffnen: Seiten → „Warum Seiten nicht indexiert werden“, Ergebnis in `scorecard.md` eintragen.
6. Reddit: in passenden Wrapped-Threads als Entwickler höchstens einmal je Thread antworten, mit Link und „Open Source, keine Werbung, kein Spotify-Login“.
7. Product Hunt: Produkt anlegen.
8. Verzeichnisse: AlternativeTo (als Alternative zu findmyaudiotwin.com) und Indie Hackers „Products“.
9. GitHub-„awesome“-Listen zu Spotify-Tools: Pull Request stellen, wo die Liste Fan-Tools aufnimmt.
10. TechCrunch-Nennung (02.12. und 03.12.) in eigenen Posts zeigen.
11. Ein kurzes Reel (TikTok oder Instagram), das zeigt, wie man die Audio-Twin-Karte findet und einträgt.
12. Überall die volle Adresse wrappedaudiotwin.com nennen, nie nur den Namen (Namensvetter wrappedaudiotwin.app).
13. Presse- und Vergleichsseiten mit den prüfbaren Versprechen anschreiben (Open Source, keine Fremd-Requests, Screenshots bleiben auf dem Gerät), sobald B-040 live ist, als Link für „selbst prüfen“.
14. Im Vercel-Projekt die maximale Laufzeit einer Funktion (`maxDuration`) ablesen und hier eintragen; davon hängt ab, wie groß ein Purge-Lauf (B-005) und das Mailbudget (B-034) sein dürfen.

## Befund -> Item

| Befund | Schwere | Item |
|---|---|---|
| UX-01 | hoch | B-004 |
| UX-02 | mittel | B-012 |
| UX-03 | mittel | B-013 |
| UX-04 | niedrig | B-013 |
| UX-05 | niedrig | B-018 |
| UX-06 | niedrig | B-017 |
| UX-07 | mittel | Erledigt durch #133 (#121) |
| UX-08 | mittel | Erledigt durch #133 (#121) |
| UX-09 | mittel | Erledigt durch #133 (#122) |
| FE-01 | mittel | B-009 |
| FE-02 | mittel | B-027 |
| FE-03 | niedrig | B-026 |
| FE-04 | niedrig | B-035 |
| FE-05 | niedrig | B-032 |
| FE-06 | niedrig | B-032 |
| FE-07 | niedrig | B-032 |
| BE-01 | kritisch | B-002 |
| BE-02 | hoch | B-003 |
| BE-03 | mittel | B-034 |
| BE-04 | mittel | B-023 |
| BE-05 | mittel | B-002 |
| BE-06 | mittel | B-007 |
| BE-07 | niedrig | B-011 |
| BE-08 | niedrig | B-016 |
| BE-09 | niedrig | B-008 |
| BE-10 | niedrig | B-018 |
| DB-01 | kritisch | B-002 |
| DB-02 | hoch | B-005 |
| DB-03 | hoch | B-006 |
| DB-04 | hoch | B-003 |
| DB-05 | mittel | B-036 |
| DB-06 | niedrig | B-036 |
| DB-07 | niedrig | B-030 |
| DB-08 | niedrig | B-030 |
| SEC-01 | kritisch | B-001 |
| SEC-02 | hoch | B-001 |
| SEC-03 | mittel | B-010 |
| SEC-04 | niedrig | B-014 |
| SEC-05 | niedrig | B-015 |
| A11Y-01 | hoch | B-024 |
| A11Y-02 | mittel | B-026 |
| A11Y-03 | mittel | B-019 |
| A11Y-04 | niedrig | B-020 |
| A11Y-05 | niedrig | B-024 |
| A11Y-06 | niedrig | B-020 |
| A11Y-07 | niedrig | B-031 |
| A11Y-08 | niedrig | B-024 |
| A11Y-09 | niedrig | B-019 |
| A11Y-10 | niedrig | B-031 |
| A11Y-11 | niedrig | B-020 |
| QA-01 | hoch | B-005 |
| QA-02 | hoch | B-021 |
| QA-03 | hoch | B-022 |
| QA-04 | mittel | B-028 |
| QA-05 | mittel | B-029 |
| QA-06 | mittel | B-041 |
| QA-07 | mittel | B-037 |
| QA-08 | mittel | B-028 |
| QA-09 | niedrig | B-029 |
| QA-10 | niedrig | B-038 |
| QA-11 | niedrig | B-029 |
| QA-12 | niedrig | B-029 |
| QA-13 | niedrig | B-033 |
| QA-14 | niedrig | B-033 |
| A11Y ohne Nummer („Von offenen PRs abgedeckt“) | – | Erledigt durch #133 (#121) |

64 nummerierte Befunde, jeder genau einmal: 7 in B-001 bis B-003, 54 als Quelle von B-004 bis B-041, 3 in
„Erledigt durch #133“. Kein Befund steht unter „Nicht geplant“. B-025, B-039 und B-040 haben keinen Befund als
Quelle, sondern Zeilen aus `competitors.md`.
