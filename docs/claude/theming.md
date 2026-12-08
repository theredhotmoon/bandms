# Theming

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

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

## Content width is a per-page admin setting — never a `max-width` in a section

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

## An *undefined* token is worse than a raw one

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

## `text-white` cannot be find-and-replaced

There were 93 of them and they all sat on dark ground, because the site used to
be dark. Under a cream theme most sit on light. The blanket conversion made them
`text-body`; genuinely inverse surfaces (lightboxes, media scrims, the ink nav,
ink contact cards) were given `text-on-inverse` by hand. When adding markup, ask
which ground the element sits on — the answer is no longer "always dark".
