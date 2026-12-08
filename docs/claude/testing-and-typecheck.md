# Testing and typecheck

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

## Verifying the public build when the API (or Docker) is down — stub it

`web/src/lib/cms.ts` funnels every request through one `get()` helper hitting
`${API_BASE}/api/…`, so a ~40-line Node server on a spare port builds the whole
site with the stack down:

```bash
cd web && API_BASE=http://localhost:8098 pnpm build
```

**Give the stub different slugs per locale** (`contact`/`kontakt`,
`about`/`o-nas`). Identical slugs make a wrong per-locale URL look correct — that
is exactly how the hreflang bug (`i18n.md`) survived. Then assert against `dist/`,
never by reading the source.

Two stub gotchas: return `{"data": {...}}`, because `get()` unwraps `data`; and
give `/band-profile/epk` a *full* object — `[]` reproduces the documented
"dereferencing a field the API does not send" crash and takes the build down.

## Type-checking `web/`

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

## Type-checking `app/` — `vue-tsc --noEmit -p tsconfig.json` checks *nothing*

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

## E2E: a Playwright `storageState` does not carry this app's auth token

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

## E2E: a red run is often the machine — check the signature, not free RAM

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
  code is wrong — see *Docker goes read-only* in `docker-disk-and-buildkit.md`, and note that Docker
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
