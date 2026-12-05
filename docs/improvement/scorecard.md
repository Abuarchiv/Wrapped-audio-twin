# Scorecard

Neue Zeile pro Messung, alte Zeilen bleiben stehen. So sieht man den Verlauf.

## SEO: Google-Suche

### Indexierung und Klicks (Google Search Console, Domain-Property)

| Messtag | Zeitraum der Daten | Indexierte Seiten | In Sitemap | Klicks | Impressionen | Ø Position | Suchbegriffe |
|---|---|---|---|---|---|---|---|
| 2026-12-05 | 02.–03.12.2026 | Bericht „wird verarbeitet“; Stichprobe 3 von 3 Ratgeberseiten indexiert | 90 (ab 05.12. abends: 117, alle mit Status 200) | 116 | 865 | 6,1 | 151 |

Woher: Search Console → Leistung (Zeitraum 7 Tage) und → Seiten. Die Daten hängen 2 Tage hinterher.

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
