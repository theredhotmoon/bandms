# Routing and deploy

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

## Moving the admin panel — `ADMIN_PATH`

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

## Public `/admin` is a blank page — the Caddy `@spa` matcher must list assets, not just routes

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

## A changed `Caddyfile` does nothing until the container is **recreated**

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

## A green PR check does not mean it deployed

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

## Deploys fail at the GHCR login — the token expired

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
