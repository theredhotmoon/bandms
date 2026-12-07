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
# Nginx is live while this runs — publish.sh copies into a release nothing
# serves yet and swaps it in with one rename, and says why.
#
# SIGTERM is ignored from here on, and the ignore is inherited by publish.sh
# and its rsync: the webhook's timeout is for a build that hangs, and by
# now the build is done — a publish cut short would throw a finished build
# away (the site itself stays on the previous release either way). The
# webhook still sends SIGKILL after its grace period, so a publish that
# hangs does not run forever.
trap '' TERM
/docker/publish.sh

echo "[rebuild] Done."
