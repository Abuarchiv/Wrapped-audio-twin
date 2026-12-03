#!/bin/sh
# Renders every template to brand/exports/ with headless Google Chrome.
# Start a server in the repo root first:  python3 -m http.server 4180
# Then:  sh brand/export.sh           (CHROME=... or BASE=... to override)
set -e
CHROME=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
BASE=${BASE:-http://localhost:4180/brand}
OUT=$(dirname "$0")/exports
mkdir -p "$OUT"

shot() { # file  width,height  path  [scale]  [extra flag]
  "$CHROME" --headless=new --hide-scrollbars --virtual-time-budget=4000 --force-device-scale-factor="${4:-1}" $5 \
    --window-size="$2" --screenshot="$OUT/$1" "$BASE/$3" 2>/dev/null
}

shot share-card.png      1080,1920 'templates/share-card.html'
shot share-card-twin.png 1080,1920 'templates/share-card.html?chapter=twin&kicker=Your%20twin&place=Lima,%20Peru&age=29&sign=Leo&listens=Mornings&joined=March%202017'
shot twin-card.png       1080,1920 'templates/twin-card.html'
shot og.png              1200,630  'templates/og.html'
shot email-band.png      600,180   'templates/email-band.html' 2
shot mark-ink.png        30,25     'assets/mark.svg' 2 --default-background-color=00000000
echo "Exported to $OUT"
