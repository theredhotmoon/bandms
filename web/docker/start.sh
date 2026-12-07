#!/bin/sh
set -e

API_BASE="${API_BASE:-http://backend}"
HTML=/usr/share/nginx/html

# When the `web_html` volume holds a previous build, Nginx starts FIRST and
# serves it while the new build is made, then the new one is swapped in under
# it. Every deploy recreates this container (deploy.yml, #40), and Nginx used
# to start only after the build: the public site answered 502 for the whole
# build, a minute or two per deploy.
#
# On an empty volume (the first start ever, or after `docker volume rm`)
# Nginx waits for the build, as it always did. Started early it would answer
# every URL with a bare 404 — worse than the 502 Caddy turns into its
# "We'll be back soon" page.
NGINX_PID=

# A restart keeps the container's /tmp, so a marker from a run that published
# and later crashed would otherwise tell the deploy this run did too.
rm -f /tmp/site-built

start_nginx() {
  nginx -g "daemon off;" &
  NGINX_PID=$!
}

# This shell is PID 1, not Nginx, and PID 1 ignores SIGTERM unless told
# otherwise. sh runs a trap only once the foreground command returns, so a
# `docker stop` during the build still waits out its 10 s; once the final
# `wait` below is reached it is immediate.
trap '[ -n "$NGINX_PID" ] && nginx -s quit && wait "$NGINX_PID"; exit 0' TERM INT

# Nginx serves $HTML/current, a symlink publish.sh swaps to a complete
# release in one rename. A volume from before that (Dec 2026) holds one
# flat build — the site's own /releases/ pages included — with `.published`
# once it was whole. That is moved into a release of its own here, in the
# same filesystem, so the first start on the new layout still has the
# previous site to serve. Without `.published` it is a partial flat publish,
# and is removed.
if [ ! -e "$HTML/current" ]; then
  if [ -f "$HTML/.published" ]; then
    echo "📦  Moving the previous build into the release layout…"
    mkdir -p "$HTML/.releases/previous"
    for entry in "$HTML"/* "$HTML"/.[!.]*; do
      [ -e "$entry" ] || continue
      case "$(basename "$entry")" in .releases|.published) continue ;; esac
      mv "$entry" "$HTML/.releases/previous/"
    done
    rm -f "$HTML/.published"
    ln -s .releases/previous "$HTML/current"
  else
    for entry in "$HTML"/* "$HTML"/.[!.]*; do
      [ -e "$entry" ] || continue
      [ "$(basename "$entry")" = .releases ] || rm -rf "$entry"
    done
  fi
fi

# `current` exists only once a whole build was published (the symlink is
# created after the copy), so it is the "there is a previous site" test.
if [ -f "$HTML/current/index.html" ]; then
  echo "🌐  Serving the previous build while the new one is made."
  start_nginx
else
  echo "🌐  No previous build to serve — the site is down until this build finishes."
fi

echo "⏳  Waiting for API at ${API_BASE}/api/health …"
MAX_ATTEMPTS="${HEALTH_MAX_ATTEMPTS:-60}"
attempt=0
until wget -qO- "${API_BASE}/api/health" > /dev/null 2>&1; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge "$MAX_ATTEMPTS" ]; then
    echo "✖  API at ${API_BASE}/api/health did not become ready after $((MAX_ATTEMPTS * 2))s." >&2
    exit 1
  fi
  sleep 2
done
echo "✅  API is ready."

# The image is the whole workspace (/repo), not just the site: the Astro build
# imports @bandms/rider-core from /repo/packages and resolves it through the
# root node_modules link. Build from the member directory, not the root.
cd /repo/web

echo "🔨  Building Astro site…"
# PUBLIC_THEME selects the theme baked into this build, PUBLIC_CARTO_KEY
# unlocks the map tiles, PUBLIC_GA_MEASUREMENT_ID is the GA4 property the
# consent banner loads once a visitor accepts. Astro only exposes PUBLIC_-
# prefixed vars to import.meta.env, so the names matter. All three are inlined
# into the client JS at build time, which is why a value change needs a
# rebuild and not just a restart.
#
# A failed build still exits the container (set -e), as it always has: the
# restart policy retries, and between attempts Nginx serves the previous
# build. That keeps visitors on a working site — and is exactly why the
# deploy must not trust "container is up" any more. It waits for the marker
# below instead, and fails loudly without it.
API_BASE="${API_BASE}" \
  PUBLIC_THEME="${PUBLIC_THEME:-}" \
  PUBLIC_CARTO_KEY="${PUBLIC_CARTO_KEY:-}" \
  PUBLIC_GA_MEASUREMENT_ID="${PUBLIC_GA_MEASUREMENT_ID:-}" \
  pnpm build

echo "📋  Publishing the new build…"
/docker/publish.sh

[ -n "$NGINX_PID" ] || start_nginx

# Only a running Nginx counts: one that died on a bad config would otherwise
# leave a "published" site that answers nothing. Give it a moment to fail.
sleep 1
if ! kill -0 "$NGINX_PID" 2>/dev/null; then
  echo "✖  Nginx is not running — the site is not being served." >&2
  exit 1
fi

# Lives in the container's own /tmp, not the volume, so a recreated container
# starts without it: "this container has published its build and serves it".
touch /tmp/site-built
echo "✅  Site published."

echo "🚀  Starting rebuild webhook…"
# Only now: a Rebuild press during the startup build would run two builds
# into one dist/.
node /docker/rebuild-webhook.cjs &

# Nginx exiting on its own ends the container, and the restart policy brings
# it back — the same contract as when Nginx was PID 1.
wait "$NGINX_PID"
