# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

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

## Key environment setup

Copy `.env.example` to `.env` at the monorepo root before first run. After `make up`, run `make passport` once to generate OAuth keys and the default client credentials.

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

- **Every user-visible change gets a `CHANGELOG.md` entry in the same commit —
  the band reads it.** The admin's *What's new* page (`/admin/changelog`) renders
  the file, so write entries for them: plain language, what changed for them,
  no file paths or internals (those go in the commit body). Keep the shape the
  parser reads — `## [Unreleased] — YYYY-MM-DD (summary)`, `### Added|Changed|
  Fixed|Removed`, `- **Lead.** detail` bullets; `src/utils/changelog.spec.ts`
  fails on an entry it cannot read. `/ship` writes one; a hand-made commit must too.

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
is where the footgun entries in `docs/claude/` came from. Wrap at ~72 and separate
it from the subject with a blank line.

PR titles follow the same grammar. A squash merge makes the PR title a commit
subject on `main`, so a sentence-style PR title lands as a non-conforming
commit however careful the branch was.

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

---

## Hard rules — the short list

Each has its full story (symptom, root cause, how it was verified) in the
topic file named after it. **Read that file before changing the area.**

- **Never build an admin URL by hand** — `adminUrl()` from `@/config/admin`.
  There is no `/login` route; don't reintroduce `LoginView.vue`; the public
  footer must not link to the admin. `ADMIN_PATH` is baked into the SPA image
  at build time. → `routing-and-deploy.md`
- **A public page is built in `web/`, never in `app/src/views/`.** The Caddy
  `@spa` matcher and `app/src/router/index.ts` are edited together, and a file
  added to `app/public/` joins the matcher. → `routing-and-deploy.md`
- **`docker compose restart web` rebuilds the image's baked source, not your
  edit.** Code changes need `docker compose build web && docker compose up -d web`,
  then wait for `/tmp/site-built` and confirm the asset hash changed. Content-only
  changes need just `restart`. → `docker-and-web-container.md`
- **Every `try_files` ends in `=404`, and never uses `$uri/`.** → `docker-and-web-container.md`
- **Backend env vars must be in the `backend` `environment:` of both compose
  files**, and need a container recreate. → `docker-and-web-container.md`
- **`make fresh` must be followed by `make passport`.**
- **Docker builds failing?** Read-only FS, `no space left`, `no active session`
  and corrupt build cache each have a different fix — and never
  `docker system prune -a --volumes` or `docker image prune -a`. → `docker-disk-and-buildkit.md`
- **A green PR does not mean it deployed** — check the `push` run on `main`
  after merging. → `routing-and-deploy.md`
- **Type-check `app/` with `pnpm build` (`vue-tsc -b`), never
  `vue-tsc --noEmit -p tsconfig.json`** (checks zero files). `web/`:
  `npx tsc --noEmit -p tsconfig.json`, never `astro check`. → `testing-and-typecheck.md`
- **Public site: only semantic tokens** — no raw colour, font, radius, and no
  undefined token. → `theming.md`
- **Links to a module's pages are gated on `siteConfig.modules[slug] !== false`**,
  never on the data. A detail page never fetches its own record. Types in
  `web/src/types/` must match what the API actually sends. → `public-site.md`, `docker-and-web-container.md`
- **Anything the public site bakes calls `SiteRebuild::markDirty('<area>')`.** → `public-site.md`
- **Locales are declared only in the three registry files** (plus nginx's
  Accept-Language map); no `'en'`/`'pl'` literals elsewhere. Never derive one
  locale's URL from another. Forms send every locale, blanks as `null`;
  clearing one locale needs `forgetTranslation()`. → `i18n.md`
- **Every public string is a `CopyField` in `packages/site-copy`**; keys are
  permanent once shipped. → `site-copy.md`
- **Write through Eloquent models when history matters** — query-builder
  writes bypass the activity log. → `backend-data.md`
- **E2E specs that write shared dev content restore it** in `afterAll` (and
  rebuild `web`); E2E must never write `content_locale_order`. Specs that
  publish EPK versions or write one shared row run in chained single-file
  projects, not the parallel pool. → `testing-and-typecheck.md`, `clips.md`
- **A model-event hook in a trait returns nothing** — `deleting`/`saving` are
  halting events, so an arrow fn returning a value silently stops the next
  listener. → `clips.md`
- **Islands:** props must be JSON-serialisable; two islands share state through
  a nanostore; `<Teleport>` is gated on mount; a modal island uses `client:idle`.
  → `astro-gotchas.md`
- **Never make the GHCR images public** to dodge an expired token — renew the
  classic PAT (`read:packages`). → `routing-and-deploy.md`
- **`/go/{code}` (the Promotion logbook's counted link) stays out of both
  route files and keeps its own Caddy `handle /go/*` block** — the `web`
  group would store the visitor's IP and set cookies, and without the block
  every posted link 404s. → `promotion.md`
- **App unit tests are `*.spec.ts`, web unit tests are `*.test.ts`** — the wrong
  name is silently not collected. → `testing-and-typecheck.md`

## Topic index — `docs/claude/`

| File | Read it when you touch… |
|---|---|
| `routing-and-deploy.md` | `ADMIN_PATH`, Caddyfile, `@spa` matcher, SPA vs Astro routing, `deploy.yml`, GHCR token, verifying a deploy |
| `docker-and-web-container.md` | the `web` container (stale content, rebuilds, crash loops, publish/releases), nginx `try_files`, env vars reaching the backend, Passport after `make fresh`, Vite proxy |
| `docker-disk-and-buildkit.md` | Docker read-only / disk full / BuildKit wedged, pruning, the VHDX on `F:` |
| `testing-and-typecheck.md` | type-checking `app/` or `web/`, stubbing the API for a build, E2E auth tokens, fixtures, dev-DB restore, machine-flake triage |
| `public-site.md` | rider links, EPK versions, module gating, hero images, FAQ, welcome screen/consent, availability cache |
| `theming.md` | any CSS in `web/`, tokens, themes, `ThemeSlot`, content width |
| `astro-gotchas.md` | Vue islands (nanostores, `Teleport`), named slots |
| `site-copy.md` | public strings, `@bandms/site-copy`, page-copy admin |
| `i18n.md` | locales registry, content language order, translated slugs, fallbacks, hreflang/canonical |
| `posts.md` | drafts, post dates, draft previews |
| `clips.md` | clips / music videos, `clippables`, model-event hooks in traits |
| `rider.md` | `@bandms/rider-core`, `RiderSheet` labels |
| `backend-data.md` | social-link owners, the activity log |
| `admin-assistant.md` | Translate/Enhance buttons, DeepL/Anthropic providers, superadmin flags, the crawler, triage, digest |
| `admin-i18n.md` | the admin SPA's `TranslatedField`, Enhance menu, content vs chrome language, `src/i18n/` |
| `admin-build-guards.md` | the admin's `pnpm build` guard scripts (strings, keys, colours, contrast, radius, Tailwind sources) |
| `admin-ui.md` | admin colours/themes, `AdminModal`, discard guards, quick-adds |
| `fans-and-comments.md` | fan sign-in (magic link, password, claim), Google/Facebook, news comments |
| `promotion.md` | the admin's Promotion logbook (Facebook group posts), the counted link `/go/{code}`, its Caddy block |

Code comments, specs and older docs cite sections of "CLAUDE.md" by title;
those titles are unchanged and now live in the files above — sections cited
from `app/CLAUDE.md` (TranslatedField, the guards, admin colours, modal forms,
the assistant inbox) are in `docs/claude/admin-*.md`
(`grep -rn "<title>" docs/claude`).

**Per-folder files load on their own** once Claude reads a file under that
folder — not for root-level work (compose files, the Caddyfile, `scripts/`), so
a rule that must always apply belongs in this file:
`app/CLAUDE.md` (admin SPA conventions and hard rules), `web/CLAUDE.md` (public site — imports
`theming.md` and `astro-gotchas.md`) and `api/CLAUDE.md` (backend — imports
`backend-data.md`). Each carries its folder's commands and hard rules.
