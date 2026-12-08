# Admin SPA — colours and modal forms

> Moved out of `app/CLAUDE.md` to keep it small. "Above"/"below"
> cross-references may point to another file in `docs/claude/`.

## Admin colours are `--c-*` variables — never a raw hex

The admin has a dark and a light theme (`AdminThemeSwitch` in the sidebar,
`useAdminTheme()`, stored as `admin_theme`). Every colour is a variable from
`src/admin-palette.css`, redefined under `<html data-admin-theme="light">`;
App.vue owns that attribute, the way it owns `<html lang>`.

**Variables are named after their *original* dark-mode value**, and that is a
history, not a promise. The panel had ~2,400 hardcoded colours and no tokens,
so the conversion was mechanical and `var(--c-2a2a2a)` started out as
`#2a2a2a`. The typography/contrast retune (#159) then moved about 25 of them —
`--c-555555` is `#8a8a8a` in dark now, `--c-334155` is `#7e8a9c`. **Read the
value in `src/admin-palette.css`; never infer it from the name.** Tune a value
in the palette file, never per component.

**A raised text token has a `-line` twin for everything that is not text.**
The retune lifted the grey text ramp to 4.5:1, which made the same tokens far
too loud as borders, fills and toggle tracks — near-black borders in light
mode, an "off" switch that read as "on" in dark. So `--c-334155`, `-475569`,
`-555555`, `-64748b`, `-666666`, `-888888` and `-aaaaaa` each have a
`--c-<hex>-line` holding the pre-retune value. Use the twin for `border`,
`background`, `outline`, `box-shadow`, `fill` and `stroke`; use the base for
`color`.

`scripts/check-admin-contrast.mjs` enforces both halves in `pnpm build`: it
**scans `src/` for every token used as `color:`** (not a hand-kept list — that
one claimed to be exhaustive and missed placeholders and delete buttons at
~1:1) and checks each at 4.5:1 on the five page surfaces, and it fails any
non-text use of a token that has a twin. A label on a coloured fill goes in its
`ON_FILL` map; a decorative or disabled one-off takes
`contrast-ignore: <reason>` on its line.

**A raw hex in an admin style silently ignores the switch** — it renders
correctly in dark, which is what everyone tests in. Reuse an existing `--c-*`.
`scripts/check-admin-colours.mjs` fails `pnpm build` on one, naming the file
and line. It walks **all** of `src/` minus an explicit `EXCLUDED` list (the
palette, `style.css`, `App.vue`, the fan pages, the printable rider preview),
so a new admin folder is checked from its first file. It reads `<style>`
declaration values, `style`/`:style` attributes and Tailwind `bg-[#…]`-style
classes — never `<script>`, never comments, never a selector like `#app`.
Black `rgba(0,0,0,a)` passes (shadows and scrims are theme-neutral), and so
does `text-[#fff]`, because a marker cannot go inside a tag's class list.
What counts as a colour is `scripts/lib/colour-scan.mjs`, pinned by its spec.

Three deliberate exceptions. Only the first ever trips the check, and it
carries `token-lint-ignore: <reason>` on its line (the public site's lint
uses the same marker):

- **White text on a saturated button** (teal, blue, red) is a literal `#fff`
  plus the marker, or Tailwind `text-[#fff]`. `var(--c-ffffff)` and `text-white` both turn
  near-black in light mode, which on a teal button is unreadable.
- **Tailwind neutrals** (`zinc-*`, `white`) are flipped by overriding
  `--color-zinc-*` in `style.css`, so they need no change.
- **Brand and data colours** in `<script>` (streaming-service colours, the
  calendar's event palette) stay hex. A colour that a template turns into a
  tinted badge uses `color-mix(in srgb, ${c} 13%, transparent)` rather than
  appending an alpha suffix, because `var(--c-…)22` is not a colour.

`color-scheme` is set on `.admin-shell` and `.modal-overlay` only, so the fan
pages the SPA still serves keep the browser default.

## Modal forms carry the discard guard themselves

`AdminModal` owns one "Discard changes?" confirmation for every way out —
backdrop, ✕, Escape and Cancel. It learns whether there is anything to lose
in one of two ways, both in `src/composables/useDirtyGuard.ts`:

- **A form component inside the modal** calls
  `useModalGuard(isDirty, () => emit('cancel'))` and binds the returned
  `cancel` to its Cancel button. That is the whole wiring; the view adds
  nothing. Outside a modal the composable is inert and `cancel` just emits.
- **A view whose form is inline in the modal body** passes `:dirty` to
  `AdminModal` and routes its Cancel button through a template ref's
  `requestClose()`. Give `useDirtyGuard` the modal's open flag as its second
  argument so the baseline follows the modal; a `markClean()` placed by hand
  in every open handler is the omission the bridge exists to prevent.

**Escape only closes a guarded modal.** A modal with neither a `dirty` prop
nor a registered form gets no Escape key at all, because it cannot know what
it holds, and Escape is pressed reflexively to dismiss autocomplete.

**`dirty` is declared through `withDefaults(…, { dirty: undefined })`, and
that default is load-bearing.** Vue casts an *absent* Boolean prop to
`false` unless a default exists, so without it every modal looked
declared-and-clean: the bridge was never consulted and Escape closed dirty
forms at once. That shipped in #185 and was caught only by a harness run.
A tri-state Boolean prop in this codebase needs that default.

An in-modal popover that consumes Escape (`PhotoMemberTags`,
`InstrumentIconPicker`, `ConfirmDialog`) must call `preventDefault()`;
`AdminModal` listens on `window`, which fires after every `document`
listener, and skips a consumed key.

**A modal may open inside another modal**, and nothing else is needed:
`VenueQuickAdd` renders an `AdminModal` from inside `ConcertForm`, which
sits in the concerts view's modal (`AuthorQuickAdd` in `BandForm`,
`InstrumentQuickAdd` in `BandMemberForm` and `RefQuickAdd` in the post
reference block are the same shape: a button, a
nested `AdminModal`, the entity's existing form, a create-only mutation
that appends to the list cache, one `created` emit — `QuickAddModal` is
that shell, and a new quick-add is the form in its slot plus the
mutation. Its `create` takes `(payload, file)`, so a form that emits a
file beside its payload (a concert's poster, a release's cover) fits too:
`EntityQuickAdd` (`forms/quick-add/`, one component for every entity with a
reusable form — used by the post reference block and the relations panel;
it mounts only the one create composable its `entity` names, so hosts
`:key` it on the entity, and loads each entity's form with a dynamic
import — a shop item form holds the relations panel, which holds the
quick-add, which would hold the shop item form, and that import cycle is
only safe when the inner edge is lazy) hands it `useCreateConcertWithPoster()`
and friends. Those are instances of `useCreateWithUpload()`, over
`createThenUpload()` in `src/utils/createThenUpload.ts`: the one policy the
concerts, releases and band members pages share with the quick-adds — a
failed upload is its own toast (worded to complement the success toast,
not contradict it) and the record still closes, never a form left open
whose second Create makes a duplicate. A page builds that wrapper itself
from its own `create` mutation (`useCreateConcertWithPoster(create)`) so
its `isPending` covers the create path and list-only consumers of
`useConcerts()` carry no upload code; the first cut did neither, and the
Save button stopped disabling. The cache append is `appendToList()` in
`src/utils/queryCache.ts`; every `useCreate*()` composable goes through it,
so a new list-backed create should too. Ticking the created record is
`pushUnique()`, and the label-with-button row is `.field-label-row` in
`form-styles.css`.)

**A form that a quick-add can stack over another modal must be a
component** that carries `useModalGuard` — the instrument form was
extracted from its view for exactly this (`InstrumentForm`; the music video
form was too, before music videos were folded into the clip library), and
`BatchPhotoUpload` gained the guard. An unguarded
form in a nested modal gets no Escape at all. The nested form's `useModalGuard`
injects the *nearest* modal, so its discard guard is its own, and
`src/utils/modalStack.ts` — a reactive stack every `AdminModal` enters on
open — decides the rest from open order alone: the topmost answers Escape
(every open modal listens on `window`, and the outer one registered
first), the ones beneath it are `inert` (Tab cannot walk out of the nested
modal into the form under it), and each overlay's z-index is its depth
(so what paints on top never depends on where a `Teleport` landed in
`<body>`). A quick-add inside a *permanently mounted* host would otherwise
teleport before a sibling modal opened later and be painted under it.
**That stack is a plain module on purpose.** Top-level code in
`<script setup>` runs once per instance, so a "shared" array declared
there is private to each modal and every one believes it is on top; the
first cut did exactly that and the nested modal ignored Escape.

An inert element refuses focus silently, so `AdminModal` restores focus to
its opener only after `nextTick()` — the opener usually sits in the modal
underneath, which is inert until the stack change reaches the DOM.
