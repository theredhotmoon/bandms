# Public site (`web/`)

Guidance for Claude Code when working under `web/`, the Astro public site.
Repo-wide rules are in the root `CLAUDE.md`; the full stories behind the rules
below are in `docs/claude/`.

## What this is

Astro SSG with Vue islands. Every page is fetched from the Laravel API through
`src/lib/cms.ts` and baked into static HTML. The build runs at **container
start** (`docker/start.sh`), not at image build — and the `web` service has no
bind mount, so a restart rebuilds the image's copy of the source, not yours.

## Commands

```bash
pnpm build                               # token lint + CSS-source guard + astro build
pnpm test:unit                           # vitest — files are *.test.ts here (app/ uses *.spec.ts)
npx tsc --noEmit -p tsconfig.json        # type-check; never `astro check` (prompts and hangs)
API_BASE=http://localhost:8081 pnpm build   # build against the live API, no image rebuild
```

`astro build` is transpile-only, and `tsc` does not check `.astro` files at
all; which `tsc` errors are pre-existing is listed in
`docs/claude/testing-and-typecheck.md`. **Verify against `dist/`**, never by reading the source.
To see a code change in the container:
`docker compose build web && docker compose up -d web`, wait for
`/tmp/site-built`, then confirm the asset hash changed.

## Hard rules

- **Gate links to a module on `siteConfig.modules[slug] !== false`** — never on
  its data, never `=== true` (`getSiteConfig` fails open to `{}`).
- **A detail page never fetches its own record.** `getStaticPaths` fetches it
  through `existingDetails()` with a `find*` fetcher and passes it as a prop.
  One page that throws takes down the whole build.
- **Types in `src/types/` match what the API actually sends** — nullable stays
  nullable, and anything read from a published EPK snapshot is guarded.
- **Every page passes `module` to `BaseLayout`** (a detail page passes its
  parent's key); never a `max-width` in a section — use `.page-content`.
  `PostDetail` is the one exception: an article is a 760px reading column.
- **No hardcoded strings and no `{ en, pl }` dicts** — a string is a `CopyField`
  in `packages/site-copy`, read as `t.<key>`; islands get copy through props.
- **No `'en'`/`'pl'` literals** outside `src/lib/locales.ts` — except the
  deliberate per-locale data: `STATIC_SLUGS` (`src/lib/slugs.ts`), month and
  weekday names (`src/lib/calendarNames.ts`) and nginx's Accept-Language map
  (see `docs/claude/i18n.md`). Alternates and the
  canonical come from `sectionAlternates()` / `canonicalUrl()`, never derived
  from another locale's path.
- **Hero images go through `resolveHeroImages()`**; `hero_images` is never read
  from inside `module_config`.
- **Shared script code goes in `packages/`, never `app/`** — the web image has
  no `app/` directory, and a failed import is a crash-looping site.

## Always loaded with this file

@../docs/claude/theming.md
@../docs/claude/astro-gotchas.md

## Read when relevant

| File | When |
|---|---|
| `docs/claude/public-site.md` | rider links, EPK, module gating, hero images, FAQ, welcome screen, availability |
| `docs/claude/site-copy.md` | adding or changing any visible string |
| `docs/claude/i18n.md` | locales, slugs, hreflang, canonical |
| `docs/claude/posts.md` | post pages, dates, draft previews |
| `docs/claude/clips.md` / `rider.md` | clip grids, the rider sheet |
| `docs/claude/docker-and-web-container.md` | the container: stale builds, crash loops, publishing, nginx |
| `docs/claude/testing-and-typecheck.md` | stubbing the API for a build, public E2E specs |
