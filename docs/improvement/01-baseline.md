# 01 Baseline: Ist-Zustand vor den Verbesserungen

Gemessen 2026-12-05 auf Commit `0132d91` (`origin/main`), macOS, Node 24, im Worktree `wat-improve`.
Jede Zahl stammt aus einem Lauf an diesem Tag; der Befehl steht daneben.

## Build und Prüfungen

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Typecheck | `npm run typecheck` | grün |
| Lint | `npm run lint` | grün, 0 Meldungen |
| Unit- und API-Tests | `node --test --experimental-test-coverage "test/*.test.ts"` | 291 Tests: 290 bestanden, 0 rot, 1 übersprungen, 221 s |
| Build | `PUBLIC_URL=https://twin.example npm run build` | grün |
| End-to-End | `npm run test:e2e` (desktop + Pixel 7) | 120 bestanden, 0 rot, 15,4 min |
| Abhängigkeiten | `npm audit` | 0 bekannte Lücken |

Der eine übersprungene Test („Postgres: the server dropping an idle connection …“) läuft nur mit
`TEST_DATABASE_URL`; in der CI gibt es dafür den Postgres-Job. Lokal lief kein Postgres, also ist das
Postgres-Verhalten in dieser Baseline **nicht gemessen**.

## Testabdeckung

Aus dem Coverage-Bericht des Node-Testrunners:

| Maß | Wert |
|---|---|
| Zeilen | 98,69 % |
| Verzweigungen | 90,86 % |
| Funktionen | 74,16 % |

**Einschränkung:** Der Bericht zählt nur Dateien, die ein Unit-Test lädt (66 `.ts`-Dateien). Keine der 55
React-Komponenten (`src/components/*.tsx`) kommt darin vor; sie werden nur durch die 120 E2E-Tests berührt, für die
es keine Abdeckungsmessung gibt. Die 98,69 % gelten also für Domäne, Server und Browser-Logik, nicht für die
Oberfläche. Auffällig niedrig: `src/client/hash-route.ts` (14 % der Funktionen), `scenes.ts` (28 %), `invite.ts`
(71 % der Zeilen).

## Performance (Lighthouse 12.8.2, Mobil-Profil, lokaler Produktions-Build, je ein Lauf)

| Seite | Performance | Accessibility | Best Practices | SEO | LCP | TBT | CLS | Übertragen | Requests |
|---|---|---|---|---|---|---|---|---|---|
| `/` | 86 | 100 | 100 | 100 | 3,2 s | 320 ms | 0 | 373 KB | 23 |
| `/de/` | 97 | 100 | 100 | 100 | 2,0 s | 160 ms | 0 | 373 KB | 22 |
| `/audio-twin/` (Ratgeber) | 93 | 100 | 100 | 100 | 3,1 s | 100 ms | 0 | 377 KB | 24 |

**Korrektur nach dem Frontend-Audit:** Headless Chrome folgt ohne Sprachangabe der Systemsprache, und `/` leitet dann
auf `/de/` um. Die Zeile `/` oben hat deshalb vermutlich die deutsche Seite gemessen, und der Unterschied von 86 zu 97
ist Streuung eines Einzellaufs. Belastbar ist der Median aus fünf Läufen (`audit-frontend.md`, mit `--lang=en-US`
für `/`, gemessen unter Last durch parallele Audits):

| Seite | Performance | LCP (simuliert) | TBT | CLS |
|---|---|---|---|---|
| `/` | 93 | 3,01 s | 129 ms | 0 |
| `/de/` | 94 | 3,02 s | 97 ms | 0 |
| `/audio-twin/` | 94 | 3,04 s | 43 ms | 0 |

Der LCP von 3 s ist ein Simulationswert von Lighthouse. In einem echten gedrosselten Browserlauf lag er bei 0,94 s
(`/`) und 1,59 s (Ratgeber). Lokal ohne CDN gemessen; die Live-Seite auf Vercel wurde nicht gemessen.

Größte JavaScript-Dateien im Build (unkomprimiert): `framework` 219 KB, `main` 141 KB, Chunk `61` 139 KB,
`polyfills` 113 KB, Chunk `489` 85 KB. `public/vendor` (Tesseract, nur beim Screenshot-Import geladen) 25 MB.
`.next/static` gesamt 1,5 MB.

## Größe des Dienstes (live, `GET /api/health/`, 15:00)

1.531 Karten, 279 × Formular begonnen, 185 × gespeichert, 4 Chats. Die Ereigniszähler laufen erst seit kurzem,
deshalb passen 185 gespeicherte zu 1.531 Karten nicht zusammen: die Zahlen sind kein Trichter über alle Karten.

## Screenshots

`docs/improvement/screenshots/baseline/`, je Ansicht `desktop-…` (1440 × 900) und `phone-…` (Pixel 7), mit 73
erfundenen Karten aus `scripts/seed.ts`:

`01-home`, `02-home-de`, `03-add`, `04-me-open-search` (Suche ohne Twin), `05-me-mirrored-pair` (Treffer),
`06-pulse`, `07-peek`, `08-compare`, `09-privacy`, `10-guide`, `11-404`.

Keine Ansicht warf einen Skriptfehler oder eine CSP-Verletzung in der Konsole (die 404-Seite meldet erwartungsgemäß
ihren eigenen Status 404).

## Bekannte Fehler und Lücken vor dem Audit

- Kein roter Test, kein Lint-Fehler, keine bekannte Lücke in Abhängigkeiten.
- Die E2E-Suite braucht 15 Minuten mit einem Worker; eine Datei (`e2e/site.spec.ts`) allein 8,3 Minuten.
- Oberfläche ohne Abdeckungsmessung (siehe oben).
- Reichweite: 1.531 Karten gegen 12.000 bis 980.000 bei den anderen (`competitors.md`). Laut deren eigenen Zählern
  findet unter etwa 20.000 Karten fast niemand seinen Twin.
- Sechs offene Pull Requests anderer Sessions (#119, #121, #122, #124, #125, #133) ändern Eingabe, Warten, Suche
  und einseitige Twins. Diese Baseline misst `origin/main` ohne sie.
