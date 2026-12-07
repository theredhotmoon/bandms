#!/bin/sh
# Publish a finished Astro build into the directory Nginx serves.
#
# Nginx is live while this runs — at container start it is already serving
# the previous build from the `web_html` volume, and the admin's Rebuild
# button runs this under a live site too. So the swap must never leave a
# page that asks for something that is not there yet:
#
#   1. Copy the new hashed bundles (`_astro/`) first and delete nothing.
#      A page from the old build keeps finding its own bundles; a page from
#      the new one finds its bundles before it is itself in place.
#   2. Then copy everything and remove what the new build no longer has,
#      deletions last (`--delete-delay`), so an old page served mid-copy
#      still finds its old bundles until the very end.
#
# `--delete` is not optional: a page whose module was switched off must stop
# being served ("a disabled module unbuilds its pages"). A plain `cp -r`
# merged, and kept such pages alive for months — see CLAUDE.md. Never
# `rm -rf` the served root first: that 404s every URL for the length of the
# copy, and leaves no site at all if the copy dies (it has, on a full disk).
#
# Shared by start.sh and rebuild.sh so the two publish paths cannot drift.
#
# `.published` is written last and removed first: start.sh serves the volume
# early only when it is there, so a publish cut short (a stop, a full disk)
# is never mistaken for a whole build on the next start.
set -e

SRC=/repo/web/dist/
DST=/usr/share/nginx/html/

rm -f "${DST}.published"

if [ -d "${SRC}_astro" ]; then
  rsync -a "${SRC}_astro/" "${DST}_astro/"
fi

rsync -a --delete-delay "$SRC" "$DST"

touch "${DST}.published"
