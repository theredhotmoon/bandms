# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## Repository layout

This is a monorepo with two applications:

| Directory | Role |
|---|---|
| `api/` | Laravel 11 REST API (backend) |
| `app/` | Vue 3 + TypeScript SPA (**admin only** — see below) |
| `web/` | Astro SSG public site — everything a visitor sees |
| `packages/rider-core/` | Tech-rider domain code shared by `app/` and `web/` |
| `packages/concert-core/` | Concert rules both apps must agree on — today, which time is our stage time (`resolveStageTime()`) |
| `packages/style-guards/` | The CSS/script grammar behind the style guards of `app/` and `web/` (plain ESM, imported by path; specs run under `app/`’s vitest) |

`app/`, `web/` and `packages/*` are one **pnpm workspace** (`pnpm-workspace.yaml`)
with a single root lockfile. Install from the repo root: a `pnpm install` inside
`app/` or `web/` alone will not link `@bandms/rider-core`.

**Both frontend images build from the repo root**, not from their own directory
— `docker-compose.yml` and `.github/workflows/deploy.yml` set `context: .` with
`file: app/Dockerfile` / `web/Dockerfile`. A context scoped to `app/` or `web/`
cannot see `packages/`, which is where their shared dependency lives. The root
`.dockerignore` is what keeps that context small; the member `.dockerignore`
files were deleted, because Docker only ever reads one from the context root.

Frontend-specific conventions live in `app/CLAUDE.md`.

---

## Development commands

All shortcuts run from the **monorepo root** via `make`:

```bash
make up          # Start all Docker containers (detached)
make down        # Stop all containers
make build       # Build images without starting
make rebuild     # Stop → rebuild --no-cache → start
make reset       # Stop + wipe volumes (fresh DB — irreversible)
make shell       # Open shell in backend container
make migrate     # Run pending migrations
make fresh       # Drop all tables, re-migrate, seed
make seed        # Run seeders only
make passport    # Install Passport OAuth keys & clients (once per fresh DB)
make test        # Run the backend test suite
make health      # Hit /api/health
make logs        # Tail all service logs
make logs-backend / logs-frontend / logs-mysql
```

Run a single test:

```bash
docker build --target test -t bandms_test ./api
APP_KEY=$(grep '^APP_KEY=' .env | cut -d= -f2-)
docker run --rm -e APP_ENV=testing -e APP_KEY="$APP_KEY" bandms_test --filter WebsiteModuleTest
```

Everything after the image name is passed through to `artisan test`, so
`--filter` takes a class name or any substring of a Pest `it(...)` description:
`--filter 'honours "0" as a slug'`.

**Not `docker exec bandms_backend php artisan test`.** The running backend image
is built `--no-dev` with `APP_ENV=production`, so Pest and PHPUnit are not in its
`vendor/bin` and the command dies with `Command "test" is not defined`. Tests run
in the separate `--target test` stage (`api/Dockerfile`), which layers the dev
dependencies on top and swaps in a php-cli entrypoint. That stage also builds its
own `.env` and runs against **SQLite in-memory**, so it needs neither MySQL nor a
running stack.

### Syncing with production — `scripts/sync_db.py`

```bash
python scripts/sync_db.py pull               # prod -> local, 1:1 (DB + storage/app/public)
python scripts/sync_db.py push --content     # local content -> prod, keeps users/orders/tickets
python scripts/sync_db.py push --full        # local -> prod, everything (recovery)
```

A push refuses when prod's content changed since your last pull (a shop sale
counts — it decrements `stock_quantity`). Pull first. After a pull your local
admin login is prod's. Details: `docs/prod-sync.md`.

### Frontend dev server (`app/`)

```bash
cd app
pnpm dev       # Vite dev server on :5173 (proxies /api/* → backend)
pnpm build     # Type-check + production build
pnpm preview   # Serve the production build
```

---

## Architecture

### Backend (`api/` — Laravel REST API)

- **Routes** (`routes/api.php`) — public read-only GETs; rate-limited auth endpoints; Passport-guarded CRUD
- **Controllers** (`app/Http/Controllers/`) — thin, delegate to Eloquent; one controller per resource
- **Resources** (`app/Http/Resources/`) — all JSON shaping happens here; `*Summary` variant for list responses
- **Models** (`app/Models/`) — Eloquent ORM; relationships declared here
- **Database** — MySQL 8.4 via Docker; migrations in `database/migrations/`

Authentication uses **Laravel Passport** (OAuth2 Bearer tokens). Protected routes require `auth:api` middleware.

### Frontend (`app/` — Vue 3 SPA)

```
src/api/          # Fetch functions — one file per API resource, no state
src/types/        # TypeScript interfaces — one file per domain entity
src/composables/  # All reactive/stateful logic (TanStack Query lives here)
src/components/   # Presentational components
src/views/        # Thin route-level orchestrators (≤ ~50 template lines)
src/router/       # Routes + global navigation guard
```

Server state is managed with **TanStack Query v5**.

### API contract

The frontend proxies `/api/*` to the backend container. The backend exposes:

- `GET /api/{resource}` — public read-only
- `POST /api/auth/{register,login,logout}` — rate-limited
- `POST|PUT|DELETE /api/{resource}` — requires Passport Bearer token

---

## Key environment setup

Copy `.env.example` to `.env` at the monorepo root before first run. After `make up`, run `make passport` once to generate OAuth keys and the default client credentials.

---

## The front door: one port in dev, same as production

**`http://localhost:8081` is the whole site.** Caddy sits in front of everything
in *both* environments and mounts the same `docker/caddy/Caddyfile`:

| URL | Container |
|---|---|
| `localhost:8081/` | `web` — Astro public site |
| `localhost:8081/admin` | `frontend` — Vue admin SPA |
| `localhost:8081/api/*` | `backend` — Laravel |

`frontend` (8082) and `web` (4322) still publish their own ports so a single
container can be debugged in isolation. **Production does not do that** — there,
only Caddy is reachable.

**Dev had no Caddy until Sep 2026, and that cost real time.** The two containers
sat on naked ports, so no local URL behaved the way the deployed site does.
After #65 deleted the SPA's public views, `:8081` — the *admin* container —
served an empty shell with a lone "Sign in" link, and that read as the public
site having been destroyed. Nothing was wrong; the port was.

**So: when a page looks blank or empty, establish which container answered
before touching code.** `curl -s localhost:8081/ | head` and
`docker compose ps` settle it in seconds.

### Moving the admin panel — `ADMIN_PATH`

The **entire** admin surface sits behind one configurable segment, default
`admin`, which reproduces the historical URLs exactly. Setting
`ADMIN_PATH=backstage` moves every admin route, and `/admin` then 404s through
Astro like any other page that was never built.

**There is no `/login` route.** The panel root renders the sign-in form when
signed out and the dashboard when signed in — `app/src/views/admin/AdminEntry.vue`.
A dedicated login URL is the thing a scanner looks for, and it announces that an
admin exists even when the panel has been moved, so it was removed rather than
renamed. `LoginView.vue` is gone; don't reintroduce it.

**Three consumers must agree, and they load the value at different times:**

| Consumer | Reads | Changing it needs |
|---|---|---|
| `docker/caddy/Caddyfile` | `{$ADMIN_PATH:admin}` at container start | `up -d --force-recreate caddy` |
| Vue SPA | `VITE_ADMIN_PATH`, **baked at image build** | `docker compose build frontend` |
| `app/src/config/admin.ts` | normalises both | — |

**A restart is not enough for the SPA half.** Caddy picking up a new prefix while
the frontend image still holds the old one routes the URL to a bundle that knows
nothing about it: the panel renders *nothing*, with no error anywhere. In
production the frontend is a prebuilt GHCR image, so moving the admin path there
means rebuilding through CI — set the `ADMIN_PATH` repository **variable**, which
`deploy.yml` passes as the `VITE_ADMIN_PATH` build arg.

**Never build an admin URL by hand.** `adminUrl()` from `@/config/admin` is the
only correct source; a literal `/admin/...` string is a link that breaks the
moment anyone sets the variable. The router, `AdminLayout`'s nav groups,
`App.vue`'s chrome check and the 401 handler in `api/client.ts` all go through it.

**Pick a segment no public page uses.** `ADMIN_PATH` shares a URL namespace
with the Astro section slugs, and Caddy matches it *first* — setting it to
`shop` or `kontakt` silently shadows that public page for every visitor. The
module-slug uniqueness check in the admin does not know about this value, so
nothing warns you.

**This is obscurity, not access control.** It cuts automated scanning of
`/login`. The auth guard and the rate limit on `/api/auth/login` are what
actually stop anyone getting in — neither changed.

**The public footer no longer links to the admin.** It did, on every page, which
published the URL site-wide and made the whole feature worthless. If you re-add
a link there, you are opting the band out of this.

---

## Docker image rebuilds

**Always use `rebuild.sh` — never run raw `docker compose build/up` commands directly.**
The script rebuilds images, restarts containers, runs migrations, and rebuilds caches in the correct order. It prints a per-step summary with timing so failures are immediately obvious.

```bash
# After adding/changing PHP files (most common):
bash rebuild.sh --backend-only          # fast — rebuild backend + run tests

# After changing frontend Dockerfile or docker-compose.yml:
bash rebuild.sh                         # full rebuild + run tests

# Full reset (wipes DB):
bash rebuild.sh --fresh-db              # prompts for confirmation + run tests

# Skip tests (mid-feature, intentionally broken):
bash rebuild.sh --backend-only --skip-tests
```

The script writes a full log to `rebuild.log` in the project root.

---

## Git workflow — always use a feature branch

**At the start of every new conversation that will produce a commit, create a feature branch immediately.**
Never commit directly to `main`.

```bash
git checkout main && git pull          # start from latest main
git checkout -b feature/<short-name>   # e.g. feature/social-links-editor
```

- Branch name: `feature/<kebab-description>` for features, `fix/<kebab-description>` for bug fixes.
- Keep one branch per conversation / logical unit of work.
- **Commit subjects follow Conventional Commits** — see below.
- Open a PR when the work is ready; use `make ship` or `gh pr create` to ship.
- Merge via GitHub PR — never `git merge` directly into main locally.
- **Every PR gets an explicit `/code-review` pass before merging — never merge on raw `git`/`gh` commands, and don't assume another skill covered it.** `/ship`'s pipeline (rebuild → test → changelog → branch → commit → PR) has no review step at all. `git-feature-workflow`'s review step only runs `vue3-review`, and only when the commit touches `.vue`/composable `.ts` files — it silently skips review for an `api/`-only (Laravel/PHP) change, which is most backend work in this repo. So run `/code-review` yourself regardless of which shipping skill you used — don't merge un-reviewed work just because tests are green.
- **One commit, one push per PR — every push costs CI minutes, which the band pays for.**
  The `Tests` workflow runs on every push to a PR branch, so five small
  commits pushed one by one is five full CI runs. So:
  - Verify locally first (tests, `pnpm build`, `/code-review`) and push only
    when the branch is ready, not to "see what CI says".
  - Squash WIP into a single commit before the first push
    (`git reset --soft main && git commit`). Unrelated changes going out
    together share one PR and one commit rather than one PR each.
  - Review fixes are amended into that commit and pushed **once per review
    round** (`git push --force-with-lease`), never one push per fix.
  - Merge with `gh pr merge --squash`, so `main` gets one commit per PR either way.

### Commit messages — Conventional Commits

```
<type>(<scope>): <imperative subject, lower case, no trailing period>
```

**Do not infer the format from `git log -10`.** The convention held for ~129 of
the last 200 commits and then lapsed around #111, so the most recent commits are
the *worst* reference available. Check against the dominant history, or against
this section, not against whatever happened last. That lapse is exactly how it
spread: each new commit copied the one above it.

| Part | Rule |
|---|---|
| `type` | `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `perf`, `build`, `ci`, `style` |
| `scope` | optional, lower case, the area touched |
| subject | imperative (“add”, not “added”/“adds”), ≤ ~72 chars, no full stop |
| `!` | `feat(api)!:` marks a breaking change |

Scopes actually in use here — prefer an existing one over inventing a synonym:

`web` · `app` · `api` · `admin` · `modules` · `e2e` · `rider` · `i18n` ·
`deploy` · `caddy` · `availability` · `tickets` · `concerts`

A bare `type:` with no scope is fine when the change is repo-wide — `docs:` is
the most common commit in this repo and rarely carries one.

```bash
feat(admin): add a UI language switcher to the admin shell
fix(app): escape @ in catalogue values so vue-i18n stops throwing
docs: document the vue-tsc -b vs -p tsconfig.json footgun
test(e2e): cover the EPK tech-rider selector across a reload
```

**The body is where this repo carries its value.** Subjects are terse by
design; the *why*, the root cause, and what was verified go in the body, which
is where the footgun entries in this file came from. Wrap at ~72 and separate
it from the subject with a blank line.

PR titles follow the same grammar. A squash merge makes the PR title a commit
subject on `main`, so a sentence-style PR title lands as a non-conforming
commit however careful the branch was.

---

## Known footguns

### `web` container: nav links redirect to port 80 after rebuild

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

---

### Public rider link 404s until the rider is published

**Symptom:** `GET /api/public/rider/{token}` (and `/rider/{token}` in the SPA) returns 404 for a rider that clearly exists and looks complete in the admin.

**Root cause:** The public link serves a **published version**, never the live rider. A rider is derived from the musicians' saved rigs and changes whenever one of them does — correct while planning, wrong once a venue holds the link. Until someone presses **Publish v1** in the tech rider editor topbar, there is no frozen copy to serve.

**Fix:** Open the rider in `/admin/tech-rider` and press **Publish**. After that the rider's own token always serves whichever version is currently published; each version also has its own permanent token in the version-history modal.

**The press kit links the rider by its own token.** Band profile → EPK has a
*Tech rider & stage plot* selector (`band_profiles.epk_tech_rider_id`) that
offers **only riders with a published version** — the API rejects any other
id with 422 — and `tech_rider_url` on `/api/band-profile` and in every EPK
snapshot is `/rider/{rider.public_token}`, never a version token. So a rider
republish reaches the Contact page's press kit without a new EPK version and
without a site rebuild (the string does not change). There is no uploaded
PDF or stage-plot image any more; the sheet *is* both documents. The rows
that link it gate on the `tech-rider` module, because a switched-off module
unbuilds `/rider/*`. Deleting the linked rider nulls the FK and marks
`band-profile` dirty; without that the baked Contact page would keep a token
that now 404s.

**The link is served by Astro, not the SPA.** `/rider/*` is absent from Caddy's
`@spa` matcher, so `web` answers it — and the page also 404s when the
`tech-rider` module is switched off in `/admin/website-modules`, because a
disabled module unbuilds its routes. Two different causes, one symptom.

**The sheet's own wording comes from `@bandms/rider-core`, not the snapshot.**
A published version freezes the band's *data*; the headings and column names
are resolved at render time from the labels bundle, so fixing a typo in
"Subwoofer requirements" reaches every already-published rider with no
republish. See *The sheet's words are a required prop* below.

**It rendered an empty page for a long time.** `web/src/components/PublicRider.vue`
read `title` and `content_html`; `GET /api/public/rider/{token}` returns a
`{format, taken_at, rider, members, profile, version}` snapshot and has never
sent either field, so every venue link showed a bare "Technical Rider" heading
over nothing. It now renders `<RiderSheet>` from `@bandms/rider-core` — the same
component and resolver the admin previews with. **When adding a field to the
sheet, add it to the snapshot builder too**, and remember the frozen snapshots
of already-published versions predate anything you add.

**Note:** editing a published rider does *not* change what the link serves. That is the point — publish again to push the changes out.

---

### EPK versions: an archived one serves nothing, and "restore" is just publish

`/api/band-profile/epk` serves whichever `epk_versions` row is `published`
(falling back to the live builder when none is). Unlike tech-rider versions,
an EPK version has **no token of its own** — archived rows are history, not
permalinks — so the admin can delete them, and the only way an old snapshot
reaches a visitor again is `POST /api/epk-versions/{id}/publish` on it, which
archives the current live row inside the same transaction. The live row is the
one thing that cannot be deleted. `EpkVersionHistory.vue` (opened from the
Dashboard widget and Band Profile → EPK) is the UI for all of this, and
`useEpkVersionHistory` owns the shared toasts/handlers.

**`snapshot` is cast to `array` — pass it the array.** `store()` used to hand
it `json_encode(...)`, so Eloquent encoded it again and every published EPK
came back from the API as a JSON *string* under `data`. Nobody noticed because
the dev DB had never held a published version.
`2026_09_17_000001_fix_double_encoded_epk_snapshots` repairs old rows once.
Tech-rider versions never had the bug; they pass the array.

**`e2e/tests/admin/epk-versions.spec.ts` publishes for real.** It records
which version was live, restores it in `afterAll` and deletes what it created
— but if *nothing* was live beforehand it necessarily leaves one version
published, because a live version cannot be deleted. Clear it with SQL if the
dev DB should go back to zero versions.

---

### `make fresh` kills Passport clients — must follow with `make passport`

**Symptom:** All API calls that require a Bearer token return 401 after running `make fresh`.

**Root cause:** `make fresh` runs `migrate:fresh --seed` which wipes the `oauth_clients` table. The backend container's entrypoint only creates Passport clients on first startup (when `CLIENT_COUNT = 0`). Reusing the already-running container means the entrypoint never re-runs.

**Fix:** Always run `make passport` immediately after `make fresh`.
`rebuild.sh --fresh-db` handles this automatically — only `make fresh` (direct) does not.

---

### Public site shows stale content after admin changes

**Symptom:** You add/edit a concert, release, or post in the admin, but the public site (`localhost:4322`) still shows the old data.

**Root cause:** The Astro SSG build runs once at container startup (`web/docker/start.sh`). It fetches all API data at that moment and bakes it into static HTML. The container does not watch for changes.

**Fix:** `docker compose restart web` — this re-runs `start.sh`, re-fetches all data, and rebuilds the static site. No image rebuild needed. The old content keeps being served until the new build is published (`✅  Site published.` in `docker logs bandms_web`), so a page checked mid-build is still the old one.

---

### `docker compose build web` does NOT rebuild the Astro site

**Symptom:** You run `docker compose build web` expecting the public site to reflect new content or source changes, but nothing changes.

**Root cause:** The Astro SSG build happens inside `start.sh` at container *startup*, not at image build time. `docker compose build` only rebuilds the Node.js image layers. The site is only rebuilt when the container starts.

**Fix:** Always follow a `build` with `docker compose up -d web` (which recreates and starts the container, triggering `start.sh`). Or just use `docker compose restart web` for content-only refreshes.

---

### `docker compose restart web` runs the **image's** source, not yours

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

### Docker goes read-only — `wsl --shutdown`, not Docker Desktop's Restart

**Symptom:** every build dies with `read-only file system` (on
`buildkit/containerdmeta.db`, `overlay2/…`, or a `COPY` step). `docker exec`
returns nothing at all. The stack looks fine in `docker ps` and `/api/health`
still answers 200 — because that is a read path. Anything that writes 500s.

**Confirm it in one command** — the container's own filesystem is the tell:

```bash
docker exec bandms_backend sh -c 'touch /tmp/probe && echo WRITE_OK'
# touch: /tmp/probe: Read-only file system
```

**"`docker exec` returns nothing" is not proof on its own — check your own
timeout first.** Immediately after a `--no-cache` rebuild the disk is saturated
and a loaded MySQL can simply be slow: in Sep 2026 `docker exec bandms_mysql`
wrapped in `timeout 90` returned empty output and looked exactly like this
failure, and the same command under `timeout 240` answered `mysqld is alive`
with correct row counts. Re-run with a generous timeout before concluding the
VM is broken; the write probe above is the signal that actually distinguishes
them.

**Root cause is almost always the Windows host disk being full.** The WSL VM's
`ext4.vhdx` cannot grow, writes fail with I/O errors, and ext4 does what ext4
does on an I/O error: it remounts itself read-only to protect the data.

**Check the drive the VHDX actually lives on — `F:`, not `C:`.** This section
said "check `C:` free space first" long after the disk was moved off it (see
*Moving Docker's disk to another drive* below), and that is the wrong drive:
`C:` free space says nothing about how full Docker's disk is. Following it in
Sep 2026 during a failed build produced a reassuring **214 GB free on `C:`**
that was entirely irrelevant — the answer happened to be "not a disk problem",
but the reading could not have told you either way.

```powershell
Get-PSDrive F | Select-Object @{n='FreeGB';e={[math]::Round($_.Free/1GB,1)}}
```

**Two things that look like fixes and are not:**

- **Docker Desktop → Restart.** It restarts the daemon *inside the same VM*, so
  the read-only mount survives. This is the one that wastes the most time,
  because it is the obvious thing to try and it reports success.
- **Freeing host disk space alone.** Once ext4 has latched read-only it stays
  that way for the life of that VM, however much room appears underneath it.

**The fix is to take the VM down so it remounts clean:**

```bash
wsl --shutdown        # then start Docker Desktop again
```

**A full VM disk does not always present as read-only.** In Sep 2026 builds died
with `failed to copy files: copy file range failed: no space left on device`
while `C:` had **259 GB free** and the write probe above returned `WRITE_OK`. The
VHDX was full, the host was not, and ext4 had never latched read-only — so no
`wsl --shutdown` was needed and pruning alone fixed it. Run the probe before
reaching for the VM restart; the two failures share a cause but not a remedy.

**Then reclaim, because the disk will fill again.** `rebuild.sh` builds
`--no-cache`, so every run adds several GB of buildkit cache *and* leaves the
previous image untagged. A VHDX never shrinks on its own.

**Prune both — dangling images are usually the bigger half.** An earlier version
of this file said the build cache is "where the bloat actually is". That held in
Aug 2026 and was wrong the next time it mattered: in Sep 2026 the cache returned
24 GB and dangling images returned **227 GB**.

```bash
docker builder prune -af         # build cache — safe
docker image prune -f            # untagged images only — safe
```

**Keep `image prune` at `-f`, never `-a`.** Without `-a` it removes only
*dangling* (untagged) images, so everything a compose file references survives.
`-a` removes every image not currently used by a *running* container, which takes
out the rest of the stack the moment anything is stopped.

**`docker builder prune` returns `0B` while a build is running** — the in-flight
build holds the cache mount. That reads as "nothing to reclaim" and is the wrong
conclusion. Re-run it once the build finishes.

**`docker system df` can fail outright in this state**
(`error getting build cache usage: … too many levels of symbolic links`), so the
obvious "what is using space?" command is unavailable exactly when it is needed.
Prune first, measure after.

**Do not reach for `docker system prune -a --volumes`.** After a WSL shutdown the
containers are stopped, so *every* volume counts as unused — including
`bandms_mysql_data` (the dev database, with published riders and EPK versions
that no seeder restores) and the unrelated `workflow-manager_*` and
`backend_sail-pgsql` volumes from other projects on this machine.

**Pruning frees space inside the VHDX, not on `C:`.** The file stays fully
allocated — 236 GB here while nearly empty inside. Returning it to Windows needs
a compact, with WSL shut down:

```powershell
wsl --shutdown
Optimize-VHD -Path "$env:LOCALAPPDATA\Docker\wsl\data\ext4.vhdx" -Mode Full
```

**Neither compaction route works on this machine** — checked, and worth not
rediscovering:

| Route | Why it fails here |
|---|---|
| `Optimize-VHD` | needs the Hyper-V PowerShell module, which is not installed |
| `wsl --manage … --set-sparse true` | needs WSL 2.0+; `wsl --version` is rejected outright |
| `diskpart` → `compact vdisk` | works without Hyper-V, but needs an **elevated** shell |

So on this box the only way to give space back to Windows is to move the file to
a drive that has room — see below.

---

### Builds die with `no active session` — BuildKit is wedged, and it is *not* the read-only failure

**Symptom:** every `docker compose build` fails with
`no active session for <id>: context deadline exceeded`, wrapped in
`failed to solve: rpc error`. It dies at a **different stage each run** — `load
build definition` once, `load build context` the next — which reads like a
flaky Dockerfile and is not.

**Everything else works, which is what makes this confusing.** `docker version`,
`docker run`, `docker ps` and `docker compose up` are all fine; containers start
and serve traffic normally. Only the build API is dead.

**Tell it apart from the read-only failure above in two commands.** They present
similarly — builds fail — and have completely different remedies:

```bash
docker run --rm alpine sh -c 'touch /tmp/probe && echo WRITE_OK'
# WRITE_OK        → not read-only; keep reading
docker buildx ls
# "driver not connecting" on desktop-linux AND default → BuildKit is wedged
```

A healthy `buildx ls` lists `running` against each node with its platform list.

**But `running` does not mean healthy — there is a second variant those two
commands clear.** On 2026-09-22 a `rebuild.sh` died in `apk add` with an
`ECONNRESET` storm against npm while *every* check above came back clean:
`WRITE_OK`, both buildx nodes `running`, and `apk update` in a plain
`docker run` returning `APK_OK` — so container networking was fine **outside**
BuildKit. The tell was the command you would never think to run:

```bash
docker system df
# error getting build cache usage: … too many levels of symbolic links
```

That is a **corrupt build cache**, whose broken overlay mounts starve the
build's network stack. Reclaim it — both of these are safe, and between them
they returned 120 GB here:

```bash
docker builder prune -af         # 72 GB
docker image prune -f            # 48 GB — dangling only, never -a
```

**Two traps in that variant.** The corrupt cache *record* can survive the
prune **and** a `wsl --shutdown`, so `docker system df` keeps printing the same
error long after builds are fine again — it is stale bookkeeping, not a live
fault. **Test with an actual build, not with `df`:**

```bash
printf 'FROM alpine\nRUN apk add --no-cache curl\n' | DOCKER_BUILDKIT=1 docker build -
```

Two seconds means BuildKit is healthy whatever `df` says. And note `docker
system df` is *also* the "what is using space?" command, so in this state you
cannot measure before pruning — prune first, measure after.

**It silently degrades container networking too, and that is the trap.** In
Sep 2026 a build's `pnpm install` took ~900 s and filled the log with
`ECONNRESET` and `EAI_AGAIN` against every npm host, while the *host* fetched
`registry.npmjs.org` in 0.19 s. After the fix the same step took **10.8 s**. The
registry errors are a symptom; reading them as "npm is slow today" sends you
tuning retries instead of fixing the daemon.

**Two fixes, cheapest first:**

1. **Bypass BuildKit** — no restart, nothing else disturbed:

   ```bash
   DOCKER_BUILDKIT=0 COMPOSE_DOCKER_CLI_BUILD=0 docker compose build frontend web
   ```

   The legacy builder is unaffected. This is enough to unblock a rebuild.

2. **`wsl --shutdown`, then relaunch Docker Desktop.** Verified 2026-09-03:
   `buildx ls` went from `driver not connecting` to `running`, and a full
   `--no-cache` `rebuild.sh` that had never once completed finished in 232 s
   with all eight steps green.

`com.docker.service` refuses `Stop-Process` without elevation. That is harmless
— it holds no VM state, and `wsl --shutdown` still stops both distros.

**Check restart policies before you cycle Docker.** Everything in
`docker-compose.yml` is `unless-stopped` and comes back on its own; other
projects on this machine may not be. `epr_core_postgres` is `restart: no` and
needs `docker start epr_core_postgres` by hand afterwards — easy to leave down
without noticing.

**Verify the data, not just that containers came up.** Same rule as the disk
move below: record `docker volume ls` and real row counts first, and diff them
after. ext4 mounts a damaged image happily, so the damage only surfaces when
InnoDB reads a page that is not there.

```bash
docker exec bandms_mysql sh -c 'mysql -ubandms -psecret bandms -N -e \
  "SELECT \"concerts\", COUNT(*) FROM concerts UNION ALL \
   SELECT \"website_modules\", COUNT(*) FROM website_modules;"'
```

**Do not reach for `docker system prune -a --volumes`.** After a WSL shutdown
every volume counts as unused, including `bandms_mysql_data` — see the warning
under *Docker goes read-only* above.

---

### Moving Docker's disk to another drive

Done once, in Aug 2026: `C:` had hit 0 GB free, which is what drove the
read-only failure above. The 236.7 GB VHDX now lives on `F:`, and `C:` went from
23.9 GB to 260.6 GB free.

**The registry `BasePath` is the only thing that controls placement.** Every
guide tells you to edit `dataFolder` in `%APPDATA%\Docker\settings.json`. That
key is a **Hyper-V-backend leftover and is inert on a WSL2 backend** — it reads
`C:\ProgramData\DockerDesktop\vm-data` here, which is not even where the disk
is. Editing it appears to work and moves nothing. The real key, under `HKCU`
(so no elevation needed):

```
HKCU\Software\Microsoft\Windows\CurrentVersion\Lxss\{guid}\BasePath
```

Pick the child key whose `DistributionName` is `docker-desktop-data` — that is
the volumes and images. `docker-desktop` is the tiny runtime distro; leave it.

**The value must keep its `\\?\` prefix**, matching the sibling entry's shape.
Getting this wrong is the worst failure available here: WSL cannot resolve the
path, and Docker's response is to initialise a **fresh empty** distro — which
looks like a clean start while silently orphaning `bandms_mysql_data` and every
other project's volumes. Verify by character codes rather than by re-typing the
string; a bash heredoc silently collapsed `\\?\` to `\?\` when this was first
attempted, and the check that "confirmed" it compared against the same corrupted
literal, so it passed.

**Sequence** — the order matters, and nothing is deleted until the end:

1. Quit Docker Desktop, kill `com.docker.*`, then `wsl --shutdown`
2. Confirm the VHDX is unlocked before copying (open it `ReadWrite`/`None`)
3. Copy with `robocopy <src> <dst> ext4.vhdx /J` — **without `/MOVE`**, so the
   source survives until the copy is proven
4. Verify (below), *then* set `BasePath`, *then* start Docker
5. Confirm volumes and data, and only then delete the source

**Run the copy detached, not as a session-owned background task.** The first
attempt used the agent's background shell; the session ended, the task was torn
down, and robocopy died about a quarter of the way in — leaving a file that
looked complete. `Start-Process robocopy … -WindowStyle Hidden` survives.
Expect ~10 min at ~445 MB/s for 236 GB.

**Size and mtime cannot tell you whether the copy finished.** `/J` (unbuffered
I/O) **pre-allocates the destination**, so it reaches its full final size in
seconds and Explorer shows two identical files. The killed first attempt carried a
*newer* mtime than the source, which reads as "finished later". Both signals are
structurally incapable of reporting progress.

- **Progress while it runs:** the destination is exclusively locked, so it
  cannot be read. Use the copier's own counter —
  `(Get-CimInstance Win32_Process -Filter "ProcessId=<pid>").WriteTransferCount`.
- **Integrity when it ends:** compare MD5 of blocks read at *identical offsets*
  in both files (96 × 8 MB spanning the file is enough, and takes seconds). A
  truncated copy shows up as a repeating all-zero hash past the frontier.
  Robocopy's `Bytes: … copied / FAILED 0` summary is the tool grading its own
  work, and it is written only if the run finishes — the killed attempt left an
  **empty log**, so there was no failure to notice, just a full-size file and
  silence. Absence of a summary is easy to miss; the block comparison is what
  actually settles it.

**Confirm which disk is actually in use** before trusting anything: after Docker
starts, the *new* VHDX must be **locked** by WSL and the old one **unlocked**.
That single check distinguishes "running from F:" from "running from a fresh
empty distro".

Then verify the data, not just that containers came up — `docker volume ls`
against a known baseline, plus real row counts (`concerts`,
`tech_rider_versions`, `website_modules`). ext4 will happily mount an image
whose later blocks are zeros; the damage only surfaces when InnoDB reads a page
that is not there, so counts force those reads.

---

### `web` container hangs silently if backend never becomes healthy

**Symptom:** the public site shows old content (or, on a first start with an
empty `web_html` volume, never loads); `docker logs bandms_web` shows the
health-check wait, then an exit and a restart.

**Root cause:** `start.sh` polls `/api/health` before building — 60 tries, 2 s
apart, then it exits and the restart policy starts it again. If the backend is
stuck (bad env var, failed migration, DB issue), that repeats indefinitely.
Nginx serves the previous build meanwhile, so the only sign may be stale pages
— and, on a deploy, the `Waiting for the public site's build` step failing.

**Fix:** Check the backend first: `docker logs bandms_backend`. Fix whatever is blocking it — the next restart of the web container builds once `/api/health` responds.

---

### `web` container crash-loops when the Astro build fails — behind a stale site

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

### Verifying the public build when the API (or Docker) is down — stub it

`web/src/lib/cms.ts` funnels every request through one `get()` helper hitting
`${API_BASE}/api/…`, so a ~40-line Node server on a spare port builds the whole
site with the stack down:

```bash
cd web && API_BASE=http://localhost:8098 pnpm build
```

**Give the stub different slugs per locale** (`contact`/`kontakt`,
`about`/`o-nas`). Identical slugs make a wrong per-locale URL look correct — that
is exactly how the hreflang bug below survived. Then assert against `dist/`,
never by reading the source.

Two stub gotchas: return `{"data": {...}}`, because `get()` unwraps `data`; and
give `/band-profile/epk` a *full* object — `[]` reproduces the documented
"dereferencing a field the API does not send" crash and takes the build down.

### Type-checking `web/`

`pnpm build` is the token lint plus `astro build`, which is transpile-only — it
will not catch a type error. **Do not run `astro check` in an agent shell:** it
prompts to install `@astrojs/check` and hangs. Use:

```bash
cd web && npx tsc --noEmit -p tsconfig.json
```

It reports **two pre-existing errors** — `themes/skanking-storks/slots.ts` cannot
resolve `.astro` imports, and `types/shop.ts` has a `ShopItem`/`ShopItemSummary`
variance mismatch. Filter those two; anything else is yours. Note `tsc` does not
check `.astro` files at all, so wiring bugs inside them surface only in `dist/`.

### Type-checking `app/` — `vue-tsc --noEmit -p tsconfig.json` checks *nothing*

**Symptom:** `vue-tsc --noEmit -p tsconfig.json` reports zero errors, a PR merges
on that basis, and the very next push-to-main deploy fails at
`docker buildx build` (the `Build & push images` job — the PR's own `Tests` check
never runs it, since that job is gated to `main`, never `pull_request`) with
`error TS6133: 'toast' is declared but its value is never read.` in a file the
"clean" check had just passed. This shipped in #104 and broke `main`'s deploy
pipeline until #105.

**Root cause:** `app/tsconfig.json` is a **solution-style** file:

```json
{ "files": [], "references": [{ "path": "./tsconfig.app.json" }, { "path": "./tsconfig.node.json" }] }
```

`-p tsconfig.json` **without `-b`** loads that file as an ordinary program. Its
`files` array is empty and it has no `include`, so there is nothing to check —
the command exits 0 having type-checked zero files, regardless of what's
actually broken. This is silent: no warning that the file list was empty, no
hint that `-b` was needed. `pnpm build` runs `vue-tsc -b && vite build` — `-b`
is what actually walks the referenced projects (`tsconfig.app.json`,
`tsconfig.node.json`) and enforces `noUnusedLocals`/`noUnusedParameters`. Only
that command matches what CI's Docker build runs.

**Fix — always verify against the real command, not a plausible-looking one:**

```bash
cd app && rm -f tsconfig.app.tsbuildinfo tsconfig.node.tsbuildinfo && pnpm build
```

Clearing `.tsbuildinfo` first matters: `-b` is incremental, and a stale build
cache from an earlier, cleaner state of a file can mask an error introduced
since. `pnpm build` runs the type-check *and* `vite build`, so a pass here is
the same guarantee CI's `Build & push images` job gets — nothing stronger is
available short of running `docker build --target app -f app/Dockerfile .`
itself, which is the only way to catch a Dockerfile-level break (a missing
build arg, a COPY path) rather than a source-level one.

**Never trust `vue-tsc --noEmit -p tsconfig.json` (or `-p tsconfig.app.json`
alone) as a stand-in for this.** It can pass on a file that will fail the real
build, and there is no error message pointing at why — the fix is to always run
the `-b` form, never the plain `-p tsconfig.json` form, for this repo.

---

### A disabled module unbuilds its pages — every link to it must be gated

**Symptom:** A public page 404s from a link on another public page. Nothing fails
at build time: `astro build` is green, `vue-tsc` is green, and the linking page
renders perfectly.

**Root cause:** `[lang]/[section].astro` and `[lang]/[section]/[slug].astro` both
skip a module whose `modules.<slug>` is `false`, so switching a module off in
`/admin/website-modules` **deletes its routes**. Any page that links to those
routes without consulting the same map now points at nothing.
`web/src/pages/[lang]/index.astro` did exactly that: its hero CTAs were ungated,
and its Upcoming shows / Music / News sections were gated on `data.length > 0` —
a *content* check standing in for a *routing* check. The two agree right up until
content exists while its module is off, which is why it survived so long.

**Fix:** gate on the module map, not on the data.

```astro
const enabled = (slug: string) => siteConfig.modules[slug] !== false
```

Use `!== false`, never `=== true`. `getSiteConfig` fails open to `{}` when the API
is unreachable mid-build (`web/src/lib/cms.ts`), so an absent key has to mean
*enabled* — otherwise one build-time blip ships a homepage with no content at all.

**Verify against the built output, not by reading the page.** Resolve every href
in `dist/` and check both directions — an inverted gate looks entirely plausible
when you only test with the module switched off:

```bash
for h in $(grep -o 'href="/en/[a-z0-9/-]*"' dist/en/index.html | sed 's/href="//;s/"//' | sort -u); do
  p="dist${h%/}/index.html"; [ -f "$p" ] && echo "OK   $h" || echo "DEAD $h"
done
```

---

### Hero images are served *beside* `module_config`, never inside it

`GET /api/site-config` carries a top-level `hero_images` object keyed by scope —
`main`, `home`, or a `website_modules.slug`. Hanging it off
`module_config.<slug>.hero_images` is the obvious design and it is wrong.

**`web/src/lib/slugs.ts` builds the site's slug map by iterating
`Object.keys(module_config)`.** Two of the three scope kinds are not modules, so
a `home` key there becomes a phantom `home` module in `slugMap` for **every**
locale. No route is emitted — `[lang]/[section].astro` filters against an
explicit section list — so `astro build` stays green and nothing visibly breaks.
It just quietly seeds a page that does not exist into the map that decides where
the nav points. `web/src/lib/slugs.test.ts` pins this; don't delete that test.

**Read it through `resolveHeroImages()` (`web/src/lib/heroImages.ts`), never
directly.** A page's own set *replaces* the main set, and an empty set counts as
no override — `app/src/utils/heroImageScopes.ts` repeats that rule for the admin,
and the two must agree or the editor lies about what visitors will see.

**`url` is non-nullable on the public side**, because `hero_images.image` is a
required column — hero pictures are uploaded directly, with no gallery photo
that could be missing a file. A null reaching a CSS `url()` would render as the
literal string `null`.

**Anything the public site bakes must call `SiteRebuild::markDirty('<area>')`.**
It lives in `api/app/Support/SiteRebuild.php` because it used to be a *private*
method on `WebsiteModuleController`, so hero images shipped without it: with
auto-rebuild on, the admin disables its manual rebuild button while nothing is
pending, and a save that never marked its area had no way whatsoever to reach
the public site. A marked area is cleared only once the web container accepts
the rebuild — a refusal leaves it pending, and enables the button. Adding a new write that changes
baked content means adding that call — with `<area>` one of the 14 area keys
already in use across the controllers: `band-profile`, `band-members`,
`hero-images`, `posts`, `website-modules`, `concerts`, `venues`, `setlists`,
`releases`, `photos`, `music-videos`, `press-releases`, `shop`, `faqs`. A social
link's area depends on its *owner column*, not on which controller reached it —
see `SocialLinkController::dirtyArea()` for the pattern when one write can
affect more than one kind of public page.

**A scope is only worth offering if the page renders a hero.** `footer` is
excluded by `NON_PAGE_MODULES`; `tech-rider` is excluded separately in
`HeroImagesAdminView.vue`, because it *does* have a route and a slug (so it does
not belong in `NON_PAGE_MODULES`) but its page is the token-gated rider document,
which prints black-on-white and carries no backdrop.

### Module URL slugs are stored per locale — never derive them from the label

**Which locales exist at all is the registry's job** — see *Adding a language*
below. This section is about how a slug is *stored and resolved* within them.

**The rule:** `website_modules.custom_slug` holds `{"en": "shop", "pl": "sklep"}`.
`GET /api/site-config?lang=xx` serves it as `module_config.<key>.slug` with the
fallback **already resolved**, so `web/src/lib/slugs.ts` just reads it. There is
no `slugify()` in the public site any more — do not reintroduce one.

**Empty slug means the module key**, not the label. `videos` with no stored slug
serves `/en/videos` however it is labelled.

**Which field moves a page:**

| Change | Effect on the URL |
|---|---|
| Custom name (label) | none — nav text only |
| Custom slug | **moves the page**; old links 404 |

This split is the entire point of the field. Slugs used to be `slugify(label)`,
so renaming "Shop" to "Merch store" silently moved `/en/shop` and broke every
inbound link.

**Uniqueness is checked against *effective* slugs** — stored value **or** module
key. Claiming `"epk"` is rejected even though the EPK module stores no slug of
its own, because it is served there by fallback. A plain
`WHERE custom_slug = ?` check would miss that and shadow a live page.

**A partial update must not clear the other locale.** `{"en": "shop"}` leaves the
PL slug alone; only an explicit `{"en": null}` clears one. `custom_name`
overwrites both, which is fine for a label and wrong for a URL.

---

### A social link has exactly one owner — and the owner columns are a whitelist

`social_links` carries four owner FKs: `profile_id` (the band's own links),
`member_id`, `author_id`, `venue_id`. **Exactly one is set.** All four are
nullable; `profile_id` was `NOT NULL` until Sep 2026, which is what broke authors
and venues.

**The bug this caused, because the shape recurs.** `author_id`/`venue_id` were
added in `2026_06_28_000001` without relaxing `profile_id`, so every author- and
venue-owned insert died with `ERROR 1364: Field 'profile_id' doesn't have a
default value` — *after* `AuthorController::store()` had already committed the
author. The save both failed and succeeded: a 500 toast over a saved record, and
links that never persisted. No author or venue link had ever saved.

**Do not fix a missing owner by backfilling `profile_id`.** It satisfies the
constraint and silently publishes the row. `BandProfile::socialLinks()` filtered
on `whereNull('member_id')` — excluding member links *by name* rather than "links
owned by someone else" — so an author link, whose `member_id` is null, would have
surfaced in the band's public links, the EPK snapshot and `BandProfileResource`.
The insert error was loud; that leak would not have been. The relation now
excludes all three foreign owners, and **adding a fifth owner column means adding
it there too.**

**Ordering is explicit, not incidental.** Every write site sets `position` from
the payload index, and all four relations `orderBy('position')`. This used to
work by accident: `syncRelations()` deletes every link and recreates them in
array order, so auto-increment `id` happened to match. Anything that stops
recreating from scratch — a partial update, an upsert — silently scrambles the
editor's drag order. `AuthorTest` pins this by inverting `position` against `id`
and asserting the read follows `position`.

**Writes that touch a parent plus its links belong in a transaction.**
`AuthorController` wraps `store`/`update` in `DB::transaction`, so a failure in
the link loop cannot leave a half-saved parent behind.

### `setTranslations()` merges — clearing one locale needs `forgetTranslation()`

**Symptom:** you clear a translated field for one locale, get a 200 back, and the
old value is still there.

**Root cause:** Spatie's `setTranslations($key, $array)` **merges** the array into
the existing translations rather than replacing them, so omitting a locale (or
filtering it out) leaves its old value untouched. An *empty* array takes a
different branch and does clear everything — which is why a "clears both" test
can pass while "clears one" fails.

**Fix:** decide per locale and forget explicitly.

```php
filled($value)
    ? $module->setTranslation($key, $locale, $value)
    : $module->forgetTranslation($key, $locale);
```

Applies to every `$translatable` field, not just module slugs.

---

### Backend env var changes require a container restart

**Symptom:** You update an env var in `docker-compose.yml` (e.g. `APP_URL`, `LOG_LEVEL`) but the backend behaves as if the old value is still set.

**Root cause:** `entrypoint.sh` runs `php artisan optimize` at startup, baking env values into the config cache. The cache survives for the lifetime of the container — editing `docker-compose.yml` without recreating the container has no effect.

**Fix:** `docker compose up -d backend` (recreates and restarts the container, re-running the entrypoint with the new env). Or manually: `docker exec bandms_backend php artisan optimize:clear && php artisan optimize`.

---

### `pnpm dev` in `app/` proxies API to port 8081 — which is now Caddy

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

### Astro public site may build with incomplete data on first startup

**Symptom:** Some public pages load but show missing/empty data (e.g. no concerts listed) immediately after a fresh stack start, even though the API is healthy.

**Root cause:** `web/docker/start.sh` waits for `GET /api/health` to return 200 before building. Laravel's `/api/health` can return 200 while migrations or seeders are still running in the background. The Astro build then fetches data mid-migration and bakes the incomplete snapshot into the static HTML.

**Fix:** If the public site looks empty right after first boot, wait 30–60 seconds for migrations/seeders to fully settle, then `docker compose restart web` to trigger a fresh build with complete data.

---

### Setting a backend env var in `.env` alone does nothing — it must be in `docker-compose.yml` too

**Symptom:** You set a variable in the root `.env`, restart, and the backend behaves as if it were never set. Newsletter confirmation emails contain `http://localhost/newsletter/confirm/...` despite `FRONTEND_URL=http://localhost:4322`; CORS rejects the origin you configured.

**Root cause:** The `backend` service declares an explicit `environment:` map and takes **no `env_file`**. Root-`.env` values reach the container only where the compose file interpolates them (`APP_KEY: ${APP_KEY}`). Anything not listed there is simply absent, and Laravel silently falls back to the config default. `FRONTEND_URL` was missing for a long time, so `config/cors.php` was using its `http://localhost:5173` fallback and `config/newsletter.php` was falling back to `APP_URL`.

**Verify before believing it works:**

```bash
docker exec bandms_backend printenv FRONTEND_URL LOGIN_RATE_LIMIT
```

Empty output means the variable never arrived, regardless of what `.env` says.

**Fix:** Add the variable to the `backend` service's `environment:` block in **both** `docker-compose.yml` and `docker-compose.prod.yml`, then `docker compose up -d --no-deps backend` to recreate (a restart is not enough — see the env-cache footgun above).

`FRONTEND_URL` drives CORS allowed origins and every link in outgoing email, so it must match the port users actually browse on: `http://localhost:8081` in development — Caddy's port, the front door — and the real domain in production. It was `4322` before Caddy was added to dev; that still resolves, but it is the web container direct rather than the site.

---

### Public `/admin` is a blank page — the Caddy `@spa` matcher must list assets, not just routes

**Symptom:** `/admin` on the server returns **200 with correct HTML**, but renders
blank white. The console shows only:

```
GET /assets/index-<hash>.js  404 (Not Found)
GET /assets/index-<hash>.css 404 (Not Found)
```

**Root cause:** `docker/caddy/Caddyfile` routes by an explicit path list — `@spa`
goes to the `frontend` container, everything else falls through to Astro. But the
SPA's *build output* also lives at the root: Vite builds `app/` with `base: '/'`
and the default `assetsDir`, so the served `index.html` asks for
`/assets/index-<hash>.js`. With `/assets/*` missing from `@spa`, those requests
fell through to the `web` container, which emits its own assets under `/_astro/`
and has no `/assets/` at all. No JS runs, and a Vue SPA with no JS renders an
empty `<div id="app">`. The HTML returning 200 is what makes this look mysterious.

**Fix (already applied in #47):** `/assets/*` and the SPA's favicon (`/vite.svg` then,
`/skanking-storks-icon.svg` now) are in the matcher.

**The matcher holds two different kinds of thing.** Page routes, which track
`app/src/router/index.ts`, *and* the SPA's static output. **Adding a file to
`app/public/` means adding it to the matcher too**, or it 404s in production while
working fine in dev — `pnpm dev` and the dev `frontend` container both serve the
whole SPA from one origin, so no local setup can reproduce this.

**Diagnose from outside** — the question is always *which container answered*:

```bash
curl -o /dev/null -w '%{http_code}\n' http://SERVER/robots.txt  # 200 = web (Astro) is the fallthrough
curl -o /dev/null -w '%{http_code}\n' http://SERVER/skanking-storks-icon.svg  # 404 = SPA static is NOT routed
```

**Beware a false green when probing asset paths.** The SPA's nginx ends in
`try_files $uri $uri/ /index.html`, and its long-cache block only matches real
extensions — so a *mistyped* asset name (`App-abc123js`, dot lost) misses the
asset block, hits the SPA fallback, and returns **200 with `index.html`**. Always
check `content_type`, and confirm a genuinely absent file 404s before trusting a
row of 200s.

---

### A changed `Caddyfile` does nothing until the container is **recreated**

**Symptom:** You edit `docker/caddy/Caddyfile`, deploy or run
`docker compose up -d caddy`, and routing behaves exactly as before. The new file
is definitely on the server — `cat` proves it.

**Root cause:** The Caddyfile is a bind mount. Compose decides whether to recreate
a container by hashing the **service definition** — image, env, volume
*declarations* — and a mounted file's *contents* are not part of that hash. The
container is reported up-to-date and skipped, and Caddy parses its config once at
startup. `scp` also replaces the file's inode, which a single-file bind mount does
not follow.

**The tell is in `docker ps`:** after a deploy, `bandms-caddy` shows an uptime far
older than everything around it — `Up 22 hours` sitting next to `Up 2 minutes`.
That is how #47 was spotted.

**Fix (already applied to `.github/workflows/deploy.yml` in #47):**
`--force-recreate`, the same treatment `web` already gets. A manual edit on the
server needs it too — a plain restart is not enough:

```bash
docker compose -f docker-compose.prod.yml up -d --no-deps --force-recreate caddy
```

**Validate before recreating.** A malformed Caddyfile takes down the *whole* site,
not just the route being changed:

```bash
docker run --rm -e SITE_ADDRESS=":80" \
  -v /opt/bandms/docker/caddy/Caddyfile:/etc/caddy/Caddyfile:ro \
  caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```

**A manual server-side edit is a hotfix, not a fix.** The deploy `scp`s
`docker/caddy/Caddyfile` from `main` over whatever is there, so an unmerged change
is silently reverted on the next push — and with Caddy now force-recreated, it
takes effect immediately. Land the same edit in the repo.

---

### A green PR check does not mean it deployed

**Symptom:** a PR shows `Tests  pass`, it merges, and production never changes.
Nothing looks wrong: the PR's checks are green, `main` has the commit, and
`docker ps` on the server shows everything up — because it is still running the
*previous* images.

**Root cause:** `Build & push images` and `Deploy to Hetzner` both carry
`if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'`, so
on a pull request they report **skipping**,
not passing. The only check a PR actually exercises is `Tests`. The deploy runs
for the first time *after* the merge, in a separate workflow run on `main`, and
nothing surfaces its result anywhere you were already looking.

**This is not hypothetical.** Six consecutive deploys failed between 24 and 26
Sep 2026 — every push from `e41ea42` to `87e853d` — while every PR went green
and two of them were merged on that basis. Production served `7ab113a` for two
days. `gh pr checks <n>` printing `Deploy to Hetzner  skipping` is the tell, and
it reads like a pass at a glance.

**So after merging, check the run on `main`, not the PR:**

```bash
gh run list --branch main --limit 3   --json databaseId,headSha,event,conclusion   -q '.[] | "\(.databaseId) \(.headSha[0:7]) \(.event) \(.conclusion)"'
```

**`gh run rerun <id> --failed` on the PR's run does nothing**, and says so
obscurely: `This workflow run cannot be retried`. A pull-request run has no
failed jobs to retry — its deploy was skipped, never attempted. Re-run the
`event=push` run for the merge commit instead.

**A merge can produce no run at all.** #265's merge commit had zero workflow
runs — not failed, not skipped, absent — while Actions reported healthy, so
there was nothing to re-run and production stayed on the previous merge. If
`gh run list --branch main` does not show the merge commit a minute after
merging, start one by hand:

```bash
gh workflow run deploy.yml --ref main
```

A manual run deploys main's HEAD through the same jobs and the same
non-cancelling concurrency group as a push. Pointed at any other ref it only
runs the tests: the build, deploy and notifier jobs check
`github.ref == 'refs/heads/main'`, not the event name. **Such a run gets a
concurrency group of its own (`manual-<ref>`), and must keep it.** GitHub keeps
one *pending* run per group and cancels the older one, so a test-only run
parked in `deploy-production` would cancel a main deploy waiting its turn —
silently, because a cancelled run files no issue.

`notify-failure` in `deploy.yml` files an issue when a run of `main` (a push or
a manual run) has a
stage that **failed**, so a repeat of that silent two-day outage needs the
notifier itself to fail. It reuses one open issue rather than filing one per
failure; the original incident would have produced six. That lookup filters pull
requests out — `issues.listForRepo` returns PRs too, so a PR labelled
`deploy-failure` would otherwise collect the reports in its own thread and bury
them on merge — and it only renames an issue it found *by label*, because one
matched on title alone might be a person's, and renaming someone's issue out
from under them is worse than a stale subject line.

**A cancelled run files nothing, deliberately.** `cancelled()` was tried and
reverted: the `needs` context cannot tell a deploy cancelled before it started
from one killed mid-script, so the notifier either claimed a half-deployed
production for a deploy that never connected, or went quiet when it should not
have. Runs of `main` are never auto-cancelled (`cancel-in-progress` is scoped
to `pull_request`, and a manual run of another branch gets its own concurrency
group), so whoever cancelled one already knows.

The gap that leaves: a cancellation nobody chose — a reclaimed runner, an
Actions incident, the 6h job limit — goes unreported too. Accepted, because the
alternative was a notifier claiming production states it cannot observe.

The issue's wording depends on **where** the run broke, which matters more than
it sounds: the server script runs `mysql` → backup → `backend` → `web` →
`frontend` → `caddy`, and the backend step is what applies the migrations. A
failure in the second half therefore leaves the new schema live behind the old
frontend, so the issue says *may be half-deployed* rather than reassuring you
that nothing shipped.

---

### Deploys fail at the GHCR login — the token expired

**Symptom:** `Tests` and `Build & push images` both pass, `Deploy to Hetzner`
fails in seconds, and the log's only useful line is:

```
Error response from daemon: Get "https://ghcr.io/v2/": denied: denied
```

**Root cause:** the deploy's SSH script runs
`echo "$GHCR_TOKEN" | docker login ghcr.io` before `docker compose pull`. The
three images are private, so the pull needs credentials, and `GHCR_TOKEN` is a
classic PAT. **GitHub's default expiry for a new classic PAT is 30 days**, which
is exactly how long the Sep 2026 outage took to arrive: the secret was set on
25 Aug and the last good deploy was 24 Sep 07:53, the first failure 24 Sep 13:45.

The images themselves are fine — `Build & push images` succeeded, so they are
already in GHCR. Nothing needs rebuilding; the deploy only needs to log in.

**Fix:** a new token with **`read:packages` and nothing else**, then
`gh secret set GHCR_TOKEN`, then re-run the failed *push* run. A classic PAT
(https://github.com/settings/tokens → *Tokens (classic)*) is what this secret
has held; `read:packages` sits under the `write:packages` heading there, so tick
the child and not the parent — the server only ever pulls.

**Prefer a long expiry over no expiry.** A never-expiring PAT in a repo secret
trades a 30-day outage for a credential that is valid forever if it ever leaks,
which sits badly beside the decision below not to publish these images at all.
Now that `notify-failure` files an issue the moment a deploy breaks, a dated
token fails loudly rather than silently — which is what made the 30-day default
dangerous in the first place.

**It has to be a classic PAT.** GitHub's Container registry does not accept a
fine-grained token for `docker login ghcr.io` — it fails with `denied: denied`,
the very symptom of this entry, so "use a fine-grained PAT instead" sends you
back to the top of it. `docs/deployment.md` §4 specifies classic too.

**`denied: denied` has one other cause**, worth ruling out before regenerating:
an empty username. The step passes `GITHUB_ACTOR: ${{ github.actor }}`, which is
always populated, so in this repo it is the token — but a `docker login` with an
empty `-u` fails identically.

**Do not make the packages public to avoid the token.** It does work, and it is
tempting, and it was considered and rejected: no credentials are at risk
(`.dockerignore` excludes `.env`, and the image genuinely has none), but the
`backend` image carries the entire Laravel source — `app/`, `config/`, `routes/`,
`database/migrations/` — and `frontend` bakes `VITE_ADMIN_PATH`, which makes
finding a relocated admin panel a `docker pull` and a `grep`. Publishing the
source is a business decision, not a deploy convenience.

---

## The public site is themeable — never hardcode a colour, font or radius

`web/src/` is split into a **base** (structure + a plain black-and-white look)
and **themes** that override it. Skanking Storks' 2-Tone design is one theme;
the base is what a new band gets before theming.

**The contract:** components may reference only the semantic tokens in
`web/src/styles/tokens.css` — `text-muted`, `bg-surface`, `border-border`,
`rounded-card`, `shadow-card`, `var(--font-display)`, `var(--page-gutter)`.
A raw value (`text-zinc-400`, `#121212`, `rounded-xl`, `'Anton'`,
`rgba(239,231,214,.7)`) is invisible in review, passes `astro build`, and
silently makes that element untheme-able.

`pnpm build` runs `scripts/check-tokens.mjs`, which fails on all of the above.
For a genuinely fixed value, append `token-lint-ignore` on that line.

**Tailwind reads only `web/src` for class names.** Left to itself it reads
every non-ignored file under `web/`, and the prose examples in
`scripts/check-tokens.mjs` (`text-zinc-400`, `rounded-xl`) shipped as real,
dead rules in the public CSS for months. `src/styles/global.css` imports
Tailwind with `source(none)` and names `../` (src) minus `../**/*.test.ts`;
`scripts/check-css-sources.mjs` — in `pnpm build`, in the CI `Tests` job and as
a `RUN` in `web/Dockerfile`, because `pnpm build` runs at the public
container's *start*, where a first failure is a crash-looping site — holds it to exactly
those lines and fails any other stylesheet or `<style>` block under `src/`
that starts a Tailwind root or names a source. It then asks Tailwind itself
— `@tailwindcss/node`’s compiler and `@tailwindcss/oxide`’s scanner — which
files it opens for that stylesheet, and fails on one outside `src/`, a
`*.test.ts` among them, `src/lib/slugs.test.ts` among them (the `not` line,
proven in Tailwind’s own glob semantics) or `BaseLayout.astro` or
`pages/index.astro` missing from them (a scan that found some tree, but not
the one that renders; the `required:` list in the script is the authority).
That is the general form of the output check the admin runs on `dist/`,
without a build: a re-included file is named whatever shape its classes take.
The compiler and scanner are resolved from `@tailwindcss/postcss`’s **own
directory** (the admin: `@tailwindcss/vite`’s), not from the app, so they are
the copies the plugin runs — the plugin pins all three at its version and
pnpm lays them beside it. Those four must be one version, and the
run stops before scanning if they are not. The stylesheet’s own
`@import 'tailwindcss'` resolves from `src/` to the `tailwindcss` the app
declares, in the guard as in the build; which files are read does not depend
on it, so a copy that drifted from the plugin is a printed note, not a
failure — a Dependabot bump of one side alone must not block a deploy that
works, but upgrade them together. Paths are compared canonical (real
path, on-disk casing), because the scanner answers that way whatever
spelling the shell used. A file outside `src/` that must be read for classes is a new `@source`
line *and* an entry in that script’s `EXPECTED_SOURCES`, with the reason. The
admin has the same guard (`app/CLAUDE.md`, guard table); both read
`packages/style-guards`, which is where the CSS grammar and the scanner call
live — **not** `app/scripts`, because the web image copies `packages/` and
`web/` and nothing of `app/` (`web/Dockerfile`), and `pnpm build` runs at the
public container’s start, so an import the image cannot resolve is a
crash-looping site.

Primitives (`--ss-ink`, `--ss-teal`) belong **only** in
`web/src/styles/themes/*.css`. Nothing else may reference them.

**Which theme renders** is `PUBLIC_THEME`, set in the `web` service of both
compose files and threaded through `web/docker/start.sh`. It becomes
`<html data-theme="…">`. Unset means the base theme — that is why a build with
no env shows a plain black-and-white site rather than a broken one.

**Ornament that tokens cannot express** (checker strips, grain, the hero
backdrop) goes through `<ThemeSlot name="…" />`. The base renders nothing; a
theme registers a component in `web/src/themes/<name>/slots.ts`.

**Slots take props, never children.** A slot accepting children is a component
override in disguise, and overrides are deliberately not supported: each one is
a fork that stops receiving base improvements. If a design needs something no
slot can express, add the element to the *base layout* — unstyled, where every
band gets it — rather than widening the slot contract.

### Content width is a per-page admin setting — never a `max-width` in a section

`website_modules.content_width` is `full` (the default — the design is full
width) or `limited`, set per page in `/admin/website-modules`. `BaseLayout`
takes a `module` prop, writes the value onto `<main data-content-width>`, and
the global `.page-content` utility (`web/src/styles/base.css`) reads it:
full is just the gutter, limited widens the gutter so the content never
exceeds `--page-max` (1200px, gutter included) and sits centred. It is padding,
not `max-width`, so section backgrounds stay full-bleed either way.

- **A section's content box is `.page-content` + `padding-block`.** A
  hardcoded `max-width: 1200px` or a `padding: X var(--page-gutter)` shorthand
  silently ignores the switch and pulls that section out of line with the rest
  of its page — which is how Contact and Home ended up wider than News and
  Shows in the first place.
- **Every page passes `module` to `BaseLayout`**; a detail page passes its
  parent's key (`concerts`, `releases`, `merch`, `about`). Omitting it means
  full width, whatever the admin says. `web/src/lib/contentWidth.test.ts`
  fails on a page that forgets. `PostDetail` is the deliberate exception: an
  article is a 760px reading column, so News' setting does not apply to it.
- **A fresh database is seeded, not migrated, for most modules.** The
  column's migration backfills `limited` only on rows that exist when it
  runs; `DatabaseSeeder` inserts concerts, posts and merch afterwards and
  carries the same values itself. Change one, change both.
- **Never nest one `.page-content` in another** — `100%` in its padding is the
  parent's width, so the inner one pads twice.
- `PageHero`, the footer and the header keep `.page-x`: the setting is about
  page content, not chrome. `privacy` and `tech-rider` have no switch
  (`hasContentWidth()` in `app/src/config/moduleSettings.ts`).

`e2e/tests/public/content-width.spec.ts` measures every page at 1600px and
fails when any content box is off the shared edge. It reads the width from
the served page, not from the API: the admin spec flips Contact's setting
mid-run, and the baked site only follows after a rebuild.

### An *undefined* token is worse than a raw one

A raw value is loud: `text-zinc-400` is obviously wrong. An undefined token is
silent — `hover:bg-accent-dark` when no such token exists reads as correct,
Tailwind emits nothing for it, and the style simply never applies. Seven dead
hover states and one dead background (`bg-surface-3`) shipped that way, both
introduced by the token migration dropping `--color-accent-dark` and
`--color-surface-3` without converting the call sites.

`scripts/check-tokens.mjs` now fails on any utility whose suffix begins with one
of *our* namespaces but is not declared in `tokens.css`. Tailwind's own keywords
(`bg-transparent`, `text-sm`, `border-none`) are never judged, because only our
namespaces are checked.

**So: removing a token is a breaking change.** Grep for its utility before
deleting it from the contract.

### `text-white` cannot be find-and-replaced

There were 93 of them and they all sat on dark ground, because the site used to
be dark. Under a cream theme most sit on light. The blanket conversion made them
`text-body`; genuinely inverse surfaces (lightboxes, media scrims, the ink nav,
ink contact cards) were given `text-on-inverse` by hand. When adding markup, ask
which ground the element sits on — the answer is no longer "always dark".

---

## Adding a language — the locale registry

**Three files declare the locales, and nothing else may.** An `'en'` or `'pl'`
literal anywhere outside them is a bug waiting for the third language.

| File | Owns |
|---|---|
| `api/config/locales.php` | server registry + fallback chains |
| `web/src/lib/locales.ts` | public-site mirror; `Locale` is **derived** from it |
| `app/src/locales.ts` | admin mirror (tab labels, empty draft bags) |

`web/astro.config.mjs` **imports** `LOCALES`/`DEFAULT_LOCALE` from the mirror
rather than repeating them — Astro's own `i18n.locales` is otherwise a fourth
list, and a route emitted for a locale Astro does not know leaves
`Astro.currentLocale` undefined on that page.

Server-side code reads the registry through `App\Support\Locales` (`codes`,
`default`, `chain`, `resolve`, `unsupportedKeys`, `all`) — never
`config('locales.*')` directly. `GET /api/site-config` serves the list as
`locales`, plus the resolved `locale` of the response itself; `web` mirrors
rather than consumes it because `Locale` is a compile-time union that decides
which routes `getStaticPaths` emits, and `cms.ts` warns (never throws) on drift.

**Adding `de` is one entry per file, plus `STATIC_SLUGS`.** That last one is
deliberate: `web/src/lib/slugs.ts` types `SlugMap` as `Record<Locale, …>`, so a
new locale is a *compile error* at the one place needing a human-chosen value.
To confirm the registry is still load-bearing, add a throwaway locale and run
`cd web && npx tsc --noEmit -p tsconfig.json` — it should report **exactly one**
new error, at `STATIC_SLUGS`. More than one means something drifted back to a
hardcoded pair. (Two unrelated errors are pre-existing; see *Type-checking
`web/`*.)

One thing is deliberately still per-locale and **not** registry-driven: the
`defaults: { en, pl }` on every `CopyField` in `packages/site-copy` — the UI
strings themselves. (URL slugs were the other, until the translated-slug series
moved them into one `slug` bag per table — see *URL slugs are one translated bag*
below.) Those used to be ~23 inline
`T = { en: …, pl: … }` dicts scattered through `web/src`; they are now one
registry (see *Editable page copy* below), and `resolveCopy()` falls back to
`en` for a locale with no default, so a third language is additive there too.

**A fifth place, outside all of this, also names a locale: `web/docker/nginx.conf`'s
`map $http_accept_language $preferred_locale`**, which picks the language for the
root-path redirect (see *Root → visitor's locale* below). Nginx can't read the
TypeScript/PHP registries, so it hardcodes `pl` directly — adding a third locale
means adding a line there too, or that locale's visitors silently land on `/en/`
from the homepage forever with no compiler or test to catch the omission.

`web/src/pages/index.astro` does **not** carry the same check, deliberately: it's
a prerendered page (`output: 'static'`, no adapter), and a prerendered route gets
no live request headers even under `astro dev` — confirmed by logging
`Astro.request.headers` there, which came back empty regardless of what the
client sent. It always redirects to `/en/`, is unreachable in production (nginx
answers `/` first), and exists only as a `pnpm dev`/`pnpm preview` fallback — not
something to check the redirect's language behaviour against.

### Which language the band writes first is a setting, not the registry order

Three different "first language" questions, three different answers — keep
them apart:

| Question | Answered by |
|---|---|
| Which locale is `x-default`, the root redirect, the fallback? | `default` in the registry |
| Which language is the admin's own chrome in? | `useUiLang()`, per user |
| Which language does the band write in first? | `content_locale_order` in `site_settings` |

The third is `App\Support\ContentLocales` server-side and
`useContentLocales()` in the admin, edited on the *Website modules* page. It
orders every translated input group, makes **only the first language's**
title required, and is the slug source when the English title is blank. A
Polish band writes Polish and keeps English as the site default for bookers.

**It is never read by the public site**, so changing it needs no rebuild and
marks nothing dirty. Reads always return a full permutation of the registry
(`normalise()` / `normaliseContentOrder()` append unmentioned locales), so a
language added after the band saved their order still gets an input everywhere.

**A form sends every locale, a blank one as `null` — never omits it.**
`compactBag()` returns `{en: null, pl: 'Tytuł'}`, not `{pl: 'Tytuł'}`: the
API's `setTranslations()` merges, so an omitted locale *keeps its old text*,
and "clear the English title, save" returned 200 and changed nothing. (The
first cut of this PR omitted blanks and did exactly that — caught in review.)
The old `{ en: form.title_en, pl: … || undefined }` had the opposite flaw,
always carrying an English string. Only the primary's field is `required`,
and only while **every** locale is blank, so an English-only post written
before a band switched to Polish-first stays saveable. Server-side,
`ContentLocales::firstFilled($bag, 'en')` replaced `$bag['en'] ?? reset($bag)`,
which for a Polish-only post fell through two nulls and slugged it `post`,
`post-2`, `post-3`…

**E2E must not write this row.** It decides which title is `required`, so a
spec that saves Polish-first fails every parallel spec filling only the English
title. `content-languages.spec.ts` serves the order through `page.route`.

Placeholders are one catalogue key each, resolved in the input's own language
(`t(key, {}, { locale: l })`); interface languages are their own list,
`UI_LOCALES` in `app/src/i18n/locales.ts` — a content language does not need
the admin translated into it. With a throwaway third locale in
`app/src/locales.ts`, `vue-tsc -b` reports **zero** errors: that is the check
that the admin is registry-driven, and it should stay at zero.

### URL slugs are one translated bag

Every table with slugs — tags, albums, shop_items, releases, concerts, posts —
stores one Spatie-translatable `slug` JSON column, `{"en": …, "pl": …}`, where
there used to be `slug_en`/`slug_pl`. A third language is a key, not a
migration. The series (#150–#155) moved **no public URL**; each table's PR
recorded every live URL before its migration and diffed after.

**The API's `slug` is the default locale's slug**, never blank, and is what
concert and merch URLs are built from in every language (the old `slug_en`
value). The full bag is `translations.slug`. Posts are the one table routed per
language: `postSlug()` (`web/src/lib/i18n.ts`) walks `[lang, ...fallbacks]`
over the bag, which for en/pl is exactly the old `slug_pl || slug_en`.

**`App\Traits\HasTranslatedSlug` owns the rules.** Uniqueness is checked
across **every locale of every other record** (`slugTaken()`,
`translatedSlugRules()`), which makes #83's bug — one record's Polish slug equal
to another's English one, silently shadowing a page — impossible for all six
tables. There is no DB unique index: MySQL cannot index an arbitrary JSON key
set. `applySlugBag()` is the generate-once policy: a filled locale is taken, a
blank non-default one cleared, the default never blanked, an absent one left
alone; on **create only** each titled locale gets a slug from its own title.
Tag alone re-slugs on rename. Shop items re-slug on rename when no default slug
is given — an endpoint behaviour kept as-is, which the admin never triggers.

**`concert-{id}` is data, not a fallback any more.** A concert with no
`slug_en` was served there; the migration wrote it in, because a missing
default slug is *generated* on the next save, which would have moved the page.

**The admin input is `TranslatedSlugInput`**, and three review findings shaped
it — each one a slug the form showed but did not save, or saved but did not
show:

| Prop | Rule | Why |
|---|---|---|
| `v-model:auto` + `slugPayload()` | an auto-following locale goes as **null** on create | the preview is a guess; only the server can suffix past another record's slug in any language (#150) |
| `followLoaded` (off by default; TagForm only) | a loaded slug equal to its name's slug keeps following | on anything public, a rename would re-slug and 404 every link (#152) |
| `editing` | on an existing record **nothing auto-fills**; regenerate is explicit | the API never invents a non-default slug on update, so a preview was either dropped or sent as an unchecked guess (#153, #154) |

So on an edit form the band saves exactly what the field shows.

`App\Support\Migrations\TranslatedSlugColumns` is the migration helper the
six migrations share; migrations re-run on every fresh database, so its
behaviour is frozen — add a method rather than change one.

### The fallback policy is *declared*, never scanned

Each locale gets an ordered `fallbacks` list; resolution walks
`[locale, ...fallbacks]` and stops at the first non-empty value. There is
deliberately **no "then try every other locale" tail** — invisible with two
locales, but at three it starts showing a German visitor Polish text. The old
`foreach ([$locale, 'en', 'pl'] …)` in `FaqSummaryResource` and
`WebsiteModuleController` was exactly that tail.

`en` and `pl` fall back to each other, which is a choice for *this pair* — a
half-translated FAQ should show the language it has rather than render an empty
accordion row in a green build — and is **not** a template. A third locale
should normally declare `['en']` alone.

`Locales::resolve()` returns `null`, not `''`, so the caller coerces and the
choice stays visible where a static build would bake it.

### Never derive one locale's URL from another

Routes build `alternates: Partial<Record<Locale, string>>` — a path per locale —
and hand it to the layout, which passes it to `BaseHead` and `LanguageSelector`.
Only the route knows the other locale's section slug (`/en/contact` vs
`/pl/kontakt`), so only the route can build it.

`BaseHead` used to compute `hreflang="pl"` as `${site}/pl${Astro.url.pathname}`,
describing a "/en is unprefixed" scheme the site had already stopped using: `/en/`
advertised `/pl/en/`, and `/pl/` claimed to *be* the English page. Wrong on every
page, well-formed markup, green build. `LanguageSelector` had the twin bug — a
hardcoded EN/PL pair with both options pointing at one href.

**A locale with no path is skipped, not guessed** — a wrong alternate is worse
for a crawler than a missing one. And `x-default` points at the **default
locale**, not the current page.

**The canonical is the current locale's entry in the same map**
(`canonicalUrl()` in `web/src/lib/locales.ts`), never `Astro.url.href`. On a
localised page the two agree. The legacy unlocalised routes (`/posts/{id}`,
`/concerts/{slug}`, `/about` …) render the English page at a second URL, and
each named *itself* canonical and sat in the sitemap — so search engines were
offered every English page twice, while a comment defended leaving `en` out of
their map as hreflang consistency. Build the map with `sectionAlternates()`,
which always carries every locale. A page's JSON-LD `url` goes through
`canonicalUrl()` too, and `isInSitemap()` (`web/src/lib/sitemap.ts`) lists only
paths under a locale: a new unlocalised page is out by construction.

**Every href is normalised to Astro's directory form** (trailing slash).
`build.format` defaults to `'directory'`, so `Astro.url.pathname` always ends in
`/`. A self-referential alternate that
differs from the canonical by one slash is a broken hreflang cluster, and it is
invisible unless you diff `canonical` against `hreflang` in `dist/` on the same
page. `canonicalUrl()` and `hreflangLinks()` share that normalisation.

**A hardcoded path in an `alternates` map is now a wrong hreflang**, not merely a
wrong footer link — and a wrong canonical, when it is the page's own locale.
`sectionAlternates()` resolves every section through the slug map for this
reason.

The alternates prop threads through 15 section/detail components that never read
it. That pass-through is why the bug survived: the plumbing looked load-bearing,
so nobody questioned that the *value* was structurally incapable of being right.

---

## The admin assistant — Translate buttons and the provider layer

Every translated text field in the admin is one component,
`app/src/components/admin/forms/TranslatedField.vue` (input, textarea or rich
editor per content locale), and that component is the **only** place the
Translate button exists. **A new hand-rolled `.trans-row` block in a form is a
regression** — it would be a translated field with no button, no
content-language `required` rule and no per-row error. Slugs are the one
exception (`TranslatedSlugInput`). `TranslateFormButton` ("Translate empty
fields") takes a form's bags keyed by each field's `fieldKey`; keyed any other
way, its requests and the rows' spinners stop sharing one pending state.

**The source of a translation is the first *filled* locale in content order,
not the primary.** A Polish-first band's backlog is English-only records
written before the switch, where PL is the empty row; a primary-only rule
would hide the button on exactly those rows (`utils/translationSource.ts`).
An empty row fills on one click; a filled row needs a second click within 3 s
(`utils/translateButton.ts`); the answer lands only if the row still holds
what it held at click time; the form-level fill never writes over a filled
locale and skips rows already in flight.

**Unset means off, not disabled.** `ASSISTANT_TRANSLATOR` (`none`|`deepl`,
`config/assistant.php`) picks the driver and `DEEPL_API_KEY` is its key; a key
alone enables nothing, in production too. `GET /api/admin/assistant/capabilities`
reports what exists and the admin renders a button **only** for that — a
disabled control nobody can enable from the UI is a control pretending to be
one (the `ALWAYS_ON_MODULES` rule). CI has no key: Pest fakes `Http`, and
`e2e/tests/admin/assistant-translate.spec.ts` serves both endpoints through
`page.route`. A spec that reaches DeepL is a bug.

**Provider language codes live in the registry, not the driver.** DeepL wants
`EN-GB`/`EN-US` as a *target* and deprecates bare `EN`; a `['en' => 'EN-GB']`
map inside the driver would be an `'en'` literal outside the three registry
files, so `config/locales.php` carries `translation.deepl` per locale, read
through `Locales::translationCode()`. **DeepL takes the region for `target_lang`
only** — its `source_lang` list is bare languages — so the driver strips it for
the source. A faked HTTP layer cannot see provider-side validation: the first
real EN→PL call after a new key is worth watching once.

**One request per field, all-or-nothing per request.** The form-level fill
issues them in parallel so a slow or failed field leaves the others filled,
and no request nears the 50-item cap. Translations are cached by text for 30
days (`Cache`), so dev and E2E pointed at a real key cost no quota on repeats.
The block editors append `useId()` to their `fieldKey` (`post.block.text#…`)
because several blocks render the same field; phase 2's style-example
resolver must strip that suffix.

### Who may spend the tokens — per-user access and superadmins

`users` carries `is_superadmin`, `can_translate`, `can_enhance` (all default
`false`). `User::mayTranslate()` / `mayEnhance()` are the rule: a superadmin
always may; anyone else only what a superadmin switched on. **Enforced on the
server, twice**: `capabilities` is per user (provider configured AND allowed),
so the admin never renders ↔/✦ for a disabled user — and `translate` /
`rewrite` 403 on their own, because hiding a button saves no tokens from
someone calling the API by hand. Only a superadmin may send the three flags
to `POST`/`PUT /api/users` (anyone else gets a 403, not a silent drop), and
the last superadmin can be neither demoted nor deleted (422). Only an `admin`
can be a superadmin (anyone else never reaches the Users page), and leaving
`admin` counts as a demotion; a superadmin's own account — password, email,
role, existence — is a superadmin's business only, or a regular admin could
reset a superadmin's password and sign in as them. The count runs under a
row lock inside the write's transaction. The migration made every existing
admin a superadmin; the seeder and `bandms:create-admin` flag the first admin
themselves, because on a fresh database the backfill runs on an empty table. Assistant tests act through
`actingAsAssistantUser()` — `actingAsUser()` now has neither feature. The
Users page reads "am I a superadmin" from the users list, not the stored auth
user: a session from before this feature carries no flags.

### Phase 2 — the Enhance menu and `TextModel`

The second provider, `App\Assistant\Text\TextModel`, is deliberately not
`Translator`: DeepL translates better and cheaper; the text model rewrites
(`rewrite()`, the Enhance menu) and classifies (`structured()`, the phase-3
crawler's triage — implemented and tested now so the interface does not
change under code built on it). `ASSISTANT_TEXT_MODEL_DRIVER=anthropic` +
`ANTHROPIC_API_KEY` switch it on; model ids are config
(`ASSISTANT_TEXT_MODEL` for rewrites, `ASSISTANT_TRIAGE_MODEL` for triage),
never literals. The call goes through the official `anthropic-ai/sdk`
behind one seam, `MessagesGateway`; tests stub the gateway
(`tests/Support/StubMessagesGateway`) or bind `tests/Support/FakeTextModel`
over the interface — **nothing in CI reaches Anthropic**. Every call:
`maxTokens` 16 000 (thinking tokens count against it), effort `medium`,
adaptive thinking (omitted = default), the server-side refusal fallback
(`betas: server-side-fallback-2026-07-01`, `fallbacks: 'default'`), and no
prompt cache — the system prompt is under the cacheable minimum.

**Length is a contract.** The request carries the field's `maxLength`, the
prompt states it, and a result over it or a `max_tokens` stop is a 503 —
never a cut-off paragraph in the band's field, never text that Save would
422. `RewritePrompt`'s facts line is the first thing to read when touching
the prompt: every mode keeps names, dates, times, places, prices, URLs and
numbers verbatim. `StyleExamples` is the "write like us" map from a
`fieldKey` to that field's recent values (the `#uid` suffix stripped) — the
same map phase 3's outreach draft will use. `RewriteResult::clean()` strips
the quotes or "Here is…:" line the prompt forbids — guarded by the original
text, so a heading the band wrote ("Support acts:") or quotes they wrapped
their own text in stay — and `isUnsafeHtml()` (called by the controller)
refuses script-capable and embedding tags, script/data URLs and inline
handlers in HTML. Both reviews of this phase found the same thing twice:
"facts survive" is a rule for our own post-processing as much as for the
model, and the prompt must say the examples show the *voice only* — the
other concerts' dates and prices are not facts for this one. nginx's
`fastcgi_read_timeout` is 120 s and the SDK call times out at 110 s with one
retry, so a long `longer` rewrite is a 503 the admin can show, not a 504.

### Phase 3 — the crawler

`assistant:crawl` dispatches one `CrawlSourceJob` per enabled source that
has its key; a source is a class implementing `App\Assistant\Crawler\Source`,
registered in `AssistantServiceProvider` and listed in
`CrawlerSettings::SOURCES` (its default caps and the free-tier ceiling a cap
may be raised to). `CapLedger` counts queries per **Pacific** day from
`assistant_runs` — when Google's and YouTube's free quotas reset; counted on
the band's Warsaw clock, the 03:00 run and a manual one the evening before
land in one quota day and spend the cap twice. Findings upsert on
`(source, external_key)`; a re-crawl refreshes only the text — status, kind,
triage and a known country or lead type are never reset, so a dismissed
finding stays dismissed. Settings are one JSON row
(`site_settings.assistant_crawler`), superadmin-only, normalised on every
read; `assistant_findings` and `assistant_runs` are prod-only in
`scripts/prodsync/tables.py`, because a push resetting the run ledger would
let the next run spend the day's cap again.

**Two ways to say no in the inbox.** *Not now* snoozes one finding
(`status = snoozed`, `snoozed_until` = 1, 3 or 6 months on) and
`AssistantFinding::wakeSnoozed()` puts it back to `new`, stamping `woke_at`,
when the inbox, the dashboard widget or the digest next reads — there is no
scheduled job, so a missed run cannot leave one asleep. The digest counts
`woke_at` beside its usual clock, so a woken finding is in the next Monday
mail although it was triaged months before. *Wrong* dismisses it and, with its checkbox, blocks
its **site**: `SiteKey::for()` — a website's host (a block covers its
subdomains), but on a platform the *account* (`instagram.com/<name>`,
`reddit.com/r/<sub>`, a YouTube channel id), because blocking a host there
would block every account on Facebook. A URL with no readable account (a
post permalink, a Maps link, setlist.fm) has no site and offers no checkbox.
`CrawlSourceJob::upsert()` skips a *new* finding from a blocked site; rows it
already had are refreshed as before. `assistant_blocked_sites` is prod-only
too — a push must not unblock what the band blocked.

**Every credential travels in a header** (`X-Goog-Api-Key`, `x-api-key`,
`Authorization: Bearer`, basic auth for Reddit's token), never the URL: a
Guzzle connection error prints the full URL, and that text lands in
`assistant_runs.error`, which admins read. Sources throw plain exceptions
and leave the catch to `CrawlSourceJob`. The registry is a singleton inside
a long-running queue worker, so anything a source caches between calls (the
Reddit token) must carry its own expiry.

**Run now** (`POST /api/admin/assistant/run`, 2/min) goes through
`CrawlDispatcher`, the same path as the nightly command; the jobs check the
caps, so pressing it spends nothing twice. `GET /runs` adds `remaining`
(today's cap left) and `failing_runs` (failed in a row — three is the
inbox's banner).

**Triage** (`TriageFindingsJob`, queued by `assistant:triage` at 03:40 when a
text model is configured) sends new findings to the triage model in
batches of 20, at most 200 a night. Two kinds never reach it: a lead whose
name matches a venue, band or contact already on file (`triage.known`,
`similar_text` ≥ 85 on an ASCII-folded name) and a page another finding
already has (`triage.duplicate_of`, by `GoogleCseSource::normaliseUrl`).
A batch is written whole or not at all: an answer off-schema, or one that
skips a finding, fails the job and leaves the rows for the next night.

**Save as… creates through the record's own endpoint, then links.** The
inbox opens the usual quick-add (venue, band, contact) prefilled from the
finding; on success it calls `POST /findings/{id}/saved {type, id}`, which
marks the finding saved and stamps `source = assistant:<id>` on the record
when it has none. So validation lives in one place — a duplicate venue name
is that form's 422 — and a failed create leaves the finding `new`.

**The digest** (`assistant:digest`, Monday 08:00 Warsaw) mails what
`DigestBuilder` returns: findings triaged since `site_settings.assistant_last_digest_at`
(`triaged_at`, so one scored after a Monday reaches the next digest) scoring
≥ 50 — ten best leads by country, twenty mentions, five news; the first
digest covers one week. One mail per recipient.
Nothing new means no mail and no stamp, never an empty Monday. Recipients are
`digest_to`, else every superadmin — **not** `ADMIN_EMAIL`, which production
leaves blank on purpose. Without a text model *bound* (`NullTextModel` —
which a driver set without its key also gives) nothing is ever scored, so the
floor is dropped and `found_at` is the clock; `assistant:triage` makes the
same check and does not queue. The inbox link uses
`config('assistant.admin_path')` (`ADMIN_PATH`, now also passed to the
backend), so a relocated panel still gets a working link. `--preview` prints
the HTML and changes nothing.

**Adding a source** is one class implementing `Source`, registered in
`AssistantServiceProvider`, plus its entry in `CrawlerSettings::SOURCES`
(default caps and the free-tier ceiling) and its key list in
`CrawlerSettings::KEYS`. Sources are declared APIs and feeds — never a
scraper, never a page body.

**The dev stack does not crawl on its own** (`ASSISTANT_CRAWL_SCHEDULED=false`
in `docker-compose.yml`): dev and prod keep separate ledgers, so a real key in
both would spend each provider's cap twice. `assistant:crawl --source=…` by
hand still runs.

**The schedule lives in `bootstrap/app.php`'s `withSchedule()`, not in
`routes/console.php`.** That file runs on *every* boot — each test, each
queue job — while `withSchedule` runs only when the console app starts
(`schedule:work`, `schedule:list`). A test reading the schedule must call
`Artisan::all()` first, or `events()` is empty. The times are fixed (crawl
03:00, triage 03:40, digest Monday 08:00, Warsaw) so building the schedule
never reads the database.

**The backend suite runs with `memory_limit=1G` (`phpunit.xml`).** It holds on
to memory per test: `main` already needed 200–256 MB at 1830 tests, and the
crawler branch tipped it over php.ini's 256 MB, which surfaced as a fatal
"Allowed memory size exhausted" in whatever file happened to be loading
(`routes/api.php`, dompdf). That is a budget, not a leak fix — a test that
suddenly needs far more is still worth a look.

Design and plans: `docs/superpowers/specs/2026-10-29-admin-assistant-design.md`
(umbrella), `…/2026-10-30-assistant-enhance-design.md` + `plans/2026-10-30-assistant-enhance.md`
(this phase), `…/2026-10-30-assistant-crawler-design.md` +
`plans/2026-10-30-assistant-crawler.md` (phase 3).

---

## The activity log records every Eloquent write — and only those itemise

`App\Support\Activity\ActivityRecorder` listens to `eloquent.{created,updated,deleted}: *`
globally (`AppServiceProvider::recordActivity()`), so **a new model is logged
from its first line** with nothing to register. One `activity_logs` row per
request or job; its `activity_changes` hold `{field: [old, new]}` in `diff`
(not `changes` — Eloquent owns that name). The `RecordActivity` middleware
(appended to the `api` group) names the route and the record a request was
about, and records an authenticated write that itemised nothing — but only
when the route names a record, so a logout or an upload is not an "edit".

**What it cannot itemise:** anything that bypasses model events —
`DB::table()`, a query-builder `update()`/`delete()`, `sync()`/`attach()` on a
pivot, `saveQuietly()`. The request still shows up as an action on its record;
the field diff does not. Write through models when the history matters, or
call `recordField($subject, $field, $before, $after)` yourself —
`PostBlockSync` does, because a news body is a delete-and-bulk-insert. Two
lists are diffed per position (`blocks.2`), so one fixed paragraph stores one
paragraph.

**Rows are written through `DB::afterCommit()`, never inside the caller's
transaction.** The diff is taken when the event fires; the INSERT waits for
the commit. A rolled-back or retried transaction drops its pending rows, and
the log can never be the deadlock victim that takes a save down — the first
cut wrote inline, and review caught both: `PostController`'s retried
`post_blocks` transaction kept a stale log id whose row had rolled back, and
a swallowed exception from a log INSERT hid an already-aborted transaction.

- **A public-site rebuild is a `rebuilt` change on subject `PublicSite`**
  (`ActivityRecorder::recordRebuild()`, called from `SiteRebuild::rebuild()`
  — the one path both the button and auto-rebuild take). Its diff carries
  `trigger`, the pending `areas` read *before* they are cleared, and on a
  manual rebuild `changes`: snapshots of every log row after the previous
  rebuild — the edits that went live. An automatic one omits `changes`; it
  is filed inside the save that fired it. A rebuild a visitor's checkout
  fired is not logged, by the rule below.
- **Visitors are not logged.** An anonymous web request (sign-up, checkout)
  records nothing; jobs and commands are logged as the system.
- **People who are not users** (`ActivityRecorder::PERSONAL`: subscribers,
  fans, orders, tickets, allowed emails) are logged by field name only, with
  no label — a value in the log would outlive their own row after an erasure.
  A new model holding a non-user's personal data belongs on that list.
- **Redacted:** a model's `$hidden`, plus any column *or JSON-bag key*
  matching `ActivityRecorder::REDACTED` (password, secret, token, api key,
  credential, `ticket_code`) — stored as `***`, so the log still says it
  changed. A pattern, so a new secret column is covered without an edit here;
  a name it misses (a door code called something else) needs adding to it.
- **Skipped:** the log's own models, `SiteDirtyArea`, Passport's models, a
  timestamp-only update, and `db:seed`/`migrate*` runs.
- From/To filter in the **admin's** time zone: the SPA sends
  `tz_offset` (`getTimezoneOffset()`), `created_at` is UTC.
- `activity_logs`/`activity_changes` are **prod-only** in
  `scripts/prodsync/tables.py`: a `push --content` must not replace
  production's history with the local one.
- No pruning yet — nothing schedules `model:prune` in this stack.

Spec: `docs/superpowers/specs/2026-10-30-activity-log-design.md`.

## Fan sign-in — email is proven first, the password second

A fan signs in with the emailed link or with email + password. **Sessions live
in `fan_sessions`**, keyed by the SHA-256 of the token (a database leak hands
out nothing). They last 180 days *of use*: `config/fan_auth.php`
`session_days`, slid forward on use but written at most once a day.
`App\Support\FanSession` is the one answer to "who is this request" —
`FanAuth` and the public comments list both go through it.

**Sessions used to be 30-day cache entries (`fan_session:{token}`).**
`FanSession::migrateLegacy()` still honours one on first use and moves it into
the table, so deploying signed nobody out. It can be **deleted 30 days after
this shipped (2026-11-24)**, when every legacy entry has expired. The migrated
row is **backdated** 30 days: stamped "now" it would look like a link opened a
moment ago, and (below) could change a password without the current one.
`fan_legacy_revoked:{id}` (31 days) is how a password change signs out a
fan's legacy sessions too, since they are not rows to delete. The marker is
written **before** the rows are deleted and read again after a legacy row is
inserted, so a session moving at that moment cannot survive the change.

**Two addresses are the same only when `FanEmail::same()` says so — MySQL's
answer does not count.** `fan_accounts.email`, `orders.email` and
`tickets.holder_email` are `utf8mb4_unicode_ci`: `á` equals `a`, a control or
zero-width character equals nothing. Whoever owns `gmáil.com` can receive mail
at `victim@gmáil.com`, which the database calls equal to `victim@gmail.com` —
and a session shows its address's orders and tickets. So:

- **Magic-link and register take printable ASCII only** (`FanEmail::rules()`);
  login answers any other address with the ordinary `login_failed`.
- **Every lookup is `FanAccount::findByEmail()`** (or `findOrCreateByEmail()`),
  which drops a row that is not exactly equal; a raw `where('email', …)` on
  these columns brings back both the read and the bypass of the login limit,
  which is counted per spelling. When a lookalike holds the unique key, the
  request is answered as usual, nothing is mailed and the log names the fan id.
- `/fan/tickets` and `/fan/orders` filter the query's rows again, and a
  transfer compares owner and recipient the same way. Checkout keeps the
  address **as typed**, so a plain `===` refuses a buyer who typed capitals.
- `normalise()` lowercases ASCII only: `mb_strtolower()` folds the Kelvin sign
  into "k".

SQLite compares bytes, so `FanEmailTest` gives those columns a collation that
folds as MySQL's does; without that, these tests pass on broken code.

**The email is proven before the password is trusted.** `POST
/api/fan/auth/register` never signs anyone in and never sets anything: it
hashes the password and parks it, with the claim hash, in the link's
`FanMagicToken`; `verifyMagicLink` applies it. It answers identically for a
known and an unknown address, and `login` does too — a wrong password, no
account and no password all return `login_failed`, and a miss hashes against
`DUMMY_HASH` so it costs the same time. **That hash is fixed at bcrypt cost
12: changing `BCRYPT_ROUNDS` means regenerating it**, or a miss turns visibly
faster than a hit. Ten failures per address per 15 minutes is a 429
(`login_limit`). `current_password` has the same limit **per fan id**
(`fan-current-password:{id}`, cleared by a change), or a stolen session would
be a way to guess the password. It answers with the same code and its own
sentence. Only a wrong guess counts, not a missing one, and a fresh link
session (below) never reaches it.

**A password is checked and acted on under one row lock.** `setPassword` re-reads
the fan and the session inside its transaction before it decides, and `login`
opens its session only if the hash it verified is still the one stored;
otherwise a session could be opened on, or a password set over, a change that
landed in between. The mail goes out after the commit. **Both transactions are
retried (3 attempts) and so may run twice**: two fans signing in at once can
deadlock, because `FanSession::open()`'s delete of expired rows holds a gap lock
until its insert. Nothing that would double belongs inside — no mail, no
`RateLimiter::hit`; `setPassword`'s closure returns an outcome and acts on it
after. `rerunTransactions()` (`tests/Pest.php`) plays the retry, because the
suite's own outer transaction stops Laravel from doing it.

**The claim stops planting a password on someone else's account.** Without it,
anyone could register `victim@x.com` with a password they chose, and when the
victim opened the mail their account would carry the attacker's password. The
browser that registers keeps a random value under `fan_claim`, sends only its
SHA-256, and presents the value when the link is opened; a mismatch signs the
fan in and leaves the password unset (and only onto an account with none —
the conditional `UPDATE` is the check). **The consequence is deliberate:
register on a laptop, open the mail on a phone, and you are signed in with no
password.** `fan_claim` is one key mirrored by `web/src/lib/fanAuth.ts` and
`app/src/utils/fanClaim.ts`; keep them in step. Do not trust the URL for it.
A second registration replaces the claim, so only the newest mail can set its
password — unless the server **refuses** it: nothing was mailed, so
`withNewClaim()` (both apps) puts the earlier claim back. No answer, or a
gateway's 502/504, means a mail may have gone out, and the new claim stays (our
own 503, mail not sent, is a refusal). `/account` takes the claim before
the exchange and puts it back after anything but a success or a 401
(`linkWasRefused()`): a throttle, a 5xx, a page that is not JSON or no answer
may leave the link good.

**A provider button borrows the claim, and gives it back.** It makes a claim of
its own (`newProviderClaim()`, both apps) and puts the one it replaced aside
under `fan_claim_kept`, as `{own, earlier}`; a second press keeps the first
press's `earlier`. `/account` settles it: `auth_notice=confirm_email` drops it
(a mail now waits on the button's claim), and so does an exchange that set a
password or linked an identity; `auth_error`, a 401, and an exchange that did
neither put `earlier` back. It only ever goes back over `own`, so a claim made
since is never replaced.

**A `link` session under 15 minutes old may change the password without the
current one.** That *is* forgot-password: opening the mailed link proves the
mailbox. It is why a session records the **method its token carried**
(`FanSession::METHODS`) and why `created_at` must stay honest — see the
backdating above. `FanPayload::needsCurrent()` is the one rule, served as
`password_needs_current`. A password change signs out **every other session**
and emails the fan (`FanPassword::notify()`); a mail failure never fails it.

`FanPassword` is the one definition of the rules (8+ characters, **72 bytes**
max — bcrypt ignores the rest, and "ż" is two bytes, so going over has its own
sentence rather than a character count — and no NUL byte, which it refuses to
hash); `FanEmail` is the one definition of the address.
`FanMagicToken` is the one reader of `fan_magic:{token}`; a
token mailed before it carried an array holds a bare id and still works.

**The stored fan in `localStorage` is stale by design** (`password_needs_current`
flips with the clock; fans stored before this have neither flag), so `/account`
refetches `/api/fan/me` before showing the password form. Any answer carries
the token it was asked with, and **a late answer for an old token is
ignored**: it must not rewrite, or sign out, a newer session. The password
form and the comments island's profile and write requests go through an
`asSession()` helper for that (`FanSignInOptions.vue`;
`web/src/lib/comments.ts`). The rest have their own guard:

- **The fan's ticket and order lists** are `fanListQuery()`
  (`app/src/utils/fanQueries.ts`): keyed by the fan **id** (a token in a query
  key shows in the devtools) and asked with the token taken when the key was
  built. `setSession()` drops every fan list when the token changes, and the
  lists and the options section are keyed by the token, so a new session loads
  its own. A ticket transfer has no guard of its own: it is sent with the token
  of the moment, and its answer lands in the list it was sent from, which is
  gone once the session changes. `useFanNotices` clears the page's one-off
  messages the same way.
- **The comment list** goes through `commentListLoader()`
  (`web/src/lib/commentList.ts`): only the newest load applies, and an answer
  older than the session, or than a comment posted, deleted or renamed here, is
  asked for again. A new local change to the list must call `list.changed()`.
- **Unsent text under a post** goes on an explicit sign-out. A lapsed session (a
  401) keeps it for the fan who wrote it, and it is cleared if another signs in.

Test ids differ by surface: `fan-signin-*` on the public site
(`FanSignIn.vue`), `fan-login-*` on `/account`. E2E gets a fan from
`php artisan e2e:seed-fan-session --password=…`; without it the account is
link-only.

### Google and Facebook — a provider's word about an address is not proof

`FanSocialAuthController` (Socialite, stateless), `FanProviders`,
`FanIdentity` (`fan_identities`, unique on provider + provider user id). The
buttons are `ProviderButtons.vue` (under a post) and `FanProviderButtons.vue`
(`/account`); both are plain links to
`/api/fan/auth/{provider}/redirect`, so a middle click works, and a plain left
click first makes this browser's claim (below) and adds `claim_hash`.

**Which provider vouches for an address is config**
(`config('fan_auth.providers.<p>.trust_email')`), because an email here opens
tickets and orders:

| Provider | Vouches? | Why |
|---|---|---|
| Google | only for `@gmail.com` / `@googlemail.com`, or when the address's domain equals the account's `hd` claim, **and** `email_verified` is true | `email_verified` alone means "proven once": a Google account can be made on any address and keeps saying verified after the mailbox changed hands or its domain was sold |
| Facebook | never | Meta does not promise the address it returns is verified |

An address that is not vouched for takes the **mail path**: the fan is mailed
the usual sign-in link and lands on `/account?auth_notice=confirm_email`. So a
fan's *first* Facebook sign-in costs one mail click; later ones are instant,
because the identity is then linked. Flipping Facebook to `trust_email => true`
removes that click and lets anyone whose Facebook account carries your address
into your account — the band's call, not a default.

- **The state cookie plus the cache entry is the login-CSRF defence.** Socialite
  runs stateless and checks no `state` of its own. `redirect` stores
  `{provider, return_to, lang, claim_hash}` in the cache under a random state
  (10 min) and sets the same value in an HttpOnly `fan_oauth_state` cookie scoped to
  `/api/fan/auth`; the callback requires both, single use, **before** it calls
  `user()`. Drop that and anyone can sign a visitor in as themselves.
- **`setScopes()`, not `scopes()`.** `scopes()` merges into the driver's
  defaults and kept Google's `profile`; `setScopes()` replaces them (Google
  `openid email`, Facebook `email`).
- **A parked identity needs the claim**, exactly like a parked password. On the
  mail path the identity rides the link's token with the browser's
  `claim_hash`, and `verifyMagicLink` links it only when the exchange presents
  the matching claim. Otherwise an attacker whose Facebook account carries your
  address presses the button and you click a routine-looking mail. The notice
  therefore says to open the link in this browser, and a fan who opens mail on
  another device gets the sign-in with nothing linked.
- **An identity is never re-pointed.** `FanIdentity::linkTo()` returns the
  existing row when one holds the provider id, and the caller signs in as
  *that* fan; a second callback racing the first lands on the same row. A linked
  identity signs in as its fan whatever address the provider reports today.
- **The callback is always a 302 to `/account`**, never JSON: a person arrives
  from Google or Facebook, so every failure is `?auth_error=cancelled|no_email|failed`
  and nothing escapes as an exception, from the redirect either (the log gets
  the exception class, plus the provider's HTTP status and its OAuth `error`
  code when that is a plain `[a-z_]` word — never the message or the rest of
  the answer, which can hold a token or an address). **Both legs' limiters answer with
  the same redirect** rather than the framework's JSON 429:
  `fan-social-redirect` (20/min per IP) and `fan-social-callback` (60/min, a
  backstop behind it) are named limiters with a bucket each.
  `FanAccountView` shows the message, drops it from the URL together with the
  `#_=_` Facebook appends, and settles the claim (above). The message outlives
  a stored session that turns out to have lapsed; a new session, a sign-out or
  another sign-in attempt clears it.
- **`/account`'s buttons send `lang` only when the fan chose it**
  (`chosenFanLocale()`): it comes back as `?lang=`, which `useFanLocale` stores
  as a choice. The public site's is the page's own language, which is one.
- **The callback clears the state cookie only when it is its own.** A browser
  has one such cookie, so a second tab's sign-in replaces it; clearing it
  because the *first* tab's return failed would kill the second. The returned
  state's cache entry is spent either way.
- **No key, no button — read at runtime, nothing baked.** `GET /api/fan/auth/providers`
  lists only providers whose `services.<p>.client_id` and `client_secret` are
  both set, and both UIs fetch it when a signed-out form shows. A key added
  later needs no site rebuild; a failed request means no buttons and a
  working password form. The redirect of an unconfigured provider is
  `/account?auth_error=failed`; only a provider name the route constraint does
  not know is a 404.
- **Redirect URIs derive from `FRONTEND_URL`** (`services.<p>.redirect`,
  `…/api/fan/auth/{provider}/callback`; Caddy already sends `/api/*` to the
  backend). A wrong `FRONTEND_URL` is a provider error page, not a code bug.
- **`services.google` and `services.facebook` are shared.** The crawler
  (`api_key`, `cse_id`) and the Facebook page sync (`app_id`, `page_access_token`,
  …) already live under those keys; fan sign-in only adds `client_id`,
  `client_secret`, `redirect` and `guzzle` (the timeouts) beside them. A second `'facebook' => [...]`
  entry in `config/services.php` silently *replaces* the first — it happened
  while this was built, and nothing errored. Add keys inside the existing array.
- **What we keep:** the email address and the provider's account id
  (`fan_identities`). Never the provider's display name, photo or friends — a
  new account's `name` is the email's local part and the first comment still
  asks for a display name. `FanIdentity` is on `ActivityRecorder::PERSONAL`
  (field names only). The privacy copy says so (`socialSignInBody`).
- E2E: `e2e/tests/public/fan-social-login.spec.ts` serves the provider list
  through `page.route` and stubs the redirect; **nothing reaches a provider and
  the dev stack has no keys**.

## News comments are read and written at runtime — nothing about them is baked

A signed-in fan comments under a news post; the comment is public at once, in
a flat list. `post_comments` (`PostCommentController`, moderation in
`AdminCommentController`), rendered by the `PostComments.vue` island that
`PostDetail.astro` mounts in `#comments`.

**The build never fetches comments.** The island calls
`GET /api/posts/{post}/comments` in the browser, so a comment, a hide, a
delete or a block needs no rebuild and marks nothing dirty. The one baked bit
is `posts.comments_enabled` — it decides whether the island is mounted at
all, and rides the post save's own `posts` dirty mark. The API enforces it
regardless (`enabled: false`, and a 403 on write), so a post switched off
since the last build shows no block rather than a dead form. The page gates
on `!== false`, for the same fail-open reason as the module map.

**Above the post's flag sits a site-wide switch: the `comments` module.** A
post takes comments only when `CommentSwitch::on()` (the `comments`
`website_modules` row; a missing row counts as on) **and** its own
`comments_enabled` are both true — `PostCommentController::open()` is the one
check, for the list and the write. It is the band's brake for a spam wave and
its setup choice for a site with no comments, so switching it off takes effect
on the **next page view**, not the next build: the island hides itself on
`enabled: false`. **The module is deliberately not a build gate** —
`PostDetail` mounts the island on the post's own flag alone. Gating the build
on it too was the first cut, and review caught the asymmetry: a rebuild while
off baked every article without an island, so switching back on brought
nothing back until someone rebuilt again (`comments-switch.spec.ts` pins it:
off, rebuild, on). What the build knew is passed as the island's
`initiallyEnabled`, so a page built while off bakes no form (no flash, nothing
for crawlers) yet still asks and reappears when switched on — which needs the
island's always-rendered `.pc-root`: `<astro-island>` is `display: contents`,
so without a box `client:visible` would never fire. Off never writes a post's
flag, so on again restores every post as it was, and the post editor hides its
checkbox while off. A content push carries the switch — see `docs/prod-sync.md`. Admins flip it from Website modules or the top of the Comments page
(`CommentSwitchCard`, `PUT /api/admin/modules/comments`); publishers edit
posts but cannot read `/api/admin/modules`, so the editor asks
`GET /api/admin/comment-switch` (`useCommentSwitch()`, fail-open while
loading). `comments-switch.spec.ts` runs in its own Playwright project, last,
because switching comments off would fail every other comment spec beside it.

**"Verified" is the fan account** — the session `FanAuth` checks (link or password; see *Fan sign-in*).
The island reads the `fan_token` / `fan` keys the SPA's `/account` page writes
to `localStorage`; same origin behind Caddy, so one sign-in serves both. The
sign-in form on a post sends `return_to`, and the emailed link carries it as
`&return=`. `ReturnPath::clean()` (API), `app/src/utils/returnPath.ts` and
`cleanReturnPath` in `web/src/lib/comments.ts` are three copies of one rule —
a site-relative path, no `//`, no backslash — and must stay in step: the
value arrives in a URL anyone can write.

**`/account` follows `return` only in the browser that asked.** The island
stores the path under `fan_return_to` when the link is requested, and
`consumeReturnPath()` honours the link's `return` only when it matches (once).
Without that, a sign-in link is a quiet login-CSRF: send someone your own
link with a `return` and they land on an article already signed in as *you*,
never having seen the account page. A browser that did not ask — another
device, or someone else's link — stops on `/account`, as it always did. Do not
"simplify" this to trusting the URL.

**The public name is `fan_accounts.display_name`, never `name`.** `name`
defaults to the email's local part, so printing it would publish half of the
fan's address. The first comment asks for a display name; `PUT /api/fan/me`
changes it. The public list carries no email and no fan id — `mine` is all
the page needs. `App\Support\DisplayName` is the one definition of the name
rule for both write paths. It refuses the band's own name (ignoring spacing
and invisible characters) **and nothing else**: names are not unique, so a
member's name, another commenter's, or a look-alike letter all pass — Block
fan is the answer. It strips a fixed list of invisible characters, not all of
`\p{Cf}`: ZWJ/ZWNJ hold emoji sequences and Persian/Indic spellings together.
A comment body that shows nothing (zero-width characters only) is a 422.

**The public list takes an optional fan token, and a bad one is not an
error.** It is not behind `fan.auth`: `FanSession::fan()` returns null for a
stale token and the reader is simply anonymous. `FanAuth` uses the same
helper, so "what is a valid session" has one answer.

**Hidden, or written by a blocked fan, means gone for everyone** — the author
included (`PostComment::scopeVisible()`). Moderation is `role:admin`, not
publisher: every row of the admin list carries the fan's email.

**The band is mailed two minutes after a post's first new comment, once.**
Nothing is held for approval, so the mail is the band's only prompt to look —
but one mail per comment let any fan flood the superadmins' inboxes. The
first comment on a post sets a cache marker and dispatches
`SendCommentDigest` with a delay (`config('comments.mail_delay_seconds')`);
comments arriving meanwhile find the marker and schedule nothing; the job
clears the marker and mails everything from that first comment on. It carries
ids, not models, so a comment deleted during the wait is just absent. It
clears the marker *before* reading — the other order loses a comment that
lands in between. Scheduling sits in a try/catch: a queue failure never costs
the fan their comment. **With `QUEUE_CONNECTION=sync` (the dev stack) the
delay is ignored** and each comment mails at once; the two-minute gathering
only happens under a real queue worker.

**How much one fan may post is the band's setting** — *Comments → Limit per
fan*, `App\Support\CommentSettings`, one JSON row in `site_settings`
(default 5 comments in 10 minutes). It is counted per fan **account** with
`RateLimiter`, not per address like the route throttle, which a shared
connection trips for everyone. Over the limit is a 429 carrying
`code: comment_limit` and a message worded for the fan; that code is how the
island tells it from the route throttle's 429, whose message is a framework
string in English and is never shown. The route's own `throttle:30,1` is only
a backstop behind it. A rejected comment does not count.

`PostComment` is on `ActivityRecorder::PERSONAL` and `post_comments` is
prod-only in `scripts/prodsync/tables.py`. E2E gets a fan session from
`php artisan e2e:seed-fan-session` (`seedFanSession()`), because the backend
runs with debug off and the emailed link cannot be followed from a test.

Spec: `docs/superpowers/specs/2026-11-18-news-comments-design.md`.

## A post with no `published_at` is a draft — and the admin reads its own routes

`GET /api/posts` and `GET /api/posts/{post}` return **published posts only**
(`Post::scopePublished()`); a draft's detail URL 404s, indistinguishable from
one that never existed. The Astro build reads those endpoints anonymously, so a
draft is never built. Until Sep 2026 there was no filter at all and every
draft was live — the admin's *Draft* label was a lie.

**The admin must not read the public endpoints.** `app/src/api/posts.ts`
fetches `GET /api/admin/posts` and `/api/admin/posts/{post}` with the Bearer
token — the `FaqController::index` / `adminIndex` split, not "the same URL
returns more when a token is present". Point the editor back at `/api/posts`
and its Draft filter, dashboard count and *Edit* on any draft all quietly
break, with a 404 for the last one.

**`published_at` is a switch, not a timer.** Any non-null value publishes,
including a future date; scheduling needs both a `<= now()` clause *and* a
clock-driven rebuild, neither of which exists — `TODO.md` has the design. Do
not add the clause on its own.

**`Post::factory()` is always published.** Its default used to be
`optional(0.8)`, i.e. 20% drafts, which would make any public-GET test flaky
now that drafts are hidden. Use `->draft()` when the test needs one.

**The migration `2026_09_16_000001_backfill_post_published_at` stamped every
dateless post with its `created_at`**, so hiding drafts removed nothing that
was visible the day before. It runs once and is deliberately irreversible.

### A post's dates: `content_updated_at`, and days rather than times

`posts.content_updated_at` is the modified date search engines get (JSON-LD
`dateModified`, `article:modified_time`, the sitemap's `lastmod`). **Never use
`updated_at` for it**: pinning a post or linking an album moves that too, and
until this column existed an edit to the body alone did not. `PostController::update()` sets it when the
title, intro, main image or blocks of an *already published* post differ
(`App\Support\PostContent`). Null means "never edited since the column
existed", and then nothing is claimed. An article taken offline, rewritten and
put back is not counted: nothing tells it from a draft.

**Dates go out as a day, never a timestamp** (`web/src/lib/postDates.ts`).
`published_at` is what the band typed, stored as if it were UTC, so its time of
day has no zone; sent whole it told Google a post came out an hour or two later
than it did. A modified day no later than the published one is left out.

**The sitemap reads `noindex` and the article dates from the built page**
(`sitemapItem()`, via `serialize` in `astro.config.mjs`), so it cannot
disagree with the page. Non-articles get no `lastmod`, and neither does the
sitemap *index*: the package stamps a whole file with its newest article's
date, which would announce a later show as nothing new. The `sitemapDates`
integration corrects the written XML, so it must stay after `sitemap()`.

**`update()` locks and refreshes the post at the top of its transaction.** It
is retried on a deadlock, and a model whose `save()` was rolled back believes it holds no
changes: the retry saved nothing and answered 200.

### Draft previews are baked at a secret URL

Every post carries `preview_token` (40 random chars, set on create, never
fillable, `$hidden`). The build fetches every draft from
`GET /api/internal/post-previews` and bakes each, through the real
`PostDetail` with `preview`, at `/{lang}/post-preview/{token}/` — a banner,
`noindex`, no comments, out of the sitemap. The admin links it from a draft's
row and its editor footer (`PostPreviewLink`, `utils/postPreview.ts`).

**`/api/internal/*` is for the build only, and two locks keep it that way.**
Caddy answers it with a 404 (a `handle` block *above* `/api/*`), and the
`internal` middleware 404s any request carrying `X-Forwarded-For`/`-Host`,
which Caddy always adds. The build reaches `http://backend` directly on the
Docker network, so it sends neither. A Caddyfile edit that drops the block
still leaves the middleware; do not add a third route there without both.

**A preview is a build, so it lags the editor.** Unsaved edits, a build in
progress, and saved changes no build has run since (auto-rebuild off) all
leave it stale, and the link says which. A rebuild for a preview publishes
every other pending change too — there is no partial build.

**`getPostPreviews()` fails open to no previews** — a broken draft list must
never take the all-or-nothing build down. The token is checked
(`previewableDrafts()`) before it becomes a path segment. The token is
obscurity, like a rider link: anyone holding the URL sees the draft.

**So nothing may record that URL.** The preview passes `noAnalytics` to
`BaseLayout` — no consent card, no GA tag, because GA would store the token
as `page_location` for anyone with access to the property — and
`welcome.ts`'s `EXCLUDED_PATHS` keeps the welcome screen off it. The token
goes only to `admin`/`publisher` (the roles that may read drafts), never
to a member-role session. `post-preview` is in
`WebsiteModuleController::RESERVED_SLUGS`, because the static route would
otherwise shadow a module given that slug.

## FAQ entries are per subpage

`faqs.module_slug` mirrors `website_modules.slug`, so FAQ categories track the
site's sections instead of being a second taxonomy. `<FaqSection module="…" />`
is already in all nine section components and renders nothing when that page has
no published questions.

That is a *content* check, and deliberately so: the "gate on the module map, not
on the data" rule above is about links that can 404, and this section links
nowhere. An empty accordion is worse than an absent one.

`module_slug` is validated against live `website_modules` rows, so adding a
module makes it an FAQ category with no code change. Disabled modules are still
valid targets — switching a section off must not make its questions unsavable.

---

## Editable page copy lives in `website_modules.settings` — every string, via `@bandms/site-copy`

A generic bag shaped `{"field": {"en": "...", "pl": "..."}}`, not named columns —
six Contact fields as columns would put one module's fields on every module's
row. `GET /api/site-config?lang=xx` serves it as `module_config.<key>.settings`
flattened to **the requested locale only** — a field with no value in that
language is omitted, and the registry default fills it. It used to walk the
en↔pl fallback chain, which was right while the bag had nothing else to fall
back to and is wrong now: a Polish-only "Upcoming shows" heading would leak
onto `/en/` while the admin's placeholder still promised the English default.
A sibling `settings_fallback` carries the chain-resolved bag, and
`resolveCopy()` reads it for **one case only: a field whose registry default
is empty** (the Contact kicker, the footer headings) — there "print the
default" would print nothing, and a band that wrote the field in one language
has always seen it on both. The FAQ resource keeps its chain unconditionally,
because a question has no registry default.

**Which strings exist, and what they say by default, is the registry in
`packages/site-copy/src/modules/<slug>.ts`** — one `CopyField` per string on
the public site: key, admin label, fieldset `group`, and `defaults` per locale.
Both apps read it. The public site resolves a page's copy with

```ts
const t = moduleCopy(siteConfig, 'concerts', CONCERTS_COPY, lang)   // web/src/lib/copy.ts
```

and reads `t.upcomingTitle`; the admin builds its form from the same list and
shows each default as the input's placeholder. **Adding a string is one entry in
the module's file plus one `t.<key>` read** — no migration, no admin change.
The server still validates only shape and the 2000-char cap.

**There is no inline `COPY = { en, pl }` dict in a section any more, and no
literal English in a template.** The old ~23 dicts are gone; the last two
places that still hold a locale pair by design are month/weekday names in
`web/src/lib/calendarNames.ts` (calendar data, not band copy — shared by every page that mounts the availability calendar) and `nginx.conf`'s
Accept-Language map. A new hardcoded string in `web/src` is a regression —
`/pl/concerts` shipped English headings for months because Concerts, Posts and
Merch had never had a dict at all.

**Keys are permanent once shipped.** Overrides are stored under them, so
renaming `upcomingTitle` silently drops whatever the band typed. The mixed
casing (`reply_time_label` beside `formTitle`) is that rule in action: the
snake_case keys predate the registry and are what production rows hold.
`resolve.spec.ts` pins them.

**An empty default means "hidden until the band writes something"** — the
Contact kicker, the reply-time pill, the footer tagline. `resolveCopy()`
returns `''` for those, and the section gates on it — unless the band wrote it
in the *other* language, in which case that text shows (see above).
Whitespace-only overrides count as empty. A locale with no default of its own reads `en`, so a third
language does not blank 250 strings on day one.

**Templates stay templates.** `{date}`, `{n}`, `{band}` are substituted by the
consumer through `fillCopy()`; the band edits the sentence, not the value. The
`help` text of such a field says which tokens it takes.

**Islands get copy through props**, never by importing the registry — an island
has no `siteConfig`. Each one declares a `*Copy` interface and the section (or
`lib/copy.ts`, for islands shared across pages: the newsletter form, the cart,
the add-to-cart button, the order confirmation) shapes the registry into it.
The show page's ticket-checkout script builds markup from a
`<script type="application/json" id="tkt-copy">` blob for the same reason, and
escapes every string it puts into `innerHTML`.

**Four rows exist for their copy alone, and `NON_PAGE_MODULES` lists them.**
`footer` and `site` (nav labels, the FAQ block, the 404 page) have no route;
`home` and `privacy` (the policy plus the cookie banner) sit at fixed routes.
For all four the admin hides the URL-slug and per-page inputs, the hero-images
editor skips them (`home` is already its own hardcoded scope there), and the FAQ
admin does not offer them as categories. `enabled` means something for
`footer` (hides it) and `privacy` (unbuilds the policy page and drops the cookie
banner's link to it); `home` and `site` are in `ALWAYS_ON_MODULES`, which hides
their toggle and Live/Off badge — the public build ignores the flag, so a
switch there would be a control pretending to be one. Their `settings` bags
are seeded empty: the registry
carries the defaults. Neither `Header.astro`'s `MODULE_SLUGS` nor
`[lang]/[section].astro`'s section lists include them, so no nav entry or route
can appear by accident — and because they *are* module rows, their keys are
reserved by the effective-slug uniqueness check, which is what stops another
module claiming `/en/privacy`.

**The admin form folds each `group` into a `<details>`**, first group open.
`data-copy-group="<group>"` and `data-testid="page-copy"` are the E2E hooks;
`getByText('Band members')` now matches both a copy group and a visibility
toggle, so scope to the label.

**Verify a copy change mechanically, not by reading.** `tsc` does not check
`.astro`, so a mistyped `t.upcomingTitel` renders `undefined` in a green build.
`resolveCopy()` is typed with the registry's literal keys, which catches it in
`.ts`/`.vue`; for sections, `grep -o 't\.\w\+' <file> | sort -u` against the
module's keys settles it, and `grep -rl undefined web/dist --include=*.html`
after a build should be empty.

Editors live at **`/admin/website-modules`** (page copy, per module) and
**`/admin/faqs`** (questions, grouped by subpage).

---

## The welcome screen and the consent card

A first-time visitor gets a GA consent card (a modal; a slim strip on the
excluded paths) and then, optionally, a welcome screen. Both are islands in
`web/`; the show rules are pure functions in `web/src/lib/welcome.ts`, which
also holds the **excluded paths** (privacy, rider, ...) — a new page that must
not be covered goes there.

- **Settings are `site_settings.welcome_screen`**, read through
  `App\Support\WelcomeSettings` and served **top-level as `welcome`** in
  `/api/site-config`, never inside `module_config` (same reason as hero
  images: `slugs.ts` iterates `module_config`'s keys).
- **The `welcome` website_modules row is created disabled**, and `enabled` is
  the master switch. A fresh or synced database shows nothing until the band
  switches it on.
- **`PUT` never changes `campaign`; only `POST .../campaign` does.** A stamp
  re-arms **every** visitor, including the E2E ones. That is why
  `anonymousVisitor()` (`app/e2e/fixtures/visitor.ts`) reads the *live*
  campaign instead of hardcoding one (memoised per process; `{ fresh: true }`
  re-reads after a stamp), and why **both** welcome specs stamp and both run
  last: `welcome-admin` and then `welcome-public` depend on every chain's leaf
  (`WELCOME_AFTER` in `app/playwright.config.ts` — a new chain's leaf joins
  it), or a stamp would re-arm the seeded visitor of every spec running beside
  it whenever the module is on, as it is on a prod-synced DB.
- **Both welcome specs put the campaign back** in `afterAll`, through
  `setWelcomeCampaign()` → `php artisan e2e:set-welcome-campaign` (no admin
  route can lower it). `site_settings` is a content table, so a stamp left on
  the dev DB would ride `sync_db.py push --content` and re-show the screen to
  every production visitor — see `docs/prod-sync.md`.
- **The geo data is written as `www-data`.** The entrypoint runs
  `geoip:update` through `su -s /bin/sh www-data`, because the weekly run is
  the scheduler (www-data) and a root-created `storage/app/geoip/` made every
  later install fail. A manual run is `docker exec -u www-data …`.
- **Public specs use `anonymousVisitor()`, never an empty storage state** —
  it seeds consent and welcome-seen, and without it the consent card covers
  the page and every click times out.
- **The two consent buttons must stay equal** in size, weight and colour.
  That is a legal requirement (no nudging toward Allow), not taste.
- **Geo targeting fails open.** `GET /api/welcome/nearby` answers from a
  MaxMind GeoLite2 database on our own server; with no key, no database, an
  unknown IP or any error it returns "not near", and the ordinary screen
  shows. The visitor's IP is never logged or stored.
- **`MAXMIND_ACCOUNT_ID` and `MAXMIND_LICENSE_KEY` must be in the backend
  `environment:` of *both* compose files** (the usual env-reaches-the-container
  rule above). The `.mmdb` lives on the storage volume and is fetched by
  `geoip:update` — weekly, and by the entrypoint when it is missing.

---

## Astro islands cannot share props — use a nanostore

Two islands on the same page are two separate Vue apps. The availability
calendar and the contact form talk through `web/src/stores/booking.ts`, the same
way the cart icon and drawer share `cartItems`. That pattern is proven in this
build; do not assume an Astro `<script>` tag can import the same store instance.

**Island props are serialised to JSON**, so a function prop throws at build time.
`ContactForm` takes `bookingSubject` as a `'… {date}'` template string and does
the interpolation itself for exactly this reason.

**A modal island needs `client:idle`, not `client:visible`.** It renders nothing
until opened, so a visibility trigger never fires and its document-level click
listener never attaches. Triggers elsewhere on the page carry
`data-open-availability` and are picked up by delegation from `document`, which
avoids passing a handler across the island boundary.

---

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

---

## A conditional around a named slot does nothing — Astro hoists it

**Symptom:** a component branches on `Astro.slots.has('x')`, and the branch is
taken even when the caller's condition was false. In `PageHero` that meant a
band with no social links got the split grid and an empty 40px column.

```astro
{socialLinks.length > 0 && (
  <Fragment slot="aside">…</Fragment>   <!-- ← registered either way -->
)}
```

**Root cause:** Astro collects named slots into the slots object at compile
time, so the key exists regardless of the runtime condition;
`Astro.slots.has('aside')` is `true` whatever `socialLinks` holds.

**Fix — test for *content*, not presence:**

```astro
const asideHtml = Astro.slots.has('aside') ? await Astro.slots.render('aside') : ''
const hasAside  = asideHtml.trim() !== ''
…
{hasAside && <div class="ph-aside" set:html={asideHtml} />}
```

Putting the condition *inside* the Fragment is still right — it stops the
content rendering — but on its own it does not collapse the layout, because the
slot is registered either way. Both halves are needed.

**Verify in `dist/`, forcing the condition false**, since the wrong behaviour is
invisible in source and in a green build:

```bash
sed -i 's/{cond \&\& (/{false \&\& (/' web/src/components/sections/X.astro
cd web && pnpm build && grep -c 'ph-aside' dist/en/x/index.html   # must be 0
```

## `Teleport` in an Astro island must be gated on mount

**Symptom:** two modals on one page, and the second one never opens. Its trigger
is in the DOM, its click handler is written correctly, and nothing looks wrong.
The console holds the answer:

```
Hydration completed but contains mismatches.
TypeError: Cannot read properties of null (reading 'insertBefore')
```

**Root cause:** Astro server-renders Vue islands. A `<Teleport>` rendered on the
server leaves behind a hydration anchor that is not in the emitted HTML, so Vue
throws while patching it. With a single modal the failure is survivable — the
dialog still works. With two, the second teleport's anchor resolves to `null`,
that component never finishes mounting, and the `document` click listener it
attaches in `onMounted` is never registered. The dialog is simply inert.

**Fix (in `web/src/components/ModalShell.vue`):** render nothing until mounted,
so the teleport is client-only.

```vue
const mounted = ref(false)
onMounted(() => { mounted.value = true })

<Teleport v-if="mounted" to="body">
```

**Why it is worth knowing:** the first symptom is a *silent* failure in an
unrelated component, and neither `astro build` nor the token lint nor `vue-tsc`
says a word. Only a browser console does — which is why the public-site specs
capture `pageerror`.

---

## E2E specs that write to the dev database must restore it

`website-modules.spec.ts` edits real page copy, and the public site bakes
whatever is in the database when its container starts — so a run that does not
clean up leaves `E2E KICKER 17878…` on the live contact page until someone
notices. That spec now captures the original value in `beforeAll` and writes it
back in `afterAll`.

Anything else that mutates shared dev content needs the same treatment. Note
that restoring the row is not enough on its own: the public container still
holds the stale build, and a **`docker compose restart web`** is what re-fetches
and rebuilds. `docker compose up -d web` will report "Running" and change
nothing.

---

## Availability is cached for 5 minutes

`GET /api/band-profile/calendar/availability-range` caches per month-range, so a
concert added in the admin can take up to five minutes to show as `booked` on
the public calendar. That is deliberate — every uncached day means re-parsing
each member's remote iCal feed — but it makes "I added a gig and the calendar
still says open" a non-bug. `php artisan cache:clear` forces it.

It also makes the endpoint look broken when testing: querying a range, changing
data, then querying the same range returns the first answer.

---

## E2E fixture names need more than a timestamp

`SeedE2eTicket` built its fixture names from `now()->format('YmdHis')` against
`venues.name_unique`. Playwright runs specs in parallel, so two seeds in the same
second collided — and it surfaced as `fan-accounts.spec.ts` failing with a
duplicate-key stack, which reproduces in the full suite but passes in isolation.
That combination looks exactly like the machine-flake pattern below and is not.
The stamp now carries a random suffix.

**Triage note:** "passes in isolation, fails in the suite, *same spec every
time*" is a real ordering or contention bug. The machine-flake signature is a
*different* set of specs each run.

---

## The SPA is the admin panel — public pages live in `web/`

`app/` once carried the public site too. It no longer does: Caddy routes only
`/{$ADMIN_PATH:admin}*`, `/account*`, `/tickets/*`, `/tech-rider*`, `/assets/*`
and `/skanking-storks-icon.svg` to the SPA, and everything else falls through to Astro. 27 public
views (home, about, concerts, releases, posts, photos, merch, cart, checkout,
press, EPK, newsletter, the public rider…) were deleted along with their routes
and the redirect aliases that fed them; the surviving non-admin views are
`FanAccountView`, `TicketClaimView` and `TechRiderPreviewView`.

`/login` is absent from that list because the route no longer exists — see *The
front door* above. The admin prefix is a variable, so a hardcoded `/admin*` in
the matcher would silently strand a relocated panel.

**So a public page is built in `web/`, never in `app/src/views/`.** A route added
to the SPA that is not in the `@spa` matcher is unreachable in production while
working perfectly under `pnpm dev` — the dev server serves the whole SPA from one
origin and applies no allowlist. That divergence is why the broken public rider
survived: its E2E spec exercised the SPA's working copy while production served
Astro's stub.

**The `@spa` matcher and `app/src/router/index.ts` must be edited together.**

## Rider rendering is shared — `@bandms/rider-core`

The sheet a venue prints and the sheet the band previews are one component,
`RiderSheet.vue`, fed by one resolver. They were nearly duplicated instead, and
the failure mode that argued against it is specific: if two copies of the
resolver disagreed on channel numbering, the band would rehearse against one
patch list while the venue patched from another.

The package ships **TypeScript and SFC source, not a build** — both consumers
run Vite. That has two consequences worth knowing:

- `web/astro.config.mjs` sets `vite.ssr.noExternal: ['@bandms/rider-core']`.
  Without it Astro externalises the dependency and Node is handed a `.vue` file
  it cannot parse, failing the SSR pass with an error that names `astro build`
  rather than the component.
- The sheet is styled with **fixed values, deliberately**. It is a document a
  venue prints and must come out black-on-white whatever theme the site wears,
  so it lives in the package rather than in `web/src`, where the token lint
  (correctly) rejects raw colours. `scripts/check-tokens.mjs` walks `web/src`
  only — the lint boundary and the architecture boundary are the same line.

Its specs run under the admin's vitest (`app/vitest.config.ts` includes
`../packages/*/src/**/*.spec.ts`), so there is still one command and one bitmask
bit in `scripts/test-all.sh`.

### The sheet's words are a required prop, and they are not site copy

`RiderSheet.vue` holds **no strings**. Every word it prints — ~100 headings and
column names plus the enum tables (16 signal chains, 4 wireless types, 5
backline categories, 3 mic/DI choices, 31 instruments) — arrives through a
required `labels: RiderSheetLabels` prop, from `riderSheetLabels(locale)` in
`packages/rider-core/src/labels/`.

**Required, not optional with an English default.** Adding a field to
`RiderSheetLabels` is then a compile error at both call sites, which is the only
mechanism that forces a new sheet string to be answered in every language before
it ships. An optional prop would let one silently print English forever.

**They are deliberately *not* `CopyField`s in `@bandms/site-copy`.** Two
reasons, and the first is the weaker one: no band will ever want to edit "Ch" or
"STAGE BACK", and ~150 of them would bury the three real rider fields in
`/admin/website-modules`. The second is the one that matters — both apps must
print the *same* words, and two registries holding the same 150 strings is
exactly the drift this package exists to prevent. Same boundary as the fixed
styling: document vocabulary belongs to the document.

Who passes what:

| Surface | Locale | Why |
|---|---|---|
| `app/src/views/TechRiderPreviewView.vue` | `useUiLang()` | the band reading their own document — matches the panel around it |
| `web/src/components/PublicRider.vue` | `DEFAULT_LOCALE` | `/rider/{token}` is one unlocalised route; a per-rider language would need a column on the published snapshot |

**The instrument names are shared further still.** `InstrumentLabels` is split
out of the sheet bundle because `resolveStageInstruments()` bakes a name into
every channel row, and the admin's stage plot and placement modal render the
same 31 names from their own palette. That resolver takes the map as an
*optional* trailing argument defaulting to English — callers that render no
names (the completeness check, the version diff, the fixtures) should not have
to supply one — so the two admin call sites passing `instrumentLabels(uiLang)`
is a thing to check by eye, not something the compiler enforces.

**None of the three admin i18n guards can see any of this.** They walk `app/`,
and `RiderSheet.vue` now passes all three trivially — it holds no strings and
calls no `$t`. `packages/rider-core/src/labels/labels.spec.ts` is what checks
the bundles (pl mirrors en, nothing empty, every `{token}` is one `fillLabel`
fills, an unknown locale falls back to English), and
`e2e/tests/admin/rider-sheet-language.spec.ts` is what checks the *wiring* —
hardcode `riderSheetLabels('en')` in the preview and only that spec goes red.

## Clips are a library, attached polymorphically — posts reference, never own

**Clips and music videos are one library (Nov 2026).** The admin calls it
*Videos* (`/admin/clips`; `/admin/music-videos` redirects there). Every video
about the band is a clip, with `source` = `official` (the band made it) or
`fan` (someone else filmed it; the public site labels it *Fan video* and
credits `channel_name` → `channel_url` through `clipCredit()` in
`web/src/lib/clipCategory.ts`). `2026_11_16_000001_merge_music_videos_into_clips`
moved every `music_videos` row in as an official `music_video`-category clip
and repointed `memberables`, `shop_item_video` (→ `clippables`) and post
`ref` blocks (`music_video` → `clip`; refs to deleted videos dropped) — new
ids, because the two tables' ids overlapped. The Videos page lists every
video clip (audio providers excluded) and keeps the `music-videos` dirty
area; the Music page lists the `music_video` category. A `music_video` ref
entity, `/api/music-videos` and `MusicVideo` no longer exist. YouTube view
sync and Retrieve live in `ClipMetadataController`, key in a header.

`clips` holds every video; `clippables` is a
`morphToMany` pivot (`clippable_type` stores the **alias** from
`App\Support\ClipOwners::MAP`, enforced through `Relation::enforceMorphMap` —
never rename an alias, it is data). Owners get `->clips()` from the `HasClips`
trait, which also detaches on delete because a polymorphic column cannot carry
an FK. `Album` has the trait but the admin does not offer it: albums have no
public page.

**A model-event hook in a trait must not return a value.** `deleting` (like
`creating`, `saving`, `updating`) is a *halting* event: the first listener
that returns non-null stops every listener after it. `HasClips` used to
register `fn ($model) => $model->clips()->detach()`, and that arrow fn returns
`detach()`'s row count — so on any model with clips, `HasMembers`' own
`deleting` hook never ran and a deleted concert left its member links behind.
Both hooks are block closures returning `void` now; write new ones the same way.

**A post links a clip two ways, and they are different things.** A `ref`
block (`entity: clip`) places the clip *in* the article, where the block
sits. *Link to… → Videos* makes the post an owner (`post` alias, `clip_ids`
on the post endpoints), and the article lists those clips at its **foot** —
minus any a ref block already embeds (`footClips()`,
`web/src/lib/postClips.ts`), so a video never shows twice. A clip created
from the block editor's *Add a new clip…* is a real library row and
outlives the post.

**The clip form has no post picker, so it sends post owners back as it
loaded them.** `attach` is the full owner list and `syncOwners()` detaches
every omitted type, so a clip form that only knew concerts, releases and
merch would unlink the clip from every post on save. `ClipForm`'s
`keptOwners` carries any type it does not edit (posts, and albums, which it
used to drop the same way). A new owner type without a picker needs nothing
more; one *with* a picker goes in `EDITED_OWNERS`.

**Clip ids are referenced by post blocks, so no write path may
delete-and-recreate them.** `PUT /api/clips/{id}` updates in place and
`sync()`s owners; the concert form's quick-add goes through `POST /api/clips`
and `DELETE /api/clips/{id}/attach`, never through the concert PUT.

**`AttachedClipsField` reads the clips query, not the concert row.**
`ConcertForm` resets every field whenever its `initial` prop changes, so if
the field took `initial.clips` and the view re-derived `editing` from the
concerts query after each add, the refetch would wipe unsaved edits. The field
filters `useClips().query` by owner instead; `useClips` invalidates both
`['clips']` and `['concerts']`, so it stays current while the host form's
snapshot is left alone.

Category is free text with five presets (`ClipCategory::PRESETS`,
`app/src/utils/clipCategories.ts`). Public labels for the presets are copy on
the `site` module (`clipCategory*`); a custom category prints as typed. The
concert page heading is `CONCERTS_COPY.clipsTitle`. Rendering is
`ClipsGrid.astro` → `EmbedBlock.astro`, the same iframe a post embed uses.

**Audio is a provider, not a kind.** Spotify, SoundCloud and Apple Music are
entries in `EmbedProvider::HOSTS` like the video hosts; `EmbedProvider::AUDIO`
(mirrored by `isAudioProvider()` in `postBlocks.ts`) only tells the renderer
to size the frame from `EmbedBlock.astro`'s `SHAPE` map instead of the 16:9
box. Bandcamp is a plain link on purpose — its player wants a numeric id that
is not in the URL — until someone adds the page fetch.

A clip write marks **every owner's area** dirty plus `posts` (see
`ClipController::markDirty()`), and `band-profile` when `show_in_epk` is
involved.

**Four public surfaces read clips**: the show page and the news clip block
(PR 1, #122), the release page, the merch item page and the EPK (PR 2). The
EPK's list is `EpkSnapshotBuilder`'s `clips` — those flagged `show_in_epk`,
newest `recorded_on` first — and it is frozen in the published version like
everything else there: flagging a clip does nothing on `/epk` until someone
publishes a new EPK version. Snapshots published before the key existed carry
no `clips` at all, so the page reads `epk.clips ?? []`. `ClipsGrid` takes
`RenderableClip` (a `Clip` minus `show_in_epk`), which is what the snapshot
stores. The merch fetch passes `lang` for the same reason the release fetch
does — clip titles resolve per locale; the item's own fields are not
translated.

**Module state on the dev DB drifts — check it rather than assume it.**
`releases`, `merch` and `epk` used to be switched off there, which made
`release-detail`, `music`, `gallery` and `epk-modal` skip most of their cases;
as of 2026-10-05 every module is on. Specs that depend on a module either skip
on `modules.<key> === false` or, like `clips-surfaces.spec.ts`, switch it on
for their run and back after — with a trailing rebuild, because the served
site is what visitors (and the next spec) see, not the row.
`curl -s localhost:8081/api/site-config | grep -o '"modules":{[^}]*}'` shows
the current state.

**Two specs publish EPK versions for real, and they must not overlap.**
`epk-versions.spec.ts` and `clips-surfaces.spec.ts` each assert on whichever
version is live, so `app/playwright.config.ts` runs them in chained projects
(`epk-admin` → `epk-public`) and keeps them out of the `chromium` pool. A
third spec that publishes a version joins that chain, not `chromium`. With
*nothing* live beforehand `clips-surfaces` publishes nothing — the live
builder already serves the flagged clip, and a version published then could
never be deleted. The same applies to `band-profile-rider.spec.ts` and
`public/epk-modal.spec.ts`, which both write `epk_tech_rider_id`: they run in
the chained `rider-link-admin` → `rider-link-public` projects — two
single-file projects, not one project matching both files, because a shared
project still lets Playwright's default worker count run the two files
concurrently and reproduce the race the split exists to prevent.
`band-profile.spec.ts` joins the same chain (`band-profile-admin`, ahead of
`rider-link-admin`) for a related reason: its Bio/Career/Contacts saves
resend the *whole* form, including whatever `epk_tech_rider_id` it loaded, so
left in the parallel pool it can overwrite the rider specs' link mid-run or
resend a since-deleted rider's id and 422.

## Quality standard — tests run by default

**Always run the full test suite before reporting a feature done or before shipping.**
Quality over speed: a feature that breaks existing tests is not done, even if it works visually.

```bash
make test        # backend unit tests (Pest, ~15 s) — run after every backend change
make test-all    # unit + E2E Playwright — run before shipping
```

**Three unit suites, not two.** `app/` covers the admin SPA and `web/` covers the
public site's `src/lib` — `cms.ts` and `slugs.ts`, which decide what gets built
and where the nav points. That layer had no tests until two bugs in it shipped:
`astro build` is green whichever slug map it resolves, and E2E only ever sees
whichever config the API happened to serve, so neither stage can see the
difference. Anything in `web/src/lib` with a cache, a retry or a fallback belongs
in `web/src/lib/*.test.ts` (`cd web && pnpm test:unit`); `scripts/test-all.sh`
runs it under the same bitmask bit as the SPA suite.

### Every new or changed feature ships with tests — E2E included

**A feature is not done until a test exercises it the way a person would.** Unit
tests prove a function is right; they cannot tell you the button is wired to it,
the route exists, or the page renders. Before calling anything done, name the
test that would fail if the feature were reverted. If there isn't one, write it.

**Cover both halves.** Anything with an admin editor and a public result needs a
spec for each — they fail independently, and the public half is the one the band
actually cares about. Hero images shipped with five admin specs and *none* for
the public backdrop: a regression that stopped every page rendering a picture
would have passed the whole suite. `e2e/tests/public/hero-backdrop.spec.ts` is
that missing half, and the shape to copy.

| Change | Needs |
|---|---|
| New endpoint | Pest feature test — happy path, auth, validation |
| New admin screen | Playwright spec under `e2e/tests/admin/` |
| Anything a visitor sees | Playwright spec under `e2e/tests/public/` |
| Pure logic (resolvers, fallbacks, diffing) | Vitest beside the module |
| Bug fix | A test that fails before the fix — write it first |

**A permanently-skipped test proves nothing.** Data-dependent guards
(`test.skip(count === 0, …)`) are legitimate, but seed the data once by hand and
confirm the assertion actually passes before trusting it — otherwise a spec that
can never run reads as coverage while asserting nothing.

**Assert the shared thing, not the generic one.** `expect(h1)` passes whether or
not the page still uses `PageHero`; `expect('.ph-title')` is what catches a page
regressing to its own header and silently losing the backdrop.

- Run `make test` automatically after any backend change (models, controllers, migrations, resources).
- Run `make test-all` before every `/ship` or PR.
- Skip only when explicitly told to ("don't run tests" / "quick change") — and say so in the response.
- If tests fail after your change: fix them before reporting done. Distinguish between a **code bug** (fix the source) and a **test bug** (test is outdated — fix the test and explain why).
- **Rebuilds run tests by default.** Use `--skip-tests` to skip them when you're mid-feature and the suite is intentionally broken.

**The two frontend suites disagree on the filename, and the wrong one runs
nothing.** `app/vitest.config.ts` sets `include: ['src/**/*.spec.ts', …]`, so a
`*.test.ts` file under `app/src` is **silently ignored** — the suite goes green
having collected nothing, which looks exactly like a passing test. `web/` uses
vitest's default include and takes `*.test.ts`. So: `app/` → `.spec.ts`,
`web/` → `.test.ts`. After adding the first spec to a new area, check the test
*count* went up, not just that the run was green.

**Anything in `app/` that must be unit-testable belongs in `src/utils/`, not in
a composable.** The admin's vitest environment is `node`, and `useAuth` reads
`localStorage` at module load — so importing any composable that pulls it in
dies with `localStorage.getItem is not a function`. `riderDiff`, `venueGate` and
`heroImageScopes` are utils for exactly this reason.

### E2E: a Playwright `storageState` does not carry this app's auth token

`test.use({ storageState })` works for **page** tests, because the SPA reads its
token from `localStorage` and Playwright restores that into the page. But
`request.newContext({ storageState })` replays **cookies only** — and
`e2e/.auth/admin.json` holds zero cookies. An API context built that way is
anonymous, and every admin call 401s.

That is quiet in the worst way: a `beforeAll` that reads state to restore later
gets a 401, records "there was nothing there", and the `afterAll` either does
nothing or *clears* what it was meant to protect. `hero-images.spec.ts` hit both
halves. The fix is to read `auth_token` out of the storage-state file and send
it as an explicit `Authorization: Bearer` header — and to make the read **throw**
rather than return an empty result, so a failed capture cannot become a
destructive restore. Assert the restore's response too.

Note also that these spec files are **ESM**: `__dirname` is not defined. Use a
path relative to the Playwright cwd (`app/`), the way `test.use()` already does.

### E2E: a red run is often the machine — check the signature, not free RAM

The suite fails for machine reasons when Chromium and the Vite dev server
cannot get the memory they ask for. **Do not use a free-RAM threshold to
decide this** — the same commit and config produced:

| Reported free RAM | Result |
|---|---|
| 1.4–1.9 GB | 1–3 failures, a different set each run |
| 5.5 GB | 178 passed, 0 failed — 2.3 min |
| **176 MB** | **178 passed, 0 failed — 2.4 min** |

`FreePhysicalMemory` counts only unused pages, not reclaimable ones, so a low
reading does not mean memory is unavailable. An earlier version of this file
claimed a ~2 GB floor; the 176 MB row disproves it.

**Machine-failure signatures** — suspect these before suspecting the code:

- `[vite] http proxy error: /api/...` followed by `Error: read ECONNRESET` —
  **the most common one, and it is not memory.** The dev server's proxy could
  not reach the backend. Downstream, a save succeeds or fails invisibly and the
  spec times out waiting for a toast that never arrives, so the reported failure
  looks like a UI bug. Count them first: `grep -c ECONNRESET` on the run log.
- `FATAL ERROR: Zone Allocation failed - process out of memory` from the dev
  server (the OS refusing an allocation, not V8 hitting its cap — so raising
  `--max-old-space-size` makes it worse)
- `failed to create lease: write /var/lib/docker/buildkit/containerdmeta.db:
  read-only file system`, or `docker exec` returning **nothing at all** — Docker
  Desktop's VM disk has gone read-only. Every image build fails *and* the already
  running backend starts returning 500 because it cannot write. Nothing in the
  code is wrong — see *Docker goes read-only* below, and note that Docker
  Desktop's own Restart button does **not** fix it.
- `GPU process launch failed` from Chromium
- A different set of specs failing each run, or a spec the change cannot reach
- 30-second timeouts rather than assertion mismatches

**Do not assume memory.** Four consecutive runs on one commit failed
`auth`×4, then `concerts`+`shop`, then `releases`+`setlists` — every spec passed
in at least one run, and **no run produced an OOM or GPU signature**. What every
run did produce was ~22 `ECONNRESET`s clustered in its opening minutes, spread
across a dozen unrelated endpoints. An admin page fires 6–10 parallel API calls;
times two Playwright workers plus setup traffic, that lands on
`pm.max_children = 20` in `api/docker/www.conf`. Raising that pool is the
suspected fix and is untested — it trades RAM for connection headroom.

A single red spec that reproduces in isolation is a real failure. A different
pair each run, with resets in the log, is the stack.

Triage order when E2E goes red:

1. **Do the failing specs relate to the change?** A different set each run
   means the machine.
2. **Look for the signatures above.**
3. **Only then investigate the specs.**

If it is the machine, close browser windows and re-run. `workers` is pinned to
2 in `app/playwright.config.ts`; override with `pnpm test:e2e --workers=4`.
~15 tests skip by design (data-dependent guards), so "178 passed, 15 skipped"
is a full green run.

**Do not skip E2E on a low memory reading alone.** Run it; if it fails, triage
with the list above.

**`make` may not be available** — it is absent from the Windows dev setup, so
the `make` targets above are shorthand. Use `bash scripts/test-all.sh
[--skip-e2e|--skip-unit]` directly when `make: command not found`,
which runs frontend unit → backend unit → E2E and returns a bitmask exit code
(1 backend, 2 E2E, 4 frontend).
