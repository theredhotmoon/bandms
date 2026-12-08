# Astro gotchas

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

## Astro islands cannot share props — use a nanostore

Two islands on the same page are two separate Vue apps. The availability
calendar and the contact form talk through `web/src/stores/booking.ts`, the same
way the cart icon and drawer share `cartItems`. That pattern is proven in this
build; do not assume an Astro `<script>` tag can import the same store instance.

**Island props are serialised to JSON**, so a function prop throws at build time.
`ContactForm` takes `bookingSubject` as a `'… {date}'` template string and does
the interpolation itself for exactly this reason.

**A modal island needs `client:idle`, not `client:visible`.** It renders nothing
until opened, so a visibility trigger never fires and its document-level click
listener never attaches. Triggers elsewhere on the page carry
`data-open-availability` and are picked up by delegation from `document`, which
avoids passing a handler across the island boundary.

## A conditional around a named slot does nothing — Astro hoists it

**Symptom:** a component branches on `Astro.slots.has('x')`, and the branch is
taken even when the caller's condition was false. In `PageHero` that meant a
band with no social links got the split grid and an empty 40px column.

```astro
{socialLinks.length > 0 && (
  <Fragment slot="aside">…</Fragment>   <!-- ← registered either way -->
)}
```

**Root cause:** Astro collects named slots into the slots object at compile
time, so the key exists regardless of the runtime condition;
`Astro.slots.has('aside')` is `true` whatever `socialLinks` holds.

**Fix — test for *content*, not presence:**

```astro
const asideHtml = Astro.slots.has('aside') ? await Astro.slots.render('aside') : ''
const hasAside  = asideHtml.trim() !== ''
…
{hasAside && <div class="ph-aside" set:html={asideHtml} />}
```

Putting the condition *inside* the Fragment is still right — it stops the
content rendering — but on its own it does not collapse the layout, because the
slot is registered either way. Both halves are needed.

**Verify in `dist/`, forcing the condition false**, since the wrong behaviour is
invisible in source and in a green build:

```bash
sed -i 's/{cond \&\& (/{false \&\& (/' web/src/components/sections/X.astro
cd web && pnpm build && grep -c 'ph-aside' dist/en/x/index.html   # must be 0
```

## `Teleport` in an Astro island must be gated on mount

**Symptom:** two modals on one page, and the second one never opens. Its trigger
is in the DOM, its click handler is written correctly, and nothing looks wrong.
The console holds the answer:

```
Hydration completed but contains mismatches.
TypeError: Cannot read properties of null (reading 'insertBefore')
```

**Root cause:** Astro server-renders Vue islands. A `<Teleport>` rendered on the
server leaves behind a hydration anchor that is not in the emitted HTML, so Vue
throws while patching it. With a single modal the failure is survivable — the
dialog still works. With two, the second teleport's anchor resolves to `null`,
that component never finishes mounting, and the `document` click listener it
attaches in `onMounted` is never registered. The dialog is simply inert.

**Fix (in `web/src/components/ModalShell.vue`):** render nothing until mounted,
so the teleport is client-only.

```vue
const mounted = ref(false)
onMounted(() => { mounted.value = true })

<Teleport v-if="mounted" to="body">
```

**Why it is worth knowing:** the first symptom is a *silent* failure in an
unrelated component, and neither `astro build` nor the token lint nor `vue-tsc`
says a word. Only a browser console does — which is why the public-site specs
capture `pageerror`.
