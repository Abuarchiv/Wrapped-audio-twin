# Audit: Front end (2026-12-05, Commit `e3e28d2`, Quelltext gleich `origin/main` `0132d91`)

## Zusammenfassung

Die Sprachaufteilung hält, was sie verspricht: jede Seite lädt genau einen Sprach-Chunk, die Szene ohne WebGL fällt sauber
zurück, in 16 Ansichten gab es keine CSP-Verletzung und in allen 20 Lighthouse-Läufen keinen Layout-Shift. Die größten
Kosten liegen woanders. Wer auf „Karte von Hand eintippen" tippt, lädt trotzdem 4,9 MB (Englisch) bis 6,3 MB (Deutsch)
Texterkennung herunter. Jede Seite, auch jeder Ratgeber, lädt die ganze App (Formular, Suche, Chat, People-Feed) als
80 KB gzip JavaScript, das Lighthouse zu 84 bis 90 KiB als ungenutzt zählt.

Zählung: 0 critical, 0 high, 2 medium, 5 low.

## Messungen

**Lighthouse** 12.8.2, Formfaktor mobil, simulierte Drosselung (RTT 150 ms, 1,6 Mbit/s, CPU × 4), Chrome for Testing
headless (`chromium-1255`), lokaler Server `next start` mit dem vorhandenen Build. Median aus je fünf Läufen. Andere
Auditoren nutzten die CPU zur selben Zeit; Einzelläufe streuten (Performance `/`: 87 bis 94).

| Seite | Performance | LCP | FCP | TBT | CLS | Übertragen | Requests |
|---|---|---|---|---|---|---|---|
| `/` (Browser auf `en-US`) | 93 | 3,01 s | 0,91 s | 129 ms | 0 | 370 KB | 21 |
| `/de/` | 94 | 3,02 s | 0,92 s | 97 ms | 0 | 372 KB | 22 |
| `/audio-twin/` (Ratgeber) | 94 | 3,04 s | 0,91 s | 43 ms | 0 | 377 KB | 24 |

**Messhinweis für die Scorecard:** Ohne `--lang=en-US` übernimmt das headless Chrome die Systemsprache (hier Deutsch).
`/` leitet dann in allen fünf Läufen auf `/de/` weiter (`finalDisplayedUrl: http://localhost:4402/de/`, Median LCP
3,18 s, TBT 108 ms). Die Zeile `/` in `01-baseline.md` ist sehr wahrscheinlich so entstanden und misst `/de/` plus
Weiterleitung. Für `/` muss der Lauf `--chrome-flags="--headless=new --lang=en-US --accept-lang=en-US"` bekommen.

**LCP von 3 s ist ein Simulationswert.** Im selben Lighthouse-Trace ist das beobachtete LCP gleich dem FCP (63 bis
167 ms ungedrosselt). Ein echter gedrosselter Lauf über CDP (CPU × 4, 150 ms Latenz, 1,6 Mbit/s, Pixel 7) ergab LCP
0,94 s auf `/` (Element `p.drop-twin`, Schriften fertig bei 1,50 s) und 1,59 s auf `/audio-twin/` (Element `h1.title`).
Lighthouse zerlegt das LCP auf `/` in 0,46 s TTFB und 2,72 s „Render Delay"; das LCP-Element ist der Kopf-Link
„I already have a card". Der simulierte Wert hängt damit vor allem an den Skripten, die vor dem ersten Bild angefordert
werden (siehe FE-02).

**Netzwerk beim Laden** (Playwright, Pixel 7, `networkidle` + 3 s): `/` 18 Requests, 333 KB Body; `/de/` 19 Requests;
`/audio-twin/` 20 Requests. Geladen wird je genau ein Sprach-Chunk (`shell-en…js` bzw. `shell-de…js`), kein Request
nach `/vendor/`, ein `GET /api/pulse/`.

**Größen im Build** (roh / gzip -9): `framework` 219 / 69 KB, `main` 141 / 42 KB, `61.…js` (Shell mit allen Ansichten)
139 / 45 KB, `489-…js` (u. a. Texterkennungs-Auswertung) 85 / 35 KB, `shell-en` 30 / 11 KB, `pages/index` 28 / 11 KB,
CSS 84 / 19 KB. `public/vendor` 25 MB.

## Findings

### FE-01 „Von Hand eintippen" lädt trotzdem die ganze Texterkennung (4,9 bis 6,3 MB)

- Where: `src/components/Flow.tsx:348` bis `:354`
  ```ts
  useEffect(() => {
    if (mode !== 'new' || slowConnection()) return;
    const idle = (globalThis as { requestIdleCallback?: (run: () => void) => number }).requestIdleCallback;
    const timer = idle ? undefined : setTimeout(() => warmScan(locale), 1500);
    const handle = idle?.(() => warmScan(locale));
  ```
  Dagegen steht `src/client/scan.ts:3`: „The text recognition (tesseract.js, Apache-2.0) is served from /vendor/ and only
  loads once someone picks an image."
- Problem: Das Vorladen ist für Leute gedacht, die Screenshots wählen wollen (Kommentar Flow.tsx:346: „Someone who opens
  the page to pick screenshots will pick them"). Die Bedingung schließt aber den Weg `#/add?type` nicht aus, also genau
  die Leute, die auf der Startseite „von Hand eintippen" gewählt haben (`HomeStory.tsx:49`: `<a className="textlink"
  href="#/add?type" data-go …>{t.dropType}</a>`). `typing` steht in derselben Komponente schon bereit (Flow.tsx:46).
  `slowConnection()` greift nur bei Data-Saver oder 3G und kennt Safari und Firefox nicht (`scan.ts:535`).
- Why it matters: Am Handy über Mobilfunk kostet das Eintippen einer Karte mehrere Megabyte Datenvolumen, die nie
  gebraucht werden. Dazu startet ein Web-Worker mit WebAssembly, der während des Tippens CPU und Speicher belegt. Der
  Kommentar in `scan.ts` verspricht das Gegenteil.
- Severity: medium
- Proof: Playwright, Pixel 7, frischer Kontext, Requests nach `/vendor` und `cities` gezählt
  (`/private/tmp/claude-501/s/958326891779/scratchpad/fe/warm.cjs`):
  ```
  === /#/add?type   total 4941020
      /vendor/tesseract/lang/eng.traineddata.gz  2937650
      /cities.txt  487289  gzip
      /vendor/tesseract/tesseract-core-simd-lstm.wasm.js  1474575  gzip
      /vendor/tesseract/worker.min.js  33683  gzip
      /vendor/tesseract/tesseract.min.js  10517  gzip
  === /de/#/add?type   total 6271936   (zusätzlich deu.traineddata.gz 1331558)
  ```
  Kein Bild wurde gewählt, die Ansicht zeigte „What did your twin's card say?" bzw. „Was stand auf der Karte deines
  Twins?". Kein offener PR ändert diese Stelle (`gh pr diff 121`, `133`: der Effekt bleibt unverändert).
- Fix: In `src/components/Flow.tsx` die Bedingung auf `if (mode !== 'new' || typing || slowConnection()) return;`
  ändern (und `typing` in die Abhängigkeiten). Test in `e2e/site.spec.ts`: `/#/add?type` öffnen, 5 s warten, erwarten,
  dass kein Request auf `/vendor/tesseract/` ging; heute rot.

### FE-02 Jede Seite, auch jeder Ratgeber, lädt die ganze App vor der Hydration

- Where: `src/components/Shell.tsx:22` bis `:33`, statische Importe aller Ansichten:
  ```ts
  import { EditFlow, Flow } from './Flow.tsx';
  …
  import { Me } from './Me.tsx';
  import { initialsOf } from './Profile.tsx';
  import { ProfilePage } from './Profile.tsx';
  import { SavedStory } from './SavedStory.tsx';
  ```
  dazu `src/components/HomeDrop.tsx:5` `import { warmScan } from '../client/scan.ts';`, womit die ganze
  OCR-Auswertung (`scan.ts`, 589 Zeilen, samt Sternzeichen-Wörterbuch in allen Sprachen) in den gemeinsamen Chunk fällt.
- Problem: Webpack legt die Shell mit Formular, „Meine Suche", People-Feed, Chat, Profil, Poster und gespeicherter
  Geschichte als ein Modul in `61.…js` (139 KB roh, 45 KB gzip) und die Texterkennungs-Auswertung in `489-…js` (85 KB,
  35 KB gzip). Beide stehen als `<script defer>` in jedem HTML, auch auf `/audio-twin/`, wo keine dieser Ansichten
  vorkommt, solange der Hash leer ist. Nur `LegalPage`, `Compare` und `Recognise` sind schon `dynamic()`
  (Shell.tsx:37 bis :40).
- Why it matters: Jeder Erstbesuch über Suche oder Presse lädt und parst rund 80 KB gzip JavaScript, das die erste
  Ansicht nicht braucht. Lighthouse zählt auf `/audio-twin/` 90 KiB ungenutztes JS (`61…` 34,8 KB, `489…` 24,9 KB,
  `framework` 32,0 KB) und auf `/` 84 KiB; `61…js` kostet 381 bis 585 ms CPU-Zeit beim Booten (gedrosselt). Das ist der
  Hauptgrund für das simulierte LCP von 3 s. Bei langsamem Netz kommt die Interaktivität entsprechend später.
- Severity: medium
- Proof: `grep -c` auf Markierungen einzelner Ansichten im Build:
  ```
  data-ppl-empty (PeopleFeed)   61:1  index:0  [guide]:0
  data-ice (Chat)               61:1
  data-scan-size (Flow)         61:1
  data-way-back (SavedStory)    61:1
  ```
  `.next/build-manifest.json` führt `489-…js` für `/`; das HTML von `/audio-twin/` lädt `61.…js` und `489-…js`
  (Netzwerklog und Lighthouse `network-requests`). Lighthouse `unused-javascript` „Est savings of 90 KiB" (Ratgeber),
  „84 KiB" (`/`).
- Fix: In `src/components/Shell.tsx` die Ansichten hinter dem Hash wie `LegalPage` per
  `dynamic(() => import('./Flow.tsx').then((m) => m.Flow), { ssr: false })` laden (Flow, EditFlow, Me, ProfilePage,
  SavedStory, KeyForm, MailAction, die Ansichten `Pulse` und `Peek`). Sie rendern ohnehin erst, wenn die Bühne steht
  (`view = stage ? route.view : null`, Shell.tsx:77), ein zusätzlicher Chunk-Request fällt also nicht ins erste Bild.
  `warmScan` in ein kleines eigenes Modul legen, das `scan.ts` erst per `import()` holt. Test: ein Build-Test (wie
  `test/content.test.ts` Dateien liest), der in den Chunks aus `build-manifest.json` für `/[guide]` und `/` die
  Markierung `data-ppl-empty` nicht finden darf; heute rot. Flow, Me und PeopleFeed werden von #119, #121, #122 und #133
  geändert, die Importzeilen in `Shell.tsx` nicht.

### FE-03 Jeder Wechsel zwischen den Reitern Twin, People, Nachrichten und Karte holt `/api/me` ein zweites Mal

- Where: `src/components/Shell.tsx:120` bis `:136`
  ```ts
  useEffect(() => {
    if (!sessionKey) return;
    …
    look();
    const timer = away ? setInterval(look, AWAY_MS) : undefined;
    document.addEventListener('visibilitychange', look);
    …
  }, [sessionKey, away, route.view]);
  ```
- Problem: Der Effekt soll den Punkt am eigenen Zeichen aktualisieren, solange man nicht auf „Meine Suche" ist
  (`away`). Weil `route.view` in den Abhängigkeiten steht, läuft `look()` aber bei jedem Hash-Wechsel, auch zwischen
  `#/me`, `#/people`, `#/messages` und `#/card`, wo `away` falsch ist und `Me.tsx` die Daten schon geladen hat. Die
  Antwort dient nur `waiting` (dort ausgeblendet, weil `away` falsch) und den Initialen.
- Why it matters: `GET /api/me` ist der teuerste Endpunkt (Abgleich O(N) je Anfrage, `00-context.md`). Jeder Reiterwechsel
  einer Person mit Karte erzeugt eine Anfrage, deren Ergebnis die Seite nicht braucht. Bei der Skalierung, um die es in
  #124 geht, zählt das mit.
- Severity: low
- Proof: Karte über `POST /api/entries` angelegt, Schlüssel in `localStorage`, dann Hash gewechselt
  (`/private/tmp/claude-501/s/958326891779/scratchpad/fe/me2.cjs`, mit Stacktrace je Fetch):
  ```
  --- to #/people   POST /api/me/people/, GET /api/me/
  --- to #/messages GET /api/me/
  --- to #/card     GET /api/me/
  ```
  Alle drei `GET /api/me/` kommen aus derselben Stelle im Shell-Code (`61.…js:246:114075`, minifiziert der Effekt oben).
- Fix: In `src/components/Shell.tsx` den Effekt nur für `away` laufen lassen und den Punkt beim Verlassen der Startreiter
  einmal aktualisieren, also `route.view` durch `away` allein ersetzen. Die Initialen kann `Me` über einen Setter im
  `AppContext` liefern, wenn es seine Daten hat. Test in `e2e/`: Anfragen auf `/api/me/` zählen, während man
  `#/people`, `#/messages`, `#/card` durchklickt; erwartet 0, heute 3.

### FE-04 `route.js` blockiert jedes Rendern und wird bei jedem Seitenaufruf neu validiert

- Where: `next.config.ts:28` bis `:29`
  ```ts
  // Not hashed and render-blocking: a changed rule must reach returning visitors at once, like the app's own code.
  { source: file('/route.js'), locale: false, headers: [NO_CACHE] },
  ```
  und `src/pages/_document.tsx`: `<script src="/route.js" />` im `<head>`.
- Problem: Eine dokumentierte Entscheidung (Kommentar oben und `public/route.js`). Ihr Preis: Weil die Datei keinen
  Hash im Namen trägt, braucht sie `no-cache`; der Browser stellt vor dem ersten Bild jedes Seitenaufrufs eine
  Rückfrage an den Server. Der Service Worker bedient die Datei nicht (`public/sw.js` behandelt nur `SHELL`,
  `/_next/static/` und `/fonts/`).
- Why it matters: Auf Mobilfunk kostet eine Rückfrage 100 bis 300 ms vor dem ersten Bild, bei jedem Besuch.
- Severity: low
- Proof: `curl -D -` auf `/route.js`: `cache-control: no-cache`. Lighthouse `render-blocking-insight` auf `/`:
  `/route.js`, 1441 Bytes, 306 ms.
- Fix: `scripts/prebuild.ts` schreibt die Datei zusätzlich als `/route.<sha256-8>.js` und eine kleine Konstante mit dem
  Namen, `_document.tsx` bindet diesen Namen ein, `next.config.ts` gibt ihm `IMMUTABLE`. Damit gilt die Absicht des
  Kommentars („must reach returning visitors at once") weiter, denn ein geänderter Inhalt bekommt einen neuen Namen.
  Test: ein Test, der prüft, dass die eingebundene Datei den Hash ihres Inhalts im Namen trägt.

### FE-05 Schriften unter festen Namen ein Jahr `immutable`

- Where: `next.config.ts:24` `{ source: file('/fonts/:path*'), locale: false, headers: [IMMUTABLE] },` mit
  `src/server/headers.ts`: `/** Files whose content never changes under the same name. */ export const IMMUTABLE …
  'public, max-age=31536000, immutable'`
- Problem: `public/fonts/anybody.woff2` und `figtree.woff2` haben keinen Hash im Namen. Ändert sich eine Datei (etwa
  weil eine neue Sprache Zeichen braucht, wie bei Polnisch und Türkisch, siehe `test/font.test.ts`), behalten
  wiederkehrende Besucher ein Jahr die alte. Der Service Worker legt `/fonts/` außerdem cache-first in die
  Build-Caches und trägt sie in neuere Builds mit (`sw.js`, `fromStatic`).
- Why it matters: Heute keiner, solange niemand die Dateien ändert (`git log` zeigt sie seit `66d5659` unverändert; für
  die Erweiterung kam eine neue Datei `anybody-ext.woff2`). Die Falle ist still: Fehlende Glyphen fielen erst bei
  Besuchern mit altem Cache auf.
- Severity: low
- Proof: `curl -D -` auf `/fonts/anybody.woff2`: `cache-control: public, max-age=31536000, immutable`.
- Fix: Entweder `ONE_WEEK` für `/fonts/` in `next.config.ts`, oder die Schriften über `src/styles/globals.css` per
  `url()` aus `src/` importieren, damit webpack sie mit Hash nach `/_next/static/media/` legt, und den Preload in
  `_document.tsx` daran anpassen. Test: ein Header-Test, der für Dateien ohne Hash im Namen kein `immutable` zulässt.

### FE-06 Neun tote CSS-Klassen

- Where: `src/styles/globals.css:491` `html:has(.reel)`, `:506` `.byline`, `:630` bis `:631` `.saved-count`, `:786`
  `.tab-head`, `:790` bis `:791` `.row-title`, `.people-row`, `:838` `.hi-count`, `:852` und `:925` bis `:926`
  `.twinscreen`, `:927` bis `:928` `.cue`
- Problem: Keine dieser Klassen kommt in `src/`, `public/route.js` oder `public/offline.*` vor, auch nicht als
  zusammengesetzter Name. `saved-count` und `twinscreen` verschwanden mit #59, #61 und #70 aus den Komponenten.
- Why it matters: Rund 1 KB im CSS jeder Seite und Regeln, die beim Lesen falsche Spuren legen.
- Severity: low
- Proof: Jede der 311 Klassen aus `globals.css` mit `grep -rwF` in `src/**/*.ts(x)`, `public/route.js`,
  `public/offline.*` gesucht. 17 ohne Treffer; davon werden `kind-*`, `t0` bis `t2` und `scan-ok` zusammengesetzt
  (`Story.tsx:117`, `Pulse.tsx:129`, `fields.tsx:17`). Die übrigen neun haben keinen Treffer. Kein offener PR führt sie
  wieder ein (`gh pr diff 133` geprüft).
- Fix: Die Regeln aus `src/styles/globals.css` löschen (bei `.plain, .twinscreen, .gate` nur den Selektor). Test in
  `test/`: jede Klasse in `globals.css` muss in `src/` oder `public/` vorkommen, mit einer kurzen Liste der
  zusammengesetzten Präfixe; heute rot.

### FE-07 `HomeDrop` meldet fünf Fenster-Listener bei jedem Rendern ab und wieder an

- Where: `src/components/HomeDrop.tsx:33` bis `:58`, Effekt ohne Abhängigkeitsliste:
  `}); // re-bound each render so `open` sees the current texts`
- Problem: `HomeDrop` rendert bei jeder Änderung des App-Kontexts (Puls-Antwort, `layout`-Tick nach jedem `resize`) neu.
  Jedes Mal werden `paste`, `dragenter`, `dragover`, `dragleave` und `drop` entfernt und neu gesetzt. Der Kommentar nennt
  den Grund (aktuelle Texte in `open`). `Flow.tsx:339` bis `:345` löst dieselbe Aufgabe schon mit `useEffectEvent` und
  einmaligem Binden.
- Why it matters: Kleine, aber unnötige Arbeit bei jedem Rendern der Startseite; Politur.
- Severity: low
- Proof: Code-Pfad: `Shell` → `AppContext` (`useMemo` mit `layout`, `site`) → `HomeDrop` → Effekt ohne Deps.
- Fix: In `src/components/HomeDrop.tsx` `open` in `useEffectEvent` legen und den Effekt mit `[]` binden, wie in
  `Flow.tsx`. Bestehender Test für das Ablegen auf der Startseite in `e2e/` bleibt grün.

## Checked and fine

- Sprach-Chunks: Jede Seite lädt genau einen `shell-<sprache>`-Chunk (Netzwerklog `/`, `/de/`, `/audio-twin/`). Die
  `texts-<sprache>`-Chunks für die Sprache des Twins sind in den Shell-Chunk eingerechnet (`push([[483,685],…])`), eine
  Doppel-Ladung gibt es nicht.
- Texterkennung: Weder Startseite noch Ratgeber fordern `/vendor/` an; das Vorladen auf `#/add` (Screenshot-Weg) und
  beim Hereinziehen von Dateien ist beabsichtigt und kommentiert (Ausnahme: FE-01).
- WebGL: `field.ts` stoppt die Schleife in versteckten Tabs (`onVisibility`), fängt Kontextverlust ab, `destroy()`
  entfernt alle Listener; Bühnen-Listener in `stage.ts` werden symmetrisch abgemeldet. Mit `--disable-webgl` laufen
  Startseite, `#/add?type`, `#/pulse` und Ratgeber ohne Fehler.
- CSP: 16 Ansichten und Seiten (`/`, `#/add`, `#/add?type`, `#/pulse`, `#/peek`, `#/compare`, `#/privacy`, `#/imprint`,
  `#/key`, `#/you?…`, `/pl/#/pulse`, `/tr/`, zwei Ratgeber, `/credits/`, 404) ohne `securitypolicyviolation` und ohne
  Skriptfehler. Kein `style=`-Attribut im Server-HTML; alle `style={…}` sitzen in Ansichten, die erst im Browser rendern.
- Caching: `/_next/static/` `immutable`, `sw.js` und Manifest `no-cache`, `/api/pulse` `max-age=0` im Browser und 300 s
  im Vercel-CDN (`PULSE_CACHE`, `api.ts:70`), `/api/health` `no-store`. Der Service Worker fasst `/api/*` und Anfragen
  mit `Authorization` nicht an, Seiten kommen network-first.
- Entwurf: Übersteht Neuladen sowie Zurück und Vor (getestet mit Playwright, Feld „Barcelona" blieb). Ein zweiter Tab
  beginnt leer, weil der Entwurf in `sessionStorage` liegt; so beschrieben in `draft.ts:52`. Beim Bearbeiten einer
  bestehenden Karte wird bewusst nichts gespeichert (`draft.ts:53`).
- Abfragen im Hintergrund: Chat (4 s) und Shell (60 s) pausieren in versteckten Tabs. `Me.tsx` fragt auch versteckt
  weiter (20 s mit offener Verbindung, 60 s allein), um den Tab-Titel zu zählen; das ist im Kommentar `Me.tsx:116`
  begründet.
- Listen: stabile Schlüssel (`m.id` im Chat, `p.pair` im Feed); nur `CountUp.tsx:9` nutzt den Index, für statische
  Wörter.
- Layout: keine festen Seitenhöhen, durchgehend `svh` und `clamp()`; CLS 0 in allen 20 Lighthouse-Läufen.
- `brand/mark.png` (12 KB für 30 × 25 px) ist im Code begründet (`Mark.tsx`) und wird eine Woche gecacht.

## Not verified

- Echte Geräte: Gemessen wurde nur mit Lighthouse-Simulation und CDP-Drosselung. Headless Chrome zeichnet die Szene in
  Software (Warnung „GPU stall due to ReadPixels"), die Kosten der WebGL-Szene auf einem echten Handy sind daher nicht
  gemessen.
- Neu-Rendern über `useLayoutTick` (`hooks.ts`): Chrome auf Android löst beim Ein- und Ausblenden der Adressleiste
  `resize` aus, und jeder Tick rendert alle `useApp()`-Verbraucher neu. Headless lässt sich die Adressleiste nicht
  nachstellen; wie oft das beim Scrollen geschieht, ist offen.
- Service Worker über zwei Deploys (alte Seite, neue Chunks): Dafür wäre ein zweiter Build nötig, der laut Auftrag
  verboten war.
- Live-Header auf Vercel: Geprüft wurde nur `next start` lokal.
- Formularschritt nach Neuladen: `newCardStep` liegt im Zustand der Shell und beginnt nach Neuladen bei 0. Der Ablauf
  wird von #121 und #133 umgebaut und wurde deshalb nicht weiter verfolgt.
