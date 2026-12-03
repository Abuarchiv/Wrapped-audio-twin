# Wrapped Audio Twin brand book

The visual system for everything Wrapped Audio Twin shows, sends or prints: the website, emails, share cards and link previews.
It follows the visual language of Spotify Wrapped 2026 (dark stage, liquid thermal colour, wide type, one colour per story) without using any Spotify asset.

Open the book:

```sh
python3 -m http.server 4180      # in the repo root
open http://localhost:4180/brand/
```

A server is needed because browsers block fonts loaded from `file://`.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The brand book: idea, mark, colour, type, liquid field, story frame, components, motion, voice, templates, distance from Spotify, checklist. |
| `tokens.css` | Design tokens and type roles. Same values as `:root` in `public/styles.css`; change both together. |
| `assets/liquid.svg` | Still of the liquid field (the live version is `public/field.js`). |
| `assets/mark.svg` | The mark in ink, for anything that cannot inline SVG. |
| `templates/share-card.html` | 1080 × 1920 story card. |
| `templates/twin-card.html` | 1080 × 1920 collectible card. |
| `templates/og.html` | 1200 × 630 link preview. |
| `templates/email.html` | Transactional email, 600 px, tables and inline styles. |
| `templates/email-band.html` | Source of the email header image. |
| `export.sh` | Renders all of the above to `exports/` with headless Chrome. |

## Filling a template

Every element with `data-slot="key"` takes the value of `?key=` from the address (`templates/fill.js`, text only):

```
templates/share-card.html?chapter=twin&kicker=Your%20twin&place=Lima,%20Peru&age=29&sign=Leo&listens=Mornings&joined=March%202017
templates/twin-card.html?name=Lima&match=Both%20ways&checked=2,031
templates/og.html?say=Find%20your%20Spotify%20Audio%20Twin.
```

`chapter` is one of `you` (lime), `twin` (coral), `match` (turquoise), `proof` (lavender).

The email uses `{{placeholders}}` instead (email clients run no script); the list is at the top of `templates/email.html`.
Host `exports/email-band.png` and `exports/mark-ink.png` and pass their folder as `{{asset_base}}`.
Emails never contain data from a card.

## Exporting

```sh
python3 -m http.server 4180 &    # repo root
sh brand/export.sh
```

Writes `share-card.png`, `share-card-twin.png`, `twin-card.png`, `og.png`, `email-band.png` (2×) and `mark-ink.png` (2×) to `brand/exports/`.

## Fonts and licences

Anybody and Figtree ship in `public/fonts/` under the SIL Open Font License 1.1. Code in this folder is Apache-2.0 like the rest of the repo.
Wrapped Audio Twin is an independent fan project and is not affiliated with Spotify. See chapter 11 of the book before using Spotify's name.
