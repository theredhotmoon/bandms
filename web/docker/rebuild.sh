#!/bin/sh
# Rebuild the Astro site and hot-swap Nginx's static files.
# Called by rebuild-webhook.js on POST /rebuild.
set -e

API_BASE="${API_BASE:-http://backend}"

echo "[rebuild] Building Astro site..."
cd /repo/web
API_BASE="${API_BASE}" \
  PUBLIC_THEME="${PUBLIC_THEME:-}" \
  PUBLIC_CARTO_KEY="${PUBLIC_CARTO_KEY:-}" \
  PUBLIC_GA_MEASUREMENT_ID="${PUBLIC_GA_MEASUREMENT_ID:-}" \
  pnpm build

echo "[rebuild] Publishing to Nginx..."
# Nginx is live while this runs — publish.sh swaps bundles before pages and
# deletes last, and says why.
/docker/publish.sh

echo "[rebuild] Done."
