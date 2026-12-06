# Wettbewerb: Audio-Twin-Finder (Stand 2026-12-05)

Alle Abrufe am **2026-12-05** (Startseiten und öffentliche Zähler per einfachem GET, Presse per Abruf, Suche über die
Websuche des Agenten). Auf keiner Seite wurde etwas eingetippt, abgeschickt oder ein Konto angelegt; niemand wurde
kontaktiert. Zahlen der Seiten sind **ihre eigenen Angaben, ungeprüft**. Beobachtung und Schluss sind getrennt:
„Schluss:“ markiert eigene Folgerungen.

Methodische Grenze: Die Seiten wurden als Text gelesen (WebFetch). Was erst per JavaScript nachgeladen wird
(Formularschritte hinter dem ersten Knopf, Live-Zähler, eingebundene Tracker-Skripte), ist oft nicht sichtbar. Wo
eine Zelle davon abhängt, steht „?“ und der Punkt steht unter „Nicht geprüft“.

Vorarbeit, die hier neu geprüft wurde: `/Users/abu/Spotify/competitor-profiles/_summary.md` (3.12.),
`docs/improvement/seo-competitors.md` (5.12. vormittags), `src/content/guides/finders.ts` (SEEN 2026-12-05).

## 0. Unsere Spalte: woher sie kommt

Aus dem Code auf `origin/main` (`0132d91`) und `docs/architecture.md`, nicht aus Erinnerung:

- **Kürzester Weg zur gespeicherten Karte** (`src/components/Flow.tsx`, Zweig `if (!full)`, Zeilen ~413–460):
  1. „Karte eintragen“ auf der Startseite, 2. Screenshots auswählen (Texterkennung im Browser, `src/client/scan.ts`),
  3. Schnellbildschirm „Your twin card“: eigenes **Land (Auswahl)** und **Alter (getippt)**, beide Pflicht
  (`optional={false}`), 4. Knopf „Find my twin“ (Einwilligung 18+ und Speichern per Hinweistext `qConsent`,
  `src/i18n/en.ts:294`). = **4 Aktionen, 1 getipptes Feld + 1 Auswahl.**
- **Weg ohne Screenshot** („Type it in instead“): 6 Schritte (`STEP_COUNT = 6`, `src/client/draft.ts:149`), Pflicht
  ist nur ein Twin-Hinweis (Ort, Land, Artist-Paar oder Song, `hasTwinClue`, `draft.ts:193`) und das Häkchen
  „I am 18 or older and agree…“ (`stepError` Schritt 5). „Speichern und suchen“ ist ab Schritt 2 möglich
  (`LAST_TWIN_STEP = 2`). E-Mail und Name optional.
- Kein Konto (Schlüssel hinter `#`), Kontakt nur nach zwei Ja, Chat nur Text mit Filter gegen Links/Handles/Nummern,
  Blockieren & Melden, Prüffrage (zweiter Artist) für unsichere Treffer, „People like you“ (Opt-in), „Hi“ mit
  Zwei-Ja-Regel, `#/peek` (Zahl ab 3 Karten), `#/pulse`, Poster + Wiedererkennungs-Link, privater Vergleich
  `#/compare`, E-Mail nur mit Double-Opt-in, 9 Sprachen, PWA, keine Analytics/Fremd-Requests, Löschung nach 180 Tagen
  (`docs/architecture.md`, Tabelle „What the site promises“ und Abschnitt „Matching“).
- **Live-Größe** https://wrappedaudiotwin.com/api/health/ (GET 2026-12-05):
  `{"ok":true,"entries":1535,"rev":2711,"events":{"saved":189,"start":283,"chat":4}}`.

## 1. Funktionsmatrix

✔ = ja, – = nein / nicht gesehen, ◐ = teilweise, ? = nicht lesbar. Quellen [Sx] siehe Abschnitt 5, alle gelesen
2026-12-05. Spalten: **wir**, **FMAT** findmyaudiotwin.com, **ATA** audiotwinapp.com (= audio-twin.vercel.app),
**MMAT** meetmyaudiotwin.com, **ATco** audiotwin.co, **TF.de** wrappedtwinfinder.de, **TF.com** twin-finder.com,
**WTF.com** wrappedtwinfinder.com, **WMAT** whoismyaudiotwin.com, **twinify** twinify.live, **STfly**
spotifytwin.fly.dev, **WAT.app** wrappedaudiotwin.app, **AT.app** audiotwin.app, **FAT.co** findaudiotwin.co.

| Fähigkeit | wir | FMAT | ATA | MMAT | ATco | TF.de | TF.com | WTF.com | WMAT | twinify | STfly | WAT.app | AT.app | FAT.co |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kein Konto / Login nötig | ✔ [S0] | ✔ [S1] | ◐ „No Spotify login“, Rest ? [S3] | ✔ Link [S4] | ✔ „private link is your login“ [S6] | – Login-Link, E-Mail ×2 [S7] | ? Anmelden/Registrieren vorhanden [S8] | ✔ „Free, no sign-up“ [S9] | ✔ [S11] | ✔ [S12] | ✔ [S13] | ✔ [S15] | – Login über die Seite [S16] | ✔ (Google optional) [S17] |
| E-Mail Pflicht | – (optional, DOI) [S0] | – [S1] | ? [S3] | ◐ Feld da, Pflicht ? [S4] | ✔ [S6] | ✔ [S7] | ✔ [S8] | – [S9] | ✔ [S11] | – [S12] | – [S13] | – [S15] | ? [S16] | – „does not ask for… email“ [S17] |
| Screenshot im Browser gelesen | ✔ [S0] | ✔ [S1] | ◐ „never screenshots“ gespeichert [S3] | ✔ [S4] | ◐ „read once… thrown away“, Ort ? [S6] | ✔ [S7] | ? [S8] | ✔ [S9] | ✔ [S11] | – nur Tippen [S12] | ✔ [S13] | ✔ [S15] | ✔ [S16] | – nur Tippen [S17] |
| Nichts über sich selbst nötig | – (Land+Alter) [S0] | ✔ [S1] | – [S3] | – [S4] | ◐ Name+E-Mail [S6] | – [S7] | – [S8] | – [S9] | – [S11] | – eigene Stadt [S12] | – [S13] | ? [S15] | – Ort+Geburtstag [S16] | – [S17] |
| Kandidatenliste statt nur eindeutig | ◐ Prüffrage-Kandidaten [S0] | ✔ „possible sightings“ [S1][P1] | ◐ Score x/9 [S3] | ? [S4] | – [S6] | ✔ [S7] | ✔ mehrere mit Score [S8] | ✔ Rangliste [S9] | ? [S11] | – [S12] | ? [S13] | ✔ Geschmack [S15] | ◐ „likely twin“ [S16] | ◐ ✓/≈/✗ [S17] |
| Prüfgeheimnis gegen Fälscher | ✔ 2. Artist [S0] | ✔ Poster ohne 2. Artist [P1] | ? | – | – | – | – | ◐ Stadt+Alter tippen [S9] | – | ✔ 2. Artist [S12] | – | – | ✔ Frage „only the real twin“ [S16] | ✔ „Private verification question“ [S17] |
| „Sucht mich schon jemand?“ ohne Eintrag | ✔ `#/peek` (nur Zahl) [S0] | ✔ Wand + „That's me“ [S2] | – | ◐ „Who's here“ [S4] | – | – | ◐ „Die Wand“ [S8] | ✔ Wand nach Land [S10] | ✔ Check-Tool [S11] | – | – | – | – | ✔ „Am I someone's Audio Twin?“ [S17] |
| Etwas zu tun ohne Twin (Gleichgesinnte) | ✔ People like you + Hi [S0] | ◐ nur Wand [S2] | ✔ „audio cousins“ [S3] | ✔ Wave [S4] | – nur warten/teilen [S6] | ✔ ≥5 Favoriten, Discover, Friends [S7] | ? | ◐ Rangliste, Wand [S9] | ◐ Alert, Wand [S11] | – Poster teilen [S12] | ✔ Music friends [S14] | ✔ Taste-Matches, Lounge, „Games“ [S15] | – | ◐ Wand [S17] |
| Kontakt erst nach zwei Ja | ✔ [S0] | ◐ sofort bei exakt gleicher Verbindungskarte [S1] | ✔ [S3] | ◐ „Only your matches“ [S4] | ◐ Karten müssen sich beschreiben [S6] | ✔ [S7] | ◐ „freischalten“ [S8] | – Stadt+Alter tippen genügt [S9] | ✔ [S11] | ✔ [S12] | ✔ [S13] | ◐ Wave zurück [S15] | ✔ [S16] | ✔ [S17] |
| Chat auf der Seite | ✔ Text, Filter [S0] | – Handle [S1] | – Kontakttausch [S3] | – Socials [S4] | ✔ [S6] | – nur Instagram [S7] | ✔ In-App-Chat [S8] | – Handle [S9] | – [S11] | – Kanal wählbar [S12] | – [S13] | – Handles [S15] | ✔ max. 3 Anfragen [S16] | – Bestätigungscode [S17] |
| Melden/Blockieren | ✔ [S0] | – [S1] | ◐ /report [S3] | – [S4] | – [S6] | ◐ in Discover [S7] | ? | ✔ Karte melden [S10] | – [S11] | – [S12] | – [S13] | – [S15] | ◐ Safety-Seite [S16] | ◐ „Report“ [S17] |
| Mail-Bescheid | ✔ DOI [S0] | – [S1] | ? | ✔ [S4] | ✔ [S6] | ✔ [S7] | ✔ [S8] | – | ✔ [S11] | ✔ optional [S12] | – | ✔ optional [S15] | ✔ Mail/Push [S16] | ◐ Erinnerungen [S17] |
| Story-Poster | ✔ [S0] | ✔ [S1] | – [S3] | ◐ Bild teilen [S4] | – [S6] | ◐ Story-Bild Vergleich [S7] | ? | ✔ 9:16 [S9] | ✔ [S11] | ✔ [S12] | – [S13] | ◐ Karte [S15] | – | – |
| Sprachen | 9 [S0] | 1 [S1] | 1 [S3] | 1 [S4] | 1 sichtbar (12 laut SEO-Doku) [S6] | 12 [S7] | 9 [S8] | 1 [S9] | 1 [S11] | 1 [S12] | 1 [S13] | ? [S15] | ? [S16] | 1 [S17] |
| Werbung / Bezahl-Extras | – [S0] | – Trinkgeld [S1] | – Spenden [S3] | ◐ Sponsorzeile item/worthy, Ko-fi, Analytics-Cookie [S4] | – [S6] | – Spende [S7] | – „0 €“ Freischaltung [S8] | ✔ bezahlte Boosts/VIP [S10] | – [S11] | – [S12] | – Spende [S13] | – [S15] | – [S16] | – [S17] |
| Datenschutzerklärung erreichbar | ✔ [S0] | – `/privacy` 404 [S2b] | ✔ verlinkt [S3] | ✔ [S4] | ✔ [S6] | ✔ [S7] | ✔ [S8] | ✔ [S9] | ✔ [S11] | ◐ [S12] | ✔ Terms [S13] | ✔ [S15] | ✔ [S16] | ✔ [S17] |
| Öffentlicher Zähler | ✔ `/api/pulse`, `/api/health` | ✔ `/api/stats` [S1b] | ✔ Startseite [S3] | ✔ `/api/home` [S5] | – [S6] | ? (zeigt „0“) [S7] | ? „nicht erreichbar“ [S8] | – | ✔ `/api/stats` [S11b] | ? | ✔ `/api/stats` [S14] | – [S15] | – | – |

Weitere Seiten (nicht in der Matrix, Kurzprofil in Abschnitt 2): audiotwins.com, audio-twins.app, audio-twin.app,
audiotwinned.com, youraudiotwin.com, spotifytwinfinder.app, wheresmytwin.com, lost-twins.vercel.app.

## 2. Je Wettbewerber: Weg zur Karte, Warten, Kontakt, Stärken, Kritik

Schritte = Aktionen von der Startseite bis „Karte gespeichert“, so weit der Text der Seite sie zeigt.

### findmyaudiotwin.com (FMAT) — größter Zähler
- **Weg:** 1. „Upload your two twin screenshots or type the details in“, 2. Prüfen „Is this your twin?“ (Verbindung:
  From, To, Genre, gemeinsame Artists, Song, By, Played more than; Twin: Close to, Age, Star sign, Usually listens,
  Joined; „Leave blank whatever yours does not mention“), 3. optional Kontakt + Notiz, Häkchen „I am 16 or older“,
  optional „Pin my poster on the public wall“, 4. „Make my poster“. **4 Aktionen, 0 Pflichtfelder über sich selbst,
  keine E-Mail, kein Konto.** [S1]
- **Ohne Twin:** Poster liegt auf der Wand `/gallery` („The wall of missing twins“), Besucher tippen „That's me“ [S2].
- **Kontakt:** Handle „only to a twin: after you have both said 'that's me'“ — **oder** „straight away to a poster
  whose connection screen matches yours exactly“ [S1]. Kein Chat, kein Mail-Bescheid.
- **Geld:** „No ads, no investors. Tips keep this running.“ [S1]; `/api/stats`: 43 Trinkgelder [S1b]. Die Krypto-Münze
  vom 3.12. (`_summary.md`) wurde heute auf `/about` und `/gallery` **nicht** gesehen [S2][S2c].
- **Schwächen (beobachtet):** `/privacy` antwortet 404 [S2b]; Altersgrenze 16 statt 18 [S1]; „The database nearly
  melted“ [S1]. Presse: Laut Suchergebnis zu einer Sicherheitsanalyse listet ein Datenschutzhinweis der Seite
  E-Mail, Passwort-Hash, Geburtsdatum, Koordinaten, Nachrichten [P8] — Originalseite nicht lesbar (403), siehe
  „Nicht geprüft“.
- **Wachstum:** 981.745 Poster heute gegen 543.341 am 3.12. (`_summary.md`) [S1b].

### audiotwinapp.com / audio-twin.vercel.app (ATA) — der TechCrunch-Liebling
- **Weg:** „Find my twin“ → `/find`; Schritt 1 Karte abschreiben (Stadt, Alter, Sternzeichen, Verbindung), Schritt 2
  „Tell us about you“, Schritt 3 beide bestätigen. Einzelne Felder hinter `/find` nicht lesbar (JS). [S3]
- **Abgleich:** beide Richtungen, „nine things“, Verbindungskarte am stärksten, Score x/9 [S3].
- **Ohne Twin:** „audio cousins“ (gemeinsame Artists/Genre/Song), beidseitige Zustimmung dann Kontakttausch [S3].
- **Zahlen:** 458.525 Suchende, 6.155 Paare, 6.136 warten auf Bestätigung, 215 Cousin-Paare, 1.119 neue Karten in der
  letzten Stunde [S3].
- **Geld:** „No ads, no trackers“; Ko-fi, PayPal, GitHub Sponsors [S3]. Kontakttausch „18+ only“ [S3].
- **Betreiber:** Saba Momtselidze (Spanien), Code auf GitHub [P5][P6].

### meetmyaudiotwin.com (MMAT)
- **Weg:** 4 Schritte: Twin-Karte bestätigen (Close to, Alter, Sternzeichen, Hörzeit, Beitritt, 2 Artists) → „You“
  (Wohnort, Alter, Sternzeichen, Beitritt, bis 5 Top-Artists) → Kontakt (mind. ein Social: X, Instagram, TikTok) →
  Name + E-Mail, „By continuing you confirm you're 18+“. **Mind. 8 getippte Angaben.** [S4]
- **Ohne Twin:** „Who's here“, „wave at people who share your artists“, Artist antippen [S4].
- **Geld/Tracking:** „supported by item & worthy“ (Links mit Referral-Parametern), Ko-fi, Cookie-Frage „Analytics
  cookies ok?“ [S4].
- **Zahlen:** 357.020 gesamt, 8.512 Twins [S5]; Startseite „seen by 850,000+ people“ [S4].

### audiotwin.co (ATco)
- **Weg:** 2 Screenshots → Seite liest aus → prüfen, **Name + E-Mail**, 18+ bestätigen → privater Link. [S6]
- **Ohne Twin:** nur „Wait in the queue“ und „Share audiotwin.co next to your Wrapped card“ [S6].
- **Kontakt:** Mail bei Treffer, dann **Chat auf der Seite**; Twin sieht Name, Formulardaten, Handle nur wenn
  angegeben [S6].
- **Zahlen:** kein Zähler auf der Seite, `/api/stats` 404 [S6b]. finders.ts nennt 521.306 (Stand dort).

### wrappedtwinfinder.de („twinfinder“, TF.de)
- **Weg:** Twin (Screenshots bis 3; Alter, Sternzeichen, Land, Stadt; optional Beitritt, Hörzeit, Song, Verbindung) →
  Du (Wrapped-Zusammenfassung; Alter, Sternzeichen, Land, Stadt, bis 5 Artists, bis 5 Songs; optional Beitritt,
  Hörzeit, Listening Age, Name; Instagram) → **E-Mail zweimal**, 18+, „Keep my profile“. **Mind. ~10 getippte
  Angaben.** „starts right away, no confirmation email needed“. [S7]
- **Ohne Twin:** „Match because of shared taste“ ab 5 gemeinsamen Favoriten, Discover-Tab, Friends-Link mit Vergleich
  und Story-Bild, Bewertung der Seite [S7].
- **Kontakt:** nur Instagram, nach zwei Ja [S7]. Unbestätigte Einträge nach 24 h gelöscht [S7].
- **Betreiber:** Maximilian Strauch (LinkedIn verlinkt), Spende über deguchi.shop [S7]. Laut Bericht (headtopics,
  über Suche) „rund 106’000 User in 14 Stunden“ [P9].
- **Kritik:** „What listeners say“ hat heute keinen Inhalt [S7]. Laut [P9] warnen Experten bei E-Mail + Instagram
  vor Risiken, weil Betreiberversprechen nicht prüfbar sind.

### twin-finder.com (DEELR, TF.com) — deutscher Markt
- Deutsche Startseite, 9 Sprachen (dieselben wie unsere) [S8]. Abgleich: „Beide Länder müssen passen“, mehrere
  Treffer mit Score, beide Richtungen gemittelt [S8]. **In-App-Chat** nach kostenloser Freischaltung („0 €“,
  „aktuell kostenlos“, „Kein Abo, keine Zahlungsdaten“) — Schluss: Bezahl-Freischaltung ist vorbereitet [S8].
  Live-Zahlen „gerade nicht erreichbar“ [S8]. Felder und Pflicht nicht lesbar.

### wrappedtwinfinder.com (WTF.com)
- **Weg:** 2 Schritte mit **10 Pflichtfeldern** (Twin: Stadt, Land, Alter, Sternzeichen; Du: Stadt, Land, Alter,
  Sternzeichen, „Where to message you?“, Handle), Seite zeigt „0 / 9 required fields ready“, dann 18+ [S9].
- **Ohne Twin:** Kandidaten aus dem Land des Twins „ranked by how many clues line up“, Wand, „Come back in a few days“
  [S9]. Wand mit „Most Wanted Cities“, „Top Boosted Spotlight“, „VIP Neon look“, „Claim #1 spot“ [S10].
- **Kontakt:** Handle öffnet sich für jeden, der Stadt + Alter der Karte eintippt („limited per card each day“) —
  keine zweiseitige Zustimmung [S9][S10]. Karten 120 Tage [S9].

### whoismyaudiotwin.com (WMAT)
- **Weg:** 3 Schritte: Twin (Screenshot; Alter, Sternzeichen, Stadt, Land, Hörzeit, Beitritt Monat+Jahr) → Du (Alter,
  Sternzeichen, Stadt + eins aus Land/Hörzeit/Beitritt) → **E-Mail, Spitzname, Kontaktweg**, 18+ [S11].
- **Ohne Twin:** Check „someone already looking for you“ (Alter, Sternzeichen, Stadt, „Nothing saved“), Mail-Alarm,
  Wand, Karte „Twin wanted here / Posted from here“ [S11].
- **Zahlen:** `/api/stats`: 170 Poster, 0 neu, 0 Twins gefunden [S11b].

### twinify.live
- **Weg:** 4 Pflichtantworten (Twin-Stadt+Land, eigene Stadt+Land mit Land aus Zeitzone, 2 Artists mit Vorschlägen),
  optionale Feinheiten, optional E-Mail, „Find my twin“ → Poster [S12]. **Leichtester Tipp-Weg im Feld.**
- **Kontakt:** Twin tippt den verborgenen zweiten Artist, dann beide Ja, dann ein Kanal (Instagram, WhatsApp,
  Telefon, E-Mail) [S12].

### spotifytwin.fly.dev (STfly)
- **Weg:** 3 Screenshots → prüfen (Ort, Alter, Sternzeichen, Hörzeit, Beitritt, Verbindung, Song) → Du (Stadt, Alter,
  Sternzeichen) → „Find my twin“ [S13]. Open Source, „Buy me a coffee“ [S13].
- **Zahlen:** 17.425 Profile (12.726 USA), **3** Twins, Music friends 4.117 offen / 109 verbunden [S14].

### wrappedaudiotwin.app (Namensvetter, WAT.app)
- Zwei Wege: „Find my exact Audio Twin“ (~1 Min.) oder „Find people with my taste“ (Top 5, ~30 Sek.) [S15]. Kein Login,
  E-Mail optional; Wave, Handles nach Gegenseitigkeit (18+), „Artist & Song Lounge“, Menüpunkt „Games“ [S15].
  Betreiber nicht genannt [S15]. Schluss: Der Name verwechselt sich mit uns (siehe `seo-competitors.md`, Nachtrag).

### audiotwin.app (AT.app, Macher von „Etch“)
- 3 Schritte: eigene Stadt + **Geburtstag**, Twin-Karte hochladen, beide bestätigen; Login über die Seite.
  **Chat auf der Seite**, „at most three requests at a time“, Prüffrage, toleriert Tippfehler, Mail- oder
  Browser-Benachrichtigung [S16].

### findaudiotwin.co (FAT.co, neu gefunden)
- 3 Schritte; Pflicht: Twin-Stadt+Land; Du: Stadt, Land, Alter, Sternzeichen; 18+. **Keine E-Mail**, Google-Login
  optional zum Synchronisieren. Regeln offen gelegt: Städte ≤ 100 km, Alter/Beitritt ±1 Jahr, Anzeige ✓/≈/✗.
  „Am I someone's Audio Twin?“, „Lost & Found Wall“, „Private verification question“, „Report“, Löschung nach 90 Tagen
  [S17].

### Neu gefundene, kleinere oder unfertige Seiten
- **audiotwins.com:** 4 Schritte, „Socials stay locked“; `/api/stats` 2.609 Profile, 104 Länder, 86 „spotted“,
  **1** gefunden [S18][S18b].
- **audio-twins.app:** Screenshots, dann Geburtstag, Stadt, Beitritt; „Every TwinFinder feature is free“ [S19].
- **audio-twin.app:** „Find my twin“ führt zu Login, privater Chat, „NewTaste“-Gruppenchats, „made by one person“
  [S20]. t3n warnt, die Seite nenne keine Betreiber und frage E-Mail, Passwort, Geburtsdatum und Koordinaten ab [P6].
- **audiotwinned.com:** Geschmacks-Matching aus der Zusammenfassung; „Free accounts see the top 3 matches. Twin+
  unlocks everyone“ (Preis nicht genannt) [S21].
- **youraudiotwin.com:** 2 Schritte + E-Mail, Englisch + Französisch [S22].
- **spotifytwinfinder.app:** „No login, email, or in-app DMs“, Kontakt nur über einen öffentlichen Link [S23].
- **wheresmytwin.com:** kein Konto, 8 Verbindungsfelder + ~7 Profilfelder, Instagram nach zwei Ja [S24]; von AP verlinkt
  [P1].
- **lost-twins.vercel.app:** „Demo mode: the database is not connected yet. Nothing you enter is saved.“ Zähler alle 0,
  Google-Ads-Tag erwähnt, Option „Any match, even one-way“ zeigt Kontakt einseitig [S25]. Trotzdem von TechCrunch
  genannt [P2].

## 3. Was Nutzer sagen (Zitate)

Ergebnis vorweg: **Konkrete Beschwerden über einzelne Finder sind kaum auffindbar.** Reddit ist für den Agenten
gesperrt (Suche: „domains are not accessible“; Abruf: 403), X antwortet 402. Was lesbar war:

- AP über ADN, Lucian Lekaj (Kroatien): „There are already like seven or eight websites dedicated to trying to find
  the twin“ und „to be honest, I haven't seen anyone find theirs yet.“ [P1]
- TechCrunch 3.12. zu allen genannten Findern (darunter WrappedAudioTwin.com): sie „may not be able to deliver a
  match, unfortunately“, weil Spotify-Zuordnungen „aren't necessarily mutual“ [P2].
- Spotify Community, Nutzer F2711: „people av tried to find them on TikTok but are unsuccessful.“ [P3]
- Tech Times: Fähigkeit der Finder „to accurately identify matching users has not been independently established.“ [P4]
- t3n: ohne Login kein Echtheitsbeweis, Kombination aus kleiner Stadt, Alter, Sternzeichen, Beitrittsjahr könne Personen
  eingrenzen; audio-twin.app frage E-Mail, Passwort, Geburtsdatum, Koordinaten ab [P6].
- Über die Websuche (nicht selbst gelesen): eine X-Antwort „It's a scam“ zu einem Audio-Twin-Konto, ein Threads-Post
  „is this legit Spotify twin-finding website?“ [P7] — siehe „Nicht geprüft“.
- Für findmyaudiotwin.com, audiotwinapp.com, wrappedtwinfinder.de, meetmyaudiotwin.com: **keine Nutzerbewertungen
  gefunden** (keine App-Store-, Product-Hunt- oder Trustpilot-Einträge in der Suche [P7b]).

Schluss: Die Kritik richtet sich an **Vertrauen** (wer betreibt das, was wird gespeichert, ist der Treffer echt) und an
**Erfolglosigkeit** (niemand findet seinen Twin), nicht an Bedienung.

## 4. Zahlen

Eigene Angaben der Seiten, ungeprüft, abgerufen 2026-12-05.

| Seite | Karten/Personen | Paare/Twins | Quote | Quelle | Vergleich 3.12. (`_summary.md`) |
|---|---|---|---|---|---|
| findmyaudiotwin.com | 981.745 Poster (458 „recent“) | nicht veröffentlicht | – | [S1b] | 543.341 |
| audiotwinapp.com | 458.525 Suchende | 6.155 Paare (+6.136 wartend), 215 Cousins | 2,7 % der Karten in Paaren | [S3] | – (TechCrunch: „over 350,000“ [P2]) |
| meetmyaudiotwin.com | 357.020 | 8.512 Twins | ≈ 4,8 % in Paaren* | [S5] | 158.627 / 2.324 |
| spotifytwin.fly.dev | 17.425 | 3 | 0,03 % | [S14] | 14.302 / 2 |
| audiotwins.com | 2.609 (104 Länder) | 1 | – | [S18b] | 2.065 / 1 |
| whoismyaudiotwin.com | 170 Poster | 0 | 0 | [S11b] | nicht öffentlich |
| wrappedtwinfinder.de, twin-finder.com, audiotwin.co, wrappedtwinfinder.com | nicht abrufbar | – | – | [S6b][S7][S8] | 135.976 / 5.511 (TF.de) |
| **wrappedaudiotwin.com (wir)** | **1.535** | **4 Chats**; 283 Formular begonnen, 189 gespeichert | – | `/api/health/` | 31 |

\* Annahme: „twins“ zählt Paare; dann 2 × 8.512 / 357.020. Zählt es Personen, halbiert sich die Quote.

Schluss: Paarquote wächst mit der Größe (beide Twins müssen auf derselben Seite sein): bei 2–17 Tsd. Karten fast null,
bei 350–460 Tsd. 3–5 %. Wir liegen mit 1.535 Karten im Bereich, in dem fast niemand gefunden wird.

## 5. Quellen (alle gelesen 2026-12-05)

- [S0] Eigener Code: `src/components/Flow.tsx`, `src/client/draft.ts`, `src/i18n/en.ts`, `docs/architecture.md`; https://wrappedaudiotwin.com/api/health/
- [S1] https://findmyaudiotwin.com/ · [S1b] https://findmyaudiotwin.com/api/stats · [S2] https://findmyaudiotwin.com/gallery · [S2b] https://findmyaudiotwin.com/privacy (404) · [S2c] https://findmyaudiotwin.com/about
- [S3] https://www.audiotwinapp.com/
- [S4] https://meetmyaudiotwin.com/ · [S5] https://meetmyaudiotwin.com/api/home
- [S6] https://audiotwin.co/ · [S6b] https://audiotwin.co/api/stats (404)
- [S7] https://wrappedtwinfinder.de/
- [S8] https://twin-finder.com/
- [S9] https://wrappedtwinfinder.com/ · [S10] https://wrappedtwinfinder.com/browse
- [S11] https://whoismyaudiotwin.com/ · [S11b] https://whoismyaudiotwin.com/api/stats
- [S12] https://twinify.live/
- [S13] https://spotifytwin.fly.dev/ · [S14] https://spotifytwin.fly.dev/api/stats
- [S15] https://wrappedaudiotwin.app/
- [S16] https://audiotwin.app/
- [S17] https://findaudiotwin.co/
- [S18] https://audiotwins.com/ · [S18b] https://audiotwins.com/api/stats
- [S19] https://audio-twins.app/ · [S20] https://audio-twin.app/ · [S21] https://audiotwinned.com/ · [S22] https://youraudiotwin.com/en/ · [S23] https://spotifytwinfinder.app/ · [S24] https://wheresmytwin.com/ · [S25] https://lost-twins.vercel.app/
- [P1] https://www.adn.com/arts/music/2026/12/04/spotify-found-your-faraway-musical-twin-users-want-to-find-them-in-real-life/ (AP, 4.12.)
- [P2] https://techcrunch.com/2026/12/03/sorry-folks-you-might-not-be-your-spotify-wrapped-audio-twins-twin/
- [P3] https://community.spotify.com/forum/en/discussion/7564565/let-users-connect-with-their-wrapped-spotify-audio-twins
- [P4] https://www.techtimes.com/articles/332123/20261203/spotifys-audio-twin-generates-mixed-reactions-users-can-you-really-find-your-twin.htm
- [P5] https://www.ladbible.com/entertainment/music/woman-spotify-website-track-audio-twin-202-wrapped-162600-20261203
- [P6] https://t3n.de/news/spotify-wrapped-audio-twin-app-1776713/
- [P7] Websuche (Treffer: https://x.com/AudioTwinApp, https://www.threads.com/@waiterlonger/post/Dgc7zBxDExJ) · [P7b] Websuche „audio twin finder app store OR google play OR product hunt“: keine Store-Einträge
- [P8] Websuche-Zusammenfassung zu https://www.nacionale.com/en/articles/is-audio-twin-finder-website-safe-spotify-wrapped-2026-unofficial-site (Seite selbst 403)
- [P9] Websuche-Zusammenfassung zu https://ch.headtopics.com/news/spotify-wrapped-musikalische-zwillinge-und-90427793 (nicht selbst gelesen)

## 6. Nicht geprüft

- **Reddit** (r/spotify, r/spotifywrapped, Megathread 1ybkloe): Websuche verweigert die Domain, Abruf 403. Keine
  Reddit-Zitate in diesem Dokument.
- **X/Twitter** (402) und Threads-Antworten (nicht im Abruf enthalten): die Zitate „It's a scam“ und „is this legit…“
  stammen nur aus der Suchzusammenfassung.
- **nacionale.com** (beide Artikel) und **cybernews.com**: 403. Die Angabe, findmyaudiotwin.com liste in einem
  Datenschutzhinweis Passwort-Hash, Geburtsdatum, Koordinaten, ist unbestätigt — `/privacy` der Seite ist 404.
- **Tracker-Hosts im Seitenquelltext:** Der Textabruf zeigt keine `<script>`-Tags. AdSense/pvuv.ai bei
  wrappedtwinfinder.com (laut 3.12.) heute weder bestätigt noch widerlegt; Boost-Preise: `/boost` 404, Preisseite
  nicht gefunden.
- **Formulare hinter dem ersten Knopf** (audiotwinapp.com `/find`, twin-finder.com, audiotwins.com, audio-twin.app,
  audiotwin.app): Felder und Pflicht nicht lesbar, Schrittzahl nur nach Beschreibung der Startseite.
- **Live-Zähler per JavaScript:** wrappedtwinfinder.de (zeigt „0“), twin-finder.com („Live-Zahlen gerade nicht
  erreichbar“), twinify.live, whoismyaudiotwin.com-Startseite, wrappedtwinfinder.com. audiotwin.co `/api/stats` 404.
- **audiotwins.app** (403), **trackify.am** (Cloudflare, laut `seo-competitors.md`).
- **Was ein Treffer wirklich bringt:** Keine Seite zeigt, wie viele Paare danach Kontakt hatten; nur Selbstauskünfte.
- **App-Stores, Product Hunt:** in der Suche keine Einträge gefunden; einzeln nicht aufgerufen.
- **TechRadar** („lonely hearts sites … getting weird“): Artikeltext nicht im Abruf enthalten.

## 7. Was das für uns heißt (Schluss)

1. **Reichweite bleibt der Abstand, und er wächst:** findmyaudiotwin.com hat sich seit dem 3.12. fast verdoppelt
   (981.745), wir haben 1.535. Bei unter 20.000 Karten findet praktisch niemand seinen Twin (spotifytwin: 3 von
   17.425). Der Rat „trag dich überall ein“ in `finders.ts` ist ehrlich und richtig.
2. **Unser Einstieg ist schon leicht** (Screenshot + Land + Alter, 4 Aktionen). Nur findmyaudiotwin.com (nichts über
   sich selbst) und twinify.live (4 Antworten) sind ähnlich knapp; meetmyaudiotwin, wrappedtwinfinder.de/.com und
   whoismyaudiotwin verlangen 8–10+ Angaben und oft E-Mail. Hier ist nichts Großes zu holen.
3. **Chat auf der Seite ist kein Alleinstellungsmerkmal mehr** (audiotwin.co, twin-finder.com, audiotwin.app,
   audio-twin.app). Was nur wir zusammen haben: Chat **ohne** Handle-Austausch, Filter, Blockieren & Melden, kein Konto,
   keine E-Mail-Pflicht.
4. **„Sucht mich schon jemand?“** bieten fünf Seiten als durchsuchbare Wand oder Check mit sichtbarem Ergebnis; unser
   `#/peek` gibt bewusst nur eine Zahl ab 3. Das ist datenschutzfreundlicher, aber es gibt dem Besucher keinen Weg zu
   *seinem* Sucher.
5. **Vertrauen ist das Thema der Kritik** (t3n, Tech Times, AP, TechCrunch); findmyaudiotwin.com hat weiterhin keine
   Datenschutzerklärung, mehrere Seiten nennen keinen Betreiber, lost-twins ist eine Attrappe. Unsere prüfbaren
   Versprechen (Open Source, keine Fremd-Requests, kein Konto) sind die Geschichte für Presse und Vergleichsseiten.
