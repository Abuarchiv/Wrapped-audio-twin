# Scorecard

Neue Zeile pro Messung, alte Zeilen bleiben stehen. So sieht man den Verlauf.

## SEO: Google-Suche

### Indexierung und Klicks (Google Search Console, Domain-Property)

| Messtag | Zeitraum der Daten | Indexierte Seiten | In Sitemap | Klicks | Impressionen | Ø Position | Suchbegriffe |
|---|---|---|---|---|---|---|---|
| 2026-12-05 | 02.–03.12.2026 | Bericht „wird verarbeitet“; Stichprobe 3 von 3 Ratgeberseiten indexiert | 90 (ab 05.12. abends: 117, alle mit Status 200) | 116 | 865 | 6,1 | 151 |
| 2026-12-17 | 09.–15.12.2026 (7 Tage) | 101 indexiert; 3 Weiterleitungen und 16 „Gefunden – zurzeit nicht indexiert“ (Stand 14.12.) | 117 (alle 200 für Googlebot) | 23 | 985 | 12,5 | Top: find my wrapped twin 1/19, wrapped twin 1/10, mywrappedtwin 1/9, wrappedaudiotwin.com 1/5; ohne Klick: spotify wrapped 2026 0/47, wrapped 2026 0/24, spotify twin meaning 0/16 |
| 2026-12-17 | 02.–15.12.2026 (28 Tage) | wie oben | 117 | 327 | 4.600 | 9,2 | 531 (Top nach Klicks/Impressionen: wrappedaudiotwin 21/111, wrappedaudiotwin.com 9/14, wrapped twin 6/81, find my wrapped twin 5/62, wrapped twin finder 3/59, mywrappedtwin 3/25, audio twin 3/24) |

Woher: Search Console → Leistung (Zeitraum 7 bzw. 28 Tage) und → Seiten. Die Daten hängen 2 Tage hinterher.

Nachtrag 2026-12-17: Der Rückgang gegenüber 303 Klicks in der Vorwoche (Stand 11.12.) ist saisonal: Die Wrapped-Nachfrage fällt nach dem 3.12. stark ab. Indexierung und Sitemap sind sauber: 101 von 117 indexiert, 3 gewollte Weiterleitungen, 16 „Gefunden – zurzeit nicht indexiert“ (erstmals 12.12. erkannt, z. B. `/de/contact-audio-twin/`, `/fr/imprint/`, `/fr/is-audio-twin-finder-safe/`, `/it/audio-twin-card-checklist/`), 0 „Gecrawlt – zurzeit nicht indexiert“, 0 Duplikat-Canonicals; keine manuellen Maßnahmen, keine Sicherheitsprobleme. Für die 16 Seiten fehlen vor allem Links von außen.

### SERP-Prüfung am 2026-12-17 (Google, eingeloggt, DE/IP)

Erste Trefferseite(n) bis zur angegebenen Tiefe, XHR auf der echten Google-Ergebnisseite im Chrome-Profil:

| Suchanfrage | Markt | Geprüfte Treffer | WrappedAudioTwin sichtbar? |
|---|---|---|---|
| audio twin | de | 57 | nein |
| wrapped audio twin | de | 28 | nein |
| audio twin finden | de | 37 | nein |
| spotify audio twin | de | 28 | nein |
| audio twin finder | us | 26 | nein |
| find my wrapped twin | us | 17 | nein |
| wrapped twin finder | us | 18 | nein |
| wrapped twin | de | 17 | nein |
| spotify wrapped 2026 audio twin | de | 8 | nein |
| audio twin not showing | de | 7 | nein |
| what is an audio twin | de | 6 | nein |
| who is my audio twin | de | 8 | nein |
| audio twin meaning | de | 6 | nein |
| wrappedaudiotwin | de | 7 | nein; Google schlägt „wrapped audio twin“ vor und zeigt audiotwinapp.com, findmyaudiotwin.com, newsroom.spotify.com |
| site:wrappedaudiotwin.com | de | 1 | ja, indexiert |

Die Seite ist also indexiert, rankt aber außerhalb der Marken-/Longtail-Abfragen nicht in den geprüften Treffern. Hauptgrund laut `seo-competitors.md`: andere Finder haben Presse-Links von CBC, Android Authority und TechCrunch; unsere Nennungen sind fast alle nofollow und es gibt kaum Follow-Links von außen.

### Position bei den wichtigsten Suchbegriffen

Unsere Position aus der Search Console (Durchschnitt, Google, alle Länder). Konkurrenten: was oben steht, laut `seo-competitors.md`.

| Suchbegriff | Impressionen | Unsere Ø Position (02.–03.12.) | Wer oben steht |
|---|---|---|---|
| wrapped twin finder | 42 | 9,0 | nicht gemessen (Google-Captcha) |
| find my audio twin | 26 | 6,6 | findmyaudiotwin.com, audiotwinapp.com, audio-twin.vercel.app (wir: nicht in den ersten 55) |
| find my wrapped twin | 25 | 10,9 | nicht gemessen |
| audio twin finder | 11 | 10,5 | audiotwinapp.com, findmyaudiotwin.com, newsroom.spotify.com (wir: nicht in den ersten 54) |
| spotify twin finder | 7 | 21,0 | nicht gemessen |
| spotify wrapped twin finden | 7 | 23,7 | nicht gemessen |
| spotify audio twin finden | – | – | br.de, findmyaudiotwin.com, Instagram (wir: ca. 40 mit `/de/audio-twin/`) |
| audio twin finden | – | – | findmyaudiotwin.com, musikexpress.de, audio-twin.vercel.app (wir: nicht in den ersten 57) |
| audio twin meaning | – | – | newsroom.spotify.com, techcrunch.com, cosmopolitan.com (wir: ca. 46) |

„Wer oben steht“: Google im Browser mit deutscher IP am 05.12.2026, `gl=us` bzw. `gl=de`, Einzelmessung (Details und Quellen in `seo-competitors.md`). Die Search-Console-Werte sind Durchschnitte über alle Länder und die ersten zwei Tage; sie fallen deshalb besser aus als die Einzelmessung.

Seiten mit Impressionen: `/` 690 (Ø 5,2), `/de/` 159 (Ø 9,7), alle Ratgeberseiten zusammen unter 30. Länder vorne: Deutschland (184), USA (133), UK (49), Mexiko (38), Kanada (31).

### Inhalt der Startseite, wie Google sie rendert

Google führt JavaScript aus und wertet die gerenderte Seite. Bis 05.12. ersetzte die Startseite nach dem Laden ihren erklärenden Text durch die Live-Zahlen; übrig blieben fast nur Zahlen.

| Messtag | Seite | Wörter gerendert | Davon erklärend | Fragen beantwortet |
|---|---|---|---|---|
| 2026-12-05 (vorher, live) | `/` | 232 | ca. 25 | 0 |
| 2026-12-05 (nachher, lokal, leere Datenbank) | `/` | 384 | 270 (neuer Block) | 5 |
| 2026-12-05 (nachher, live, nach #126 und #123) | `/` | 883 | ca. 560 | 5 (plus FAQ-Seite mit eigener Adresse) |
| 2026-12-05 (nachher, live) | `/de/` | 810 | ca. 520 | 5 |

Messen: Headless Chromium ohne GPU mit Googlebot-User-Agent, `document.body.innerText` nach `networkidle`.

### Nachfrage (Google Trends, letzte 7 Tage, abgelesen am 2026-12-05)

- Gesucht wird in allen geprüften Ländern fast nur der englische Begriff „audio twin“: Deutschland („spotify zwilling“, „musik zwilling“ fast null), Brasilien („gêmeo spotify“, „alma gêmea spotify“ fast null), Mexiko. Einzige Ausnahme: In Mexiko erreicht „alma gemela spotify“ etwa ein Viertel bis ein Drittel von „audio twin“; deshalb trägt der spanische Titel seit 05.12. „alma gemela de Spotify“.
- Der Gipfel war am 2. und 3.12. Am 05.12. liegt die Nachfrage in allen drei Ländern bei etwa 5 bis 10 % davon. Was die Seite in dieser Wrapped-Saison an Suchbesuchern gewinnen kann, wird mit jedem Tag kleiner; der nächste große Schub kommt erst mit Wrapped 2027.

### Lighthouse und Core Web Vitals (Mobil, Lighthouse 12, live)

| Messtag | Seite | SEO | Performance | Barrierefreiheit | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| 2026-12-05 | `/` | 100 | 94 | 100 | 2,1 s | 0 | 260 ms |
| 2026-12-05 | `/de/` | 100 | 98 | 100 | 1,7 s | 0 | 130 ms |
| 2026-12-05 | `/audio-twin/` | 100 | 97 | 100 | 2,5 s | 0 | 40 ms |

Grenzwerte von Google: LCP unter 2,5 s, CLS unter 0,1, INP unter 200 ms. Felddaten echter Besucher (Search Console → Core Web Vitals) gibt es noch nicht, dafür sind es zu wenige Besuche.

Neu messen:

```sh
npx -y lighthouse@12 https://wrappedaudiotwin.com/ --form-factor=mobile --only-categories=seo,performance,accessibility --chrome-flags="--headless=new" --view
```

## Produkt: Messpunkte der Verbesserungs-Mission

Ausgangswerte vom 2026-12-05 aus `01-baseline.md` und den Audits (gemessen auf `0132d91`, vor #133), Konkurrenz aus
`competitors.md` (Abruf 2026-12-05, ihre eigenen Angaben, ungeprüft, Zeilennummern als „Z.“). Die Punkte im Backlog
stehen in `BACKLOG.md`. „Besser“ ist hier noch nirgends behauptet. Es gilt nur je Zeile und nur, wenn beide Zahlen auf
dieselbe Weise gemessen wurden; was das je Zeile heißt, steht in der vorletzten Spalte. Die Spalte „Nach den Fixes“
ist am 2026-12-06 gefüllt: gemessen auf dem PR #158 vor seinem Merge, der vierzehn geprüfte `improve/*`-Branches zusammenführt.
#158 ist seit dem 2026-12-06 auf `main` (95aa14e); „nicht neu gemessen“ heißt genau das.

Nachtrag 2026-12-06: Die Session `team/*` hat ihren Zug #160 auf `main` gebracht, danach den PR #161, und #158 sitzt auf beiden
(c049931). Auf diesem Stand in der CI: 532 / 0 / 3 von 535 Unit- und API-Tests, 216 von 216 auf Postgres 17, 225 von 225
E2E-Tests ohne „flaky“, vier Shards mit 484, 385, 432 und 703 s. Diese Zahlen enthalten die Tests von `team/*` und stehen deshalb nicht
in der Spalte: Die Spalte bleibt beim Stand 2ade8f4, der nur die `improve/*`-Branches misst.

### Befunde, Tests, Abdeckung

| Messgröße | Einheit | Wie gemessen | Ausgangswert 2026-12-05 | Konkurrenz | Ziel | Was als „besser“ zählt | Nach den Fixes |
|---|---|---|---|---|---|---|---|
| Offene Befunde kritisch | Anzahl | Feld „Schwere“ in `docs/improvement/audit-*.md`, Stand in `BACKLOG.md` | 3 (BE-01, DB-01, SEC-01; in Arbeit als B-001, B-002) | nicht vergleichbar | 0 | Weniger offene Befunde nach einem neuen Audit mit denselben sieben Rollen und Methoden | 0 offen: BE-01, DB-01 (#135), SEC-01 (#139, #154), je nach Review freigegeben, nicht gemergt. Kein neues Audit gelaufen: die Zahl ist der Stand im Backlog, nicht das Ergebnis einer Nachmessung. |
| Offene Befunde hoch | Anzahl | wie oben | 10 | nicht vergleichbar | 0 | wie oben | 1 offen (QA-03, B-022); 7 in freigegebenen PRs (BE-02, DB-02, DB-03, DB-04, SEC-02, QA-01, QA-02); 2 bei der Session team/* (UX-01, A11Y-01). Stand im Backlog, kein neues Audit. |
| Offene Befunde mittel | Anzahl | wie oben | 17 (ohne 3 durch #133 erledigte) | nicht vergleichbar | höchstens 3 | wie oben | 8 offen (FE-02, BE-04, DB-05, SEC-03, A11Y-02, QA-05, QA-06, QA-07) und QA-08 zur Hälfte; 7 in freigegebenen PRs (UX-02, UX-03, FE-01, BE-05, BE-06, A11Y-03, QA-04); 1 bei team/* (BE-03). Stand im Backlog, kein neues Audit. |
| Offene Befunde niedrig | Anzahl | wie oben | 31 | nicht vergleichbar | höchstens 10 | wie oben | 14 offen (FE-03 bis FE-07, DB-06 bis DB-08, QA-09 bis QA-12, QA-14; A11Y-11 mit Rest in zwei Formularen); 12 in freigegebenen PRs (UX-05, UX-06, BE-07, BE-09, BE-10, SEC-04, SEC-05, A11Y-07, A11Y-09, A11Y-10, A11Y-11, QA-13); 5 bei team/* (UX-04, BE-08, A11Y-04, A11Y-05, A11Y-06, A11Y-08 = 6). Stand im Backlog, kein neues Audit. |
| Unit- und API-Tests | bestanden / rot / übersprungen | `node --test --experimental-test-coverage "test/*.test.ts"` | 290 / 0 / 1 von 291, 221 s | – | 0 rot; übersprungen nur der Postgres-Test ohne `TEST_DATABASE_URL` | Mehr Tests bei 0 rot | 427 / 0 / 2 von 429 in der CI (2026-12-06, PR #158 (`improve/integration` 2ade8f4, vierzehn geprüfte Branches zusammen; nichts davon ist auf `main`)); die 2 übersprungenen laufen nur auf Postgres. Auf Postgres 17 in der CI: 169 von 169. Lokal unter Last 336 s (mit zehn Branches gemessen). |
| E2E-Tests lokal | bestanden / rot | `npm run test:e2e` (desktop + Pixel 7) | 120 / 0, 15,4 min | – | 0 rot, zusätzlich Projekt `iphone` (WebKit) grün (B-028) | Mehr Tests und mehr Browser bei 0 rot | nicht lokal gemessen; in der CI von #158: 152 / 0, kein Test „flaky“ (desktop + Pixel 7, Lauf 47604362769). In zwei früheren Läufen bestand ein Test erst im zweiten Versuch; Ursache im Test gefunden und in #141 behoben (403bb38). Ein WebKit-Projekt gibt es weiter nicht (B-028 offen). |
| E2E-Job in der CI | Sekunden je Job / Limit | `gh run view <id> --json jobs`, Job `e2e` bzw. die drei Shards | 1.256 und 1.319 s von 1.500 s (84 bis 88 %), 138 Tests | – | jeder Shard höchstens 750 s (50 %) (B-021) | Längster Job kürzer bei gleicher oder größerer Testzahl | vier Shards: 443, 226, 530 und 400 s Job-Zeit von 1.500 s (höchstens 35 %), 152 Tests (Lauf 47604362769 von #158). Ziel 750 s je Shard erreicht. |
| Abdeckung Zeilen | % | Coverage-Bericht von `node --test --experimental-test-coverage`; zählt nur Dateien, die ein Unit-Test lädt, **keine der 55 Komponenten** in `src/components/` | 98,69 % | – | mindestens 98,69 % | Höher bei gleicher Zählweise | 98,93 % (gleicher Befehl, lokal mit zehn Branches gemessen, nicht mit vierzehn wiederholt) |
| Abdeckung Verzweigungen | % | wie oben | 90,86 % | – | mindestens 92 % | wie oben | 92,18 % (Ziel 92 % erreicht) |
| Abdeckung Funktionen | % | wie oben | 74,16 % (`tr.ts` 12,70 %, `it.ts` und `nl.ts` 14,29 %, `pl.ts` 15,63 %) | – | mindestens 80 %, jede Sprachdatei über 90 % (B-037) | wie oben | 76,89 % (`tr.ts` 15,15 %, `it.ts` und `nl.ts` 16,67 %, `pl.ts` 17,91 %); Ziel 80 % nicht erreicht, B-037 offen |
| Abdeckung Oberfläche | % Bytes je Chunk | `page.coverage.startJSCoverage()` im Playwright-Fixture (B-041), CI-Artefakt | nicht gemessen | – | gemessen; der erste Wert wird Ausgangspunkt | Höher bei gleicher Testauswahl | nicht gemessen (B-041 offen) |

### Geschwindigkeit und Datenmenge

| Messgröße | Einheit | Wie gemessen | Ausgangswert 2026-12-05 | Konkurrenz | Ziel | Was als „besser“ zählt | Nach den Fixes |
|---|---|---|---|---|---|---|---|
| Lighthouse Performance, Median aus 5 | Punkte | `npx -y lighthouse@12 <url> --form-factor=mobile --only-categories=performance --chrome-flags="--headless=new --lang=en-US --accept-lang=en-US"`, fünf Läufe, lokaler Produktions-Build (`next start`) | `/` 93, `/de/` 94, `/audio-twin/` 94 | nicht gemessen | mindestens 95 auf allen drei | Höherer Median, gleiche Seite, gleicher Befehl, gleiche Maschine | B-027: `/` 90 → 94, `/audio-twin/` 92 → 96 (B-027 auf `5a864e9` (origin/main, vorher) gegen denselben Stand mit B-027 (nachher), gleicher Befehl und gleiche Maschine am 2026-12-07, lokaler Build mit `PUBLIC_URL=http://localhost:4173`); `/de/` nicht gemessen |
| LCP (simuliert), Median aus 5 | s | wie oben | `/` 3,01, `/de/` 3,02, `/audio-twin/` 3,04 (echter gedrosselter Lauf: 0,94 und 1,59) | nicht gemessen | höchstens 2,5 auf allen drei | Kleinerer Median, gleiche Messung | B-027: `/` 3,11 → 2,87, `/audio-twin/` 3,23 → 2,76 (wie oben); Ziel 2,5 nicht erreicht |
| TBT, Median aus 5 | ms | wie oben | `/` 129, `/de/` 97, `/audio-twin/` 43 | nicht gemessen | höchstens 100 auf allen drei | Kleinerer Median, gleiche Messung | B-027: `/` 195 → 104, `/audio-twin/` 61 → 32 (wie oben); JavaScript beim Laden (Lighthouse `network-requests`, Skripte) `/` 243 → 202 KiB, `/audio-twin/` 232 → 184 KiB |
| Ungenutztes JavaScript | KiB | Lighthouse `unused-javascript`, Lauf wie oben | `/` 84, `/audio-twin/` 90 | nicht gemessen | unter 40 (B-027) | Kleiner, gleiche Messung | `/` 93,5 → 29,6, `/audio-twin/` 98,3 → 31,3 (B-027, Messung wie oben; der Ausgangswert von `main` war inzwischen gewachsen). Was bleibt, ist nur noch React selbst (`framework`); der Chunk mit allen Ansichten (vorher 64 bis 67 KiB ungenutzt) lädt erst, wenn eine Ansicht öffnet. Auf dem PR-Kopf nach dem Rebase auf #172 noch einmal fünf Läufe: dieselben 29,6 und 31,3 KiB, Performance 94 und 96. Nach dem Review (Ladezeichen bis zur Ansicht, einmal neu laden nach einem Deploy, Formular im Leerlauf geholt) noch einmal fünf Läufe: wieder 29,6 und 31,3 KiB, Performance 95 und 96, LCP 2,86 und 2,74 s, TBT 72 und 16 ms; die Skripte beim Laden steigen auf 202 und 212 KiB, weil das Formular im Leerlauf mitkommt (zwei Dateien, jede unter Lighthouses Grenze von 20 KiB ungenutztem Code). Ziel erreicht. |
| Download beim Eintippen einer Karte von Hand | Bytes | Playwright, Pixel 7, frischer Kontext, alle Antworten nach `/#/add?type` bis zum Speichern zählen (Skript aus `audit-frontend.md`, nach B-009 als E2E-Test) | 4.941.020 (`/#/add?type`), 6.271.936 (`/de/#/add?type`), fast alles aus `/vendor/tesseract/`, dazu `cities.txt` 487.289 | nicht gemessen | 0 Bytes aus `/vendor/` | Weniger Bytes, gleiche Seite und Sprache | 0 Bytes aus `/vendor/` auf `/#/add?type` und `/de/#/add?type` (#149, als E2E-Test „typing a card by hand loads no text recognition…“); `cities.txt` lädt erst beim Tippen im Ortsfeld. Ziel erreicht. |
| Antwortzeit `POST /api/entries` mit langsamem Mailer | ms | In-Process-Test mit Mailer, der je Mail 2 s wartet, vier passende bestätigte Karten (`be/slow.ts`, nach B-034 als Test) | 8.036 | – | unter 1.000 (B-034) | Kürzer bei gleichem Aufbau | nicht geändert (B-034 liegt bei team/*, PR #144) |
| `GET /api/me` beim Wechsel durch Twin, People, Nachrichten, Karte | Anfragen | Playwright, Anfragen auf `/api/me/` zählen (nach B-026 als E2E-Test) | 3 | – | 0 | Weniger bei gleichem Ablauf | 0 zusätzliche: PR #173 (FE-03 aus B-026) — E2E-Test „switching between the search tabs asks /api/me no extra time“ zählt über drei Wechsel und das eigene Zeichen auf main 5 Abrufe, mit dem PR 1 (nur der erste Blick von „Meine Suche“). Ziel erreicht. |
| Purge innerhalb einer Nutzeranfrage | s | `db/purge.ts` mit 10.000 Karten, Postgres 17 lokal | 17 bis 80 | – | 0 (kein Purge im Anfragepfad, B-005) | Kürzer bei gleicher Datenmenge | 0 s: keine Nutzeranfrage purgt mehr (#147, Test „no request of a person runs the purge“). Der Lauf über `/api/purge/` bei 10.000 Karten, 5.505 abgelaufen: 1,5 s SQLite, 0,3 s Postgres 17 lokal (Reviewer). |

### Weg zur Karte, Sprachen, Datenschutz, Größe

| Messgröße | Einheit | Wie gemessen | Ausgangswert 2026-12-05 | Konkurrenz | Ziel | Was als „besser“ zählt | Nach den Fixes |
|---|---|---|---|---|---|---|---|
| Weg mit Screenshots bis zur gespeicherten Karte | Aktionen / getippte Felder | Playwright, Pixel 7, von der Startseite bis „gespeichert“ (`audit-ux-ui.md`); dazu der Code (`competitors.md` Z. 19–23) | 3 Taps + Dateiauswahl, 1 getipptes Feld + 1 Auswahl (Land vorgeschlagen) | siehe Tabelle unten | höchstens 4 Aktionen, höchstens 2 Angaben | Weniger Aktionen und Felder als eine Seite, deren Weg genauso durchgeklickt wurde; das ist heute für keine Seite geschehen | nicht geändert |
| Weg ohne Screenshot bis zur gespeicherten Karte | Aktionen / getippte Felder | wie oben | 5 Taps, 4 Felder (auf `0132d91`, vor #121); auf `b443357` (Ein-Bildschirm-Weg) nicht gemessen | siehe Tabelle unten | neu messen nach #121, dann höchstens 4 Felder | wie oben | nicht neu gemessen |
| Sprachen | Anzahl | `LOCALES` in `src/domain/locales.ts`; interaktiv geöffnet: Sprach-Präfixe in `e2e/*.ts` | 9 vollständig; Formular, Chat und Fehler interaktiv geprüft in 3 (en, de, fr) | wrappedtwinfinder.de 12, twin-finder.com 9, audiotwin.co 1 sichtbar (12 laut SEO-Doku), alle anderen in der Matrix 1 (Z. 59), aus Seitentext | 9 vollständig, alle 9 interaktiv geprüft (B-037) | Mehr Sprachen mit vollständigem Formular, bei beiden Seiten gleich gezählt (durchgeklickt, nicht nur Startseite) | 9 vollständig; neu interaktiv in allen 9: das Ladezeichen bei App-Links (#150); Formular, Chat und Fehler weiter nur in 3 (B-037 offen) |
| Fremd-Requests | Hosts außer dem eigenen | Playwright-Netzwerklog in 16 Ansichten und Seiten, CSP `default-src 'self'` (`audit-frontend.md`) | 0 | nicht gemessen: der Textabruf zeigt keine Skripte (Z. 268–270); meetmyaudiotwin.com fragt nach einem Analytics-Cookie (Z. 103–104) | 0 | Gleich oder weniger, nur mit demselben Netzwerklog auf beiden Seiten | 0 (unverändert; #155 und #157 fügen je einen Test hinzu, der ein leeres Netzwerk-Log verlangt, beide freigegeben) |
| Kontakt nach einem Treffer ohne Konto | ja / nein | Code und `e2e/site.spec.ts` „the chat only after two yeses“ | ja: Chat auf der Seite nach zwei Ja, kein Konto, E-Mail freiwillig | Chat ohne Konto: audiotwin.co ja, aber Name und E-Mail Pflicht (Z. 46, Z. 47, Z. 108–110); twin-finder.com Chat, Konto unklar (Z. 46, Z. 129–130); audiotwin.app Chat mit Login (Z. 165–166); die übrigen geben Handles weiter (Z. 55) | bleibt ja | Kein Rang: nur „gleich“ oder „anders“ je Seite | ja, unverändert; der Filter dahinter lehnt jetzt 30 von 30 ungesehenen Telefon-Schreibweisen ab (main: 4 von 30) bei 0 von 30 falsch abgelehnten Sätzen (#137) |
| Funktionsmatrix: voll erfüllte Fähigkeiten | Zeilen mit ✔ von 14 | Zeilen Z. 46, 48 bis 58, 61, 62 der Matrix in `competitors.md`; „?“ zählt nicht | 12 ✔, 1 ◐ (Kandidaten), 1 – (eigene Angaben, bewusst) | findmyaudiotwin.com 8, meetmyaudiotwin.com 6, audiotwinapp.com 4 (aus Seitentext) | 12 halten; B-039 betrifft Z. 52 | Nur gleich gelesene Zeilen; eine Zahl ist kein Urteil, weil Z. 49 uns bewusst fehlt | 12 ✔ unverändert |
| Karten | Anzahl, mit Datum | `curl -s https://wrappedaudiotwin.com/api/health/` → `entries` | 1.531 (15:00), 1.535 (Abruf für `competitors.md`) | findmyaudiotwin.com 981.745 Poster, audiotwinapp.com 458.525, meetmyaudiotwin.com 357.020, spotifytwin.fly.dev 17.425, audiotwins.com 2.609, whoismyaudiotwin.com 170 (Z. 216–223, ungeprüft) | 20.000 (ab hier zählen andere Seiten nennenswert Paare, Z. 229–230); kein Code-Ziel, siehe „Braucht den Betreiber“ in `BACKLOG.md` | Nur die eigene Zahl über die Zeit; fremde Zähler sind ungeprüft | kein Code-Ziel; nicht neu abgelesen |
| Bestätigte Twins (beide sagten Ja) | Paare, mit Datum | `curl -s https://wrappedaudiotwin.com/api/pulse/` → `twins` (aus `standOf`); dazu `events.chat` aus `/api/health/` | 4 Chats (`events.chat`); `twins` am 2026-12-05 nicht abgelesen | audiotwinapp.com 6.155 Paare, meetmyaudiotwin.com 8.512, spotifytwin.fly.dev 3, audiotwins.com 1, whoismyaudiotwin.com 0 (Z. 216–223, ungeprüft) | `twins` täglich ablesen; Ziel ist eine steigende Zahl, keine feste | Nur die eigene Zahl über die Zeit | nicht abgelesen |
| Anteil der Karten in einem Paar | % | 2 × `twins` / `entries` | nicht gemessen | audiotwinapp.com 2,7 %, meetmyaudiotwin.com etwa 4,8 %, spotifytwin.fly.dev 0,03 % (Z. 219–221, eigene Rechnung von `competitors.md`) | messen, sobald `twins` abgelesen ist | Nur gegen eine Seite derselben Größenordnung, weil die Quote mit der Größe wächst (Z. 229–230) | nicht gemessen |

### Schritte bis zur gespeicherten Karte je Seite

Aus dem Text der Seiten, nicht durchgeklickt (`competitors.md` Abschnitt 2). Formulare hinter dem ersten Knopf waren
oft nicht lesbar; diese Zahlen sind deshalb nicht mit unseren gemessenen vergleichbar.

| Seite | Schritte bzw. Aktionen | Angaben, die man tippt oder wählt | Quelle |
|---|---|---|---|
| wrappedaudiotwin.com (wir) | Screenshot-Weg: 4 Aktionen (Code), 3 Taps + Dateiauswahl (gemessen) | 1 getippt (Alter) + 1 Auswahl (Land), E-Mail freiwillig | Z. 19–23, `audit-ux-ui.md` |
| findmyaudiotwin.com | 4 Aktionen | 0 über sich selbst, keine E-Mail | Z. 72–76 |
| twinify.live | 1 Bildschirm | 4 Pflichtantworten, E-Mail freiwillig | Z. 149–150 |
| audiotwin.co | 2 Screenshots, prüfen | Name + E-Mail Pflicht | Z. 108 |
| spotifytwin.fly.dev | 3 Screenshots, prüfen, Du | Stadt, Alter, Sternzeichen | Z. 155–156 |
| findaudiotwin.co | 3 Schritte | 6 Pflichtfelder (Twin-Stadt und -Land; eigene Stadt, Land, Alter, Sternzeichen) | Z. 170 |
| audiotwin.app | 3 Schritte | Stadt + Geburtstag, Login | Z. 165 |
| whoismyaudiotwin.com | 3 Schritte | mindestens 6 Twin-Angaben, 4 eigene, E-Mail, Spitzname, Kontaktweg | Z. 142–143 |
| audiotwinapp.com | 3 Schritte | Felder hinter `/find` nicht lesbar | Z. 89–90 |
| meetmyaudiotwin.com | 4 Schritte | mindestens 8 getippte Angaben, ein Social, Name, E-Mail | Z. 99–101 |
| wrappedtwinfinder.com | 2 Schritte | 10 Pflichtfelder | Z. 134–135 |
| wrappedtwinfinder.de | 3 Schritte | etwa 10 Angaben, E-Mail zweimal | Z. 115–118 |
