# Admin SPA — translated fields, language axes, UI strings

> Moved out of `app/CLAUDE.md` to keep it small. "Above"/"below"
> cross-references may point to another file in `docs/claude/`.

## Translated fields are `TranslatedField` — never a hand-rolled row

`components/admin/forms/TranslatedField.vue` renders a translation bag as one
row per content locale (`kind="input" | "textarea" | "rich"`), with the badge,
per-locale `errors`, `placeholders`, the content-language `required` rule
(primary row only, and only while every locale is blank), `label` → per-row
aria-label, `id` / `idPrefix` for `<label for>`, `locales` to narrow the rows
(it also reads `inject(VISIBLE_LOCALES)`), and the assistant's Translate
button. Every form uses it; `TranslatedSlugInput` is the one sibling, for
slugs. A form that writes its own `v-for="l in contentLocales"` row again has
a field with no button and no `required` rule — the `.trans-row` /
`.lang-badge` styles in `form-styles.css` exist for these two components only.

`fieldKey` (`concert.name`, `module.<slug>.<field>`, `post.block.text#<uid>`)
is a stable id: translate keys are `<fieldKey>.<locale>`, and a form's
`TranslateFormButton` must key its `fields` by the same `fieldKey`s or the
two stop sharing one pending state. The rendered test id is
`trans-input-<fieldKey>-<locale>`; specs otherwise select rows by
`.trans-row[data-locale]`, never by position.

The same component carries the **Enhance** menu (`EnhanceMenu.vue`) on
`textarea`/`rich` rows that have text, when the server reports the `rewrite`
capability: five modes (`utils/rewriteModes.ts` mirrors the API enum — its
spec reads the PHP file), one request per pick through `useEnhance()`, the
row replaced and an Undo chip left behind (`utils/enhanceUndo.ts`: restore
the text before the *latest* rewrite, only while the row still shows it).
Pass `maxlength` on every textarea/rich field whose API rule has a cap — it
travels with the request so a rewrite can never exceed what Save accepts.
The menu consumes Escape itself (`stopPropagation`), or `AdminModal` would
read it as "close me".

## Two language axes — chrome and content

`useLang()` (`site_lang`) is the **content** locale: which language the API
resolves the band's data in — a concert's `name`, a release's `title` in a list
row. The posts, releases and profile fetches pass it as `?lang=` (and carry it
in their `queryKey`); every other fetch sends it as `X-Content-Locale` from
`authHeaders()`/`jsonHeaders` in `api/client.ts`. Editors are unaffected: they
load the raw `translations` bags.

**Not `Accept-Language`.** That header is the person's language, and
`SetLocale.php` keeps the translator on it whenever `X-Content-Locale` is sent
— so an English-UI editor on a Polish-first band gets Polish concert names and
English validation errors. The first cut of this put the content language in
`Accept-Language`, and review caught every 422 switching to the band's
language. `fan.ts` sets `Accept-Language` itself for the same reason.

**It follows the band's first content language** — `useContentLangSync()`,
mounted in `AdminLayout`, sets it from the content-language order and refetches
the cache when it changes. Nothing set it for a long time: its only setter was
the public site's language switcher, deleted in #65, so it sat on English and
every fetch without `?lang=` fell back to the *browser's* Accept-Language. A
Polish-first band saw English names in every list under a Polish UI.
`e2e/tests/admin/content-display-locale.spec.ts` pins both directions.

**When it changes, cancel before invalidating.** A query still on its first
fetch is not restarted by `invalidateQueries` — TanStack joins the in-flight
request, and its old-language answer lands as fresh. The sync calls
`cancelQueries` first; the English-first E2E case fails without it, because the
stored `site_lang` in the E2E auth state is `pl`.

`useUiLang()` (`admin_ui_lang`) is the **chrome** locale: which language the
menus, buttons and toasts are in. It drives `vue-i18n` and `<html lang>`.

**They are deliberately separate, and the storage keys must stay separate.**
Which language the menus are in is one person's preference; which language the
band writes in is the band's. Making one follow the other would refetch every
list the moment someone changed the menu language. `App.vue` watches the **chrome** axis for `<html lang>` — announcing
the page as Polish because the *content* being edited is Polish is the wrong
answer for a screen reader.

## Admin UI strings live in `src/i18n/`

One module per nav group, `en/` and `pl/`. `en/index.ts` is the schema source of
truth and `pl/index.ts` is typed `: MessageSchema`, so **a missing Polish key
fails `pnpm build`** with a TS2322.

**The types do NOT check call sites.** `t('shows.totally.bogus.key')` compiles
clean — `MessageSchema` only forces `pl` to mirror `en`. A mistyped key is
caught by `scripts/check-i18n-keys.mjs`, which runs ahead of `vue-tsc` in the
build and resolves every static `$t(…)` / `keypath=` reference against the
English catalogue. A *dynamically built* key is checked by neither, which is
why `fallbackLocale` still matters.

Read them with `$t('area.key')` in templates or
`useI18n().t` in script.

**Never put `as const` on `en/index.ts`.** It widens each value to its own
string *literal* type, and `MessageSchema` then demands the Polish value be the
identical English text — every translation becomes a type error.

**`@` is reserved syntax in a vue-i18n message.** It introduces a linked
message (`@:common.actions.save`), so a literal `your@email.com` in a catalogue
throws `Message compilation error: Invalid linked format` — **at runtime, when
the component first renders that key**. `vue-tsc` cannot see it (the value is a
valid `string`), so it ships green and then blanks the component: this took out
the entire sign-in form while the logged-in dashboard looked fine. Escape it as
`"your{'@'}email.com"`. The same applies to `|`, which separates plural forms.

**None of the three build guards (`admin-build-guards.md`) can see this** — they read `.vue` files, and
`check-i18n-coverage.mjs` skips `src/i18n` outright. `src/i18n/catalogue.spec.ts`
is what closes it: it compiles every message in both catalogues through
vue-i18n, rejects a bare `@`, and asserts an escaped `{'@'}` still renders as a
plain `@`. It runs in the ordinary vitest suite, not in `pnpm build`.

**Polish needs three plural forms** (`1 koncert / 2 koncerty / 5 koncertów`).
vue-i18n's default rule is positional and only models two, so `pluralRules.pl`
in `src/i18n/plural.ts` is wired to `polishPluralIndex()` in
`src/utils/uiLocale.ts` — a util, not a composable, so vitest's `node`
environment can import it without a `localStorage` shim.
