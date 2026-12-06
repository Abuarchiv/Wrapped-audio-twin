# 00 Kontext: was das Produkt ist und wie man daran arbeitet

Stand 2026-12-05, Commit `0132d91` (`origin/main`). Alles hier ist aus dem Repository, dem laufenden Dienst oder den
genannten Dateien gelesen. Was nicht geprüft werden konnte, steht unter „Offen“.

## Produkt

**Wrapped Audio Twin** (https://wrappedaudiotwin.com): Spotify Wrapped 2026 zeigt jedem einen anonymen „Audio Twin“
(Ort, Alter, Sternzeichen, zwei gemeinsame Artists, kein Name). Auf der Seite tragen beide ihre Karte ein, zu
verschiedenen Zeiten. Die Seite zeigt nur eindeutige Treffer und öffnet einen Text-Chat erst, wenn beide Ja sagen.
Unabhängiges Fan-Projekt, Apache-2.0, öffentlich auf GitHub (`Abuarchiv/Wrapped-audio-twin`).

**Für wen:** Leute, die ihre Wrapped-Karte gerade gesehen haben, meist am Handy, meist über einen Link aus Chat,
Presse oder Suche. Laut Search Console vorne: Deutschland, USA, UK, Mexiko, Kanada (`docs/improvement/scorecard.md`).

**Kernfunktionen** (README, `docs/architecture.md`):

1. Karte eintragen: per Screenshot (Texterkennung im Browser, Tesseract selbst gehostet) oder von Hand.
2. Kein Konto: privater Link mit Schlüssel hinter dem `#`; Server speichert nur den SHA-256-Hash.
3. Abgleich nach Fellegi-Sunter (`src/domain/match.ts`), Schwelle `max(20, log2(n)+10)` Bit und 8 Bit Abstand zum
   Zweitbesten. Mögliche Treffer unter der Schwelle nur hinter einer Prüffrage (zweiter Artist).
4. Zwei Ja, dann Chat auf der Seite (nur Text, Links/Handles/Telefonnummern werden abgelehnt), Blockieren und Melden.
5. Ohne Twin: „People like you“ (nur wer sich sichtbar schaltet), Profil mit Foto, „Hi“ mit Zwei-Ja-Regel.
6. Teilen: Poster, Wiedererkennungs-Link `#/you?…`, privater Kartenvergleich `#/compare` (nichts geht an den Server).
7. Öffentlich: `#/pulse` (Summen), `#/peek` („Beschreibt schon eine Karte dich?“, Antwort erst ab 3 Karten).
8. E-Mail-Benachrichtigung nur nach Bestätigung, ohne Kartendetails. PWA, installierbar.
9. Neun Sprachen (en, de, es, pt, fr, it, nl, pl, tr), Ratgeberseiten in jeder Sprache, 117 Seiten in der Sitemap.

**Versprechen, die jede Änderung halten muss:** Screenshots verlassen das Gerät nicht, keine Analytics, keine
Fremd-Requests, Standort auf ca. 10 km gerundet, Karten nach 180 Tagen gelöscht, Kontakt erst nach zwei Ja.
Vom Betreiber ausgeschlossen: Spotify-Login, Werbung, Tracker, Bezahl-Boosts, Konten.

**Größe, live gemessen 2026-12-05 15:00** (`/api/health/`): 1.531 Karten, 279 × Formular begonnen, 185 × gespeichert
(Zähler laufen erst seit kurzem), 4 Chats. Zum Vergleich laut `competitor-profiles/_summary.md` (3.12., eigene
Zähler der Seiten, ungeprüft): findmyaudiotwin.com 543.341 Poster, wrappedtwinfinder.de 120.659, spotifytwin.fly.dev
12.251. **Der größte Rückstand ist Reichweite, nicht Code.**

## Tech-Stack

| Bereich | Was | Wo |
|---|---|---|
| Framework | Next.js 16.5.0, Pages Router, webpack, statisch generierte Seiten | `next.config.ts`, `src/pages/` |
| UI | React 19.3.1, TypeScript 6 strict, eine CSS-Datei (1.231 Zeilen), WebGL-Szene ohne Bibliothek | `src/components/` (55 Dateien), `src/client/`, `src/styles/globals.css` |
| API | Eine Route, gut 20 Endpunkte, JSON | `src/pages/api/[...route].ts` → `src/server/api.ts` (575 Zeilen) |
| Datenbank | PostgreSQL in Produktion, `node:sqlite` lokal, dasselbe SQL. 11 Tabellen, kein ORM, keine Fremdschlüssel, Karte als JSON-Text. Alle Karten als Snapshot im Speicher, Abgleich im Speicher (O(N) je Anfrage) | `src/server/store.ts` |
| Migrationen | Nur additiv (`CREATE … IF NOT EXISTS`) beim Start | `src/server/store.ts` |
| Auth | Kein Konto. 32-Byte-Schlüssel als `Authorization: Bearer` und als Cookie `wat_key` (400 Tage, nicht HttpOnly) | `src/server/api.ts`, `src/client/session.ts` |
| Mail | Resend, Double-Opt-in | `src/server/mail.ts` |
| Sicherheit | CSP `default-src 'self'`, Rate-Limits in Tabelle `limits` | `src/server/headers.ts` |
| Hosting | Vercel, Region fra1, nur `main` wird deployt | `vercel.json` |
| Laufzeit-Abhängigkeiten | `next`, `react`, `react-dom`, `pg` (sonst nichts) | `package.json` |
| Tests | Node-Testrunner (29 Dateien in `test/`), Playwright (5 Specs in `e2e/`: desktop, Pixel 7, iPhone), Stresstest für den Abgleich | `package.json`, `playwright.config.ts` |
| CI | GitHub Actions: Typecheck+Lint+Tests, dieselben Store/API-Tests auf Postgres 17, E2E; dazu `uptime.yml` | `.github/workflows/` |

## Bauen, starten, testen

```sh
npm ci                 # Node 24
npm run dev            # http://localhost:4173, SQLite in data/twin.db, Mails in data/outbox.log
npm run check          # typecheck + lint + npm test
npm run test:e2e       # baut und fährt Playwright (desktop, phone, iphone)
npm run build && npm start
```

Lokal ist keine Konfiguration nötig. Eigener Port für parallele Läufe: `E2E_PORT`. Postgres lokal: `TEST_DATABASE_URL`.

## Konventionen

- Alles im Repository auf Englisch (Code, Kommentare, Commits, Tests). Ausnahme, die schon besteht:
  `docs/improvement/` ist Deutsch. Kommentare erklären das Warum.
- Commit-Stil: ein englischer Satz, der sagt, was jetzt gilt und warum, ohne Präfix. PRs werden squash-gemergt.
- Jede Verhaltensänderung mit einem Test, der ohne sie rot ist.
- Jeder sichtbare Text in allen neun Sprachen (`src/i18n/`), TypeScript und ein Test melden Lücken.
- Keine neue Abhängigkeit für etwas, das wenige Zeilen lösen. CSP bleibt strikt.
- `AGENTS.md`: dieses Next.js weicht vom bekannten ab, vor Code die Doku in `node_modules/next/dist/docs/` lesen.
- Zahlen in Ratgebern und Architektur-Doku sind an Tests gebunden (`test/finders.test.ts`).

## Arbeitsumgebung: was die Mission beeinflusst

- **Viele Sessions arbeiten gleichzeitig.** 8 Worktrees `wat-*`, 6 offene PRs (#119 Ja im Voraus, #121 Eingabe auf
  einem Bildschirm, #122 Warten, #124 Skalierung der Suche, #125 einseitige Twins, #133 Sammel-PR). Der
  Haupt-Checkout hat fremde, nicht committete Änderungen. Diese Mission arbeitet deshalb nur in
  `/Users/abu/Spotify/wat-improve*` ab `origin/main`, Branches `improve/<name>`. Was ein offener PR abdeckt, kommt
  nicht noch einmal in den Backlog.
- **Es gibt Vorarbeit:** `docs/improvement/scorecard.md` und `seo-competitors.md` (SEO, 5.12.),
  `/Users/abu/Spotify/competitor-profiles/_summary.md` (11 Seiten, 3.12.), `/Users/abu/Spotify/research/`
  (Audit mit Screenshots 3.12., Nutzertest 4.12.). Die Agents lesen das zuerst und prüfen es neu.
- **Scorecard:** macOS unterscheidet `SCORECARD.md` und `scorecard.md` nicht. Die vorhandene `scorecard.md` wird
  um Abschnitte erweitert, statt eine zweite Datei anzulegen.

## Team (Abweichungen vom Auftrag)

Alle elf Rollen aus dem Auftrag passen und sind unter `.claude/agents/` angelegt, je `model: opus`. Zwei Anpassungen:

1. **`seo-specialist` gab es schon** (PR #120) und bleibt Teil des Teams: Reichweite ist der größte Rückstand.
2. **`database-auditor` bleibt**, obwohl es kein ORM und kaum Queries gibt: der Snapshot im Speicher, zwei
   SQL-Dialekte und fehlende Fremdschlüssel sind genau die Stellen, an denen Daten verloren gehen können.

Keine eigene Rolle für Mobile (die Seite ist eine PWA, kein nativer Code), Infrastruktur (Vercel und eine
Workflow-Datei, deckt der Security-Auditor mit ab) oder KI (gibt es nicht).

## Offen

- Produktions-Datenbank (Anbieter, Größe, Pooler) ist aus dem Repository nicht ablesbar; `.env.example` nennt Neon
  oder Supabase als Beispiel. Die Audits arbeiten lokal mit SQLite und, wo vorhanden, einem Test-Postgres.
- Echte Nutzerbewertungen über uns gibt es bisher nur als Presse (TechCrunch 2.12. und 3.12.).
