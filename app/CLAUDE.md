# Admin SPA (`app/`)

This file provides guidance to Claude Code (claude.ai/code) when working with code under `app/`, the admin SPA. Repo-wide rules are in the root `CLAUDE.md`.

## Tech stack

| Layer | Library |
|---|---|
| UI framework | Vue 3 (Composition API, `<script setup>`) |
| Language | TypeScript (strict mode) |
| Routing | Vue Router 4 |
| Server state | TanStack Query v5 |
| Styles | Tailwind CSS v4 |
| Build | Vite 6 |

## Folder structure

```
src/
├── api/              # One file per API resource. Contains fetch functions only.
│                     # Always validate params before using them in URLs.
│
├── types/            # One file per domain type (TypeScript interfaces/types).
│
├── composables/      # Reusable Vue composables (use* naming convention).
│                     # One composable per logical concern.
│
├── components/
│   ├── auth/         # SignInForm.vue — rendered by the panel root
│   │                 # (views/admin/AdminEntry.vue) when signed out.
│   │
│   └── (root)        # Global layout components shared across all views.
│
├── views/            # THIN orchestrators only — compose components, nothing else.
│                     # No business logic, no inline data arrays, template ≤ ~50 lines.
│                     # Admin views live in views/admin/. The only non-admin views
│                     # left are FanAccountView, TicketClaimView and
│                     # TechRiderPreviewView (there is no LoginView, and no /login) — public pages are served by web/
│                     # (Astro), never from here. See docs/claude/routing-and-deploy.md.
│
└── router/
    └── index.ts      # Route definitions + global navigation guards.
```

## Conventions

### Component naming
- PascalCase filenames for all `.vue` files.
- Prefix with the feature folder name for feature-specific components: `AuthTabs`, `AuthForm`.
- Generic UI primitives live in `components/ui/` with plain names: `Button.vue`, `Card.vue`.

### Props and emits — always typed
```ts
interface Props {
  activeTab: 'signin' | 'register'
}
defineProps<Props>()

defineEmits<{
  'update:activeTab': [value: 'signin' | 'register']
  success: []
}>()
```

### TypeScript strictness
- No `any`. Use `unknown` and narrow, or define a proper interface.
- Return types on all exported functions.
- `as Promise<SomeType>` over `as any` for `response.json()` calls.

### Views are thin orchestrators
- A view imports and composes components — nothing else.
- No reactive state in views (that belongs in a composable or child component).
- No template longer than ~50 lines.

### Locales come from `src/locales.ts`

`Lang` is **derived** from the registry there — never redeclare `'en' | 'pl'`,
and never write `const LOCALES = ['en', 'pl']` in a component. Editors build
their per-locale tab strips from `LOCALES` and their blank drafts from
`emptyBag()`, so a new language reaches every form with no edit to any of them.
`useLang()` narrows whatever `localStorage` holds through `isLocale()`.

Unlike the API and the public site, the admin registry has **no fallback chain**:
it edits raw translation bags, so an untranslated locale must render an empty
input, not the other language's text. See `docs/claude/i18n.md` for the full
three-file picture.

### Composables
- Named `use*`, placed in `src/composables/`.
- One composable = one logical concern.
- Return only what consumers need; keep internal refs private.

## Security rules

### No `v-html` with untrusted content
- `v-html` is forbidden unless the content is explicitly sanitised first.

### Content Security Policy
`index.html` carries a `<meta http-equiv="Content-Security-Policy">` tag.
Update this policy whenever a new external domain (CDN, API) is added.

### API input validation (`src/api/`)
- Validate every parameter before it is interpolated into a URL.
- Use `assertSafeId()` (or equivalent guard) for numeric ID params.
- Never build URLs from unvalidated `route.params` directly.

### Router navigation guards (`src/router/index.ts`)
- A global `beforeEach` guard blocks params containing path-traversal sequences
  (`..`, `//`, backslash, URL-encoded variants) and redirects to `admin`. It must
  name a route that exists — vue-router throws on an unresolvable name, which
  would crash the guard instead of blocking the navigation.

### `autocomplete` on auth forms
- Password inputs carry `autocomplete="current-password"` or `autocomplete="new-password"`.

## Adding a new feature — checklist

1. **Type** — add interfaces to `src/types/<domain>.ts`.
2. **API** — add fetch functions to `src/api/<resource>.ts` with param validation.
3. **Composable** — extract stateful logic into `src/composables/use<Feature>.ts`.
4. **Components** — build in the appropriate subfolder under `src/components/`.
5. **View** — create/update a thin view that composes the components.
6. **Router** — add the route in `src/router/index.ts`; add a guard if needed.
7. **CSP** — if the feature hits a new external domain, update the CSP meta tag.

## Hard rules — the short list

Each has its full story in the topic file named after it.

- **Type-check with `pnpm build`** (`vue-tsc -b`, after clearing
  `*.tsbuildinfo`), never `vue-tsc --noEmit -p tsconfig.json`, which checks no
  files (→ `docs/claude/testing-and-typecheck.md`). Unit specs are `*.spec.ts`;
  a `*.test.ts` under `src/` is silently not collected (root `CLAUDE.md`,
  *Quality standard*).
- **Never build an admin URL by hand** — `adminUrl()` from `@/config/admin`.
  There is no `/login` route. → `docs/claude/routing-and-deploy.md`
- **A translated field is `TranslatedField`**, never a hand-rolled
  `v-for="l in contentLocales"` row (slugs: `TranslatedSlugInput`). Key it by a
  stable `fieldKey`; specs select rows by `.trans-row[data-locale]`, never by
  position. → `docs/claude/admin-i18n.md`
- **A form sends every locale, a blank one as `null`** (`compactBag()`) — the
  API merges translations, so an omitted locale keeps its old text and "clear
  it, save" silently changes nothing. → `docs/claude/i18n.md`
- **Two language axes stay separate:** `useLang()` is the content language
  (`X-Content-Locale` / `?lang=`, never `Accept-Language`), `useUiLang()` is the
  chrome. When the content language changes, `cancelQueries` before
  `invalidateQueries`, or an in-flight old-language answer lands as fresh.
  → `docs/claude/admin-i18n.md`
- **Every UI string goes in `src/i18n/`** (`en/` is the schema, `pl/` mirrors
  it). Never `as const` on `en/index.ts`; escape a literal `@` as `{'@'}`. A
  new area's paths go in `MIGRATED` only once its strings are migrated, and
  every `i18n-ignore` carries a reason. → `docs/claude/admin-i18n.md`,
  `docs/claude/admin-build-guards.md`
- **No raw colours** — a `var(--c-…)` from `src/admin-palette.css`, read for its
  value (the name is history). Borders and fills use the `-line` twin. Card
  corners are `var(--radius-card)` / `rounded-card`. A red guard in
  `pnpm build` names the rule it enforces. → `docs/claude/admin-ui.md`,
  `docs/claude/admin-build-guards.md`
- **A form in a modal calls `useModalGuard(isDirty, …)`** and binds its Cancel
  to the returned `cancel`; a form a quick-add can stack over another modal is
  a component. An in-modal popover that consumes Escape calls
  `preventDefault()`. A list-backed create goes through `appendToList()`.
  → `docs/claude/admin-ui.md`
- **Inside `AdminModal`, three things look redundant and are not:**
  `withDefaults(…, { dirty: undefined })` (without it an absent prop is `false`,
  every modal looks clean and Escape discards dirty forms — shipped in #185);
  `src/utils/modalStack.ts` being a plain module (state in `<script setup>` is
  per instance, so every modal thinks it is on top); and restoring focus only
  after `nextTick()` (the opener is still `inert`). → `docs/claude/admin-ui.md`
- **Code that must be unit-tested goes in `src/utils/`**, not a composable —
  vitest runs in `node`, and `useAuth` reads `localStorage` at import.

## Topic index — `docs/claude/`

| File | Read it when you touch… |
|---|---|
| `admin-i18n.md` | `TranslatedField`, the Enhance menu, `useLang`/`useUiLang`, `src/i18n/`, plurals |
| `admin-build-guards.md` | any guard script in `pnpm build`, `MIGRATED`, `i18n-ignore`, Tailwind sources |
| `admin-ui.md` | admin colours and themes, contrast, `AdminModal`, discard guards, quick-adds, the modal stack |
| `admin-assistant.md` | the assistant inbox and crawler settings (and the API side of the assistant) |
| `testing-and-typecheck.md` | type-checking, E2E specs, auth tokens in API contexts |
| `routing-and-deploy.md` | `ADMIN_PATH`, the Caddy `@spa` matcher, routes the SPA may serve |

Repo-wide rules and the full topic list are in the root `CLAUDE.md`.
