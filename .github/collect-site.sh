#!/bin/sh
# Copies only the files the public website needs. Anything not listed here is not published.
set -eu
out="$1"
mkdir -p "$out/css" "$out/js" "$out/assets/fonts"
cp index.html "$out/"
cp css/site.css css/product.css "$out/css/"
cp js/main.js js/guides.js js/colour.js js/review.js js/check.js js/picker.js "$out/js/"
cp assets/favicon.svg assets/apple-touch-icon.png assets/social-preview.png "$out/assets/"
cp assets/fonts/*.woff2 "$out/assets/fonts/"
