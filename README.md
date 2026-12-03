# Wrapped Audio Twin

[Live app](https://wrappedaudiotwin.com/) · [Interactive matching demo](https://wrappedaudiotwin.com/audio-twin-match/) · Built by [Abuarchiv](https://github.com/Abuarchiv)

Eine eigenständige Website, auf der zwei Menschen genau den Audio Twin wiederfinden, den Wrapped ihnen anonym gezeigt hat. Beide tippen ihre Karte ab, freiwillig und zu beliebigen Zeiten. Gemeldet werden nur eindeutige Treffer, nie die ähnlichste Person. Der Kontakt öffnet sich erst, wenn beide bestätigt und beide ihren Kontaktweg freigegeben haben.

Unabhängiges Fan-Projekt, nicht mit Spotify verbunden und kein Projekt von ManaWG: von dort stammt nur die Bildmarke oben links. Keine Spotify-Assets im Projekt. Die Dateien in `research/` (außerhalb dieses Repos) sind nur Referenz.

## Starten (lokal)

```sh
npm install      # einmalig: pg (nur für Postgres nötig, lokal läuft SQLite)
npm run seed     # optional: 73 erfundene Karten, gibt drei Beispiel-Links aus
npm start        # http://localhost:4173, Node >= 22.5
npm test         # 31 Tests: Abgleich, API, Ablage, Texterkennung, Oberfläche, Einstiegsseiten, Belastungsprobe (~20 s)
npm run build    # baut public/index.html, die Sprachseiten (public/de/, es/, pt/, fr/), je Sprache den Ratgeber (…/audio-twin/) und robots.txt neu (nach Änderungen an tools/page.html, tools/guide.js oder den Texten)
```

Daten liegen in `data/twin.db` (SQLite, wird beim ersten Start angelegt). E-Mails gehen lokal nicht raus, sondern landen in `data/outbox.log`.

## Aufbau

| Datei | Aufgabe |
|---|---|
| `lib/app.js` | Die API: Routen, Sicherheits-Header, E-Mail-Bescheid, Löschfrist 180 Tage |
| `lib/store.js` | Ablage. Ein SQL für zwei Treiber: `node:sqlite` lokal, `pg` auf Vercel. Abgleich im Speicher, Versionszähler für mehrere Instanzen |
| `lib/mail.js` | Texte der Mails (DE/EN) und Versand über Resend oder in die lokale Outbox |
| `lib/entry.js` | Validierung aller Eingaben (untrusted), Rundung des eigenen Standorts auf ~10 km |
| `public/match.js` (re-exported by `lib/match.js`) | Abgleich nach Fellegi-Sunter, Sichtbarkeitsregeln, Freigabe des Kontakts |
| `server.js` | Lokaler Server: statische Dateien + API mit SQLite |
| `api/index.js`, `vercel.json` | Einstieg auf Vercel: eine Function für alle `/api/*`-Routen, `public/` als statische Seite |
| `public/field.js` | Die Szene: Wärmebild-Erde, Lichthof, zwei Zellen. Ein WebGL2-Fragment-Shader. Die Erde lässt sich anfassen und drehen |
| `public/app.js` | Ablauf, Ansichten, Kameraeinstellungen der Szene, Suchbild zum Teilen |
| `public/story.js` | Der Treffer als Geschichte zum Durchtippen |
| `public/scan.js` | Screenshots lesen: Texterkennung im Browser, füllt das Formular |
| `public/legal.js` | Impressum und Datenschutz (DE/EN), Betreiberangaben in `OPERATOR` |
| `tools/page.html`, `tools/build-pages.js` | Vorlage und Bau der Einstiegsseiten: `public/index.html` (Englisch), je Sprache `public/<sprache>/index.html` (Deutsch, Spanisch, Portugiesisch, Französisch), `robots.txt`, mit öffentlicher Adresse auch `sitemap.xml` |
| `tools/indexnow.js` | Meldet alle Adressen an IndexNow (Bing und andere), Schlüssel in `public/<schlüssel>.txt`. Nach einem Deploy mit neuem Inhalt: `PUBLIC_URL=https://wrappedaudiotwin.com node tools/indexnow.js` |
| `tools/guide.js` | Der Ratgeber „So findest du deinen Audio Twin“ in allen fünf Sprachen: eigene Adresse je Sprache (`/audio-twin/`, `/de/audio-twin/` …), Text fertig im HTML, Fragen als strukturierte Daten (`FAQPage`). Aussagen über Spotify nur, soweit belegt. |
| `public/` sonst | `i18n.js` (EN/DE), `og.jpg` (Vorschaubild 1200×630), `places.js` + `cities.txt` (Städte; `cities/<buchstabe>.txt` baut `npm run build` daraus), `land.webp` (Landmaske, 1024 × 512), `fonts/`, `vendor/tesseract/` |
| `tools/build-cities.py` | Baut `public/cities.txt` aus GeoNames `cities15000.txt` |
| `seed.js` | Vorführdaten für den lokalen Prototyp |

API: `POST /api/entries` → Schlüssel; `GET/PUT/DELETE /api/me` und `POST /api/me/verdict` mit `Authorization: Bearer <Schlüssel>`; `POST /api/mail` (bestätigen, abmelden); `GET /api/pulse` öffentlich. Kein Konto: Der Schlüssel (32 Byte Zufall, nur als SHA-256 gespeichert) steckt im Link `#/ich?k=…`. Das Fragment geht nie an den Server-Log.

`/api/pulse` liefert nur die Anzahl der Karten und höchstens 40 Zellenmitten eines 5°-Rasters (mehrere hundert Kilometer). Daraus entstehen die Limetten-Punkte auf der Erde.

## E-Mail-Bescheid

Freiwillig. Wer eine Adresse einträgt, bekommt zuerst eine Bestätigungsmail; ohne Klick darauf geht nie wieder etwas raus. Danach genau eine Mail je Ereignis und Paar: neuer Treffer, die andere Person hat Ja gesagt, Kontakt offen. Bestätigen und Abmelden laufen über einen Knopf auf `#/mail` (POST), damit Mail-Scanner nichts auslösen. Die Adresse sieht niemand außer dem Server.

## Screenshots statt Abtippen

In step 1 you can pick the images of the twin cards; in step 5 the image of your own Wrapped summary. tesseract.js reads them in the browser (English plus the page language: German, Spanish, Portuguese or French, loaded only on demand), `parseWrapped` and `parseSummary` fill the fields. The images never leave the device. Card wording is verified in English only; in the other languages cards 2 and 3 are read by structure ("5 … artists", "27 … times", "from X to Y"), and such fields, low-confidence words and typical misreadings are marked for a check until edited.

## Sprachen und Suchmaschinen

- Englisch ist Standard unter `/`. Deutsch, Spanisch, Portugiesisch (Brasilien) und Französisch liegen unter `/de/`, `/es/`, `/pt/`, `/fr/`. Unter `/` gilt: eigene Wahl (Auswahl in der Fußzeile), sonst die Sprache des Geräts, sonst Englisch. Eine Sprachadresse zeigt immer ihre Sprache.
- Eine weitere Sprache braucht: einen Block in `public/i18n.js`, einen Eintrag in `PATHS` und `OG_LOCALE` in `tools/build-pages.js`, die Rechtstexte in `public/legal.js` und die Mailtexte in `lib/mail.js`. Der Test „Jede Sprache ist vollständig“ meldet, was fehlt.
- Jede Einstiegsseite trägt Titel, Beschreibung, Open-Graph-Angaben, strukturierte Daten (`WebApplication`) und den Text der Story als normales HTML (für Leser ohne JavaScript).
- Canonical, hreflang (`en`, `de`, `x-default`), absolute Vorschau-Adresse und `sitemap.xml` entstehen nur, wenn der Bau die öffentliche Adresse kennt: `PUBLIC_URL=https://… npm run build`. Auf Vercel und Netlify nimmt ein Produktionsbau die Adresse des Projekts, wenn `PUBLIC_URL` fehlt. Vorschauen bekommen keine.
- Die Dateien im Projekt sind der Bau ohne Adresse; ein Test schlägt an, wenn sie veraltet sind.

## Hosten

1. Postgres-Datenbank (z. B. Neon) und ein Resend-Konto mit bestätigter Absender-Domain.
2. Variablen aus `.env.example` setzen: `DATABASE_URL`, `PUBLIC_URL`, `RESEND_API_KEY`, `MAIL_FROM`, `IP_SALT`.
3. Bau-Befehl `npm run build`, veröffentlicht wird `public/`. Das steht in `vercel.json` (Einstieg `api/index.js`, Region Frankfurt) und in `netlify.toml` (Live-Seite: Netlify, Einstieg `netlify/functions/api.mjs`).
4. Auf der Live-Seite darf kein `X-Robots-Tag: noindex` gesetzt sein, auf Vorschau-Seiten schon.
5. Nach dem Start `sitemap.xml` in der Google Search Console und in den Bing Webmaster Tools einreichen.

Ohne `DATABASE_URL` antwortet die API mit 503. Ohne `RESEND_API_KEY` und `MAIL_FROM` bietet die Seite kein E-Mail-Feld an; alles andere läuft.

Live: `https://wrappedaudiotwin.com` (Netlify-Seite `wrappedaudiotwin-544`, Datenbank: Neon-Projekt `wrappedaudiotwin-live` in Frankfurt). Veröffentlichen: auf `main` `netlify deploy --build --prod`.

Netlify blendet im Gratis-Tarif auf jeder Seite eine „Powered by Netlify“-Plakette ein (unten rechts, nicht abschaltbar). Unsere CSP lässt ihren Inline-Inhalt nicht zu: Es bleibt ein leeres Feld von etwa 216 × 92 px unten rechts, und die Konsole meldet je Seitenaufruf zwei CSP-Verstöße. `styles.css` hält Fußzeile und Story-Knöpfe auf schmalen Bildschirmen aus diesem Feld heraus. Hashes in der CSP sind keine Lösung (passt nur einer, überdeckt die ungestaltete Plakette die Seite). Weg ist sie nur mit einem bezahlten Netlify-Tarif oder auf einem anderen Hoster (`vercel.json` ist vorbereitet).

Geprüft ist lokal: derselbe Store-Test läuft gegen Postgres (`TEST_DATABASE_URL=… npm test`, zuletzt mit PGlite), und `api/index.js` wurde mit vorgeparstem Body und Rewrite nachgestellt.

## Wie der Abgleich entscheidet

Jede Person trägt zwei Hälften ein: **Karte** (was Wrapped über den Twin zeigte: Ort, Alter, Sternzeichen, Hörzeit, Beitritt, Verbindungskarte, Geschenk-Song) und **Selbst** (dieselben Eckdaten über sich, dazu eigene Top-Artists, Genres, Songs).

1. Für jede Richtung getrennt wird `Karte(C) → Selbst(D)` bewertet. Jedes Feld liefert `log2(m/u)` Bits. `u` wird aus den eingetragenen Daten geschätzt (Häufigkeit des Alters, des Artists, Dichte der Einträge um den Ort), geglättet mit Vorwissen. `m` sind Annahmen (`M` in `lib/match.js`), **nicht an echten Paaren validiert**.
2. Fehlende Felder geben 0 Bits. Ein Verbindungs-Artist, der nicht in den Top 5 steht, ist kein Widerspruch. Tippfehler werden toleriert (ab 7 Zeichen ein Fehler).
3. Ein Kandidat gilt nur, wenn: Evidenz ≥ `max(20, log2(N) + 10)` Bits, mindestens 3 passende Eckdaten, mindestens ein seltenes Detail (Beitrittsmonat oder Musik), höchstens ein abweichendes Feld, und 8 Bits (256:1) Vorsprung vor dem Zweitbesten. Sonst bleibt die Suche offen.
4. **Gespiegelt** (beide Karten passen aufeinander): beide sehen die Verbindung. **Einseitig**: braucht zusätzlich 10 Bits, zuerst sieht nur die beschriebene Person die Anfrage. Die Suchende erfährt erst nach deren Bestätigung davon. So lässt sich die Datenbank nicht durch erfundene Karten abfragen.
5. Kontakt erscheint erst nach zwei Bestätigungen und zwei Freigaben. „Das bin ich nicht“ sperrt das Paar dauerhaft.

Die Bits sind Evidenz, keine Trefferwahrscheinlichkeit. Die Belastungsprobe (`test/stress.test.js`: 1500 Einträge in 6 Städten, Alter 18–40, populäre Artists, 50 echte Paare) ergab 0 falsche Verbindungen und 98–100 % gefundene Paare.

## Gestaltung

Die Seite sieht aus wie eine Story aus Spotify Wrapped: Schwarz, in dem flüssige Wärmefarben fließen, und in der ruhigen Mitte ein kurzer Satz in breiter Limetten-Schrift.

- **Farbbänder mit Öffnung** (`public/field.js`): Ein WebGL2-Shader füllt das Bild mit Bändern (Moos, Grün, Türkis, Blau, Lavendel, Koralle, Dunkelrot) bis auf eine elliptische Öffnung. Die Farben folgen dem Rand der Öffnung. Schließt sie sich, flutet die Farbe das Bild: Das ist der Übergang zwischen zwei Bildern (`field.flood()` bei jedem Seitenwechsel).
- **Startseite als Scroll-Story** (`renderHome`, `sceneHome`, `HOME_SHOTS` in `public/app.js`): sieben Bilder auf einer stehenden Bühne, je eine Fensterhöhe Scrollweg. `--k` (0 bis 1) steuert Textdeckkraft und Öffnungsgröße. Im fünften Bild schiebt das Scrollen die zwei Zellen ineinander.
- **Wärme-Erde und Zellen**: Land leuchtet wie auf einer Wärmekamera, mit moosgrünem Lichthof. Zwei Zellen (du und dein Twin) verschmelzen über eine flüssige Brücke; der Twin ist anfangs nur ein Umriss.
- **Schrift**: Anybody (breit, fett) für Sätze und Werte, Figtree für Fließtext. Sätze sind mittelgroß und zentriert; groß ist nur die Zahl der wartenden Karten im letzten Bild.
- **Brand book** (`brand/`): the full visual system (mark, colour chapters, type, liquid field, story frame, components, motion, voice) plus fillable templates for share cards, the twin card, link previews and emails. See `brand/README.md`.
- **Ohne WebGL oder mit reduzierter Bewegung**: Die Seite bleibt schwarz bzw. steht still und funktioniert vollständig.

## Grenzen und offene Punkte

- **Öffentlich seit 2026-12-03** unter wrappedaudiotwin.com (Netlify + Neon, beides im Gratis-Tarif). Mailversand ist nicht eingerichtet; die Seite bietet dann kein E-Mail-Feld an.
- **Rechtstexte sind ein Entwurf.** Im Impressum stehen Name und Kontaktadresse (`hallo@wrappedaudiotwin.com`, eine Weiterleitung), aber keine Postanschrift; Datenschutzerklärung nicht juristisch geprüft; als Anbieter sind Netlify, Neon und Resend eingetragen (`OPERATOR` in `public/legal.js`).
- Der Name enthält „Wrapped“ und „Audio Twin“. Vor einem öffentlichen Start die Markenrichtlinien von Spotify prüfen.
- Im Browser geprüft: Chrome auf dem Desktop und WebKit (Safari-Engine) bei 390 px und 1280 px. Nicht geprüft: Firefox, echte Handys.
- Gewichte `m` sind Annahmen. Sobald es bestätigte Paare gibt, sollten sie daraus geschätzt werden (EM wie bei Splink).
- Städte: rund 32.000 (alle ab 15.000 Einwohnern). Kleinere Orte fehlen; dann zählt nur das Land. Bei gleichnamigen Orten in einem Land bleibt nur der klar größere.
- Texterkennung: getestet mit drei englischen Referenzkarten. Andere Sprachen, Zuschnitte und Fotos vom Bildschirm sind ungeprüft.
- Welche Werte „Hört meistens“ in Wrapped annimmt, ist nicht belegt; die vier Optionen sind eine Annahme.
- **Wie viele Karten der Abgleich trägt** (gemessen am 2026-12-03 auf einem Laptop, erfundene Karten, etwa 640 Byte je Karte): Alle Karten liegen je Instanz im Speicher, eine Statusabfrage liest sie alle. 1.000 Karten: 0,08 s. 10.000: 0,5 s. 50.000: 2,5 s. 200.000: 9,5 s und 900 MB, das trägt eine Funktion nicht mehr. Gut also bis etwa 10.000 Karten; darüber braucht der Abgleich eine Vorauswahl in der Datenbank (Land und Ortszelle als Index), das ist noch nicht gebaut. Nach fremden Änderungen lädt eine Instanz nur das Geänderte nach; alles lädt sie nur beim Start (je Kaltstart also Kartenzahl × 640 Byte aus der Datenbank).
- **Kontingente der Gratis-Tarife** (Stand 2026-12-03, vor einem größeren Aufruf nachsehen): Netlify gibt 300 Credits im Monat, ohne Nachkauf; sind sie aufgebraucht, **pausiert die Seite bis zum nächsten Abrechnungsmonat**. Ein Produktions-Deploy kostet 15 Credits, 1 GB Übertragung 20, 10.000 Anfragen 2. Ein Besuch der Startseite überträgt rund 195 KB in 15 Anfragen, mit Formular kommen 426 KB Städteliste dazu: Das sind etwa 70 bis 150 Credits je 10.000 Besuche. Neon gibt je Monat 100 CU-Stunden (bei 0,25 CU rund 400 Stunden wache Datenbank, sie schläft nach 5 Minuten ohne Anfrage) und 5 GB Datenverkehr. Der Zähler der Startseite liegt deshalb 5 Minuten am CDN und weckt die Datenbank nicht bei jedem Besuch. Wer mit mehr als einigen tausend Besuchen rechnet, braucht einen bezahlten Tarif.
- Die Städteliste lädt nach Anfangsbuchstaben: Wer einen Ort tippt, lädt nur `cities/<buchstabe>.txt` (im Schnitt 16 KB komprimiert, höchstens 49 KB bei S) statt der ganzen Liste (426 KB). Die ganze Liste laden nur die Texterkennung und „Standort verwenden“.
- Sparpotenzial, noch nicht gebaut: die sieben Skripte zu einer Datei bündeln (sechs Anfragen weniger je Besuch).
- Sprachen: Englisch, Deutsch, Spanisch, Portugiesisch, Französisch. Die drei neuen Übersetzungen hat kein Muttersprachler gegengelesen. Die Texterkennung liest nur englische und deutsche Karten; wer eine andere Wrapped-Sprache hat, tippt ab.
- Schutz vor Missbrauch ist minimal (8 neue Karten und 5 Bestätigungsmails pro Stunde und Adresse). Für einen öffentlichen Betrieb fehlen Moderation und Meldeweg.
