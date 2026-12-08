# Public site

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

## Public rider link 404s until the rider is published

**Symptom:** `GET /api/public/rider/{token}` (and `/rider/{token}` in the SPA) returns 404 for a rider that clearly exists and looks complete in the admin.

**Root cause:** The public link serves a **published version**, never the live rider. A rider is derived from the musicians' saved rigs and changes whenever one of them does — correct while planning, wrong once a venue holds the link. Until someone presses **Publish v1** in the tech rider editor topbar, there is no frozen copy to serve.

**Fix:** Open the rider in `/admin/tech-rider` and press **Publish**. After that the rider's own token always serves whichever version is currently published; each version also has its own permanent token in the version-history modal.

**The press kit links the rider by its own token.** Band profile → EPK has a
*Tech rider & stage plot* selector (`band_profiles.epk_tech_rider_id`) that
offers **only riders with a published version** — the API rejects any other
id with 422 — and `tech_rider_url` on `/api/band-profile` and in every EPK
snapshot is `/rider/{rider.public_token}`, never a version token. So a rider
republish reaches the Contact page's press kit without a new EPK version and
without a site rebuild (the string does not change). There is no uploaded
PDF or stage-plot image any more; the sheet *is* both documents. The rows
that link it gate on the `tech-rider` module, because a switched-off module
unbuilds `/rider/*`. Deleting the linked rider nulls the FK and marks
`band-profile` dirty; without that the baked Contact page would keep a token
that now 404s.

**The link is served by Astro, not the SPA.** `/rider/*` is absent from Caddy's
`@spa` matcher, so `web` answers it — and the page also 404s when the
`tech-rider` module is switched off in `/admin/website-modules`, because a
disabled module unbuilds its routes. Two different causes, one symptom.

**The sheet's own wording comes from `@bandms/rider-core`, not the snapshot.**
A published version freezes the band's *data*; the headings and column names
are resolved at render time from the labels bundle, so fixing a typo in
"Subwoofer requirements" reaches every already-published rider with no
republish. See *The sheet's words are a required prop* in `rider.md`.

**It rendered an empty page for a long time.** `web/src/components/PublicRider.vue`
read `title` and `content_html`; `GET /api/public/rider/{token}` returns a
`{format, taken_at, rider, members, profile, version}` snapshot and has never
sent either field, so every venue link showed a bare "Technical Rider" heading
over nothing. It now renders `<RiderSheet>` from `@bandms/rider-core` — the same
component and resolver the admin previews with. **When adding a field to the
sheet, add it to the snapshot builder too**, and remember the frozen snapshots
of already-published versions predate anything you add.

**Note:** editing a published rider does *not* change what the link serves. That is the point — publish again to push the changes out.

## EPK versions: an archived one serves nothing, and "restore" is just publish

`/api/band-profile/epk` serves whichever `epk_versions` row is `published`
(falling back to the live builder when none is). Unlike tech-rider versions,
an EPK version has **no token of its own** — archived rows are history, not
permalinks — so the admin can delete them, and the only way an old snapshot
reaches a visitor again is `POST /api/epk-versions/{id}/publish` on it, which
archives the current live row inside the same transaction. The live row is the
one thing that cannot be deleted. `EpkVersionHistory.vue` (opened from the
Dashboard widget and Band Profile → EPK) is the UI for all of this, and
`useEpkVersionHistory` owns the shared toasts/handlers.

**`snapshot` is cast to `array` — pass it the array.** `store()` used to hand
it `json_encode(...)`, so Eloquent encoded it again and every published EPK
came back from the API as a JSON *string* under `data`. Nobody noticed because
the dev DB had never held a published version.
`2026_09_17_000001_fix_double_encoded_epk_snapshots` repairs old rows once.
Tech-rider versions never had the bug; they pass the array.

**`e2e/tests/admin/epk-versions.spec.ts` publishes for real.** It records
which version was live, restores it in `afterAll` and deletes what it created
— but if *nothing* was live beforehand it necessarily leaves one version
published, because a live version cannot be deleted. Clear it with SQL if the
dev DB should go back to zero versions.

## A disabled module unbuilds its pages — every link to it must be gated

**Symptom:** A public page 404s from a link on another public page. Nothing fails
at build time: `astro build` is green, `vue-tsc` is green, and the linking page
renders perfectly.

**Root cause:** `[lang]/[section].astro` and `[lang]/[section]/[slug].astro` both
skip a module whose `modules.<slug>` is `false`, so switching a module off in
`/admin/website-modules` **deletes its routes**. Any page that links to those
routes without consulting the same map now points at nothing.
`web/src/pages/[lang]/index.astro` did exactly that: its hero CTAs were ungated,
and its Upcoming shows / Music / News sections were gated on `data.length > 0` —
a *content* check standing in for a *routing* check. The two agree right up until
content exists while its module is off, which is why it survived so long.

**Fix:** gate on the module map, not on the data.

```astro
const enabled = (slug: string) => siteConfig.modules[slug] !== false
```

Use `!== false`, never `=== true`. `getSiteConfig` fails open to `{}` when the API
is unreachable mid-build (`web/src/lib/cms.ts`), so an absent key has to mean
*enabled* — otherwise one build-time blip ships a homepage with no content at all.

**Verify against the built output, not by reading the page.** Resolve every href
in `dist/` and check both directions — an inverted gate looks entirely plausible
when you only test with the module switched off:

```bash
for h in $(grep -o 'href="/en/[a-z0-9/-]*"' dist/en/index.html | sed 's/href="//;s/"//' | sort -u); do
  p="dist${h%/}/index.html"; [ -f "$p" ] && echo "OK   $h" || echo "DEAD $h"
done
```

## Hero images are served *beside* `module_config`, never inside it

`GET /api/site-config` carries a top-level `hero_images` object keyed by scope —
`main`, `home`, or a `website_modules.slug`. Hanging it off
`module_config.<slug>.hero_images` is the obvious design and it is wrong.

**`web/src/lib/slugs.ts` builds the site's slug map by iterating
`Object.keys(module_config)`.** Two of the three scope kinds are not modules, so
a `home` key there becomes a phantom `home` module in `slugMap` for **every**
locale. No route is emitted — `[lang]/[section].astro` filters against an
explicit section list — so `astro build` stays green and nothing visibly breaks.
It just quietly seeds a page that does not exist into the map that decides where
the nav points. `web/src/lib/slugs.test.ts` pins this; don't delete that test.

**Read it through `resolveHeroImages()` (`web/src/lib/heroImages.ts`), never
directly.** A page's own set *replaces* the main set, and an empty set counts as
no override — `app/src/utils/heroImageScopes.ts` repeats that rule for the admin,
and the two must agree or the editor lies about what visitors will see.

**`url` is non-nullable on the public side**, because `hero_images.image` is a
required column — hero pictures are uploaded directly, with no gallery photo
that could be missing a file. A null reaching a CSS `url()` would render as the
literal string `null`.

**Anything the public site bakes must call `SiteRebuild::markDirty('<area>')`.**
It lives in `api/app/Support/SiteRebuild.php` because it used to be a *private*
method on `WebsiteModuleController`, so hero images shipped without it: with
auto-rebuild on, the admin disables its manual rebuild button while nothing is
pending, and a save that never marked its area had no way whatsoever to reach
the public site. A marked area is cleared only once the web container accepts
the rebuild — a refusal leaves it pending, and enables the button. Adding a new write that changes
baked content means adding that call — with `<area>` one of the 14 area keys
already in use across the controllers: `band-profile`, `band-members`,
`hero-images`, `posts`, `website-modules`, `concerts`, `venues`, `setlists`,
`releases`, `photos`, `music-videos`, `press-releases`, `shop`, `faqs`. A social
link's area depends on its *owner column*, not on which controller reached it —
see `SocialLinkController::dirtyArea()` for the pattern when one write can
affect more than one kind of public page.

**A scope is only worth offering if the page renders a hero.** `footer` is
excluded by `NON_PAGE_MODULES`; `tech-rider` is excluded separately in
`HeroImagesAdminView.vue`, because it *does* have a route and a slug (so it does
not belong in `NON_PAGE_MODULES`) but its page is the token-gated rider document,
which prints black-on-white and carries no backdrop.

## FAQ entries are per subpage

`faqs.module_slug` mirrors `website_modules.slug`, so FAQ categories track the
site's sections instead of being a second taxonomy. `<FaqSection module="…" />`
is already in all nine section components and renders nothing when that page has
no published questions.

That is a *content* check, and deliberately so: the "gate on the module map, not
on the data" rule above is about links that can 404, and this section links
nowhere. An empty accordion is worse than an absent one.

`module_slug` is validated against live `website_modules` rows, so adding a
module makes it an FAQ category with no code change. Disabled modules are still
valid targets — switching a section off must not make its questions unsavable.

## The welcome screen and the consent card

A first-time visitor gets a GA consent card (a modal; a slim strip on the
excluded paths) and then, optionally, a welcome screen. Both are islands in
`web/`; the show rules are pure functions in `web/src/lib/welcome.ts`, which
also holds the **excluded paths** (privacy, rider, ...) — a new page that must
not be covered goes there.

- **Settings are `site_settings.welcome_screen`**, read through
  `App\Support\WelcomeSettings` and served **top-level as `welcome`** in
  `/api/site-config`, never inside `module_config` (same reason as hero
  images: `slugs.ts` iterates `module_config`'s keys).
- **The `welcome` website_modules row is created disabled**, and `enabled` is
  the master switch. A fresh or synced database shows nothing until the band
  switches it on.
- **`PUT` never changes `campaign`; only `POST .../campaign` does.** A stamp
  re-arms **every** visitor, including the E2E ones. That is why
  `anonymousVisitor()` (`app/e2e/fixtures/visitor.ts`) reads the *live*
  campaign instead of hardcoding one (memoised per process; `{ fresh: true }`
  re-reads after a stamp), and why **both** welcome specs stamp and both run
  last: `welcome-admin` and then `welcome-public` depend on every chain's leaf
  (`WELCOME_AFTER` in `app/playwright.config.ts` — a new chain's leaf joins
  it), or a stamp would re-arm the seeded visitor of every spec running beside
  it whenever the module is on, as it is on a prod-synced DB.
- **Both welcome specs put the campaign back** in `afterAll`, through
  `setWelcomeCampaign()` → `php artisan e2e:set-welcome-campaign` (no admin
  route can lower it). `site_settings` is a content table, so a stamp left on
  the dev DB would ride `sync_db.py push --content` and re-show the screen to
  every production visitor — see `docs/prod-sync.md`.
- **The geo data is written as `www-data`.** The entrypoint runs
  `geoip:update` through `su -s /bin/sh www-data`, because the weekly run is
  the scheduler (www-data) and a root-created `storage/app/geoip/` made every
  later install fail. A manual run is `docker exec -u www-data …`.
- **Public specs use `anonymousVisitor()`, never an empty storage state** —
  it seeds consent and welcome-seen, and without it the consent card covers
  the page and every click times out.
- **The two consent buttons must stay equal** in size, weight and colour.
  That is a legal requirement (no nudging toward Allow), not taste.
- **Geo targeting fails open.** `GET /api/welcome/nearby` answers from a
  MaxMind GeoLite2 database on our own server; with no key, no database, an
  unknown IP or any error it returns "not near", and the ordinary screen
  shows. The visitor's IP is never logged or stored.
- **`MAXMIND_ACCOUNT_ID` and `MAXMIND_LICENSE_KEY` must be in the backend
  `environment:` of *both* compose files** (the usual env-reaches-the-container
  rule above). The `.mmdb` lives on the storage volume and is fetched by
  `geoip:update` — weekly, and by the entrypoint when it is missing.

## Availability is cached for 5 minutes

`GET /api/band-profile/calendar/availability-range` caches per month-range, so a
concert added in the admin can take up to five minutes to show as `booked` on
the public calendar. That is deliberate — every uncached day means re-parsing
each member's remote iCal feed — but it makes "I added a gig and the calendar
still says open" a non-bug. `php artisan cache:clear` forces it.

It also makes the endpoint look broken when testing: querying a range, changing
data, then querying the same range returns the first answer.
