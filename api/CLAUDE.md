# Backend API (`api/`)

Guidance for Claude Code when working under `api/`, the Laravel 11 REST API.
Repo-wide rules are in the root `CLAUDE.md`; the full stories behind the rules
below are in `docs/claude/`.

## Commands

- **Tests run in the `--target test` image stage** (SQLite in-memory, no stack
  needed) — see *Development commands* in the root file. Never
  `docker exec bandms_backend php artisan test`: the running image is built
  `--no-dev` and has no Pest.
- `bash rebuild.sh --backend-only` **from the repo root** after changing PHP
  files, never raw
  `docker compose build`.
- The suite runs with `memory_limit=1G` (`phpunit.xml`) — a budget, not a fix.
- **An env var reaches the backend only through the `environment:` block of
  both compose files**, and takes effect only on a recreate (`optimize` caches
  config at start).

## Hard rules

- **Anything the public site bakes calls `SiteRebuild::markDirty('<area>')`**
  with one of the existing area keys — otherwise the save never reaches the
  site.
- **Locales come from `App\Support\Locales`**, never `config('locales.*')` or an
  `'en'`/`'pl'` literal — except in `config/locales.php`, the registry itself. `setTranslations()` merges — clear one locale with
  `forgetTranslation()`. Slugs go through `HasTranslatedSlug`.
- **Write through Eloquent models** when history matters: query-builder writes,
  `sync()`/`attach()` and `saveQuietly()` bypass the activity log (or call
  `recordField()` yourself). A model holding a non-user's personal data goes on
  `ActivityRecorder::PERSONAL`.
- **A model-event hook in a trait returns nothing** — `deleting`, `saving`, etc.
  are halting events. Use block closures returning `void`.
- **Morph aliases in `ClipOwners::MAP` are data** — never rename one.
- **A parent plus its child rows is one `DB::transaction`**, with a retry count
  when it deletes and recreates a hot child table (deadlocks); nothing that
  must not run twice (mail, rate-limiter hits) goes inside a retried closure.
- **The admin reads its own endpoints** (`/api/admin/posts`), never the public
  ones, which hide drafts. `Post::factory()` is published; use `->draft()`.
- **`/api/internal/*` is for the build only** — Caddy 404s it and the `internal`
  middleware rejects forwarded requests; keep both locks.
- **Credentials travel in headers, never URLs** — a Guzzle error prints the
  URL, and that text is stored where admins read it.
- **A new prod-only table** (logs, ledgers, personal data) is listed in
  `scripts/prodsync/tables.py`, or a content push overwrites production's rows.

## Always loaded with this file

@../docs/claude/backend-data.md

## Read when relevant

| File | When |
|---|---|
| `docs/claude/admin-assistant.md` | translate/rewrite providers, superadmin flags, crawler, triage, digest |
| `docs/claude/fans-and-comments.md` | fan sign-in, Google/Facebook, comments |
| `docs/claude/promotion.md` | the Promotion logbook, placement rules, the counted link `/go/{code}` |
| `docs/claude/posts.md` | posts, drafts, dates, previews |
| `docs/claude/i18n.md` | locales registry, content language order, translated slugs |
| `docs/claude/public-site.md` | rider/EPK versions, hero images, FAQ, welcome screen |
| `docs/claude/clips.md` | clips and their owners |
| `docs/claude/docker-and-web-container.md` | env vars, Passport after `make fresh` |
