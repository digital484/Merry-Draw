#!/bin/bash
# Double-click to start MerryDraw on a Mac.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null; then echo "MerryDraw needs Node.js 22.13 or newer. Install the LTS version from https://nodejs.org, then open this file again."; read -r -p "Press Return to close."; exit 1; fi
[ -d node_modules/xlsx ] || npm install --omit=dev || { read -r -p "Setup needs the internet once. Press Return to close."; exit 1; }
export OPEN_URL_FILE="$(mktemp)"; (for _ in $(seq 40); do sleep .25; [ -s "$OPEN_URL_FILE" ] && open "$(cat "$OPEN_URL_FILE")" && rm -f "$OPEN_URL_FILE" && break; done) &
caffeinate -dims node server/index.js
