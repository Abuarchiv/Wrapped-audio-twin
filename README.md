# Unisono

Eine eigenständige Website, auf der zwei Menschen den Audio Twin wiederfinden, den ihnen ihr Jahresrückblick anonym gezeigt hat. Beide tragen sich freiwillig und zu beliebigen Zeiten ein. Unisono meldet nur eindeutige Treffer, nie die ähnlichste Person. Der Kontakt öffnet sich erst, wenn beide bestätigt und beide ihren Kontaktweg freigegeben haben.

Unabhängiges Projekt, nicht mit Spotify verbunden. Keine Spotify-Assets im Projekt. Die Dateien in `research/` sind nur Referenz.

## Starten (lokal)

```sh
npm start        # http://localhost:4173, Node >= 22.5, keine Abhängigkeiten
npm test         # 18 Tests: Abgleich, API, Oberfläche, Belastungsprobe (~20 s)
```

Daten liegen in `data/unisono.db` (SQLite, wird beim ersten Start angelegt).

## Aufbau

| Datei | Aufgabe |
|---|---|
| `server.js` | HTTP-Server (node:http), statische Dateien, API, CSP und Sicherheits-Header, Löschfrist 180 Tage |
| `lib/entry.js` | Validierung aller Eingaben (untrusted), Rundung des eigenen Standorts auf ~10 km |
| `lib/match.js` | Abgleich nach Fellegi-Sunter, Sichtbarkeitsregeln, Freigabe des Kontakts |
| `public/` | Oberfläche ohne Build: `app.js` (Ablauf, Ansichten), `field.js` (WebGL-Interferenzfeld), `tone.js` (optionaler Klang), `i18n.js` (DE/EN), `places.js` (eigene Städteliste) |

API: `POST /api/entries` → Schlüssel; `GET/PUT/DELETE /api/me` und `POST /api/me/verdict` mit `Authorization: Bearer <Schlüssel>`. Kein Konto, keine E-Mail: Der Schlüssel (32 Byte Zufall, nur als SHA-256 gespeichert) steckt im Link `#/ich?k=…`. Das Fragment geht nie an den Server-Log.

## Wie der Abgleich entscheidet

Jede Person trägt zwei Hälften ein: **Karte** (was ihr Rückblick über den Twin zeigte: Ort, Alter, Sternzeichen, Hörzeit, Beitritt, Verbindungskarte, Geschenk-Song) und **Selbst** (dieselben Eckdaten über sich, dazu eigene Top-Artists, Genres, Songs).

1. Für jede Richtung getrennt wird `Karte(C) → Selbst(D)` bewertet. Jedes Feld liefert `log2(m/u)` Bits. `u` wird aus den eingetragenen Daten geschätzt (Häufigkeit des Alters, des Artists, Dichte der Einträge um den Ort), geglättet mit Vorwissen. `m` sind Annahmen (`M` in `lib/match.js`), **nicht an echten Paaren validiert**.
2. Fehlende Felder geben 0 Bits. Ein Verbindungs-Artist, der nicht in den Top 5 steht, ist kein Widerspruch. Tippfehler werden toleriert (ab 7 Zeichen ein Fehler).
3. Ein Kandidat gilt nur, wenn: Evidenz ≥ `max(20, log2(N) + 10)` Bits, mindestens 3 passende Eckdaten, mindestens ein seltenes Detail (Beitrittsmonat oder Musik), höchstens ein abweichendes Feld, und 8 Bits (256:1) Vorsprung vor dem Zweitbesten. Sonst bleibt die Suche offen.
4. **Gespiegelt** (beide Karten passen aufeinander): beide sehen die Verbindung. **Einseitig**: braucht zusätzlich 10 Bits, zuerst sieht nur die beschriebene Person die Anfrage („Das bin ich?“). Die Suchende erfährt erst nach deren Bestätigung davon. So lässt sich die Datenbank nicht durch erfundene Karten abfragen.
5. Kontakt erscheint erst nach zwei Bestätigungen und zwei Freigaben. „Das bin ich nicht“ sperrt das Paar dauerhaft.

Die Bits sind Evidenz, keine Trefferwahrscheinlichkeit. Die Belastungsprobe (`test/stress.test.js`: 1500 Einträge in 6 Städten, Alter 18–40, populäre Artists, 50 echte Paare) ergab 0 falsche Verbindungen und 98–100 % gefundene Paare. Ohne den Zuschlag für einseitige Treffer waren es 2–4 falsche von 1400 Suchen.

## Gestaltung

Zwei Stimmen, ein Ton: Der Hintergrund ist ein WebGL-Interferenzfeld zweier Wellenquellen, als Wärmebild eingefärbt (Gezeitenblau → Eislicht → Pfirsichglut → Glutmagenta auf Nachttinte). Mit jedem Schritt rücken die Quellen zusammen, beim Treffer schwingen sie in Phase. Optionaler Klang: zwei Töne, deren Schwebung langsamer wird und im Einklang verschwindet. Schrift: Buchserif (Iowan/Palatino) für die Stimme, Avenir Next für Bedienung, beide Systemschriften. `prefers-reduced-motion` zeigt ein stehendes Bild, ohne WebGL greift ein CSS-Verlauf.

## Grenzen und offene Punkte

- **Nur lokal.** Kein Deployment, keine Domain, kein Versand von Benachrichtigungen. Wer zurückkommen will, braucht seinen Schlüssel-Link.
- **Visuell nicht im Browser geprüft.** In der Arbeitssitzung waren Server-Start und Browser-Werkzeuge gesperrt. Logik und Rendering sind per `npm test` geprüft (inkl. aller Ansichten in DE/EN, Escaping), der Shader und das Layout nicht.
- Gewichte `m` sind Annahmen. Sobald es bestätigte Paare gibt, sollten sie daraus geschätzt werden (EM wie bei Splink).
- Die Städteliste ist handgepflegt (~470 Städte, ±5 km). Fehlt eine Stadt, zählt nur das Land.
- Welche Werte „Hört meistens“ im Rückblick annimmt, ist nicht belegt; die vier Optionen sind eine Annahme.
- Ein Prozess, alle Einträge im Speicher, O(N) pro Statusabfrage (~7 ms bei 1500). Für sehr viele Einträge: Vorauswahl über Index, ohne echte Treffer auszusortieren.
- Schutz vor Missbrauch ist minimal (8 neue Einträge pro Stunde und Adresse). Für einen öffentlichen Betrieb fehlen u. a. Moderation, Meldeweg und Datenschutzerklärung.
