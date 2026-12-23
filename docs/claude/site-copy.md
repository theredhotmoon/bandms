# Site copy

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

## Editable page copy lives in `website_modules.settings` — every string, via `@bandms/site-copy`

A generic bag shaped `{"field": {"en": "...", "pl": "..."}}`, not named columns —
six Contact fields as columns would put one module's fields on every module's
row. `GET /api/site-config?lang=xx` serves it as `module_config.<key>.settings`
flattened to **the requested locale only** — a field with no value in that
language is omitted, and the registry default fills it. It used to walk the
en↔pl fallback chain, which was right while the bag had nothing else to fall
back to and is wrong now: a Polish-only "Upcoming shows" heading would leak
onto `/en/` while the admin's placeholder still promised the English default.
A sibling `settings_fallback` carries the chain-resolved bag, and
`resolveCopy()` reads it for **one case only: a field whose registry default
is empty** (the Contact kicker, the footer headings) — there "print the
default" would print nothing, and a band that wrote the field in one language
has always seen it on both. The FAQ resource keeps its chain unconditionally,
because a question has no registry default.

**Which strings exist, and what they say by default, is the registry in
`packages/site-copy/src/modules/<slug>.ts`** — one `CopyField` per string on
the public site: key, admin label, fieldset `group`, and `defaults` per locale.
Both apps read it. The public site resolves a page's copy with

```ts
const t = moduleCopy(siteConfig, 'concerts', CONCERTS_COPY, lang)   // web/src/lib/copy.ts
```

and reads `t.upcomingTitle`; the admin builds its form from the same list and
shows each default as the input's placeholder. **Adding a string is one entry in
the module's file plus one `t.<key>` read** — no migration, no admin change.
The server still validates only shape and the 2000-char cap.

**There is no inline `COPY = { en, pl }` dict in a section any more, and no
literal English in a template.** The old ~23 dicts are gone; the last two
places that still hold a locale pair by design are month/weekday names in
`web/src/lib/calendarNames.ts` (calendar data, not band copy — shared by every page that mounts the availability calendar) and `nginx.conf`'s
Accept-Language map. A new hardcoded string in `web/src` is a regression —
`/pl/concerts` shipped English headings for months because Concerts, Posts and
Merch had never had a dict at all.

**Keys are permanent once shipped.** Overrides are stored under them, so
renaming `upcomingTitle` silently drops whatever the band typed. The mixed
casing (`reply_time_label` beside `formTitle`) is that rule in action: the
snake_case keys predate the registry and are what production rows hold.
`resolve.spec.ts` pins them.

**An empty default means "hidden until the band writes something"** — the
Contact kicker, the reply-time pill, the footer tagline. `resolveCopy()`
returns `''` for those, and the section gates on it — unless the band wrote it
in the *other* language, in which case that text shows (see above).
Whitespace-only overrides count as empty. A locale with no default of its own reads `en`, so a third
language does not blank 250 strings on day one.

**Wording that depends on a count has siblings: `<key>One`, and for a unit
`<key>Few`.** "Videos" over one video and "1 photos" both read wrong, so a
heading over a countable list (`clipsTitle`, `upcomingTitle`, …) is followed in
the registry by `<key>One`, and a count unit or counter label (`photos`,
`tracks`, `songs`, `views`, `statPlayed`, `epkPhotosMeta`, …) by `<key>One`
*and* `<key>Few`. The section reads them through `countedCopy()`
(`web/src/lib/copy.ts`) with the number, never as `t.<key>`:

```ts
const counted = countedCopy(siteConfig, 'photos', PHOTOS_COPY, lang)
counted('photos', n)   // en: "photo" | "photos" — pl: "zdjęcie" | "zdjęcia" | "zdjęć"
```

`resolveCountedCopy()` picks the form by the locale's own plural category
(`Intl.PluralRules`): One for 1, Few for Polish counts ending in 2–4, the
field itself otherwise — so **the field's Polish default is the 5+ form**
("zdjęć"), and a Few field's English default just repeats the plural, which
English never selects. A field with no sibling for the category prints as it
is; headings have no Few. **If the band rewrote the field and left the
sibling empty, their wording is printed for every count** — the sibling's
*default* belongs to wording they replaced. `CountedKeys` makes a key without
a One sibling a type error in `.ts`; `resolve.spec.ts` pins the order
(field, One, Few). **An island gets the finished word through props**, picked
per item at build (`photosLabel` on a gallery album, `tracksLabel` on a
discography release, `views(n)` in `toGalleryVideos`). A number printed
abbreviated takes the base form (`viewsUnit()`: "12.4K wyświetleń"). Not
covered: the follower and listener labels, which only ever show big numbers, and
"Past members", whose text doubles as one member's status.

**Templates stay templates.** `{date}`, `{n}`, `{band}` are substituted by the
consumer through `fillCopy()`; the band edits the sentence, not the value. The
`help` text of such a field says which tokens it takes.

**Islands get copy through props**, never by importing the registry — an island
has no `siteConfig`. Each one declares a `*Copy` interface and the section (or
`lib/copy.ts`, for islands shared across pages: the newsletter form, the cart,
the add-to-cart button, the order confirmation) shapes the registry into it.
The show page's ticket-checkout script builds markup from a
`<script type="application/json" id="tkt-copy">` blob for the same reason, and
escapes every string it puts into `innerHTML`.

**Four rows exist for their copy alone, and `NON_PAGE_MODULES` lists them.**
`footer` and `site` (nav labels, the FAQ block, the 404 page) have no route;
`home` and `privacy` (the policy plus the cookie banner) sit at fixed routes.
For all four the admin hides the URL-slug and per-page inputs, the hero-images
editor skips them (`home` is already its own hardcoded scope there), and the FAQ
admin does not offer them as categories. `enabled` means something for
`footer` (hides it) and `privacy` (unbuilds the policy page and drops the cookie
banner's link to it); `home` and `site` are in `ALWAYS_ON_MODULES`, which hides
their toggle and Live/Off badge — the public build ignores the flag, so a
switch there would be a control pretending to be one. Their `settings` bags
are seeded empty: the registry
carries the defaults. Neither `Header.astro`'s `MODULE_SLUGS` nor
`[lang]/[section].astro`'s section lists include them, so no nav entry or route
can appear by accident — and because they *are* module rows, their keys are
reserved by the effective-slug uniqueness check, which is what stops another
module claiming `/en/privacy`.

**The admin form folds each `group` into a `<details>`**, first group open.
`data-copy-group="<group>"` and `data-testid="page-copy"` are the E2E hooks;
`getByText('Band members')` now matches both a copy group and a visibility
toggle, so scope to the label.

**Verify a copy change mechanically, not by reading.** `tsc` does not check
`.astro`, so a mistyped `t.upcomingTitel` renders `undefined` in a green build.
`resolveCopy()` is typed with the registry's literal keys, which catches it in
`.ts`/`.vue`; for sections, `grep -o 't\.\w\+' <file> | sort -u` against the
module's keys settles it, and `grep -rl undefined web/dist --include=*.html`
after a build should be empty.

Editors live at **`/admin/website-modules`** (page copy, per module) and
**`/admin/faqs`** (questions, grouped by subpage).
