#!/bin/sh
# Publish a finished Astro build into the directory Nginx serves.
#
# Nginx serves `$ROOT/current`, a symlink to one complete build under
# `$ROOT/.releases/`. A publish copies the new build into a release directory
# of its own, which nothing serves yet, and then swaps the symlink with one
# rename(2) — atomic, so every request sees one whole build or the other.
#
# It used to rsync into the live tree, file by file. For those seconds a new
# page could be served before a page it links to was copied (a new concert's
# listing before the concert's own page). A race test hit that on 72 of 229
# requests; with the swap, none.
#
# `.releases`, with the dot: the site has pages of its own under /releases/.
#
# Unchanged files are hard-linked from the live release, matched by content
# (`--checksum`: every build writes every file afresh, so size and mtime
# never match). `--no-times` too, because rsync links only a file whose
# preserved attributes all match, and the build's mtimes never do — a
# fresh mtime means nothing here, every file is rewritten on every build. A
# publish costs the changed files, not a second copy of the site. That is
# safe because rsync never writes a file in place.
#
# The previous build's own `_astro/` bundles are linked into the new release
# too, for one more publish: a page fetched just before the swap still asks
# for them afterwards, and without them it renders unstyled or its islands
# never load. `<id>.assets` lists a release's own bundles, so what is carried
# over is one build's, never an ever-growing pile.
#
# A page a build no longer has (a switched-off module: "a disabled module
# unbuilds its pages") is simply absent from the new release.
#
# Shared by start.sh and rebuild.sh so the two publish paths cannot drift.
set -e

SRC=/repo/web/dist/
ROOT=/usr/share/nginx/html
RELEASES="$ROOT/.releases"

mkdir -p "$RELEASES"
live=""
[ -L "$ROOT/current" ] && live="$ROOT/$(readlink "$ROOT/current")"

# A publish that died (a full disk, a SIGKILL) left a partial release behind.
# Clear those first, or each failed attempt eats the space the next needs.
for entry in "$RELEASES"/*; do
  [ -e "$entry" ] || continue
  case "$entry" in "$live" | "$live.assets") continue ;; esac
  rm -rf "$entry"
done

id="$(date +%Y%m%d-%H%M%S)-$$"
new="$RELEASES/$id"

if [ -n "$live" ] && [ -d "$live" ]; then
  rsync -a --no-times --checksum --link-dest="$live/" "$SRC" "$new/"
  if [ -f "$live.assets" ]; then
    rsync -a --ignore-existing --files-from="$live.assets" --link-dest="$live/" "$live/" "$new/"
  fi
else
  rsync -a "$SRC" "$new/"
fi
(cd "$SRC" && find _astro -type f 2>/dev/null) > "$new.assets" || true

rm -f "$ROOT/current.next"
ln -s ".releases/$id" "$ROOT/current.next"
mv -fT "$ROOT/current.next" "$ROOT/current"

# The site is live on the new release; tidying up must not report a failure
# for a publish that worked.
for entry in "$RELEASES"/*; do
  case "$entry" in "$new" | "$new.assets") continue ;; esac
  rm -rf "$entry" || echo "publish: could not remove $entry" >&2
done
