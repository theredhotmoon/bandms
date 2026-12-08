# Docker and web container

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

## `web` container: nav links redirect to port 80 after rebuild

**Symptom:** Clicking any nav link (e.g. `/concerts`) on `localhost:4322` redirects to `http://localhost/concerts/` (port 80, the Vue SPA).

**Root cause:** `try_files $uri $uri/ ...` makes Nginx issue a **301 permanent redirect** to add a trailing slash (e.g. `/concerts` → `Location: /concerts/`). Nginx builds the Location with `$host` (no port), so `localhost:4322` becomes `localhost` — redirecting to port 80 (the Vue SPA). Worse, browsers cache 301s forever, so clearing Nginx config alone doesn't help once a browser has seen the bad redirect.

**Fix (already applied):** `try_files $uri $uri/index.html $uri.html =404;` in `web/docker/nginx.conf`. This serves `concerts/index.html` directly for both `/concerts` and `/concerts/` — **no redirect is issued at all**, so there is nothing to cache. The `absolute_redirect off;` directive is kept as a defence-in-depth guard.

**If the browser still redirects after rebuilding:** The old 301 is cached. Open an incognito window or clear site data for `localhost:4322` in DevTools → Application → Storage.

**Do not change `try_files` back to `$uri/`.** The direct `$uri/index.html` lookup is strictly better for static SSG output.

**Every `try_files` also needs a `=404` terminator.** Without one, the last
parameter is a *fallback* — an internal redirect back into the same `location`,
which loops until Nginx gives up with a 500 (`rewrite or internal redirection
cycle`) whenever the target page was never built. This has bitten the token
routes twice: `/rider/` (fixed in #23) and both `/newsletter/` blocks. The
correct shape for a token route is:

```nginx
try_files $uri $uri/index.html /rider/index.html =404;
```

The shell page is then an ordinary file check and `=404` ends the chain.

## `make fresh` kills Passport clients — must follow with `make passport`

**Symptom:** All API calls that require a Bearer token return 401 after running `make fresh`.

**Root cause:** `make fresh` runs `migrate:fresh --seed` which wipes the `oauth_clients` table. The backend container's entrypoint only creates Passport clients on first startup (when `CLIENT_COUNT = 0`). Reusing the already-running container means the entrypoint never re-runs.

**Fix:** Always run `make passport` immediately after `make fresh`.
`rebuild.sh --fresh-db` handles this automatically — only `make fresh` (direct) does not.

## Public site shows stale content after admin changes

**Symptom:** You add/edit a concert, release, or post in the admin, but the public site (`localhost:4322`) still shows the old data.

**Root cause:** The Astro SSG build runs once at container startup (`web/docker/start.sh`). It fetches all API data at that moment and bakes it into static HTML. The container does not watch for changes.

**Fix:** `docker compose restart web` — this re-runs `start.sh`, re-fetches all data, and rebuilds the static site. No image rebuild needed. The old content keeps being served until the new build is published (`✅  Site published.` in `docker logs bandms_web`), so a page checked mid-build is still the old one.

## `docker compose build web` does NOT rebuild the Astro site

**Symptom:** You run `docker compose build web` expecting the public site to reflect new content or source changes, but nothing changes.

**Root cause:** The Astro SSG build happens inside `start.sh` at container *startup*, not at image build time. `docker compose build` only rebuilds the Node.js image layers. The site is only rebuilt when the container starts.

**Fix:** Always follow a `build` with `docker compose up -d web` (which recreates and starts the container, triggering `start.sh`). Or just use `docker compose restart web` for content-only refreshes.

## `docker compose restart web` runs the **image's** source, not yours

**Symptom:** you edit a file under `web/src`, `docker compose restart web`, watch
the Astro build run to completion in the logs — and the site serves the old
behaviour. Nothing errors. Editing again and restarting again changes nothing.

**Root cause:** the `web` service has **no bind mount**; `web/` is copied into the
image at build time. `start.sh` does re-run `astro build` on every start, which is
what makes this convincing — but it builds the *baked* copy. A restart can only
ever rebuild the source the image already holds.

**This is the more dangerous half of the `build`-doesn't-rebuild footgun above.**
That one leaves you with stale *content*; this one leaves you verifying stale
*code* — including reverting a fix, restarting, seeing a test still pass, and
concluding the fix was unnecessary. Both directions of a fail/pass check can be
wrong at once.

**Fix:** rebuild the image, then recreate:

```bash
docker compose build web && docker compose up -d web
```

**Confirm the new code is actually being served** before trusting a result — the
asset hash changes when the source does. **Wait for the build first:** the
container serves the *previous* build from its volume while it makes the new
one, so a curl straight after `up -d` shows the old hash and proves nothing.
`rebuild.sh` waits for you; by hand, wait for `/tmp/site-built` (or the
`✅  Site published.` log line):

```bash
until MSYS_NO_PATHCONV=1 docker exec bandms_web test -f /tmp/site-built; do sleep 3; done
curl -s http://localhost:4322/en/contact | grep -o 'AvailabilityModal[^"]*' | head -1
# AvailabilityModal.CywzBdN-.js  ← must differ after an edit to that component
```

Content-only refreshes still need nothing more than `restart`.

## `web` container hangs silently if backend never becomes healthy

**Symptom:** the public site shows old content (or, on a first start with an
empty `web_html` volume, never loads); `docker logs bandms_web` shows the
health-check wait, then an exit and a restart.

**Root cause:** `start.sh` polls `/api/health` before building — 60 tries, 2 s
apart, then it exits and the restart policy starts it again. If the backend is
stuck (bad env var, failed migration, DB issue), that repeats indefinitely.
Nginx serves the previous build meanwhile, so the only sign may be stale pages
— and, on a deploy, the `Waiting for the public site's build` step failing.

**Fix:** Check the backend first: `docker logs bandms_backend`. Fix whatever is blocking it — the next restart of the web container builds once `/api/health` responds.

## `web` container crash-loops when the Astro build fails — behind a stale site

**Symptom:** The public site serves **old content** and changes do not reach it.
`docker ps` shows `bandms_web` as *running* with a low uptime that keeps
resetting. `docker inspect bandms_web --format '{{.RestartCount}}'` is above 0.
On a deploy, the step's last lines read `The public site's build failed` and
`notify-failure` files an issue.

**Root cause:** `start.sh` runs `astro build` at container startup. A build failure exits the container, `restart: unless-stopped` starts it again, and it fails again — roughly every 25 seconds, indefinitely. This ran for **two months** undetected (RestartCount 103) after a single bad row appeared.

**It used to take the whole site down; now it hides.** Until Dec 2026 Nginx
started only after a successful build, so a failing build was an outage. Now
the last published build lives in the `web_html` volume (`bandms-web-html` in
production) and `start.sh` serves it *while* building — a deploy no longer
answers 502 for the length of the build. The price is that a broken build
looks like a working site. **"The container is up" proves nothing about the
site any more**: `start.sh` touches `/tmp/site-built` (inside the container,
so a recreated one starts without it) only after publishing, and the deploy
waits for that marker and fails when the container restarts instead. Keep
that check if you touch the deploy's web step.

Nginx runs inside the container, so each crash-restart still drops the site
for about a second while the container comes back; a crash loop flickers
rather than staying up. That was accepted over retrying inside the script,
which would hide the failure from `RestartCount` — the one thing the deploy
check reads.

A brand-new, empty volume is the exception: there is nothing to serve, so
Nginx waits for the first build, as it always did. The test is
`current/index.html`: Nginx serves `current`, a symlink `publish.sh` creates
only after a whole build is copied, so a publish cut short never counts.

**The build is all-or-nothing.** One page that throws aborts all 35 — a single unreachable record takes down the entire site, not just its own page.

**Diagnose:**

```bash
docker inspect bandms_web --format 'RestartCount={{.RestartCount}}'
timeout 20 docker logs bandms_web 2>&1 | grep -A5 ERROR
docker compose stop web        # stop the churn before investigating
```

Reproduce the build directly against a live API — far faster than rebuilding the image each time:

```bash
cd web && API_BASE=http://localhost:8081 pnpm build
```

**Two failure modes seen so far, both invisible to `vue-tsc`:**

1. **`getStaticPaths` returning the wrong param name.** `concerts/[slug].astro` was renamed from `[id].astro` but still returned `params: { id }`, leaving `params.slug` undefined; Astro's `getParameter` throws and the build dies. Note `null` does *not* throw — it silently builds a page at `/concerts/null` — so only `undefined` crashes.
2. **Dereferencing a field the API does not send.** `epk.testimonials.length` where `EpkSnapshotBuilder` never emits `testimonials`.

**Both slipped through because the types lie.** `slug_en` is typed `string` while the column is nullable, and `testimonials` was a required array the API never returns. When adding a field to `web/src/types/`, make it match what the API *actually* returns — and guard anything read from a published EPK version, whose frozen snapshots predate any field added later.

**A third, which no type can catch: a record deleted mid-build.** A detail
route lists records in `getStaticPaths` and renders their pages seconds later.
If a page fetched its own record, anything deleted in between 404'd there,
and every page went down with it: `CMS 404: /posts/722`, from a parallel E2E
spec's cleanup, failed rebuilds that other specs were waiting on. So **a
detail page never fetches its own record.** `getStaticPaths` fetches it
through `existingDetails()` (`web/src/lib/existingDetails.ts`) with a
`find*` fetcher from `cms.ts` (null on 404, still throws on anything else),
drops what is gone, and passes the record to the page as a prop. Member pages
get the same guarantee from the memoised `getMembers()`, and a list that
every detail page reads for its neighbours (`getConcerts()`, behind prev/next
and *more shows*) is memoised the same way. Fetched per page, one build's
pages disagreed on which concerts existed. A new detail route
follows the same shape. The lists can still link to a record that was
dropped, for one build, until the rebuild its delete triggers. A proxy that
404s one record's detail while leaving it listed reproduces the failure on
demand; the race itself is too narrow to hit by timing.

## Backend env var changes require a container restart

**Symptom:** You update an env var in `docker-compose.yml` (e.g. `APP_URL`, `LOG_LEVEL`) but the backend behaves as if the old value is still set.

**Root cause:** `entrypoint.sh` runs `php artisan optimize` at startup, baking env values into the config cache. The cache survives for the lifetime of the container — editing `docker-compose.yml` without recreating the container has no effect.

**Fix:** `docker compose up -d backend` (recreates and restarts the container, re-running the entrypoint with the new env). Or manually: `docker exec bandms_backend php artisan optimize:clear && php artisan optimize`.

## `pnpm dev` in `app/` proxies API to port 8081 — which is now Caddy

**Symptom:** Running `pnpm dev` in `app/`, API calls (`/api/*`) return network
errors or hit the wrong host.

**Root cause:** `app/vite.config.ts` targets `http://localhost:8081`. That used
to be the `frontend` container and is now **Caddy**, which proxies `/api/*` and
`/storage/*` to the backend itself — so the default still works, and works for
one more reason than before. It breaks only if nothing is listening on 8081,
i.e. the stack is down or `SITE_PORT` was changed.

**Fix:** keep `SITE_PORT=8081` in the root `.env` and `docker compose up -d caddy`.
Override the target explicitly when you need a different one:
`API_PROXY_TARGET=http://localhost:8082 pnpm dev`.

**Do not set `FRONTEND_PORT=8081`.** Caddy owns that port now; the SPA container
publishes **8082**, and pointing both at 8081 fails the bind on `up`.

## Astro public site may build with incomplete data on first startup

**Symptom:** Some public pages load but show missing/empty data (e.g. no concerts listed) immediately after a fresh stack start, even though the API is healthy.

**Root cause:** `web/docker/start.sh` waits for `GET /api/health` to return 200 before building. Laravel's `/api/health` can return 200 while migrations or seeders are still running in the background. The Astro build then fetches data mid-migration and bakes the incomplete snapshot into the static HTML.

**Fix:** If the public site looks empty right after first boot, wait 30–60 seconds for migrations/seeders to fully settle, then `docker compose restart web` to trigger a fresh build with complete data.

## Setting a backend env var in `.env` alone does nothing — it must be in `docker-compose.yml` too

**Symptom:** You set a variable in the root `.env`, restart, and the backend behaves as if it were never set. Newsletter confirmation emails contain `http://localhost/newsletter/confirm/...` despite `FRONTEND_URL=http://localhost:4322`; CORS rejects the origin you configured.

**Root cause:** The `backend` service declares an explicit `environment:` map and takes **no `env_file`**. Root-`.env` values reach the container only where the compose file interpolates them (`APP_KEY: ${APP_KEY}`). Anything not listed there is simply absent, and Laravel silently falls back to the config default. `FRONTEND_URL` was missing for a long time, so `config/cors.php` was using its `http://localhost:5173` fallback and `config/newsletter.php` was falling back to `APP_URL`.

**Verify before believing it works:**

```bash
docker exec bandms_backend printenv FRONTEND_URL LOGIN_RATE_LIMIT
```

Empty output means the variable never arrived, regardless of what `.env` says.

**Fix:** Add the variable to the `backend` service's `environment:` block in **both** `docker-compose.yml` and `docker-compose.prod.yml`, then `docker compose up -d --no-deps backend` to recreate (a restart is not enough — see the env-cache footgun above).

`FRONTEND_URL` drives CORS allowed origins and every link in outgoing email, so it must match the port users actually browse on: `http://localhost:8081` in development — Caddy's port, the front door — and the real domain in production. It was `4322` before Caddy was added to dev; that still resolves, but it is the web container direct rather than the site.

## Disabling a module used to leave its page served

**Symptom:** switch a module off in `/admin/website-modules`, restart `web`, and
its page still loads — with stale content. `astro build` correctly omits the
route (`[lang]/[section].astro` filters on `cfg.modules[section] !== false`), and
the API correctly reports the module as disabled.

**Root cause:** `web/docker/start.sh` published the build with
`cp -r /app/dist/* /usr/share/nginx/html/`, which **merges**. A page absent from
the new build kept the copy from the previous one. `docker compose restart`
reuses the container filesystem, so the directory accumulated across every run;
only `up -d --force-recreate` ever started clean. That silently inverted the
guarantee the module system rests on.

**Fix (applied):** every publish is a **whole new release**, swapped in
atomically — `web/docker/publish.sh`, which both `web/docker/start.sh` and
`web/docker/rebuild.sh` call. It copies the build into
`.releases/<id>/`, points the `current` symlink Nginx serves at it with one
`rename(2)`, and deletes every other release. A page the build no longer has
is simply not in the new release, which is what unbuilds a switched-off
module now that the served directory is a volume that survives recreation
(Dec 2026).

- **`.releases`, with the dot** — the site has its own `/releases/` pages, and
  a store under that name collided with them in the first cut.
- **Unchanged files are hard-linked** from the live release, by content:
  `--checksum --no-times`, because Astro rewrites every file, so size+mtime
  never match and rsync links only a file whose preserved attributes all do.
  Without both flags `--link-dest` silently links nothing and each publish
  needs room for a second copy of the site (160 of 163 files link now).
- **The previous build's own `_astro/` bundles ride along for one publish**
  (`<id>.assets` lists a release's own), because a page fetched just before
  the swap asks for its bundles just after.
- **Partial releases are cleared before copying**, not only after a swap: on
  a full disk, each failed attempt would otherwise eat the space the next
  needs.

It used to `rsync --delete` into the live tree. Even with bundles first and
deletions last, for the length of the copy a new listing could link to a
detail page not copied yet: a race test (a listing naming a page 1500 changed
files later in copy order) found **72 of 229** requests hitting that, and
none after the switch. What remains is the ordinary case of a page fetched
just before a swap linking to a page the new build dropped. A volume in the
old flat layout is moved into a release by `start.sh` on first start. The first fix
(`rm -rf` then `cp -r`) only touched `start.sh`; the webhook script (the
admin's Rebuild button and auto-rebuild) kept merging for months, so a
switched-off module's page stayed served until the container was recreated.
**Never write into the served release**: Nginx is live during both publishes,
so clearing it first 404s every URL for the length of the copy — and leaves an
empty site if the copy dies, as it does on a full disk. A copy that dies now
leaves `current` on the previous release. `clips-surfaces.spec.ts`
asserts a disabled module's page 404s after a webhook rebuild.

**Why it hid for so long:** the two commands disagreed. Anyone who happened to
force-recreate saw correct behaviour, and anyone who restarted saw a page that
"should not exist" and assumed a caching quirk. If you are ever unsure whether
you are looking at a fresh build, compare a page against the database rather
than against the build log — a card for a record you just deleted is the tell.
