# Admin SPA — the build guards

> Moved out of `app/CLAUDE.md` to keep it small. "Above"/"below"
> cross-references may point to another file in `docs/claude/`.

## Guards run ahead of `vue-tsc` in `pnpm build`

Each answers a different question, and a red one means something specific
(the last row is the exception to the heading — it reads `dist/`, so it runs after `vite build`):

| Script | Fails when | Fix |
|---|---|---|
| `check-admin-strings.mjs` | a file in `MIGRATED` still has hardcoded text | move it to the catalogue, or append `i18n-ignore` with a reason |
| `check-i18n-keys.mjs` | a `$t('…')` key has no catalogue entry | fix the typo, or add the key |
| `check-i18n-coverage.mjs` | a file renders translations but is **not** in `MIGRATED`, **or** a component rendered inside a migrated area shows English while translating nothing | add its path to `MIGRATED` |
| `check-admin-colours.mjs` | a hardcoded colour (hex, `rgb()`/`hsl()`, `color: white`, `bg-[#…]`) in an admin style | use a `var(--c-…)`, or append `token-lint-ignore` with a reason — see *Admin colours* in `admin-ui.md` |
| `check-admin-contrast.mjs` | a token used as `color:` is under 4.5:1 on a page surface, or a border/fill uses a token that has a `-line` twin | pick a passing token, use the twin, or `contrast-ignore: <reason>` — see *Admin colours* in `admin-ui.md` |
| `check-admin-radius.mjs` | a `*-card` rule (or a card surface listed in `CONTAINERS`) sets a corner that is not `var(--radius-card)` — a literal `0.75rem` fails too, so the corner has one source — judged on the selector's last compound and the last `border-radius` declaration, so `.x-card .thumb` and a flat-edged `var(--radius-card) var(--radius-card) 0 0` both pass; a Tailwind `rounded-xl`, `rounded-[12px]` or `@apply rounded-xl` in any admin `.vue`, `.css` or `.ts` file (0.75rem is the card step, so that is a card written as a literal; `md:rounded-t-xl` is told `md:rounded-t-card`); a class listed in `CONTAINERS`/`OPTION_TILES` gone from its file; or `--radius-card` defined anywhere in the SPA but `src/style.css` — in a stylesheet, an inline `style=`/`:style`, a `[--radius-card:…]` class, a quoted `'--radius-card'` key, a `setProperty('--radius-card', …)` call or a `'[--radius-card:…]'` class string in script (SFC or `.ts`; `*.spec.ts` beside the source is skipped, because Tailwind does not read it and `src/utils/cssSourcesCanary.spec.ts` quotes that class on purpose) — defined there twice, outside `@theme static` (plain `@theme` drops a variable no utility uses; `:root` yields no `rounded-card`), or as anything but 0.75rem. Still outside it: a utility-styled card on the *wrong* step (`rounded-lg`) looks like a control, so that drift is a review question | write `var(--radius-card)` in a stylesheet or `rounded-card` in a class list; a selectable option tile named `*-card` goes in `OPTION_TILES`, under its file |
| `check-css-sources.mjs` | `src/style.css` no longer imports Tailwind with `source(none)`, or its `@source` lines are not exactly `../src`, `../index.html` and `not ../src/**/*.spec.ts` (an `@source inline("…")` safelist counts as a source, and is refused for the same reason), or a source path resolves to nothing (Tailwind then reads no file, emits no utilities and says nothing), or any other `.css` or SFC `<style>` under `src/` starts Tailwind (`@import "tailwindcss"`, the split `tailwindcss/utilities` import, `@tailwind …`) or declares an `@source` (the Vite plugin compiles each such block as its own root with its own detection, and merges `@source` from every imported stylesheet, so one file holds the configuration; `@apply` in a component wants `@reference`, not an import); or the **built** CSS holds none of `.flex`, `.hidden`, `.grid`, `.rounded-card` (so Tailwind read no source, or the scan no longer reads the minifier's output) or holds a rule only a non-source can produce — an arbitrary value that is just the docs’ `…` placeholder (`bg-[#…]`), or a class that sets `--radius-card` (`[--radius-card:4px]`), which the radius guard forbids in `src/`; or Tailwind’s own compiler and scanner (`@tailwindcss/node`, `@tailwindcss/oxide` — the copies `@tailwindcss/vite` resolves from its own directory, so the build’s, held to the plugin’s version; paths compared canonical, so `c:\projects` and a junction pass) make something else of the stylesheet than the lines say: a source resolving elsewhere, a file outside `src/` and `index.html` among the files the scanner opens, a `*.spec.ts` among them, the canary spec among them, or `App.vue`, `main.ts` or `index.html` missing from them (the scan found a tree, but not the one that renders) — the general form of the output check, which names a re-included file whatever shape its classes take. Tailwind reads every non-ignored file under `app/` by default, which put the guard specs’ fixtures and this table’s examples into production CSS as dead rules. The one guard that runs *after* `vite build`, because half of it judges what Tailwind emitted. Its reader, and the CSS and script grammar under every style guard here, is `packages/style-guards` — shared with the public site’s guard, and kept there rather than in `scripts/lib` because the web image carries `packages/` but nothing of `app/`. `src/utils/cssSourcesCanary.spec.ts` carries both foreign shapes on purpose, so the spec exclusion is proven by the build rather than merely present | keep `source(none)` and the three `@source` lines; leave the canary spec where it is; a file that must be read for class names and lives outside `src/` goes in `EXPECTED_SOURCES` in the script and as an `@source` line, with the reason; a fixture class in a spec or a doc is fine where it is — it is the sources that moved |

One more check lives in the test suite rather than the build —
`src/i18n/catalogue.spec.ts`, which compiles every message and is the only
thing that catches an unescaped `@` (see *Admin UI strings* in `admin-i18n.md`).

**The i18n checks all stop at `app/`.** The printed rider sheet is a Vue component in
`@bandms/rider-core` that takes its ~150 strings as a prop, so it satisfies
every one of them while holding no translations at all. Its own bundles are
checked by `packages/rider-core/src/labels/labels.spec.ts`; see *The sheet's
words are a required prop* in `docs/claude/rider.md`.

**The coverage guard asks two different questions**, and the second one exists
because the first has a blind spot. A component that renders *no* translations
matches nothing in `RENDERS`, so the "translates but unguarded" check cannot
see it; the string lint never looks outside `MIGRATED`; and the key guard only
resolves keys that exist. Between the three, a component could render an entire
English form inside an area whose PR had been reviewed and merged — which
happened four times (`AboutBioVariantSelect`, `EntityRelationsPanel`,
`ClipForm`, `SingleImageUpload`). So the guard also walks the import graph from
every `MIGRATED` file and flags any component reachable from one that shows bare
English while translating nothing.

Both guards share `scripts/lib/template-scan.mjs`. Keep it that way — two
copies of "what counts as copy" drifting apart is the same class of gap.

**`MIGRATED` is the ratchet.** Adding an area to the sweep means adding its
paths there, and the coverage guard exists because forgetting that step was the
single most repeated defect in the sweep — six reviews found five instances
(`TicketStatusBadge`, `ClipCategoryPicker`, `TableToolbar`, and the shared form
children). Each time the area read as *done* while a component inside it still
rendered English.

**Never list a path before its strings are migrated.** The lint then reports a
pass over English text, which is worse than no guard at all.

**`i18n-ignore` carries two meanings** — "genuinely fixed" (a wordmark, `PLN`,
a route path) and "deliberately deferred" (the pitch email bodies, pending
their language picker). Always write the reason after the marker; the next
person cannot tell them apart otherwise.

Since these run only inside `pnpm build`, the CI `Tests` job runs `pnpm build`
explicitly — without it they fire only on push-to-main, which is the #104/#105
failure shape.
