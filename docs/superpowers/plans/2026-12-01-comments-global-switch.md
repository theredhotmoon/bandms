# Comments Global Switch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A site-wide `comments` module that, when off, removes every news comment section immediately and hides the per-post checkbox; when on, the per-post flag decides as today.

**Architecture:** A `website_modules` row `comments` (non-page module, like `welcome`) is the switch. One server helper `CommentSwitch::on()` is ANDed with `posts.comments_enabled` in both comment endpoints, so the existing runtime island hides itself with no rebuild. The admin reads the state through a small endpoint publishers may call; admins flip it through the existing `PUT /api/admin/modules/comments`, from Website modules or the Comments page.

**Tech Stack:** Laravel 11 + Pest, Vue 3 + TanStack Query, Astro, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-comments-global-switch-design.md`

## Global Constraints

- Module slug is exactly `comments`; display name `Comments`, `custom_name` `{"pl": "Komentarze"}`; inserted **enabled**; `sort_order` 94 (after `welcome`'s 93).
- A missing row means **on** (fail-open), server- and build-side; the public gate is `siteConfig.modules?.comments !== false`.
- Switching off never writes to `posts.comments_enabled` and never deletes or hides comments.
- No `'en'`/`'pl'` literals outside the registries except the migration's/seeder's `custom_name` (existing precedent); admin strings go in `app/src/i18n/{en,pl}`.
- Admin URLs only via `adminUrl()`. Specs that flip the row restore it in `afterAll`.

## Review Focus

1. Publisher opens a post while the switch is off → the checkbox is hidden and saving the post keeps its stored `comments_enabled` (Task 3 test: payload still carries the loaded value).
2. Switch off then on → each post's own choice is restored (Task 1 test `restores per-post choices`).
3. A fan with the page already open posts after the switch went off → 403, not a saved comment (Task 1 test `store refuses when switched off`).
4. Database without the `comments` row (old dump, prod-sync before migrate) → comments behave as today (Task 1 test `fails open without the row`).
5. Comments page toggle and Website modules row disagree after a flip → both read one query key set; Task 4 E2E flips on one page and asserts the other.

---

### Task 1: Server — module row and the switch in both comment endpoints

**Files:**
- Create: `api/database/migrations/2026_12_01_000001_add_comments_website_module.php` (shape of `2026_11_19_000001_add_welcome_website_module.php`, `enabled => true`)
- Modify: `api/database/seeders/DatabaseSeeder.php` (same row, so a fresh DB matches)
- Create: `api/app/Support/CommentSwitch.php`
- Modify: `api/app/Http/Controllers/PostCommentController.php:35,57`
- Modify: `api/app/Http/Controllers/AdminCommentController.php` (add `switch()`), `api/routes/api.php` (route in the `auth:api` group, `role:admin,publisher`)
- Test: `api/tests/Feature/CommentSwitchTest.php`

**Interfaces:**
- Produces: `App\Support\CommentSwitch::on(): bool` — true unless a `website_modules` row `comments` exists with `enabled = false`.
- Produces: `GET /api/admin/comment-switch` → `{ "enabled": bool }`, name `api.admin.comment-switch.show`, roles admin + publisher.
- Rule in `PostCommentController`: `index` returns `{data: [], enabled: false}` and `store` aborts 403 with `api.fan.comments_disabled` when `! CommentSwitch::on() || ! $post->comments_enabled`.

- [ ] **Step 1: Write failing tests** in `CommentSwitchTest.php`:
  - `index says disabled when switched off` — post with `comments_enabled = true`, a visible comment, row `comments` disabled → `GET /api/posts/{id}/comments` JSON equals `['data' => [], 'enabled' => false]`.
  - `store refuses when switched off` — signed-in fan (existing helper from `PostCommentTest`) → `POST /api/fan/posts/{id}/comments` is 403 and `post_comments` count unchanged.
  - `restores per-post choices` — post A on, post B off; disable then re-enable via `PUT /api/admin/modules/comments` as admin → A `enabled: true`, B `enabled: false`, both `posts.comments_enabled` unchanged.
  - `fails open without the row` — delete the row → `CommentSwitch::on()` is true and index returns `enabled: true`.
  - `switch endpoint` — publisher and admin get `{enabled: false}` when off; member role gets 403; anonymous 401.
  - `migration row` — `website_modules` has `comments` enabled after migrate.
- [ ] **Step 2: Run, expect FAIL** — `docker build --target test -t bandms_test ./api && docker run --rm -e APP_ENV=testing -e APP_KEY="$APP_KEY" bandms_test --filter CommentSwitchTest` (APP_KEY from root `.env`, see CLAUDE.md).
- [ ] **Step 3: Implement** migration, seeder row, `CommentSwitch::on()`, the controller checks, and the route + `AdminCommentController::switch()`.
- [ ] **Step 4: Run** the filter again → PASS; then the full suite (`PostCommentTest`, `WebsiteModuleTest` must stay green — the latter may count module rows).
- [ ] **Step 5: Commit** `feat(api): add a site-wide switch for news comments`.

### Task 2: Public build — don't mount the island when switched off

**Files:**
- Modify: `web/src/components/detail/PostDetail.astro:283`
- Test: `app/e2e/tests/public/comments-switch.spec.ts` (Task 4 writes it; this task's check is the built output)

**Interfaces:**
- Consumes: `siteConfig.modules` (already served; a disabled module is `false` there).

- [ ] **Step 1:** Change the gate to `!preview && siteConfig.modules?.comments !== false && post.comments_enabled !== false`; update the comment above it to name both switches and that the island also hides at runtime.
- [ ] **Step 2: Verify in `dist/`** with the stub-API method from CLAUDE.md (*Verifying the public build when the API is down*): build once with `modules.comments: false` → `grep -c 'id="comments"' dist/en/news/<slug>/index.html` is `0`; once without the key → `1`.
- [ ] **Step 3:** `cd web && pnpm test:unit && npx tsc --noEmit -p tsconfig.json` (only the two known errors).
- [ ] **Step 4: Commit** `feat(web): hide news comments when the site-wide switch is off`.

### Task 3: Admin — config, post editor, Comments page toggle

**Files:**
- Modify: `app/src/config/moduleSettings.ts:41` (add `'comments'` to `NON_PAGE_MODULES`)
- Create: `app/src/api/commentSwitch.ts` — `fetchCommentSwitch(token: string): Promise<{ enabled: boolean }>`
- Create: `app/src/composables/useCommentSwitch.ts` — `useCommentSwitch(): { enabled: ComputedRef<boolean>, query, set: Mutation<boolean> }`; query key `['comment-switch']`; `enabled` is `true` while loading or on error (fail-open, so the checkbox never vanishes on a blip); `set(enabled)` calls `updateModule(token, 'comments', enabled)` and invalidates `['comment-switch']` and `['website-modules']`. `useWebsiteModules`' toggle mutation also invalidates `['comment-switch']`.
- Create: `app/src/components/admin/CommentSwitchCard.vue` — checkbox `data-testid="comments-site-switch"`, one-line lead, and when off a notice `data-testid="comments-off-notice"` ("Comments are hidden everywhere on the site. Existing comments are kept and can still be moderated below."); toast on success/failure like `CommentLimitForm`.
- Modify: `app/src/views/admin/CommentsAdminView.vue` — `<CommentSwitchCard />` above `<CommentLimitForm />`.
- Modify: `app/src/components/admin/forms/PostForm.vue:305-313` — wrap the checkbox block in `v-if="commentsOn"`; when off show nothing. `form.comments_enabled` is still loaded and sent unchanged.
- Modify: `app/src/i18n/en/content.ts`, `app/src/i18n/pl/content.ts` (keys under `content.comments.switch.*`)
- Test: `app/src/utils/` not needed — logic is a computed; covered by Task 4 E2E.

**Interfaces:**
- Consumes: `GET /api/admin/comment-switch`, `PUT /api/admin/modules/comments` (Task 1).

- [ ] **Step 1:** Implement the files above.
- [ ] **Step 2: Verify** `cd app && rm -f tsconfig.app.tsbuildinfo tsconfig.node.tsbuildinfo && pnpm build` (the `-b` form — never `vue-tsc -p tsconfig.json`), then `pnpm test:unit` and the i18n guards it runs.
- [ ] **Step 3: Commit** `feat(admin): switch comments off site-wide from the Comments page`.

### Task 4: E2E — admin and public halves

**Files:**
- Create: `app/e2e/tests/admin/comments-switch.spec.ts`
- Modify: `app/playwright.config.ts` — new single-file project `comments-switch`, `dependencies: ['welcome-public']`, and the spec added to `chromium`'s `testIgnore`. It must not run beside `post-comments.spec.ts` / `comments.spec.ts`, which assume comments are on.

`describe.serial`; `beforeAll` reads the row's current `enabled` through `GET /api/admin/modules` with the Bearer token from `e2e/.auth/admin.json` (throw if unreadable — see CLAUDE.md on storageState); `afterAll` restores it and asserts the PUT's 200. Seed one published post with comments on, plus a fan session (`seedFanSession()`).

- [ ] **Step 1: Write tests:**
  - `the Comments page switch turns comments off everywhere` — on `adminUrl('comments')` untick `comments-site-switch` → `comments-off-notice` visible; `GET /api/posts/{id}/comments` → `{data: [], enabled: false}`; fan POST → 403; Website modules page shows the `comments` row as Off.
  - `the post editor hides its checkbox while off` — open the seeded post → `post-comments-enabled` count 0; save; `GET /api/admin/posts/{id}` still `comments_enabled: true`.
  - `the public post loses its section without a rebuild` — with `anonymousVisitor()`, open the post's served URL → `[data-testid="post-comments"]` count 0 (runtime answer; no rebuild triggered).
  - `switching back on restores the section` — tick the switch → public page shows `post-comments`; editor shows the checkbox ticked.
- [ ] **Step 2:** `pnpm exec playwright test --project=comments-switch` (single-project run; see memory note on `pnpm test:e2e -- <file>`) → PASS. Then revert Task 1's controller check locally and confirm the API assertions fail; restore.
- [ ] **Step 3: Commit** `test(e2e): cover the site-wide comments switch`.

### Task 5: Docs, full verification, ship prep

**Files:**
- Modify: `CLAUDE.md` — in *News comments are read and written at runtime*, one paragraph: the `comments` module is the site-wide switch, ANDed with the post flag in `CommentSwitch::on()`, off is immediate because the island asks at runtime, publishers read it via `/api/admin/comment-switch`, the row is `NON_PAGE_MODULES`.
- Modify: `CHANGELOG.md` entry.

- [ ] **Step 1:** Write both.
- [ ] **Step 2:** `bash rebuild.sh` (backend + frontend + web images, runs tests), then `bash scripts/test-all.sh` → green (triage any red per CLAUDE.md's machine-signature list).
- [ ] **Step 3:** `/code-review`; fix; squash into one commit `feat(comments): add a site-wide switch for news comments`; check `git status` for stray review files. Push only when the user says to ship.
