# SEO: Was nur du machen kannst

Stand 2026-12-07. Der Code ist technisch in Ordnung (siehe `scorecard.md`). Ab jetzt entscheidet vor allem, **wie viele andere Seiten auf uns verlinken und über uns reden**. Das geht nur außerhalb des Codes.

## Schon erledigt (nichts zu tun)

- [x] Google Search Console für `wrappedaudiotwin.com` verifiziert (Domain-Property).
- [x] Sitemap `https://wrappedaudiotwin.com/sitemap.xml` eingereicht, am 04.12.2026 gelesen, Status „Erfolgreich“, 90 Seiten erkannt.
- [x] Stichprobe URL-Prüfung am 05.12.2026: `/audio-twin/`, `/de/audio-twin/`, `/what-is-audio-twin/` sind „auf Google“ und indexiert.
- [x] Alle 9 Startseiten sind seit 07.12.2026 im Index (auch `/es/`, `/pt/`, `/fr/`, die bis 06.12. als Duplikat galten).
- [x] Bing Webmaster Tools eingerichtet: Sitemap gelesen, 117 Adressen, 0 Fehler (geprüft 07.12.2026).
- [x] Mails der Seite (Resend): alle zugestellt, Bounce 0 %, Beschwerden 0 % (geprüft 07.12.2026).

## Stand 11.12.2026 (Search Console, letzte 7 Tage)

- 303 Klicks, 3.850 Impressionen, 449 Suchbegriffe. Index: 89 Seiten indexiert, 4 nicht (3 Weiterleitungen, gewollt; `/it/audio-twin/` „Gecrawlt – zurzeit nicht indexiert“).
- **Eigener Name:** Bei der Google-Suche nach `wrappedaudiotwin` schreibt Google „Meintest du: wrapped audio twin“ und zeigt audiotwinapp.com, findmyaudiotwin.com und Spotify; wir standen nicht unter den ersten 26 Treffern (Chrome, hl=en). Mit `wrappedaudiotwin.com` stehen wir auf Platz 1. Ursache im Code: Kein Seitentitel enthielt den Namen als ein Wort. Seit 11.12. beginnt jeder Startseiten-Titel mit „WrappedAudioTwin“ (in allen 9 Sprachen), ein Test hält das fest.
- Je Suchbegriff (Ø Position): wrappedaudiotwin 6,1 · wrapped twin 8,4 · find my audio twin 8,2 · wrapped twin finder 11,5 · find my wrapped twin 12,5 · audio twin finder 15,9 · spotify twin finder 18,6 · spotify wrapped 2026 17,3 (214 Impressionen) · spotify audio twin 19,5.

## Zuerst (höchste Wirkung, laut `seo-competitors.md`)

1. [x] **nacionale.com um einen Link bitten** (gesendet am 05.12. an info@nacionale.com, Stand 07.12. keine Antwort): Ihr Vergleich der Finder (https://www.nacionale.com/en/articles/which-audio-twin-finder-site-real-one-spotify-wrapped-2026-fan-sites-compared) nennt WrappedAudioTwin.com schon, aber ohne Link, mit dem Satz, dass sie es nicht angeschaut haben. Kurz schreiben, was die Seite tut und speichert (Screenshots bleiben auf dem Gerät, kein Tracker, Open Source). Die Nennung ist schon da, deshalb hat diese Anfrage die beste Chance.
2. [x] **Presse-Hinweis an die, die schon Listen mehrerer Finder führen** (erledigt am 03. und 04.12.: rund 30 Mails, u. a. TechCrunch, Forbes, Mashable, Newsweek, TechRadar, MakeUseOf, Metro, BR, Musikexpress, GIGA, watson, FAZ, BuzzFeed DE; Stand 05.12. keine Antwort. Nicht noch einmal anschreiben, frühestens nach 7 Tagen einmal nachfassen): cybernews.com (Artikel „be careful what you share“ passt genau zu „Screenshots bleiben auf dem Gerät“), Android Authority, MakeUseOf, CBC. Deutsch: br.de, musikexpress.de, techbook.de, netzwelt.de, giga.de stehen bei „audio twin finden“ oben. Die beiden Seiten ganz oben haben fast keinen Inhalt, aber 6 bis 10 solche Artikel.
3. [ ] **TechCrunch-Nennung zeigen**: TechCrunch verlinkt uns schon zweimal (02.12. und 03.12.). In eigenen Posts und im GitHub-README erwähnen; das bringt Suchen nach dem Namen („wrappedaudiotwin“ hat schon die beste Klickrate, 38,9 %).

## Diese Woche (je 5 bis 15 Minuten)

1. [x] **Bing Webmaster Tools**: eingerichtet, Sitemap erfolgreich gelesen (117 Adressen). Bing liefert auch die Treffer für Yahoo und einen Teil von DuckDuckGo und Ecosia.
2. [ ] **Search Console in 7 Tagen öffnen** (am 12.12.): Seiten → „Warum Seiten nicht indexiert werden“. Bis jetzt steht dort „Daten werden verarbeitet“. Steht dort bei Ratgeberseiten „Gecrawlt – zurzeit nicht indexiert“, liegt es an fehlenden Links von außen (siehe „Zuerst“), nicht am Code.
3. [ ] **Reddit**: In r/spotify und r/truespotify laufen Wrapped-Threads, in denen Leute nach „websites to find my audio twin“ fragen (Vermutung: Die Suchanfragen „give me websites“ und „gimme the links“ in der Search Console sehen aus wie solche Kommentare, die Google mit Treffern beantwortet). Antworte dort ehrlich als Entwickler, mit Link und Hinweis „Open Source, keine Werbung, kein Spotify-Login“. Pro Thread höchstens ein Kommentar, kein Copy-Paste über viele Threads, sonst wird der Account gesperrt.
4. [ ] **Product Hunt**: Produkt anlegen (https://www.producthunt.com/posts/new). In einer Websuche (Bing-basiert, nicht Google) am 05.12. standen für „find my spotify audio twin“ fünf Product-Hunt-Seiten des Konkurrenten MusicTwin Finder ganz oben.
5. [x] **Vergleichsseiten anderer Finder**: audiotwin.co hat eine Liste aller Finder (`/audio-twin-sites`), wir fehlen dort. Die Anfrage an hello@audiotwin.co (05.12.) kommt nie an: Die Domain hat keinen Mailserver, und die Kontaktseite nennt keinen anderen Weg. Erledigt, ohne Ergebnis.
6. [ ] **GitHub-Listen**: Website und Topics im Repo sind schon gesetzt. In „awesome“-Listen zu Spotify-Tools einen Pull Request stellen, wenn die Liste Fan-Tools aufnimmt.

## In den nächsten 2 Wochen

7. [ ] **Presse**: Tech- und Musikseiten, die über Audio Twin berichtet haben (z. B. Forbes über findmyaudiotwin, deutsche Seiten wie t3n, Chip, GIGA, Netzwelt), mit einem kurzen Hinweis anschreiben: Was ist anders (keine Werbung, kein Tracker, Screenshots bleiben auf dem Gerät, beide müssen Ja sagen). Ein einziger Artikel mit Link wirkt mehr als alle Code-Änderungen.
8. [ ] **Verzeichnisse** (kostenlos, nur passende): AlternativeTo (als Alternative zu findmyaudiotwin.com), Product Hunt (Punkt 4), There's An AI For That nur wenn KI-Funktion (nein, also weglassen), Indie Hackers „Products“.
9. [ ] **Social**: Ein TikTok/Instagram-Reel, das zeigt, wie man die Audio-Twin-Karte findet und einträgt. Wrapped-Inhalte gehen in diesen Tagen viral; das bringt Besucher und Erwähnungen.

## Namensvetter

- [ ] Wenn du die Seite irgendwo nennst (Posts, Profile, Antworten), immer die volle Adresse **wrappedaudiotwin.com** schreiben, nie nur „Wrapped Audio Twin“: Die fremde Seite **wrappedaudiotwin.app** hat fast denselben Namen und stand am 03.12. bei der Suche nach unserem Namen vor uns (Details: `seo-competitors.md`, Nachtrag 05.12.).

## Nicht machen

- Keine Links kaufen, keine Linktausch-Netzwerke, keine Massen-Kommentare. Google wertet das als Spam und kann die ganze Domain abwerten.
- Kein Google-Unternehmensprofil: Es ist nur für Firmen mit Adresse oder Kundenkontakt vor Ort gedacht. Ein Fan-Projekt ohne Standort wird dort abgelehnt und gewinnt damit nichts.

## Was realistisch passiert

- Indexiert sind wir schon. Die Startseite steht im Schnitt auf Platz 5, aber für „wrapped twin finder“ auf 9, „audio twin finder“ auf 10,5, „spotify twin finder“ auf 21 (Search Console, 02.–03.12.2026).
- Code-Änderungen wirken nach 1 bis 4 Wochen. Links von außen wirken nach 2 bis 8 Wochen.
- Das Thema hat ein kurzes Zeitfenster: Die Suchnachfrage nach „Audio Twin“ ist im Dezember am höchsten und fällt im Januar stark ab. Was in den nächsten 10 Tagen passiert, zählt am meisten. Platz 1 kann niemand garantieren; die Konkurrenten hatten mehrere Tage Vorsprung und Presseberichte.
