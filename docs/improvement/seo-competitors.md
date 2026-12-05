# SEO: Wer bei Google oben steht und warum (Schritt B)

Stand: **2026-12-05**, gemessen zwischen etwa 10:50 und 11:20 Uhr (MEZ). Rankings ändern sich in diesen Tagen stündlich; das hier ist eine Momentaufnahme, kein Trend.
Produktvergleich (Funktionen, Zahlen): `/Users/abu/Spotify/competitor-profiles/_summary.md`. Hier geht es nur um die Suche.

## Kurzfassung

1. **Links aus der Presse entscheiden, nicht die Seitengröße.** Die zwei Seiten ganz oben (findmyaudiotwin.com, audiotwinapp.com/audio-twin.vercel.app) haben je **3 URLs** in der Sitemap, aber Links von TechCrunch, Forbes, CBC, Android Authority, Loudwire, Stylecaster, SheKnows, Yahoo, RouteNote, Channel News Asia (Belege unten).
2. **Wir haben schon zwei TechCrunch-Links** (nofollow) und eine Nennung ohne Link bei nacionale.com. Das nutzen wir noch nicht.
3. Bei Wissensfragen („meaning“, „how to“, „real person“) stehen **Spotify Newsroom und große Medien** oben. Dort kommen wir mit Ratgebern kaum vorbei. Lücken gibt es dort, wo Medien schwach sind: „not showing“ (Treffer zu „Apollo Twin“-Hardware mischen sich ein), „can I contact“ (dort ranken die Kontaktseiten von Findern).
4. Unsere Startseite ist die dünnste aller Finder: **237 Wörter**, H1 „Audio Twin Who listens like you?“ ohne Suchbegriff, keine FAQ. Die anderen haben 500 bis 1.800 Wörter und eine H1 mit „Find your … Audio Twin“.
5. Deutsche Suchanfragen: twin-finder.com (deutsche Startseite, 9 Sprachen, 7.598 Sitemap-URLs aus Stadtseiten) und deutsche Medien stehen oben. Deutschland ist unser größtes Land in der Search Console.

## 1. Methode und was jede Quelle geliefert hat

| Quelle | Weg | Ergebnis am 2026-12-05 |
|---|---|---|
| **Google** per `curl` | `https://www.google.com/search?q=…&hl=en&gl=us` | 200, aber nur JavaScript-Hülle („enablejs“), keine Treffer. |
| **Google** per WebFetch | dieselbe URL | 302 auf `consent.google.com` (Cookie-Zustimmung), keine Treffer. |
| **Google** im echten Chrome (claude-in-chrome) | Seite geladen, dann `fetch('/search?…&pws=0&start=0..50')` im selben Tab | **Funktioniert**: echte Google-Treffer, bis zu 6 Seiten je Suchbegriff. Nach etwa 25 Abfragen: Google-Captcha (`/sorry/`). Das Captcha wurde nicht gelöst, die Messung hörte dort auf. |
| **DuckDuckGo** html | `https://html.duckduckgo.com/html/?q=…` | 202 bzw. Captcha („anomaly“, Enten-Bilderrätsel). Keine Treffer. |
| **Bing** | `https://www.bing.com/search?q=…` | `curl`: Bot-Challenge, Treffer zu „push notification“ (unbrauchbar). WebFetch: deutsche Standard-Treffer zu „Audio“ (connect.de, audio.com), keine zum Thema. **Bing nicht auswertbar.** |
| **Brave Search** | `https://search.brave.com/search?q=…` | 6 Suchbegriffe lesbar, dann Captcha. |
| **WebSearch** (Websuche des Agenten, **nicht Google**) | Standard-Modus | Bei „audio twin finder“ nur PyPI-Pakete, Walmart, TC-Helicon (Index veraltet). Im Modus „extended“ brauchbar für Presse-URLs. |
| **PageSpeed API** | `runPagespeed?…&strategy=mobile` | 429 „Quota exceeded“ für alle 6 Seiten. Übersprungen. Unsere eigenen Lighthouse-Werte stehen in `scorecard.md`. |
| **Reddit** | `.json`-API per curl; old.reddit im Chrome | 403 bzw. „not allowed due to safety restrictions“. Inhalte der Threads nicht gelesen, nur Titel aus Brave. |
| **Search Console** (unsere Domain-Property) | im eingeloggten Chrome, nur gelesen | Daten 02.–03.12.2026 (siehe Abschnitt 3). |

Wichtige Einschränkung (Vermutung, nicht geprüft): Der Chrome läuft mit **deutscher IP** (Google leitete die Zustimmung mit `gl=DE` um). `gl=us&hl=en&pws=0` stellt US-Ergebnisse nur ungefähr nach. Positionen zählen Links mit `<h3>`-Überschrift (normale Treffer, auch Instagram/YouTube/Facebook); Video-Karussell, „Diskussionen und Foren“ und KI-Übersicht sind nicht mitgezählt.

## 2. Ranking-Momentaufnahme (Google, 2026-12-05)

„Unsere Position“ = erster Treffer von wrappedaudiotwin.com in den ersten etwa 55 Treffern (6 Seiten). Quelle jeder Zeile: `https://www.google.com/search?q=<Suchbegriff>&hl=<hl>&gl=<gl>&pws=0`.

| Suchbegriff | hl/gl | Top-Treffer (in dieser Reihenfolge) | Unsere Position |
|---|---|---|---|
| audio twin finder | en/us | 1 audiotwinapp.com · 2 findmyaudiotwin.com · 3 newsroom.spotify.com · 4 trackify.am/tools/spotify-audio-twin-finder · 5 twin-finder.com · dann forbes.com, today.com, cosmopolitan.com/uk, routenote.com, cybernews.com | nicht gefunden (54 geprüft) |
| find my audio twin | en/us | 1 findmyaudiotwin.com · 2 audiotwinapp.com · 3 audio-twin.vercel.app · 4 newsroom.spotify.com · 5 facebook.com (Post) · 6 trackify.am · dann spotifyselects.substack.com, instagram, findmyaudiotwin.app, forbes, community.spotify.com, findmyaudiotwin.com/gallery | nicht gefunden (55) |
| spotify audio twin | en/us | 1 newsroom.spotify.com · 2 findmyaudiotwin.com · 3 audio-twin.vercel.app · 4 community.spotify.com · 5 instagram · 6 substack · 7 trackify.am · dann forbes, youtube, bebs.app/blog, yahoo, findmyaudiotwin.com/about, nytimes | nicht gefunden (56) |
| how to find your audio twin | en/us | 1 newsroom.spotify.com · 2 audiotwinapp.com · 3 vice.com · 4 ftw.usatoday.com · 5 cosmopolitan.com · dann facebook, dispatch.com, x.com/Dexerto, today.com, croma.com, tiktok, forbes, routenote | nicht gefunden (54) |
| who is my audio twin | en/us | 1 findmyaudiotwin.com · 2 newsroom.spotify.com · 3 audio-twin.vercel.app · 4 nytimes.com · 5 vice.com · dann facebook, trackify.am, instagram, cosmopolitan | nicht gefunden (55) |
| audio twin not showing | en/us | 1 nacionale.com („why don't I have audio twin“) · 2 community.spotify.com · 3 uadforum.com (Apollo Twin!) · 4 thetab.com · 5 youtube · 6 reddit r/universalaudio (Hardware) · dann forbes, help.uaudio.com, techradar, vice | nicht gefunden (53) |
| audio twin meaning | en/us | 1 newsroom.spotify.com · 2 techcrunch.com (2026-12-03) · 3 cosmopolitan.com/uk · 4 instagram · dann forbes, vice, tomsguide, reddit r/spotify, thedailystar, 9news, yahoo, nytimes | **ca. 46**: `/what-is-audio-twin/` |
| how does spotify audio twin work | en/us | 1 newsroom.spotify.com · 2 bebs.app/blog · 3 thetab.com · 4 9news.com · dann substack, reddit, findmyaudiotwin.com/about, lovla.app/blog, getstarrd.app/blog | nur Seite 1–2 geprüft: nicht gefunden |
| can i contact my audio twin | en/us | 1 newsroom.spotify.com · 2 instagram · 3 audio-twin.dev/contact · 4 thesun.co.uk · 5 audiotwin.si/contact · 6 audiotwin.dev/contact · 7 community.spotify.com · dann forbes, **audiotwin.co/contact**, reddit, refog.com/blog, mashable, newsweek | Seite 1–2: nicht gefunden |
| is audio twin a real person | en/us | 1 dexerto.com · 2 substack · 3 reddit · 4 x.com · 5 facebook (The Tab) · dann nytimes, techcrunch, newsroom.spotify.com, gmanetwork, thetab, audiotwinapp.com | Seite 1–2: nicht gefunden |
| audio twin finden | de/de | 1 findmyaudiotwin.com · 2 musikexpress.de · 3 audio-twin.vercel.app · 4 br.de · 5 instagram · 6 **twin-finder.com/guides** · 7 watson.ch · 8 hiphop.de · dann faz.net, techbook.de, stuttgarter-zeitung.de, buzzfeed.de, giga.de, bild.de, netzwelt.de | nicht gefunden (57) |
| spotify audio twin finden | de/de | 1 br.de · 2 findmyaudiotwin.com · 3 instagram · 4 watson.ch · 5 audio-twin.vercel.app · 6 musikexpress.de · 7 techbook.de · 8 netzwelt.de · dann faz.net, twin-finder.com, newsroom.spotify.com, **spottwin.com**, stern.de, giga.de | **ca. 40**: `/de/audio-twin/` |
| gemelo musical spotify | es/es | 1 independentespanol.com · 2 theclinic.cl · 3 20minutos.es · 4 elcomercio.com · 5 instagram · 6 indiehoy.com · 7 yahoo es-us · dann eldestapeweb, eltiempo.com, softonic, crhoy, tn.com.ar | nicht gefunden (17 geprüft, dann gesperrt) |
| audio twin spotify | es/es | 1 newsroom.spotify.com · 2 audiotwinapp.com · 3 findmyaudiotwin.com · 4 instagram · 5 youtube · 6 tiktok · dann elconfidencial.com, trackify.am, minuto60.com, nmas.com.mx | Seite 1–2: nicht gefunden |
| `site:wrappedaudiotwin.com` | en/us | 20 eigene Seiten auf Seite 1–2: `/`, `/privacy/`, `/de/`, `/it/`, `/audio-twin/`, `/es/audio-twin/`, `/de/audio-twin/`, `/pt/audio-twin/`, `/spotify-wrapped-2026/`, `/contact-audio-twin/`, `/audio-twin-match/`, `/what-is-audio-twin/`, `/audio-twin-not-showing/` … | — |

Brave Search (2026-12-05, `https://search.brave.com/search?q=…`): Für „audio twin finder“ und „audio twin finden“: today.com, marieclaire.com.au, techcrunch.com, **wrappedtwinfinder.de**, audio-twins.app, **twin-finder.com**, YouTube, Instagram, Reddit-Megathread. Für „find my audio twin“: findmyaudiotwin.com/about und /gallery, loudwire.com, stylecaster.com, ftw.usatoday.com, thesun.ie, Reddit. wrappedaudiotwin.com: in keinem der 6 Brave-Ergebnisse.

„Nutzer fragen auch“ (Google, 2026-12-05), wörtlich: „How to find audio twin on Spotify?“, „What is Spotify Twin?“, „Can you find out who your Spotify twin is?“, „Is there an app to find your twin?“, „Why don't I have an audio twin Spotify wrapped?“, „Can I contact my Spotify twin?“, „Are Spotify audio twins real?“, de: „Wie finde ich meinen Spotify Twin?“, es: „¿Cómo puedo encontrar a mi gemelo de Spotify?“.

**Erkenntnis:** Der Index ist da (`site:` zeigt mindestens 20 Seiten, nicht 2). Das Problem ist nicht Indexierung, sondern **Ranking**.

## 3. Was die Search Console über uns sagt (02.–03.12.2026)

Quelle: Search Console → Leistung, Domain-Property `wrappedaudiotwin.com`, abgelesen 2026-12-05. Gesamt: 116 Klicks, 865 Impressionen, CTR 13,4 %, Ø Position 6,1. Seiten: `/` 690 Impressionen (Ø 5,2), `/de/` 159 (Ø 9,7), Ratgeber zusammen unter 30.

Suchbegriffe nach Impressionen (Klicks | Impressionen | Ø Position): wrapped twin finder 3 | 42 | 9,0 · find my audio twin 2 | 26 | 6,6 · find my wrapped twin 4 | 25 | 10,9 · wrappedaudiotwin 7 | 18 | 6,4 · wrapped twin finder.de 0 | 16 | 7,9 · audio twin finder 0 | 11 | 10,5 · spotify twin finder 2 | 7 | 21,0 · spotify wrapped twin finden 1 | 7 | 23,7 · find my audio twin spotify wrapped 0 | 6 | 2,2 · how to find my spotify twin 0 | 4 | 2,0 · find your audio twin 0 | 4 | 3,2.

Widerspruch zur Momentaufnahme: Die Search Console meldet Ø 6,6 für „find my audio twin“, im Chrome (gl=us) standen wir nicht unter den ersten 55. Erklärungen (Vermutung): (a) Search-Console-Werte sind Durchschnitte über alle Länder und zwei frühe Tage, als es weniger Konkurrenz gab; (b) ein Teil der Impressionen kommt aus anderen Darstellungen (KI-Modus/Folgefragen; die Suchbegriffe „give me websites“, „any websites?“, „gimme the links“ mit Position 3–5 deuten darauf hin); (c) Treffer bei Langform-Fragen („how to find my spotify twin“ Ø 2,0) ziehen den Schnitt hoch. Viele Impressionen kommen über **Markennamen anderer** („wrapped twin finder“, „wrapped twin finder.de“): Leute suchen wrappedtwinfinder.de und sehen uns.

## 4. Die Konkurrenten im Einzelnen

Alle Abrufe 2026-12-05 mit `curl -sL -A "Mozilla/5.0 (compatible; Googlebot/2.1)"`, Rohdaten im Scratchpad (nicht im Repo).

### Übersicht Technik und Inhalt

| Seite | Startseite: Title | H1 | Wörter (Text ohne Skripte) | HTML | Sitemap-URLs | Sprachen (hreflang) | JSON-LD auf der Startseite |
|---|---|---|---|---|---|---|---|
| findmyaudiotwin.com | „Find My Audio Twin: who is your Spotify Wrapped audio twin?“ | „Missing my audio twin“ | ~280 | 7 KB | 3 (`/`, `/about`, `/gallery`) | keine | WebSite |
| audiotwinapp.com (alt: audio-twin.vercel.app, 308 → www.audiotwinapp.com) | „Spotify Wrapped 2026 Audio Twin Finder \| Audio Twin“ | „Find your Spotify Wrapped Audio Twin“ | ~530 | 46 KB | 3 (`/`, `/find`, `/how-it-works`) | keine | WebApplication, WebSite, Organization, Offer |
| twin-finder.com („twinfinder“, Marke deelr) | „Spotify Audio Twin finden · Wrapped 2026 \| twinfinder“ | „Finde die Person hinter deinem Audio Twin.“ | ~1.520 | 300 KB | **7.598** | de, en, es, fr, it, nl, pl, pt, tr, x-default | FAQPage, Organization, Person, WebSite |
| wrappedtwinfinder.de | „twinfinder – Spotify Wrapped Audio Twin Finder 2026“ | „Find your Spotify Audio Twin“ | ~1.350 | 63 KB | 12 | 12 + x-default | FAQPage, WebApplication, WebSite, Offer |
| audiotwin.co | „Find my audio twin: Spotify Wrapped 2026 twin finder \| Audio Twin“ | „Your twin got the same card. Go find them.“ | ~570 | 54 KB | 28 | 12 | WebApplication, Organization, WebSite, Offer |
| whoismyaudiotwin.com | „Who Is My Audio Twin? Find your Spotify Wrapped Audio Twin“ | „Who is my audio twin?“ | ~730 | 20 KB | 46 | keine | WebApplication, Organization, WebSite |
| wrappedtwinfinder.com | „Wrapped Twin Finder – Find My Spotify Audio Twin 2026“ | „Wrapped Twin Finder“ | ~1.820 | 78 KB | 12 | keine | FAQPage, WebApplication, Organization, ImageObject |
| **wrappedaudiotwin.com (wir)** | „Find My Wrapped Twin: Spotify Audio Twin Finder 2026“ | „Audio Twin Who listens like you?“ | **~240** | 12 KB | 90 | 9 + x-default | WebApplication, WebSite, Organization, Offer |

Quellen: jeweils `https://<domain>/`, `/robots.txt`, `/sitemap.xml`. Alle robots.txt antworten 200; findyouraudiotwin.com hat keine Sitemap (404) und kein JSON-LD; trackify.am liefert für Googlebot-Kennung eine Cloudflare-Seite „Just a moment…“ mit `noindex` (für echten Googlebot vermutlich nicht, nicht prüfbar).

### findmyaudiotwin.com — Platz 1–2 auf fast allen englischen Hauptbegriffen

- Was sie machen: Eine Startseite, eine Erklärseite `/about` (Title „What is an audio twin, and how do you find yours?“, 7 Fragen als H2, FAQPage), eine öffentliche Wand `/gallery`. Sehr leichtes HTML (7 KB). Kein hreflang. Quelle: https://findmyaudiotwin.com/, https://findmyaudiotwin.com/about
- Links von außen (2026-12-05 geprüft): Forbes (nofollow, https://www.forbes.com/sites/monicamercuri/2026/12/02/spotify-wrapped-2026-users-want-to-find-their-audio-twins-and-theyre-getting-creative/ — Überschrift „A New Website Aims To Help“), CBC (**follow**, https://www.cbc.ca/news/entertainment/spotify-wrapped-audio-twin-2026-9.7445373), Android Authority (**follow**, https://www.androidauthority.com/spotify-wrapped-2026-audio-twin-find-match-fan-sites-3742856/), Channel News Asia (https://www.channelnewsasia.com/lifestyle/entertainment/spotify-wrapped-audio-twin-how-find-6601006), TechCrunch 2× (nofollow), nacionale.com.
- Was wirkt: exakter Domainname = Suchbegriff („find my audio twin“), früh am Start, viele Presseartikel nennen den Namen. Inhalt ist knapp.

### audiotwinapp.com / audio-twin.vercel.app — Platz 1–3

- Was sie machen: Startseite mit H1 „Find your Spotify Wrapped Audio Twin“, H2 „How it works“, „Why trolls can't fake it“, „Wait… is it real, or just Spotify marketing?“. Unterseite `/how-it-works` (~1.500 Wörter, 7 H2, FAQPage). Umzug von vercel.app auf eigene Domain per **308**; Google zeigt am 2026-12-05 noch beide URLs nebeneinander. Quelle: https://www.audiotwinapp.com/, https://www.audiotwinapp.com/how-it-works
- Links von außen: TechCrunch-Artikel über genau diese App (3 Links, nofollow, https://techcrunch.com/2026/12/02/someone-made-a-website-to-help-you-find-your-spotify-wrapped-audio-twin/), Loudwire (https://loudwire.com/new-website-find-spotify-wrapped-audio-twin/), Stylecaster (https://stylecaster.com/entertainment/music/1234975229/find-spotify-audio-twin/), SheKnows (https://www.sheknows.com/entertainment/articles/1235097945/meet-spotify-wrapped-audio-twin/), Yahoo (https://www.yahoo.com/entertainment/music/articles/time-spotify-wrapped-audio-twin-200205569.html), RouteNote (https://routenote.com/blog/spotify-wrapped-audio-twin-finder/), CBC (**follow**), Forbes (nofollow), nacionale.com.
- Was wirkt: der „eine Artikel“ (TechCrunch) wurde von vielen abgeschrieben, alle verlinken die App. Die 308-Weiterleitung gibt die Signale an die neue Domain weiter (Vermutung: deshalb stehen jetzt beide URLs oben).

### twin-finder.com — stärkster Wettbewerber bei deutschen Suchanfragen

- Was sie machen: Startseite auf Deutsch (H1 „Finde die Person hinter deinem Audio Twin.“, 12 H2, ~1.500 Wörter, FAQPage mit 10 Fragen wie „Kann ich meinen Audio Twin auf Spotify kontaktieren?“). Neun Sprachen, **dieselben neun wie wir**. Ratgeber unter `/guides` (`/guides/audio-twin-karte`, `/guides/erste-nachricht`, `/guides/privat-bleiben`, `/guides/warum-das-land-stimmen-muss`). Dazu **748 Länder-/Stadtseiten × 9 Sprachen** in der Sitemap (`/de/audio-twin/af`, `/audio-twin/ao/luanda`). Viele davon leer: „Afghanistan: Noch hat niemand eine Audio-Twin-Karte aus diesem Land eingetragen.“ Stadtseiten haben Title „Audio Twin | TwinFinder“ und kein Canonical. Quelle: https://twin-finder.com/, https://twin-finder.com/sitemap.xml, https://twin-finder.com/de/audio-twin/af, https://twin-finder.com/audio-twin/ao/luanda, https://twin-finder.com/guides/audio-twin-karte
- Was wirkt: viel Text und FAQ auf der Startseite in Landessprache, eigene Ratgeberseite rankt (Platz 6 „audio twin finden“). Die Stadtseiten: Vermutung, dass sie eher schaden (dünn, gleiche Titles, Google-Spam-Regel zu Brückenseiten); ein Ranking einer Stadtseite habe ich nicht gesehen.

### wrappedtwinfinder.de

- Was sie machen: englische Startseite mit ~1.350 Wörtern, H2 „How to find your Audio Twin“, „What listeners say“, „Questions about the Spotify Audio Twin“, FAQPage, 12 Sprachen, Zähler in der Description („163,900+ listeners are already searching“). Quelle: https://wrappedtwinfinder.de/
- Signale: steht bei Brave oben; in der Websuche des Agenten im Modus „extended“ als eigener Treffer; Leute suchen den Namen bei Google („wrapped twin finder“, „wrapped twin finder.de“ in **unserer** Search Console). In Google gl=us/gl=de nicht unter den ersten 10 gesehen.

### audiotwin.co

- Was sie machen: 12 Sprachen, Blog mit 6 Fragen-Artikeln (`/blog/how-to-find-your-audio-twin`, `/blog/what-is-an-audio-twin`, `/blog/cant-find-your-audio-twin`, `/blog/why-wrapped-wont-show-your-audio-twin`, `/blog/is-it-safe-to-find-your-audio-twin`, `/blog/meet-your-audio-twin-in-person`), Vergleich `/audio-twin-sites` (11 Finder, **wir fehlen**), Keyword-Seiten `/wrapped-twin-finder`, `/meet-my-audio-twin`. Blogposts mit BlogPosting + BreadcrumbList + FAQPage. Quelle: https://audiotwin.co/sitemap.xml, https://audiotwin.co/blog/how-to-find-your-audio-twin, https://audiotwin.co/audio-twin-sites
- Rankt: `/contact` auf Seite 1–2 für „can i contact my audio twin“. Sonst nicht in den Top 20 gesehen. Viel Inhalt, wenig Presse: Bestätigt, dass Inhalt allein nicht reicht.

### whoismyaudiotwin.com

- Was sie machen: Domain = Suchfrage „who is my audio twin“, 5 Ratgeber (`/how-to-find-your-spotify-audio-twin`, `/what-is-spotify-audio-twin`, `/can-you-message-your-spotify-audio-twin`, `/why-is-my-audio-twin-in-another-country`, `/audio-twin-not-showing`) und 38 Stadtseiten mit echten Zahlen („4 people are looking … in Tokyo“). Quelle: https://whoismyaudiotwin.com/sitemap.xml, https://whoismyaudiotwin.com/audio-twin/tokyo
- Rankt: am 2026-12-05 nicht in den ersten 20 von „who is my audio twin“ gesehen, trotz Domainname.

### wrappedtwinfinder.com

- Was sie machen: längste Startseite (~1.800 Wörter, FAQ, „Community comments“), Ratgeber `/how-to-find-your-spotify-audio-twin` (5 Schritte, Article + FAQPage), `/audio-twin-not-showing-up`, `/what-is-my-spotify-audio-twin`, `/where-to-post-your-spotify-audio-twin`. Quelle: https://wrappedtwinfinder.com/, https://wrappedtwinfinder.com/how-to-find-your-spotify-audio-twin
- Rankt: nicht in den Top 20 gesehen.

### trackify.am

- Eine Werkzeugseite `/tools/spotify-audio-twin-finder` auf einer großen Spotify-Statistik-Seite (Startseite: „Join over 1,453,245 Trackify users“, AggregateRating). Platz 4–7 bei drei Hauptbegriffen. Quelle: Google-Treffer oben; https://trackify.am/ (die Werkzeugseite selbst gab mir nur eine Cloudflare-Prüfseite).
- Was wirkt (Vermutung): Stärke der ganzen Domain, nicht diese eine Seite.

### Wir zum Vergleich

- Startseite ~240 Wörter, H1 ohne „find/finder“, keine FAQ, interne Links auf alle 7 Ratgeber vorhanden. Ratgeber `/audio-twin/` ist ordentlich (~790 Wörter, 7 Fragen als H2, FAQPage + BreadcrumbList), Canonical und hreflang korrekt. Quelle: https://wrappedaudiotwin.com/, https://wrappedaudiotwin.com/audio-twin/
- Nur unsere Startseite und `/de/` bekommen nennenswert Impressionen (Search Console).

## 5. Links und Nennungen von außen (2026-12-05 geprüft)

„follow“/„nofollow“ = `rel`-Attribut des Links im HTML. Nofollow-Links geben Google nach eigener Aussage einen „Hinweis“, keine volle Wirkung; Besucher bringen sie trotzdem.

| Seite | Datum | Verlinkt | Uns? |
|---|---|---|---|
| https://techcrunch.com/2026/12/02/someone-made-a-website-to-help-you-find-your-spotify-wrapped-audio-twin/ | 2026-12-02 (geändert 12-03) | audio-twin.vercel.app (3×), **wrappedaudiotwin.com**, meetmyaudiotwin.com, findmyaudiotwin.com — alle nofollow | **Ja, Link (nofollow), als erste Alternative genannt** |
| https://techcrunch.com/2026/12/03/sorry-folks-you-might-not-be-your-spotify-wrapped-audio-twins-twin/ | 2026-12-03 | audio-twin.vercel.app, findmyaudiotwin.com, lost-twins.vercel.app, meetmyaudiotwin.com, **wrappedaudiotwin.com**, youraudiotwin.com — nofollow | **Ja, Link (nofollow)** |
| https://www.nacionale.com/en/articles/which-audio-twin-finder-site-real-one-spotify-wrapped-2026-fan-sites-compared | 2026-12-03 | audio-twin.vercel.app, findmyaudiotwin.com, audio-twin.app, meetmyaudiotwin.com, dearaudiotwin.com, wrappedtwinfinder.com, spotifytwinfinder.app, wrappedtwinfinder.de, mywrappedtwin.vercel.app (ohne nofollow) | **Nur genannt, ohne Link**: „TechCrunch also listed WrappedAudioTwin.com … Nacionale has not reviewed …“ |
| https://www.forbes.com/sites/monicamercuri/2026/12/02/spotify-wrapped-2026-users-want-to-find-their-audio-twins-and-theyre-getting-creative/ | 2026-12-02 | findmyaudiotwin.com, audio-twin.vercel.app (nofollow) | nein |
| https://www.cbc.ca/news/entertainment/spotify-wrapped-audio-twin-2026-9.7445373 | Dez. 2026 | audio-twin.vercel.app, findmyaudiotwin.com (**follow**) | nein |
| https://www.androidauthority.com/spotify-wrapped-2026-audio-twin-find-match-fan-sites-3742856/ | Dez. 2026 | findmyaudiotwin.com, audiotwins.app, youraudiotwin.com (**follow**) | nein |
| https://www.makeuseof.com/spotify-wont-tell-you-who-your-audio-twin-is-but-these-websites-will-try/ | Dez. 2026 | audio-twins.app, meetmyaudiotwin.com (nofollow) | nein |
| https://loudwire.com/new-website-find-spotify-wrapped-audio-twin/ · https://stylecaster.com/entertainment/music/1234975229/find-spotify-audio-twin/ · https://www.sheknows.com/entertainment/articles/1235097945/meet-spotify-wrapped-audio-twin/ · https://www.yahoo.com/entertainment/music/articles/time-spotify-wrapped-audio-twin-200205569.html · https://routenote.com/blog/spotify-wrapped-audio-twin-finder/ | Dez. 2026 | je audio-twin.vercel.app | nein |
| https://www.channelnewsasia.com/lifestyle/entertainment/spotify-wrapped-audio-twin-how-find-6601006 | Dez. 2026 | findmyaudiotwin.com | nein |
| https://cybernews.com/tech/find-spotify-audio-twin/ | 2026-12-03 | keinen Finder; Titel „Spotify Audio Twin finder apps: be careful what you share“ | nein |
| today.com, marieclaire.com.au, thesun.ie, tech.yahoo.com, engadget.com, tomsguide.com, vice.com, cosmopolitan.com/uk, netz-trends.de | Dez. 2026 | keinen Finder-Link im HTML gefunden | nein |
| ftw.usatoday.com, maz-online.de | — | nicht lesbar (402/403) | ? |
| Deutsche Medien in den Google-Top-20 (musikexpress.de, br.de, techbook.de, netzwelt.de, giga.de, faz.net, watson.ch, hiphop.de, stern.de, bild.de) | Dez. 2026 | **nicht geprüft** (volle URLs nicht erhoben, Google-Captcha) | ? |
| Reddit: r/spotifywrapped „Find your Audio Twin thread“ (1ybkloe), „I made a site where you can try to find your…“ (1yb2ebw), „I made an app for finding your twin“ (1yb4q96), r/spotify „Audio Twin thread“ (1yazmj1), „finding your twin“ (1yb6he1), r/truespotify „how to find your audio twin“ (1yayb16) | 2026-12-02/03 | nicht lesbar (403) | ? |

Laut `seo-todo-fuer-mich.md` standen in einer Bing-basierten Websuche Product-Hunt-Seiten von „MusicTwin Finder“ oben (dort am 05.12. erhoben, hier nicht wiederholt). Product Hunt habe ich für die Konkurrenten nicht prüfen können (Brave-Captcha).

## 6. Was davon wirkt, und warum

| Beobachtung | Wirkt vermutlich, weil | Sicherheit |
|---|---|---|
| Die zwei Top-Seiten haben fast keinen Inhalt, aber 6–10 Presse-Links | Ein neues Thema ohne Geschichte: Google stützt sich auf Links und Erwähnungen von bekannten Seiten. Follow-Links von CBC und Android Authority zählen voll. | hoch (Links gezählt) |
| Domainname = Suchbegriff (findmyaudiotwin.com, whoismyaudiotwin.com) | Hilft beim Klick und bei Erwähnungen („FindMyAudioTwin.com“ wird abgeschrieben). Ranking-Vorteil allein: whoismyaudiotwin.com rankt trotzdem nicht. | mittel |
| Medien besetzen alle Wissensfragen | Spotify Newsroom + große Medien haben die Autorität; ein Fan-Ratgeber kommt da in Tagen nicht vorbei. | hoch |
| „not showing“ ist durchmischt mit Apollo-Twin-Hardware, „contact“ mit Finder-Kontaktseiten | Google hat dort keine gute Antwort. Eine klare Seite mit „Spotify Wrapped“ im Title kann dort vorkommen. | mittel |
| Viel Text + FAQ auf der Startseite (twin-finder.com, wrappedtwinfinder.de/.com) | Die Startseite bekommt bei allen Findern die meisten Links; was dort steht, rankt. Bei uns bekommt `/` 690 von 865 Impressionen. | mittel |
| Programmatische Stadtseiten (twin-finder.com 6.700+, whoismyaudiotwin 38) | Kein Ranking gesehen. Leere Seiten sind ein Risiko. | Vermutung |
| Vergleichsseiten (audiotwin.co, nacionale.com) | nacionale steht für „audio twin not showing“ auf Platz 1 mit einem verwandten Artikel; der Vergleich selbst wurde nicht im Top 20 gesehen. | niedrig |

## 7. Was wir übernehmen (besser, und wo)

### Im Code

1. **Startseite bekommt Text, der Fragen beantwortet** (`src/pages/index.tsx`, `src/components/HomeStatic.tsx`, Texte in `src/i18n/*.ts`): H1 mit dem Suchbegriff, z. B. „Find your Spotify Wrapped Audio Twin“ (de: „Finde deinen Spotify Audio Twin“), die jetzige Zeile „Who listens like you?“ darunter. Darunter 4–6 kurze, sichtbare Antworten auf die „Nutzer fragen auch“-Fragen aus Abschnitt 2 (je 2–3 Sätze, Link zum Ratgeber). Ziel 600–900 Wörter, nicht mehr. Vorbild: twin-finder.com, wrappedtwinfinder.de. FAQPage-Markup bringt bei Google keine Sternchen/Ausklapper mehr, schadet aber nicht; die sichtbare Antwort zählt.
2. **„Genannt bei TechCrunch“** mit Link auf beide Artikel (Footer der Startseite und `/what-is-audio-twin/`). Das ist wahr, prüfbar und hilft Journalisten, die abschreiben. Keine Logos großer Medien, nur Textlink.
3. **`/audio-twin-not-showing/` schärfen** (`src/content/guides/not-showing.ts`): Title und H1 mit „Spotify Wrapped“, H2 wörtlich „Why don't I have an Audio Twin on Spotify Wrapped?“; ein Satz „nicht gemeint: Apollo Twin“. Hier ist die Konkurrenz am schwächsten (Platz 3 ist ein Hardware-Forum).
4. **`/contact-audio-twin/` und `/what-is-audio-twin/`**: H2 wörtlich nach den Google-Fragen („Can I contact my Spotify twin?“, „Are Spotify audio twins real?“, „Is there an app to find your twin?“). Auf „can i contact my audio twin“ ranken drei Finder-Kontaktseiten (audio-twin.dev, audiotwin.si, audiotwin.co) — eine echte Ratgeberseite ist dort besser als ein Kontaktformular.
5. **Keine Stadtseiten.** twin-finder.com und whoismyaudiotwin.com machen sie; wir haben 31 Karten. Leere Ortsseiten wären Brückenseiten im Sinne der Google-Spam-Regeln. Der Vergleich der Finder aus dem offenen PR ist sinnvoll, wenn er datiert und fair bleibt (audiotwin.co und nacionale zeigen, dass es solche Seiten gibt; Ranking-Wirkung nicht belegt).

### Außerhalb des Codes (nur der Betreiber; Ergänzung zu `seo-todo-fuer-mich.md`)

1. **nacionale.com um einen Link bitten**: Sie nennen WrappedAudioTwin.com schon und schreiben, dass sie es nicht angeschaut haben. Kurz anbieten, was es fragt und speichert (Screenshots bleiben auf dem Gerät, kein Tracker, Open Source). Höchste Erfolgschance, weil die Nennung schon da ist.
2. **Gezielte Presse-Hinweise an die, die schon Listen führen oder über Datenschutz schreiben**: cybernews.com („be careful what you share“: passt genau zu „Screenshots bleiben auf dem Gerät“), Android Authority, MakeUseOf, CBC (alle mit Listen mehrerer Finder). Deutsch: br.de, musikexpress.de, techbook.de, netzwelt.de, giga.de stehen bei „audio twin finden“ oben; Deutschland ist unser größtes Land (184 Impressionen). Aufhänger: deutscher Entwickler, 9 Sprachen, keine Werbung.
3. **audiotwin.co `/audio-twin-sites`**: Aufnahme anfragen (steht schon in der Todo-Liste; wir fehlen dort weiterhin, 2026-12-05).
4. **Reddit**: In den Threads aus Abschnitt 5 einmal ehrlich als Entwickler antworten (steht schon in der Todo-Liste).
5. **TechCrunch-Erwähnung teilen** (eigene Social-Kanäle, GitHub-README): bringt Markensuchen („wrappedaudiotwin“ hat schon 18 Impressionen, beste CTR 38,9 %).

## 8. Grenzen dieser Messung

- Google nur aus einem Browser mit deutscher IP, eine Momentaufnahme, kein Mittelwert. Bing und DuckDuckGo nicht auswertbar (Bot-Sperren).
- Linkzählung nur in Artikeln, die ich gefunden habe; kein Backlink-Werkzeug (Ahrefs/Semrush) verbunden, daher keine vollständigen Linkprofile.
- Wörterzahlen aus dem HTML ohne Skripte; Seiten, die Text erst per JavaScript nachladen, sind dadurch unterschätzt.
- Rankings in dieser Woche schwanken stark; neu messen frühestens in 3–7 Tagen (Eintrag dann in `scorecard.md`).

## Nachtrag 2026-12-05: Ein Konkurrent mit fast unserem Namen

- **wrappedaudiotwin.app** ist eine fremde Seite (anderes Produkt: Ticket-Design „ADMIT TWO“, Top-5-Abgleich, Spiele), Title „Spotify Wrapped 2026 Audio Twin Finder — Find Your Audio Twin“, Canonical auf sich selbst. Geprüft per `curl` am 05.12.
- `https://wrappedaudiotwin.netlify.app/` leitet per 301 auf diese Seite weiter. Der Netlify-Name gehört also nicht zu uns.
- Am 03.12. stand wrappedaudiotwin.app bei der Suche nach unserem Namen „wrappedaudiotwin“ auf Platz 6, wir nicht in den Top 6 (`/Users/abu/Spotify/marketing/GOOGLE-PLATZ-1.md`). In der Search Console (02.–03.12.) stehen wir für „wrappedaudiotwin“ inzwischen im Schnitt auf 6,4 mit 38,9 % Klickrate.
- Folge: Wer uns über den Namen sucht, kann beim Namensvetter landen. Gegenmittel ohne Spam: dass andere Seiten uns mit der vollen Domain `wrappedaudiotwin.com` nennen und verlinken (Presse, README, Profile), und überall dieselbe Schreibweise „Wrapped Audio Twin“ mit `.com`.
