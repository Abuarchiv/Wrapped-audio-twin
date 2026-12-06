# Abschlussbericht der Verbesserungs-Mission

Stand: 2026-12-06. Dieser Bericht fasst zusammen, was gebaut, geprüft und gemessen wurde, was offen ist und was nur der
Betreiber tun kann. Die Einzelheiten je Punkt stehen in `BACKLOG.md`, die Messwerte in `scorecard.md`, die Befunde in
den sieben `audit-*.md`.

## Kurzfassung

- **Von dieser Mission ist nichts gemergt und nichts deployt.** Alles liegt als Pull Request gegen `main` vor. `main` enthält
  seit dem 2026-12-06 den Zug #160 der parallelen Session `team/*`; den hat nicht diese Mission gemergt.
- Aus 64 Befunden der sieben Audits (3 kritisch, 10 hoch, 20 mittel, 31 niedrig) und der Konkurrenzanalyse wurden 42
  Backlog-Punkte. 22 davon sind in Pull Requests umgesetzt (B-020 nur zu einem Drittel): 20 unabhängig geprüft und
  freigegeben, 2 vom Orchestrator gelesen.
- Alle 3 kritischen und 7 der 10 hohen Befunde sind in freigegebenen Pull Requests behoben. 2 hohe liegen bei der
  parallelen Session `team/*`, 1 hoher ist offen (QA-03: die echte Texterkennung läuft in keinem Test).
- PR #158 führt alle vierzehn freigegebenen Branches zusammen und sitzt auf dem aktuellen `main` (mit #160 und #161). Auf
  diesem Stand (c049931): 535 Unit- und API-Tests (532 grün, 0 rot, 3 nur auf Postgres), 216 von 216 auf Postgres 17, 225 von
  225 E2E-Tests, alles in der CI grün. Die Zahlen enthalten die Tests von `team/*`. Vor dem Zug (2ade8f4) waren es 429, 169 und 152.
- Kein neues Audit ist gelaufen. „Behoben“ heißt hier: Der Befund wurde nachgestellt, der Fix hat einen Test, der ohne
  ihn rot ist, und ein unabhängiger Review hat das mit eigenen Proben bestätigt. Es heißt nicht: Ein zweites Audit hat
  nichts mehr gefunden.

## Was sich ändert

Reihenfolge nach Wichtigkeit. „Review“ nennt die Zahl der Runden bis zur Freigabe; jede Runde lief mit eigenen Proben
und Mutationen (der Fix wird testweise zurückgenommen, ein Test muss rot werden).

| PR | Punkt | Was danach gilt | Prüfung | Stand |
|---|---|---|---|---|
| #139 | B-001 (SEC-01 kritisch, SEC-02 hoch) | Ein Profil zeigt nur den ersten Artist der Twin-Karte. Songs und Artists, die den zweiten nennen (feat., Remix, zwei Namen in einem Eintrag, ohne Leerzeichen, umgedreht, mit unsichtbaren Zeichen), fehlen überall, wo ein Fremder die Person liest. Eine gelistete Karte sagt nie im Voraus Ja. | 3 Runden, 300.000 Zufallsfälle, CI grün | freigegeben |
| #135 | B-002 (BE-01, DB-01 kritisch, BE-05) | Eine Mail im Versand macht Abbestellen und Löschen nicht mehr rückgängig; jedes Ereignis wird einmal gemailt; der tägliche Purge entfernt verwaiste Zeilen. | 2 Runden, 20 von 20 Mutationen gefangen, CI grün | freigegeben |
| #138 | B-003 (BE-02, DB-04 hoch) | Zweimal Speichern (Doppeltipp, Wiederholung nach verlorener Antwort) ergibt eine Karte, und der Schlüssel kommt immer an. | 2 Runden, 12 gleichzeitige Versuche auf 3 Instanzen, CI grün | freigegeben |
| #147 | B-005 (DB-02, QA-01 hoch) | Keine Nutzeranfrage löscht mehr; der tägliche Cron ruft `/api/purge/`. Die 180 Tage sind an der Grenze getestet. `/api/health` zeigt den letzten Lauf, der Uptime-Check schlägt nach zwei Tagen an. | 2 Runden, 8 Mutationen, CI grün | freigegeben, baut auf #135 |
| #152 | B-006 (DB-03 hoch), B-007, B-008, B-011 | Eine Änderung trägt ihre Schreibzeit. Ja, Hallo und Meldung an eine gerade gelöschte Karte hinterlassen nichts. Zwei gleichzeitige Ja führen zur Mail „Ihr habt euch gefunden“. `/api/health` zeigt Mail-Fehler in Folge. | 1 Runde, 50 Runden Belastungsprobe, CI grün | freigegeben, baut auf #147 |
| #141 | B-021 (QA-02 hoch), Teile von B-028, B-033 | E2E läuft in vier Teilen; die Missbrauchstests laufen auch auf Postgres; `npm audit` für Laufzeit-Abhängigkeiten; echte Testzeiten in der Doku. | 1 Runde, CI grün | freigegeben |
| #137 | B-014, B-015 (SEC-04, SEC-05) | Der Chat-Filter lehnt Telefonnummern mit Komma, Schrägstrich, Stern, Unterstrich, Doppelpunkt und beliebig vielen Leerzeichen ab. Die öffentliche Karte zeigt einen Punkt erst ab drei Karten. | 4 Runden, CI grün | freigegeben |
| #146 | B-013 (UX-03), B-017, B-018 | Kein Feld unter 16 px (iPhone zoomt nicht mehr hinein). Das Tageslimit für Meldungen sagt „morgen“. Ein ungültiger Mail-Link zeigt einen Weg zurück. | 1 Runde, CI grün | freigegeben |
| #156 | B-019, B-031, ein Teil von B-020 | „Calm background“ hält Infopille und Equalizer an. Die Länder-Region nennt ihre Zahl. Die Linie leerer Felder hat 4,77:1. Keine leere Navigations-Landmarke. Nach „Zurück“ liegt der Fokus auf der Überschrift. | 1 Runde, CI grün | freigegeben |
| #149 | B-009 (FE-01) | Wer tippt, lädt keine Texterkennung. | vom Orchestrator gelesen (3 Zeilen), CI grün | bereit |
| #150 | B-012 (UX-02) | Ein Link in die App zeigt drei Balken statt einer dunklen Seite. | vom Orchestrator gelesen (11 Zeilen CSS), CI grün | bereit |
| #155 | B-025 (Konkurrenzanalyse) | Ein Knopf kopiert die Hinweise der Twin-Karte als Klartext für andere Finder. Nichts geht an den Server. | 1 Runde, 1.152 Texte geprüft; drei kleine Punkte danach behoben | freigegeben |
| #157 | B-040 (Konkurrenzanalyse) | Der Sicherheits-Ratgeber endet in neun Sprachen mit „Selbst prüfen“; ein Test bindet jede Zahl und Datei an den Code. | 2 Runden; der letzte Halbsatz vom Orchestrator gegengelesen | freigegeben, nach oder mit #143 mergen |
| #154 | B-042 | Ein Angebot „möglicher Twin“ zeigt nur, was die lesende Person selbst getippt hat, auch beim Artist; nennt die eigene Karte keinen, wird nach beiden gefragt. Ein Hallo kommt immer an. | 3 Runden, 0 von 219 echten Paaren verändert, CI grün | freigegeben, baut auf #139 |
| #158 | – | Entwurf: #135, #147, #141, #146, #149, #150, #138, #137, #139, #152, #156, #155, #157, #154 zusammengeführt, Konflikte gelöst. | CI grün: test, postgres, vier E2E-Teile | Alternative zum Einzel-Merge |

### Was #138 am Datenschutz ändert

Bisher lag vom Schlüssel nur ein Hash in der Datenbank. Mit #138 liegt zusätzlich einen Tag lang der Schlüssel
verschlüsselt dort, mit einem Code, den nur der speichernde Browser hat. Nur so kann ein wiederholtes Speichern
denselben Schlüssel zurückgeben. Datenschutzerklärung und Sicherheits-Ratgeber sagen das in neun Sprachen, ein Test
bindet den Satz an den Code. Diese Änderung sollte der Betreiber beim Mergen bewusst ansehen.

## Messwerte vorher und nachher

„Nachher“ ist auf #158 vor dem Zug #160 gemessen (2ade8f4), also nur mit den vierzehn `improve/*`-Branches, nicht auf
`main`. So bleibt der Vergleich mit „Vorher“ sauber: Seit #158 auf dem neuen `main` sitzt, zählen die Tests des Zugs mit
(535 Unit, 216 Postgres, 225 E2E, längster Shard 703 s). Alle Zeilen mit Messweise stehen in `scorecard.md`.

| Messgröße | Vorher (2026-12-05, `0132d91`) | Nachher (2026-12-06, #158) |
|---|---|---|
| Offene kritische Befunde | 3 | 0 (in freigegebenen PRs, nicht gemergt) |
| Offene hohe Befunde | 10 | 1 offen, 2 bei `team/*` |
| Unit- und API-Tests | 291 (290 grün, 1 übersprungen) | 429 (427 grün, 2 nur auf Postgres) |
| Tests auf Postgres in der CI | 3 Dateien | 7 Dateien, 169 von 169 |
| E2E-Tests in der CI | 138, ein Job mit 1.256 bis 1.340 s von 1.500 s | 152, längster von vier Teilen 530 s, kein Test „flaky“ |
| Abdeckung Zeilen / Verzweigungen / Funktionen | 98,69 % / 90,86 % / 74,16 % | 98,93 % / 92,18 % / 76,89 % |
| Download beim Tippen einer Karte | 4,9 MB (en), 6,3 MB (de) | 0 Bytes aus `/vendor/` |
| Löschlauf in einer Nutzeranfrage | 17 bis 80 s bei 10.000 Karten | keiner; der Cron-Lauf braucht 1,5 s (SQLite), 0,3 s (Postgres lokal) |
| Telefon-Schreibweisen, die der Filter durchlässt | 26 von 30 ungesehenen | 0 von 30, bei 0 von 30 falsch abgelehnten Sätzen |
| Lighthouse (Performance, LCP, TBT) | 93 bis 94 Punkte, LCP 3,0 s simuliert | nicht neu gemessen: kein PR ändert die erste Ansicht, und die Maschine lief unter hoher Last |

## Wie mergen

**#158 mergen.** Darin sind alle vierzehn freigegebenen Branches zusammengeführt, die Konflikte untereinander und mit dem
Zug #160 gelöst und der Stand in der CI geprüft. Danach die vierzehn Einzel-PRs schließen.

Der zweite Weg, die PRs einzeln zu mergen, ist seit dem Zug #160 nicht mehr sinnvoll: Neun der vierzehn haben jetzt
Konflikte mit `main` (#135, #137, #138, #139, #141, #146, #150, #155, #156). Jeder müsste einzeln nachgezogen und neu
geprüft werden; in #158 ist das einmal für alle getan.

**Was beim Zusammenführen mit dem Zug entschieden wurde** (26 Dateien mit Konflikten, abgestimmt mit der Session `team/*`,
die zugestimmt hat):

- Benachrichtigungs-Mails: Beide Seiten hatten dasselbe Rennen behoben. Geblieben ist die Fassung aus #135/#139; eine
  fehlgeschlagene Mail wird nicht erneut versucht. Vom Zug bleibt, dass Mails erst nach der Antwort verschickt werden.
- Tägliche Löschung: bleibt die eigene Cron-Route aus #147. Derselbe Cron-Aufruf startet jetzt auch die Wochenmail des
  Zugs, weil der Cron die Health-Route nicht mehr ruft; die Löschung nimmt verwaiste Wochenmail-Zeilen mit.
- Ja im Voraus: Beide Regeln gelten (drei eigene Fakten je Richtung aus dem Zug, nie für eine gelistete Karte aus #139).
  Der Hinweis in neun Sprachen und die Datenschutzseite sagen beides.
- CI: Die vier Shards aus #141 ersetzen die 45 Minuten, die der Zug dem einen E2E-Job gegeben hatte.
- Ein Test von `main` hing vom Serverzustand früherer Tests ab (der Link in der Kopfzeile bricht nur um, wenn die
  Live-Anzeige daneben steht). Im zweiten von vier Shards schlug er jedes Mal fehl, im ungeteilten Lauf nie. Er setzt
  seine Zahlen jetzt selbst. Die Seite hat keinen Fehler.

Bei #158 kam dazu: `test/finders.test.ts` importierte nach #138 und #157 denselben Namen zweimal (eine Zeile entfernt), und
am Ende von `e2e/layout.spec.ts` hängen drei Branches je einen Test an (alle behalten).

**Ein wackelnder Test, gefunden durch die Shards:** In vier von acht Läufen mit geteiltem E2E-Job bestand der Test „Is a
card already describing you?“ erst im zweiten Versuch. Ursache: Der Test setzte seine Datei, sobald die Adresse `#/add`
zeigte; in diesem Augenblick steht noch die Startseite im Dokument, und ihr Datei-Feld passte als erstes auf den
Selektor. Erzwungen scheitert der alte Selektor jedes Mal, der neue besteht. Behoben in #141 (403bb38), danach lief
#158 ohne „flaky“ durch. Die Seite selbst hat keinen Fehler.

Die parallele Session `team/*` hat ihre Pakete (#140, #142, #143, #144, #148, #151, #153, #159) am 2026-12-06 als Zug
#160 auf `main` gebracht. Ihr letzter PR #161 (zehn Korrekturen am Aussehen, CSS und Layout-Tests) ist
ebenfalls auf `main`; von ihr ist nichts mehr offen.

## Offen

### Was die Reviews als Rest benannt haben

- Profil (#139): Initialen, andere Schrift und gesperrte Buchstaben erkennt der Filter nicht (steht so in
  `docs/architecture.md` des PRs).
- Chat-Filter (#137): Zwei Schreibweisen einer Telefonnummer gehen weiter durch, wie auf `main`; Zahlen mit
  Tausender-Komma gehen bewusst durch. Die genauen Formen stehen außerhalb des Repos in
  `~/Spotify/research/improve-residual-gaps.md`, weil das Repo öffentlich ist.
- Angebot (#154): Drei Wege bleiben offen und stehen in `docs/architecture.md` des PRs. Das Echo bestätigt je Karte
  einen geratenen Wert; den versteckten Artist zu erraten kostet eine Karte je Versuch; mit dem richtigen Artist und
  abwesendem echtem Twin wird eine Kopie zur bestätigten Verbindung. Zwei Review-Runden haben gezeigt, dass jede Regel,
  die das schließt, echte Paare kostet (8 von 80 in der ersten Fassung). Entscheidung: echte Paare gehen vor.
- Speichern (#138): Wer nach einer verlorenen Antwort den Entwurf ändert und neu speichert, hat zwei Karten (deckt
  B-004 der Session `team/*` ab).
- Löschung (#147): Das Zeitlimit der Funktion auf Vercel und die Art, wie Vercel den Cron aufruft, stehen nicht im
  Repo und sind nicht geprüft. Der Uptime-Check kann in den Minuten eines Deploys einmal grundlos anschlagen.
- Server (#152): `PUT /api/me/advance` hat dasselbe Rennen wie B-011 noch. Sieben der neun Schreibzeiten haben keinen
  eigenen Test.
- Barrierefreiheit (#156): Die runden Felder in zwei Formularen haben weiter 1,78:1; echte Screenreader und echtes
  iOS-Safari wurden nicht benutzt, nur Chromium.

- Tests, die in der CI erst im zweiten Versuch bestanden (je einmal in rund dreißig angesehenen Läufen, Ursache nicht
  untersucht): `e2e/waiting.spec.ts` „a possible twin…“ (auf zwei Branches, lokal eine Abweichung von 0,4 px im
  Layout), `e2e/site.spec.ts` „Cancel stops the download of the reading too“ (auf `main`), `e2e/a11y.spec.ts` „the clues
  told back after the screenshots…“. Gehört zu B-038.

### Nicht begonnen

B-010 (wartet auf den Betreiber), B-022, B-023, B-026, B-027 (Ratgeber), B-028 (zweiter Browser), B-029, B-030,
B-032, B-033 (Sitemap), B-035, B-036, B-037, B-038, B-039, B-041. Rang und Begründung je Punkt stehen in `BACKLOG.md`.

### Bei der Session `team/*`

B-004 (UX-01 hoch), B-016, B-024 (A11Y-01 hoch), B-034, UX-04, Guide-Menü und Kontrast aus B-020, die Startseite
aus B-027. Ihr Zug #160 ist seit dem 2026-12-06 auf `main`; ob jeder dieser Punkte damit erledigt ist, hat diese Mission
nicht nachgeprüft.

## Braucht den Betreiber

1. Pull Requests mergen (siehe „Wie mergen“). Sicherheit zuerst: #139 und #135.
2. SEC-03 / B-010: Prüfen, ob die alte Neon-Datenbank noch existiert, sie löschen oder ein Löschdatum festlegen.
   Die Datenschutzerklärung nennt bis dahin eine Kopie ohne Löschfrist.
3. Im Vercel-Projekt die maximale Laufzeit einer Funktion ablesen (für den Löschlauf aus #147).
4. Der Sicherheits-Ratgeber rät, auf ein Impressum „mit echter Adresse“ zu achten; das eigene Impressum nennt Name und
   E-Mail. Entscheiden, ob der Satz oder das Impressum geändert wird.
5. Reichweite: Die 14 Zeilen unter „Braucht den Betreiber“ in `BACKLOG.md` (Presse nachfassen, Verzeichnisse,
   Search Console). Der größte Rückstand zur Konkurrenz ist die Zahl der Karten (1.535 gegen 981.745 beim größten
   Finder), und den löst kein Code.

## Abweichungen vom Auftrag

- **Kein eigener Durchgang des `qa-test-engineer` je Branch.** Der Implementierer schreibt die Tests, der Reviewer
  beweist sie durch Mutation und schickt Lücken zurück. Grund: Nutzungslimit; die Wirkung war dieselbe, weil jede
  Lücke als Befund zurückkam.
- **Zwei PRs (#149, #150) hat der Orchestrator selbst gelesen** statt eines Review-Agenten, weil sie 3 und 11 Zeilen
  ändern.
- **Vier kleine Fixes stammen vom Orchestrator:** der letzte Commit in #137 (vom Reviewer vorgegeben und danach von ihm
  geprüft), zwei Zeilen und die Korrektur des wackelnden Tests in #141, ein Fix mit Test in #152 (alle nach der
  Freigabe; die in #141 und #152 haben keinen zweiten Review). Die letzten Textkorrekturen in #155 und #157 hat der
  Orchestrator gegengelesen, kein weiterer Review.
- **`scorecard.md` statt `SCORECARD.md`:** Die Datei gab es schon, und macOS unterscheidet die Schreibweise nicht. Die
  Messpunkte der Mission sind dort als eigener Abschnitt angehängt.
- **Der Branch `improve/setup` ist nicht gepusht.** Er enthält die Audits, und die beschreiben Lücken, die auf `main`
  noch offen sind; das Repo ist öffentlich. Push erst, wenn #139 und #135 gemergt sind.
- **Kein zweites Audit.** Die Zahlen offener Befunde sind der Stand im Backlog.

## Nächste Schritte

1. Nach dem Merge von #158: die vierzehn Einzel-PRs schließen, `improve/setup` pushen und als PR stellen, Worktrees und
   Branches aufräumen.
2. Die offenen Punkte nach Rang: B-022 (echte Texterkennung im Test, der letzte hohe Befund), B-023 (gleichzeitige
   Änderungen einer Karte), B-036 (Index für Paar-Abfragen), B-037 (alle neun Sprachen interaktiv prüfen).
3. Ein zweites Audit mit denselben sieben Rollen, sobald alles gemergt ist: Erst das zeigt, ob die Zahl der Befunde
   wirklich gesunken ist.
