# Audit: Barrierefreiheit (WCAG 2.2 AA) (2026-12-05, Commit e3e28d2, Quelltext gleich origin/main 0132d91)

## Zusammenfassung

Die Seite ist in den Grundlagen sorgfältig gebaut: jede Hash-Ansicht hat einen eigenen Titel und setzt den Fokus auf ihre Überschrift, Stories lassen sich anhalten, Dialoge holen den Fokus und geben ihn zurück, die Schrift über der WebGL-Szene bleibt dank Halo lesbar, und alle 117 Seiten der Sitemap haben die richtige Sprache, genau eine h1 und keine Sprünge in der Überschriftenfolge.
Die Lücken liegen dort, wo die Automatik nicht hinschaut. Bei 400 % Zoom (320 × 256 CSS-px) schneidet die Personenliste Namen und gemeinsame Artists ab. Eine neue Nachricht oder ein neues „Hi“ wird in den eigenen Ansichten nicht vorgelesen. Die Infopille im Kopf wechselt endlos, auch wenn „Ruhiger Hintergrund“ eingeschaltet ist. Das Guide-Menü im Fuß verdeckt Text und lässt sich nicht mit Escape schließen.
Zählung: 0 critical, 1 high, 2 medium, 8 low.

## Findings

### A11Y-01 Personenliste schneidet bei 400 % Zoom Namen, Grund und gemeinsame Artists ab
- Wo: `src/styles/globals.css:845` `.screen { … min-height: 100svh; scroll-snap-align: start; scroll-snap-stop: always; overflow: hidden; … }` und `src/styles/globals.css:865` `.person { … height: 100svh; box-sizing: border-box; padding: 4.6rem 1.4rem 6.6rem; }`
- Problem: Jede Person in `#/people` ist genau eine Fensterhöhe hoch und schneidet alles ab, was darüber hinausgeht. Bei 1280 × 1024 und 400 % Zoom (320 × 256 CSS-px) bleiben nach den 179 px Innenabstand nur 77 px. Der Reason-Satz, der Name samt Profil-Link und die gemeinsamen Artists liegen außerhalb der Fläche. Weil die Liste mit `scroll-snap-stop: always` einrastet, kann man auch nicht ein Stück weiterscrollen: Der nächste Bildschirm rastet ein und der Rest des ersten bleibt unsichtbar. Die Tastatur landet trotzdem auf dem abgeschnittenen Link „Lina“, also auf einem Element, das man nicht sieht. Im Querformat eines Telefons (844 × 390) und in einem flachen Desktopfenster (1280 × 400) fällt die Zeile mit den gemeinsamen Artists ebenfalls teilweise weg.
- Warum es zählt: Wer mit Zoom liest, sagt „Hi“ zu jemandem, dessen Namen und gemeinsame Musik er nicht sehen kann. Genau diese Angaben sind die Entscheidungsgrundlage der Ansicht. Damit sind 1.4.10 Reflow (AA) und 2.4.11 Focus Not Obscured (Minimum) (AA) verletzt.
- Schwere: high
- Beleg: `zoom2.cjs` im Scratch-Verzeichnis (Playwright, Ana-Schlüssel, `#/people`), Ausgabe:
  `400% of 1280x1024 .hero 74..244 inside | .who .reason 244..267 CUT by screen (0..256) | .who .name 275..309 CUT by screen (0..256) | .fshared 326..448 CUT by screen (0..256) | .rail 55..147 inside | screen overflow=hidden`
  Nach `feed.scrollBy(0, 120)` springt `scrollTop` auf 256, also auf den nächsten Bildschirm.
  `phone landscape … .fshared 326..438 CUT by screen (0..390)` und `desktop short … .fshared 326..438 CUT by screen (0..400)`.
  Der Fokuslauf mit dem offenen Suchschlüssel bei 320 × 256 (`flip.cjs`) springt auf `A. "Lina"`, dessen Kasten unterhalb des sichtbaren Bildschirms liegt. Bilder: `out/zoom-people.png`, `out/landscape-people.png`.
- Fix: In `src/styles/globals.css` für niedrige Fenster die feste Höhe aufheben, zum Beispiel `@media (max-height: 34rem) { .feed { scroll-snap-type: none; } .screen { overflow: visible; min-height: auto; } .person { height: auto; } }`. Das entspricht dem Muster, das `.screen.tall` schon hat. Test in `e2e/layout.spec.ts`: Bei 320 × 256 und bei 844 × 390 liegt der Kasten von `[data-person] .name` und `[data-person] .fshared` für die erste Person vollständig im Fenster, nachdem die Person in die Ansicht gescrollt wurde. Heute schlägt der Test mit `bottom 309 > 256` fehl.

### A11Y-02 Neue Nachricht und neues „Hi“ werden in den eigenen Ansichten nicht vorgelesen
- Wo: `src/components/Shell.tsx:116` `const away = Boolean(sessionKey) && !isHomeView(route.view);` und `src/components/Shell.tsx:202` `<span className="sr" role="status" data-waiting-live>{sessionKey && away && waiting > 0 ? t.chat.unread(waiting) : ''}</span>`. Dazu `src/components/HomeTabs.tsx:26` und `src/components/Messages.tsx:33`: Dort stehen Punkt und Badge „1 new“ ohne Live-Region.
- Problem: Die Statusmeldung im Kopf spricht nur, solange man außerhalb der eigenen Ansichten ist (`away`). In `#/me`, `#/people`, `#/messages` und `#/card` holt die Seite neue Nachrichten durch Polling und zeigt sie an: Die Liste bekommt „1 new“, der Tab bekommt den Punkt, der Titel bekommt „(1)“. Eine Live-Region ändert sich dabei nicht. Ein Screenreader bleibt also stumm, obwohl gerade der wichtigste Moment der App passiert.
- Warum es zählt: Blinde Nutzer erfahren nicht, dass ihr Twin geschrieben hat, solange sie in der Nachrichtenliste warten. Damit ist 4.1.3 Status Messages (AA) verletzt. Den umgekehrten Fall (andere Ansicht offen) deckt `e2e/a11y.spec.ts` ab, diesen nicht.
- Schwere: medium
- Beleg: `live.cjs` hat einen MutationObserver auf alle `[aria-live]`, `[role=status]`, `[role=alert]` und `[role=log]` gesetzt und `#/messages` mit Anas Schlüssel geöffnet. Danach hat Bea per API `POST /api/me/chat/` geschrieben (Status 200). Nach 25 s war das Ergebnis: `live []`, Titel `(1) Messages · My search · Wrapped Audio Twin`, Liste `button "Bea Hola Ana, here is Bea 1 new"`. Geprüft ist, dass keine offenen PRs (#119, #121, #122, #125) `data-waiting-live` oder eine Live-Region für ungelesene Nachrichten ändern.
- Fix: In `src/components/HomeTabs.tsx` eine `<span className="sr" role="status">` neben die Tabs setzen, die `t.chat.unread(unread)` zeigt, sobald `unread` steigt. Alternativ in `Shell.tsx` die Bedingung `away &&` nur für den Punkt behalten und die Statuszeile mit den Daten speisen, die `Me` beim Polling ohnehin lädt. Test in `e2e/a11y.spec.ts`: `#/messages` öffnen, den Twin per API schreiben lassen, die Uhr um 20 s vorspulen und erwarten, dass eine `[role=status]` in der Seite `en.chat.unread(1)` enthält.

### A11Y-03 Die Infopille im Kopf wechselt endlos, auch bei „Ruhiger Hintergrund“
- Wo: `src/components/Pulse.tsx:30-34`
  ```
  useEffect(() => {
    if (!many || prefersReducedMotion()) return;
    const timer = setInterval(() => setTurn((n) => n + 1), 3600);
  ```
  Dazu `src/styles/globals.css:123` `.eq i { … animation: eq 1.1s var(--ease) infinite alternate; }`.
- Problem: Auf der Startseite wechselt die Pille „73 waiting / 31 new in 24 h / 23 countries“ alle 3,6 s ohne Ende, und das Equalizer-Symbol daneben bewegt sich ohne Ende. Die Seite bietet mit „Ruhiger Hintergrund“ einen eigenen Schalter für WCAG 2.2.2. So steht es in `src/client/calm.ts:2`: „this is for everybody who has not set it there (WCAG 2.2.2: moving content can be paused)“. Dieser Schalter hält aber nur die Szene an. Pille und Equalizer laufen weiter. Anhalten lassen sie sich nur über die Systemeinstellung „Bewegung reduzieren“.
- Warum es zählt: Wer sich schnell ablenken lässt, kann die wechselnde Pille neben der Hauptaussage nicht abstellen, obwohl die Seite einen Schalter dafür verspricht. Damit ist 2.2.2 Pause, Stop, Hide (A) verletzt.
- Schwere: medium
- Beleg: `calm.cjs` hat „Calm background“ gedrückt (`aria-pressed=true`) und 9 s gewartet. Ausgabe: `pill texts over 9 s with calm on: [ '73 waiting', '31 new in 24 h', '23 countries' ]` und `running animations with calm on: [ 'eq on eq iter=Infinity', … ]`. Mit `reducedMotion: 'reduce'` stehen beide still (`multi.cjs motion`).
- Fix: In `NowPill` den Wert aus `calmStore` lesen (`useSyncExternalStore(calmStore.subscribe, calmStore.get)`) und den Timer auch bei `calm` nicht starten. In `globals.css` `.eq i` dort mit anhalten, wo die Szene still steht (eine Klasse auf `<html>`, die `calmStore` setzt). Test in `e2e/a11y.spec.ts`: Startseite öffnen, „Calm background“ drücken, die Uhr um 10 s vorspulen und erwarten, dass sich der Text von `.nowp` nicht ändert und `document.getAnimations()` keine Animation mit unendlicher Wiederholung enthält.

### A11Y-04 Das Guide-Menü im Fuß der Startseite verdeckt Text und schließt nicht mit Escape
- Wo: `src/styles/globals.css:414-417`
  ```
  main[data-view='home'] ~ .legal .legal-guides { position: absolute; … bottom: calc(100% + 0.4rem); … opacity: 0; … }
  main[data-view='home'] ~ .legal:has(:focus-visible) .legal-guides { opacity: 1; pointer-events: auto; }
  @media (hover: hover) { main[data-view='home'] ~ .legal:hover .legal-guides { opacity: 1; pointer-events: auto; } }
  ```
- Problem: Sobald der Zeiger über dem Fuß steht oder ein Fußlink den Fokus hat, legt sich ein 94 px hohes Menü über das Ende der Startseite. Am Seitenende verdeckt es die letzte FAQ-Antwort samt Link „Audio Twin not showing?“, und man kann nicht weiter scrollen. Escape lässt das Menü offen.
- Warum es zählt: Wer mit Lupe oder Zeiger liest, verliert die letzte Antwort, solange die Maus auf dem Fuß liegt, und kann das Menü nicht wegschicken. Damit ist 1.4.13 Content on Hover or Focus (AA, „dismissible“) verletzt.
- Schwere: low
- Beleg: `hover.cjs` (1280 × 800, ans Ende gescrollt) meldet: `menu box { y: 635.3, height: 94.4 }`, `text under the menu area: [ 'A.textlink "Audio Twin not showing?"' ]`, `after Escape, menu opacity 1`. Bild: `out/hover-focus.png`.
- Fix: In `globals.css` unter `main[data-view='home']` unten so viel Platz lassen, wie das Menü hoch ist (`padding-bottom` in Höhe von `.legal-guides`). Dann verdeckt das Menü nichts, und 1.4.13 verlangt kein Schließen. Alternativ in `Shell.tsx` bei Escape eine Klasse setzen, die das Menü versteckt, bis Zeiger oder Fokus den Fuß verlassen. Test in `e2e/layout.spec.ts`: am Seitenende den Fuß hovern und erwarten, dass `document.elementsFromPoint` im Kasten von `.legal-guides` kein Element aus `main` liefert.

### A11Y-05 Die versteckte Rückseite einer Person bekommt bei niedrigen Fenstern den Tastaturfokus
- Wo: `src/components/PeopleFeed.tsx:364` `<div className={flipped ? 'flipcard on' : 'flipcard'} aria-hidden={!flipped} data-back>` und `src/styles/globals.css:918` `.flipcard { … overflow-y: auto; … opacity: 0; pointer-events: none; … }`
- Problem: Die Rückseite ist unsichtbar (`opacity: 0`) und für Screenreader versteckt (`aria-hidden="true"`). Bei 320 × 256 CSS-px läuft ihr Inhalt über, sie wird zu einem Scroll-Container, und Chromium macht solche Container fokussierbar. Die Tabulatortaste landet deshalb nach „Say hi“ auf einem unsichtbaren, stummen Element, und zwar einmal pro Person.
- Warum es zählt: Tastaturnutzer sehen keinen Fokus und Screenreader sagen nichts. Damit sind 2.4.7 Focus Visible (AA) und 4.1.2 Name, Role, Value (A) verletzt (ein fokussierbares Element in `aria-hidden`).
- Schwere: low (tritt nur bei sehr niedrigen Fenstern auf, also bei 400 % Zoom; bei 844 × 390 und 640 × 400 nicht)
- Beleg: `flip.cjs` mit 320 × 256 und dem offenen Suchschlüssel: `SUMMARY. "More"`, dann `DIV.flipcard [IN aria-hidden] "Lina is looking for this twi"`. Mit Anas Schlüssel geschieht dasselbe nach jedem `BUTTON.rail-btn hi`.
- Fix: In `PeopleFeed.tsx` `inert={!flipped}` auf das `div.flipcard` setzen, oder in `globals.css` `.flipcard:not(.on) { visibility: hidden; }`, mit einer Verzögerung im Übergang, damit die Dreh-Animation bleibt. Test in `e2e/a11y.spec.ts`: bei 320 × 256 zwanzigmal Tab in `#/people` und erwarten, dass `document.activeElement.closest('[aria-hidden="true"]')` nie zutrifft.

### A11Y-06 Grauer Text in der hervorgehobenen Zeile des Finder-Vergleichs: 4,16:1
- Wo: `src/styles/globals.css:517` `.finders-table .seen { … color: var(--mute); font-size: 0.75rem; … }`, `:525` `.finders-table td::before { content: attr(data-label); … color: var(--mute); font-size: 0.74rem; }` und `:518` `.finders-table tr.us { background: var(--raise); }`
- Problem: In der eigenen Zeile („us“) steht `#8a8a8a` auf `#2a2a2a`, das ergibt 4,16:1 bei 12 px. Betroffen ist „Read 5 December 2026“ und auf dem Telefon zusätzlich jede Spaltenbeschriftung („Languages“ …), in allen neun Sprachen.
- Warum es zählt: Kleine graue Schrift unter 4,5:1 ist für Menschen mit eingeschränktem Sehen schwer lesbar. Damit ist 1.4.3 Contrast (Minimum) (AA) verletzt.
- Schwere: low
- Beleg: `fin.cjs` meldet `SPAN.seen "Read 5 December 2026" color=rgb(138, 138, 138) bg=rgb(42, 42, 42) size=12px` und auf dem Telefon `before content="Languages" color=rgb(138, 138, 138) size=11.84px`. Kontrast selbst berechnet: `#8a8a8a`/`#2a2a2a` = 4,16:1.
- Fix: In beiden Regeln `var(--dim)` statt `var(--mute)` (`#b3b3b3`/`#2a2a2a` = 6,85:1). Test: In `e2e/layout.spec.ts` für `/audio-twin-finders-compared/` die berechnete Farbe von `tr.us .seen` gegen den Hintergrund rechnen und mindestens 4,5 erwarten.

### A11Y-07 Leere Navigation im Kopf, mit demselben Namen wie der Marken-Link
- Wo: `src/components/Shell.tsx:187-189`
  ```
  <nav className="bar-nav" aria-label="Wrapped Audio Twin">
    {shown === 'home' && !sessionKey && <a className="bar-link" href="#/key">{t.haveKey}</a>}
  </nav>
  ```
- Problem: In jeder Ansicht außer der Startseite ohne Schlüssel (also in allen Hash-Ansichten, auf Ratgebern und mit Karte) ist die Navigation leer. Der Screenreader bietet in der Landmarkenliste „Wrapped Audio Twin, Navigation“ an, und dort steht nichts. Direkt daneben heißt der Marken-Link genauso.
- Warum es zählt: Landmarken-Navigation führt ins Leere, und zwei Ziele mit gleichem Namen verwirren. Damit ist 1.3.1 Info and Relationships (A) betroffen.
- Schwere: low
- Beleg: `ariaSnapshot()` von `#/me` und `#/people` (`back.cjs`): `- banner: - navigation "Wrapped Audio Twin"` ohne Kinder, dann `- link "Wrapped Audio Twin"`.
- Fix: In `Shell.tsx` das `<nav>` nur rendern, wenn der Link darin steht. Steht es aus Layoutgründen im Grid (`grid-template-columns: 1fr auto 1fr`), dann ein `<div>` ohne Rolle rendern und das `<nav>` nur mit Inhalt. Test in `e2e/a11y.spec.ts`: In `#/me` hat jede `page.getByRole('navigation')` mindestens einen Link.

### A11Y-08 Der Rang „#1“ in der Personenliste wird als „Nummernzeichen 1“ gelesen
- Wo: `src/components/PeopleFeed.tsx:332` `{rank > 0 && <p className="rank" data-rank aria-label={t.topPlace(rank)}>#{rank}</p>}`
- Problem: `aria-label` auf einem `<p>` (Rolle `paragraph`) ist nach ARIA 1.2 nicht erlaubt, und Chromium ignoriert es. Der Baum zeigt `paragraph: "#1"` statt „Platz 1“.
- Warum es zählt: Die Rangangabe, die die Seite eigens übersetzt hat, kommt nie an. Damit ist 4.1.2 Name, Role, Value (A) betroffen.
- Schwere: low
- Beleg: `ariaSnapshot()` von `#/people` mit dem offenen Suchschlüssel (`open.cjs`): `- paragraph: "#1"`.
- Fix: `<p className="rank" data-rank><span aria-hidden="true">#{rank}</span><span className="sr">{t.topPlace(rank)}</span></p>`. Test: Das Aria-Snapshot von `[data-person]` enthält `en.topPlace(1)`.

### A11Y-09 Zahlen und ihre Überschriften sind getrennt: „countries are in.“ ohne Zahl
- Wo: `src/components/Pulse.tsx:110-114`
  ```
  <Moment … className="m-places" aria-labelledby="pulse-where">
    <CountUp to={stand.countries} locale={locale} run={seen} />
    <Words as="h2" className="say" id="pulse-where" text={t.state.inPlaces} />
  ```
  Dasselbe Muster gilt für die Kartenzahl (h2 „cards are looking for their twin right now.“).
- Problem: Die Zahl ist ein eigener Absatz, die Überschrift und der Name der Region tragen sie nicht. Wer über Überschriften oder Landmarken springt, hört „countries are in.“ und „cards are looking for their twin right now.“ ohne Zahl. Das betrifft die Startseite und `#/pulse`.
- Warum es zählt: Die Aussage des Abschnitts ist ohne die Zahl sinnlos. Damit sind 1.3.1 Info and Relationships (A) und 2.4.6 Headings and Labels (AA) betroffen.
- Schwere: low
- Beleg: `ariaSnapshot()` der Startseite (`tab.cjs`): `- paragraph: "73"`, `- heading "cards are looking for their twin right now." [level=2]`, `- region "countries are in.": - paragraph: "23" - heading "countries are in." [level=2]`.
- Fix: Der Zahl eine `id` geben und `aria-labelledby="<zahl-id> pulse-where"` am `Moment` setzen. Zusätzlich die Zahl als `sr`-Text in die h2 aufnehmen (die sichtbare `CountUp` bleibt `aria-hidden`, damit das Hochzählen nicht vorgelesen wird). Test: In `e2e/a11y.spec.ts` hat die Region `.m-places` einen Namen, der die Zahl der Länder enthält.

### A11Y-10 Zurück zur Startseite lässt den Fokus auf `body`
- Wo: `src/components/Shell.tsx:153-158` (bei einem Wechsel der Ansicht wird nur `scrollTo(0, 0)` aufgerufen). Die Ansichten setzen den Fokus selbst über `useStepFocus`/`titleRef`, die Startseite tut das nicht.
- Problem: Alle Hash-Ansichten setzen beim Öffnen den Fokus auf ihre h1. Wer aber mit „Back“ (`#/`) oder dem Browser-Zurück von `#/key`, `#/pulse`, `#/imprint` zurückkehrt, hat den Fokus auf `body`. Der Screenreader sagt nichts außer dem neuen Titel.
- Warum es zählt: Nach dem Zurück fehlt die Bestätigung, wo man ist. Das ist uneinheitlich zu allen anderen Wechseln (2.4.3 Focus Order (A)). Die nächste Tab-Taste landet immerhin sinnvoll auf „Choose screenshots“.
- Schwere: low
- Beleg: `home-back.cjs`: `#/key -> link Back: before=H1.title "Back with your link" | after hash=#/ … focus=BODY`. Dasselbe gilt für `#/pulse`, `#/imprint` und für das Browser-Zurück.
- Fix: In `Shell.tsx` im vorhandenen `useLayoutEffect` beim Wechsel zu `shown === 'home'` (nur wenn vorher eine Ansicht offen war) die h1 der Startseite fokussieren (`tabIndex={-1}`, `preventScroll`). Test in `e2e/a11y.spec.ts`: `#/key` öffnen, „Back“ drücken und erwarten, dass `main h1` den Fokus hat.

### A11Y-11 Leere Eingabefelder haben nur eine Linie mit 1,45:1
- Wo: `src/styles/globals.css:211` `border: 0; border-bottom: 1px solid var(--rule);` mit `--rule: var(--line)` = `#3a3a3a` (`:32`) auf `--stage` `#1f1f1f`
- Problem: Felder sind „wie Zeilen auf der Karte“, ohne Rahmen. Die einzige Kennzeichnung eines leeren Felds ist die 1-px-Linie mit 1,45:1. Mehrere Felder haben keinen Platzhalter, etwa `#f-claim-place` („Close to“) und `#f-claim-age` („Age“) in `#/add`, „About you“ in `#/card` und „The other person’s link or code“ in `#/compare`. Dort ist nicht zu erkennen, wo man tippen kann.
- Warum es zählt: Menschen mit geringem Kontrastsehen finden das Feld nicht, nur das Label. Damit ist 1.4.11 Non-text Contrast (AA) verletzt: Die Grenze ist hier die visuelle Information, die das Bedienelement erkennbar macht. Der Fokuszustand selbst ist ausreichend: Lavendel gegen die Linie ergibt 4,89:1, und die Linie wird doppelt so dick.
- Schwere: low
- Beleg: Kontrast berechnet: `#3a3a3a`/`#1f1f1f` = 1,45:1. Das Aria-Snapshot von `#/add?type` (`add.cjs`) zeigt `combobox "Close to (optional)"` und `textbox "Age (optional)"` ohne `/placeholder`.
- Fix: In `globals.css` die ruhende Linie der `.input` auf mindestens 3:1 heben, zum Beispiel `#6e6e6e` (3,23:1). Im Fokus bleibt die 2-px-Linie in `--who`, damit der Wechsel weiter sichtbar ist. Test: In `e2e/layout.spec.ts` die berechnete `border-bottom-color` von `#f-claim-age` gegen `#1f1f1f` rechnen und mindestens 3 erwarten.

### Von offenen PRs abgedeckt
- Im Formular `#/add` sind „Save and start searching“ und „Skip“ auf dem letzten Schritt deaktiviert, solange Angaben fehlen. Sie sind dann nicht fokussierbar, und der erklärende Satz ist mit keinem Feld verbunden. `aria-invalid` setzt `fields.tsx` nur bei `mark === 'check'`. Abgedeckt durch #121: Die Eingabe läuft dort auf einem Bildschirm, jedes abgelehnte Feld wird benannt und fokussiert (`document.getElementById(fieldId(problem.path))?.focus()`).

## Geprüft und in Ordnung
- Skip-Link ist der erste Tab-Stopp, wird sichtbar und springt zu `main#main` (`tab.cjs`, alle Ansichten).
- Jede Hash-Ansicht hat einen eigenen `<title>` und setzt den Fokus auf ihre h1: `#/me`, `#/messages`, `#/card`, `#/add`, `#/key`, `#/compare`, `#/pulse`, `#/peek`, `#/imprint`, `#/privacy` und `#/p/…` (`views.cjs`, `card.cjs`). `#/people` fokussiert die Liste, die die Pfeiltasten bedient.
- Story nach dem Login: Der Fokus liegt auf „Next“, Enter führt bis „Yes, connect us“, die Antwort hält den Fokus in der Story, Escape schließt sie und setzt den Fokus auf die h1 (`live.cjs`). „Pause“ ist 59 × 30 px groß und per Tastatur erreichbar.
- Wenn der Twin Ja sagt, während die Seite offen ist, öffnet das nächste Polling (20 s) die Story, und der Text wird über `aria-live="polite"` vorgelesen (`live.cjs`).
- Chat und „Hi“-Dialog: Der Fokus geht hinein, Escape schließt, der Fokus kehrt zurück (bestehende Tests in `e2e/a11y.spec.ts`, Ablauf hier nachgestellt).
- Fokusring: `:focus-visible` mit 2 px in der Story-Farbe plus dunklem Halo ist auf allen Tab-Stopps vorhanden. Versteckte Datei-Inputs zeigen ihn über `:focus-within` am Label (`card.cjs`, `add.cjs`).
- Shift+Tab rückwärts durch Start, FAQ, `#/me` und `#/card` bei 1280, 412 und 320 px: Kein fokussiertes Element verschwindet unter dem festen Kopf oder der Tab-Leiste (`obscure.cjs`; die Treffer auf der FAQ waren umbrochene Inline-Links, also Messfehler).
- Kontrast über der WebGL-Szene (Swiftshader-GPU, 10–12 Frames je Ansicht, Hintergrund ohne Textfarbe, aber mit Text-Halo gemessen): Der Median liegt überall über der Schwelle. Den knappsten Wert hat „How the search is going“ bei 320 px mit 5,06:1 (Median), lokal am hellen Ring 3,3:1 (90. Perzentil). Die Story-Folien messen ohne Befund (`contrast2.cjs`).
- `prefers-reduced-motion: reduce`: Szene, Stories, Pille und Zähler stehen still. Auf Start, Ratgebern und allen Ansichten ändern sich in 2 s 0 Pixel (`multi.cjs motion`). Nichts blinkt.
- Zielgrößen auf Pixel 7 und 320 px: Alles ist mindestens 24 × 24 groß. Ausnahme ist der GitHub-Link mit 15 × 44, der die Abstandsregel erfüllt, weil der 24-px-Kreis weder „Privacy“ (endet bei x = 315) noch „Calm background“ (beginnt bei y = 786) berührt (`foot.cjs`).
- Reflow bei 320 px Breite und 320 × 256: Außerhalb der Personenliste gibt es keine horizontale Scrollleiste und keinen abgeschnittenen Inhalt (`multi.cjs reflow`). Text-Spacing-Override (1.4.12) auf Start, `/de/`, `#/add`, `#/me`, Story, `#/people`, `#/card` und dem Finder-Vergleich: nichts geht verloren (`spacing.cjs`, `tcard.cjs`).
- Sprache: Alle 117 Seiten der Sitemap haben das richtige `lang`, genau eine h1 und keine Sprünge in der Überschriftenfolge. Kein Bild ist ohne `alt`, kein Linktext führt zu zwei Zielen (`guides.cjs`). Die Optionen der Sprachwahl tragen `lang`.
- Formular-Labels: Jedes Feld hat ein `<label for>`, Hinweise hängen über `aria-describedby`. Monat und Jahr stehen in einer `fieldset`-Gruppe.
- Das versteckte Guide-Menü der Startseite wird beim Tabben sichtbar, sobald einer seiner Links den Fokus hat.

## Nicht verifiziert
- Sprachwahl im Fuß (`Shell.tsx`, `onChange` → `location.assign`): Unter Windows (Chrome, Edge) und in Firefox ändert eine Pfeiltaste auf einem geschlossenen `<select>` sofort den Wert. Das würde ohne Bestätigung die Seite wechseln (3.2.2 On Input). Im Headless-Chromium und WebKit auf macOS öffnet die Pfeiltaste nur die Liste, und Firefox ist hier nicht installiert. Deshalb ist das nicht nachgewiesen.
- Echte Screenreader (VoiceOver, TalkBack, NVDA): geprüft wurde der Accessibility-Baum von Chromium und die Änderungen an Live-Regionen, nicht die tatsächliche Ansage.
- Kontrast über der Szene auf echter GPU: Swiftshader rendert mit etwa 3 fps. Gemessen wurden 10–12 Frames je Ansicht, nicht jeder Frame. Die hellsten Phasen von Ring und Flood können fehlen.
- Screenshot-Scan (Texterkennung) und Foto-Upload mit echtem Dateidialog: Der Dateidialog lässt sich headless nicht bedienen, geprüft sind nur Fokus und Label der Inputs.
- Installieren-Button der PWA: Er erscheint headless nicht (kein `beforeinstallprompt`).
- Zoom in iOS Safari und Android-Systemschrift: Nachgestellt nur über die Fenstergröße (320 × 256 = 400 % von 1280 × 1024), nicht über echte Seitenzoom- oder Schriftgrößen-Einstellungen.
