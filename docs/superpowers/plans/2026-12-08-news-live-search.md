# News live search + one-line tag row — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the public News page, typing in search shows a dropdown of up to 10 matching posts (Enter / "Find more posts" filters the grid), and the tags sit on one line with the search box, showing as many recently used tags as fit and the rest in an "All tags" modal.

**Architecture:** `NewsFilter.vue` keeps owning the grid and its filters (`tag`, `searchTerm`). Two new child components take over its controls row: `NewsLiveSearch.vue` (combobox + dropdown, emits the term to apply) and `NewsTagBar.vue` (measured one-line chips + modal, `v-model` of the tag slug). The pure logic — recency order, how many chips fit, swapping the active tag in — lives in `web/src/lib/tagRow.ts` with unit tests. No backend change.

**Tech Stack:** Astro SSG, Vue 3 islands (`<script setup>`, TS), vitest (`web/`, `*.test.ts`), Playwright (`app/e2e/tests/public/`).

**Spec:** `docs/superpowers/specs/2026-12-08-news-live-search-design.md`

## Global Constraints

- Branch `feature/news-live-search`; one squashed commit, Conventional Commits (`feat(web): …`), CHANGELOG.md entry in that commit.
- Every visible string is a `CopyField` in `packages/site-copy/src/modules/posts.ts`, group `'Filter & list'`, with `en` and `pl` defaults; new keys only, no renames. Islands receive copy through the `copy` prop.
- Only semantic tokens in CSS (`var(--color-ink)`, `var(--color-surface)`, `var(--font-display)`, …); `pnpm build` runs `check-tokens.mjs`.
- No `'en'`/`'pl'` literals in `web/src` outside the registry files.
- Dropdown: max **10** results; debounce **300 ms**; featured post **not** excluded.
- Mobile breakpoint: **768 px** (`max-width: 768px`, matches the existing media query).
- `ModalShell.vue` is reused for the tags modal (its Teleport is already mount-gated).
- web unit tests: `*.test.ts`. E2E specs that create content delete it in `afterAll` and call `rebuildAndWait`; describe blocks `.serial`.

## Review Focus

1. **Enter pressed before the 300 ms debounce fires** — the grid must filter by the text in the box *now*, not the last debounced value. (Task 3, test "Enter applies the typed text immediately".)
2. **A dropdown answer landing after Enter/Esc/clear** — it must not reopen the dropdown or overwrite newer results. (Task 3, supersede test with a delayed route.)
3. **Active tag hidden by the measured fit** (picked in the modal, or from `?tag=` on load) — it must still show as the active chip, also after a resize. (Task 1 `visibleTags` unit tests; Task 4 E2E.)
4. **No tag fits at all** (narrow desktop, long Polish names) — row shows "All" + "All tags (n)" only, never wraps or overflows. (Task 1 `fitCount` returns 0; Task 4 one-line assertion at 1024 px.)
5. **Existing specs that typed to filter the grid** (`list-per-page.spec.ts:202`, `news-main-image.spec.ts:91`) and click a tag chip by name (`list-per-page.spec.ts:189,234`) — updated to press Enter; the clicked tag is the newest post's, so it is first in recency order and visible. (Task 5.)

---

### Task 1: Tag-row logic (`tagRow.ts`)

**Files:**
- Create: `web/src/lib/tagRow.ts`
- Test: `web/src/lib/tagRow.test.ts`

**Interfaces:**
- Produces:
  - `export interface NewsTag { id: number; slug: string; name: string }` (move it here from `NewsFilter.vue`; `NewsFilter.vue` re-imports it)
  - `tagsByRecency(posts: Array<{ published_at: string | null; created_at: string; tags: NewsTag[] }>): NewsTag[]` — newest post first (`published_at ?? created_at`), each tag at its first appearance, deduped by `id`. Does not mutate input.
  - `fitCount(chipWidths: number[], available: number, gap: number): number` — how many leading chips fit in `available` px with `gap` between them; 0 when the first does not fit.
  - `visibleTags(ordered: NewsTag[], count: number, activeSlug: string): NewsTag[]` — the first `count` tags; if `activeSlug` is a tag outside them and `count > 0`, it replaces the last one. `count === 0` returns `[]` (the active tag then shows on the "All tags" button — Task 4).

- [ ] **Step 1: Write failing tests** in `tagRow.test.ts`:
  - `tagsByRecency`: posts `[old {tags A,B}, new {tags B,C}]` (unsorted input) → slugs `['b','c','a']`; a post with `published_at: null` uses `created_at`.
  - `fitCount([50,60,70], 200, 10) === 3` (exactly fills: 50+10+60+10+70); `fitCount([50,60,70], 199, 10) === 2`; `fitCount([300], 200, 10) === 0`; `fitCount([], 200, 10) === 0`.
  - `visibleTags([a,b,c,d], 2, 'all')` → `[a,b]`; `(…, 2, 'd')` → `[a,d]`; `(…, 2, 'b')` → `[a,b]`; `(…, 0, 'd')` → `[]`.
- [ ] **Step 2: Run** `cd web && pnpm test:unit -- tagRow` — expect FAIL (module not found).
- [ ] **Step 3: Implement** the three functions in `tagRow.ts`.
- [ ] **Step 4: Run** `cd web && pnpm test:unit -- tagRow` — expect PASS, and the total test count went up.

### Task 2: Copy keys + build-time recency order

**Files:**
- Modify: `packages/site-copy/src/modules/posts.ts` (after `readFull`)
- Modify: `web/src/components/sections/PostsSection.astro:46-50,89-92`
- Modify: `web/src/components/NewsFilter.vue:11-19` (`NewsFilterCopy`)

**Interfaces:**
- Consumes: `tagsByRecency` (Task 1).
- Produces: `NewsFilterCopy` gains `findMorePosts`, `allTags`, `tagsButton`, `allTagsTitle`, `close`.

- [ ] **Step 1: Add CopyFields** (group `'Filter & list'`):
  - `findMorePosts` "Find more posts" / "Znajdź więcej wpisów" (max 40)
  - `allTags` "All tags" / "Wszystkie tagi" (max 30, help: 'The button that opens every tag; the number hidden is added after it.')
  - `tagsButton` "Tags" / "Tagi" (max 30, help: 'Phones only: opens the tag list.')
  - `allTagsTitle` "All tags" / "Wszystkie tagi" (max 40, help: 'Heading of the tag list window.')
  - `close` "Close" / "Zamknij" (max 30, help: 'Screen-reader label of the window’s ✕ button.')
- [ ] **Step 2: Replace the `tagMap` block** in `PostsSection.astro` with `const tags = tagsByRecency(allPosts)`; pass the five new keys in `copy`.
- [ ] **Step 3: Verify** `cd packages/site-copy && pnpm test` (if present) and `cd web && npx tsc --noEmit -p tsconfig.json` — no new errors beyond the pre-existing list in `docs/claude/testing-and-typecheck.md`.

### Task 3: `NewsLiveSearch.vue` — the combobox

**Files:**
- Create: `web/src/components/NewsLiveSearch.vue`
- Modify: `web/src/components/NewsFilter.vue` (remove the `q` → `searchTerm` debounce watch, lines 66, 83-89; render the component)
- Test: `app/e2e/tests/public/news-live-search.spec.ts`

**Interfaces:**
- Consumes: `fetchPostBatch` (`web/src/lib/postFeed.ts`), `postSlug`/`fmtDateShort` (`@/lib/i18n`).
- Props: `{ lang: Locale; tagId: number | null; builtAt: string; postHrefBase: string; accent: string; copy: Pick<NewsFilterCopy, 'searchPlaceholder' | 'searchLabel' | 'noMatch' | 'findMorePosts'> }`
- Emits: `apply: [term: string]` — Enter with nothing highlighted, or "Find more posts"; also emitted with `''` when the box is cleared.
- `NewsFilter.vue`: `@apply="t => searchTerm = t.trim()"`; the existing `watch([tagId, searchTerm])` does the rest.

- [ ] **Step 1: Write the failing E2E spec** (seed 12 posts titled `E2E Live ${STAMP} #i` sharing one new tag, rebuild; delete in `afterAll`; viewport 1280×900):
  - `typing shows at most 10 matches and does not touch the grid` — fill `STAMP`; `getByRole('listbox')` has 10 `option`s; the grid's card count is unchanged from before typing.
  - `clicking a result opens that post` — click option 0; `expect(page).toHaveURL(/\/news\/.+/)` and the H1 equals the option's title.
  - `Find more posts filters the grid` — click "Find more posts"; listbox gone; every `#news-grid .nf-card` contains `STAMP`.
  - `Enter applies the typed text immediately` — `fill(STAMP)` then `press('Enter')` with no wait; grid filtered as above.
  - `arrow keys and Escape` — ArrowDown twice → input `aria-activedescendant` = id of option 1; Escape → listbox hidden, focus still in the input.
  - `a late answer does not reopen the dropdown` — route `**/api/posts?*search=*limit=10*` delayed 1.5 s; fill, press Escape; after 2 s listbox count 0.
  - `clearing the box clears the grid search` — apply STAMP, then `fill('')`; card count back to the unfiltered count.
  - `the dropdown searches within the active tag` — click the seeded tag's chip, then fill `STAMP`; the dropdown's request URL has `tag_id=<seeded tag id>` and `limit=10`.
  - `no match says so` — fill `zzzz${STAMP}`; listbox shows `copy.noMatch` text and no options.
  - All tests use `failOnPageError()`; type until hydrated with the `toPass` pattern from `news-main-image.spec.ts:93`.
- [ ] **Step 2: Run** `cd app && pnpm exec playwright test tests/public/news-live-search.spec.ts` — expect FAIL (no listbox).
- [ ] **Step 3: Implement** `NewsLiveSearch.vue`:
  - Own `q`, 300 ms debounce, `fetchPostBatch('', { lang, limit: 10, tagId, search, builtAt })` (no `exclude`), with the `request` counter + `AbortController` supersede guard copied from `NewsFilter.load()`. Every close (Esc, apply, blur, outside click, clear) bumps the counter and aborts.
  - Whitespace-only `q` → no request, dropdown closed.
  - ARIA combobox: input `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-autocomplete="list"`, `aria-activedescendant`; dropdown `role="listbox"`; each result `<a role="option" :id>` with small image (reuse the `.nf-placeholder--dark` look when null), title, date; "Find more posts" as a last `<button>` outside the listbox.
  - Results being refetched stay visible at reduced opacity (like `.nf-grid--stale`).
  - Keep the input classes `nf-search-wrap` / `nf-search` so existing selectors still find it.
  - Dropdown is `position: absolute` under the input, `z-index` above the featured card, border `3px solid var(--color-ink)`, `background: var(--color-surface)`, accent hard shadow like `.nf-card:hover`.
- [ ] **Step 4: Run** the spec again — expect PASS.

### Task 4: `NewsTagBar.vue` — measured one-line chips + modal

**Files:**
- Create: `web/src/components/NewsTagBar.vue`
- Modify: `web/src/components/NewsFilter.vue` (controls row → `<NewsTagBar v-model="tag" …/> <NewsLiveSearch …/>`; `.nf-controls` becomes `flex-wrap: nowrap`, tag bar `flex: 1; min-width: 0`, search `flex: 0 0 320px`)
- Test: `app/e2e/tests/public/news-tag-row.spec.ts`

**Interfaces:**
- Consumes: `NewsTag`, `fitCount`, `visibleTags` (Task 1); `ModalShell.vue`.
- Props: `{ tags: NewsTag[]; accent: string; copy: Pick<NewsFilterCopy, 'all' | 'allTags' | 'tagsButton' | 'allTagsTitle' | 'close'> }`; `defineModel<string>()` for the slug (`'all'` = none).
- Keeps class `nf-tag-btn` (and `.active`) on the visible chips **and** on the chips in the modal; the modal chips also carry `data-testid="all-tags-chip"`.

- [ ] **Step 1: Write the failing E2E spec** (seed 15 tags `E2E Row ${STAMP} <word>`, each on its own post with descending ages so recency order is known; rebuild; delete in `afterAll`):
  - `controls sit on one line at 1280 and 1024` — for both widths: every visible `.nf-controls .nf-tag-btn`, the "All tags" button and `.nf-search` share a `getBoundingClientRect().top` within 2 px, and none ends right of `.nf-controls`'s right edge.
  - `the newest tags come first` — the first visible non-"All" chip's text is the newest seeded tag.
  - `All tags opens every tag; a hidden one becomes the active chip` — click "All tags"; dialog shows ≥ 15 `all-tags-chip`; click the oldest seeded tag; dialog closes; `.nf-tag-btn.active` has that name and is visible in the row; URL has `?tag=`; grid cards all contain that tag.
  - `?tag= of a hidden tag shows it active on load` — goto `?tag=<oldest slug>`; `.nf-tag-btn.active` visible with its name.
  - `phone: one Tags button opens the modal` — viewport 390×844; row chips hidden, `getByRole('button', { name: copy.tagsButton })` visible on the search line; click → dialog.
- [ ] **Step 2: Run** `cd app && pnpm exec playwright test tests/public/news-tag-row.spec.ts` — expect FAIL.
- [ ] **Step 3: Implement** `NewsTagBar.vue`:
  - Render every chip once in a hidden measuring track (`aria-hidden`, `visibility: hidden; position: absolute`) to read widths; observe it and the bar with `ResizeObserver` (fonts landing late widen the chips — see `measureTagRows`).
  - `available = bar.clientWidth − width("All" chip) − width("All tags (n)" button) − gaps`; `count = fitCount(widths, available, gap)`; if `count === tags.length` the button is not rendered (recompute without subtracting it).
  - Row renders `visibleTags(tags, count, model)`. When `count === 0` and a tag is active, the "All tags" button shows the active tag's name and is styled active.
  - Before first measure (SSR / pre-hydration) render all chips in a single non-wrapping overflow-hidden row so nothing jumps to a second line.
  - Under 768 px: hide the chips and "All" and the "All tags" button; show one "Tags" button (label = active tag name when set) that opens the same modal. `.nf-controls` stays one row there.
  - Modal: `ModalShell` with `title=copy.allTagsTitle`, `closeLabel=copy.close`, `width=640`; body is a wrapping list of chips including "All"; picking one sets the model and closes. Escape closes (wire `keydown.esc` on document while open, as the existing modals do via `useModalTrigger` — or a local listener if that composable needs static triggers).
- [ ] **Step 4: Run** the spec — expect PASS.

### Task 5: Update affected specs, full verification, ship prep

**Files:**
- Modify: `app/e2e/tests/public/list-per-page.spec.ts:202`, `app/e2e/tests/public/news-main-image.spec.ts:91-97`
- Modify: `CHANGELOG.md`

- [ ] **Step 1:** In both specs, after `fill(...)`, add `await search.press('Enter')` (inside the `toPass` loop for news-main-image). Keep `waitForResponse(r => r.url().includes('search='))` but make it match the grid request (`!r.url().includes('limit=10')` or `exclude=` present when there is a featured post).
- [ ] **Step 2: Run** `cd app && pnpm exec playwright test tests/public/list-per-page.spec.ts tests/public/news-main-image.spec.ts tests/public/news-formatting.spec.ts tests/public/news-list.spec.ts` — expect PASS.
- [ ] **Step 3: Run** `cd web && pnpm test:unit && pnpm build` (token lint + CSS-source guard + astro build) — expect PASS.
- [ ] **Step 4:** `docker compose build web && docker compose up -d web`, wait for `/tmp/site-built`, confirm the News page asset hash changed, and check `localhost:8081/en/news` by eye at 1280 and 390.
- [ ] **Step 5: Run** `make test-all` — expect the same pass/fail as main (note `gallery.spec:117` is a known flake).
- [ ] **Step 6:** CHANGELOG entry; squash into one commit `feat(web): add live search and a one-line tag row to the news page`; `/code-review` before push.
