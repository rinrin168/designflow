#!/bin/sh
# Copies only the files the public website needs. Anything not listed here is not published.
set -eu
out="$1"
mkdir -p "$out/css" "$out/js" "$out/assets/fonts"
cp index.html review.html "$out/"
cp css/site.css css/product.css css/review.css "$out/css/"
cp js/main.js js/guides.js js/colour.js js/review.js js/check.js js/picker.js \
  js/workspace.js js/scan.js js/measure.js js/ai.js js/handoff.js "$out/js/"
cp assets/favicon.svg assets/apple-touch-icon.png assets/social-preview.png "$out/assets/"
cp assets/fonts/*.woff2 "$out/assets/fonts/"
