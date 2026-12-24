# Promotion logbook

> Design: `docs/superpowers/specs/2026-12-23-promotion-groups-design.md`.
> The admin's *Promotion* screen (`/admin/promotion`): which announcement was
> posted in which Facebook group, whether it went live, and whether it was
> worth it.

## It is a logbook, not an integration

Facebook's Groups API is gone (2024): an app can neither post to a group nor
read one. Nothing here calls Facebook. Every status and verdict is typed by
the admin; the only thing the app measures itself is visits through a link it
issued. Do not add a "sync from Facebook" button — there is nothing to sync
from.

## Three tables, and what may be deleted

`promotion_groups` (a place we post), `promotion_announcements` (the text,
written once) and `promotion_placements` (one posting of one announcement in
one group — **no unique key** on the pair: a retry after a rejection is a
second row, so the rejection stays on the scorecard).

History is protected from both sides, and the UI mirrors the API:

- a group with any placement is archived, never deleted;
- an announcement is deletable only while every placement is `planned`;
- a placement is removable only while `planned`.

So an E2E spec cannot simply `DELETE` what it made. `sweepPromotion()` in
`app/e2e/fixtures/promotion.ts` walks each placement back to `planned` (the
mis-click correction the API allows) and deletes from there — use it.

The status rules live on `PromotionPlacement` (`markPosted`, `moveTo`,
`giveVerdict`, `repost`), not in the controller. "Due a look" (live for
`DUE_AFTER_DAYS` with no verdict) is decided there too and sent as `due`, so
the admin never re-derives it.

## The counted link `/go/{code}`

- **Registered in `bootstrap/app.php` (`then:`), in neither route file.**
  `api.php` would put it under `/api`. `web.php` would run it through the
  `web` group, which starts a session: production keeps sessions in the
  database with `ip_address` and `user_agent`, and sets two cookies. The
  design promises a click stores nothing about the visitor;
  `PromotionTest` asserts the response carries no cookie.
- **Caddy needs its own `handle /go/*` block.** Without it the path falls
  through to Astro and every link the band ever posted 404s, while every Pest
  test stays green. `e2e/tests/public/promotion-link.spec.ts` requests the
  link on Caddy's port for exactly this.
- **Never an error page.** Unknown code or no target → home page. Over the
  rate limit → still redirected, just not counted (the limiter is called by
  hand in the controller; a `throttle:` middleware would answer 429).
- **Not counted:** `HEAD`, an empty user-agent, and preview fetchers/crawlers
  — Facebook fetches the link itself to draw the preview card.
- **The count is a query-builder update on purpose**, so a click reaches
  neither the activity log nor `updated_at`.

## Fill from link

`POST admin/promotion/link-preview` answers a page's title and description
through `App\Support\LinkPreview` — the one Open Graph reader, shared with the
press-release form. It writes nothing; `fillFromPreview()` fills blanks only.
Facebook may answer the server with its login page and a 200, so "Log in" can
come back as a title: that is why the form asks for a check before saving.

## A version per group

`promotion_placements.body` is that group's own wording; null means the
announcement's text is posted as written (`PromotionPlacement::text()`,
`copyText()` in the admin). `POST placements/{id}/variant` has the text model
write it — `GroupPostPrompt`, through `TextModel::structured()` — from the
announcement's body, its `ai_rules`, the group's name, notes and countries, and
the versions other groups already got. Planned rows only; `mayEnhance()` is
checked on the server; a repost starts without the first attempt's wording.

**Dates follow the language of the version** ("14 lutego" → "14 February");
the prompt says so explicitly, because "keep every fact verbatim" made the
model leave a Polish date in an English text. Names are never translated.

**An answer with a link the band did not write is refused**
(`GroupPostPrompt::addedLinks()`); "the band wrote" is the announcement, its
rules and the group's notes, since a rule may name an address to sign off
with. Both texts are read by the same `links()` and compared as whole links,
normalised — never one looked up as a substring of the other, which let
`band.test/gig` pass on `band.test/gig-tickets`. Each of these was a bug once:

- **A bare `name.tld` counts only for listed endings**, and the endings that
  are also words (`to`, `co`, `live`, `net`…) only in lower case. Matching
  every `word.word` refuses "Wpadajcie.To będzie noc" and spends the tokens.
  The list cannot be complete — an unlisted ending with nothing after it
  passes; the tag escaping, not this check, is the main defence.
- **A link ends at the first character an address cannot hold** (a dash, `*`,
  an emoji), or the announcement's glued link and the model's clean one differ.
- **Only `http(s)://` is dropped from the key** — `ftp://` to our host is not ours.
- **The lookbehind allows a full stop in front** ("Zobacz...evil.com").
- **Labels after a listed ending belong to the host** — `band.pl.zz` is not
  `band.pl`. And `links()` returns null when PCRE fails (invalid UTF-8), which
  `addedLinks()` reports as a link: unreadable is not link-free.

**"Copy post" writes first, then copies — and the copy can be refused.**
Writing takes seconds, and a browser may deny the clipboard to a click that
old. The version is saved before the copy is tried, so the row says "press
Copy post once more" and the second click copies at once. A copy never
replaces a version that is already there (`needsVersion()`): that would spend
tokens and discard an edit. When the model cannot write (503, throttle), the
announcement's text is copied as written and the toast says so — the
assistant being down must not stop the band posting.

**A planned row has "Edit text"**, which opens the same details form a posted
row gets: the version can be corrected, or written by hand with no assistant
at all, before it is copied. Nothing new on the server — `PUT placements/{id}`
always took `body`.

**Editing the announcement's text or rules clears the versions of its planned
posts** (`PromotionAnnouncementController::update`), so a version can never
state a door time the announcement no longer does. Posts already made keep
what went out. **The admin asks first**, naming the groups (`clearedByEdit()`,
which mirrors the API's condition — change both together): a hand edit is lost
with the rest. The rules field and the buttons render only for `capabilities.rewrite`.

## Referral on the counted link

`PromotionPlacement::landingUrl()` is what `/go/{code}` redirects to. For a
target on the band's own host (`newsletter.frontend_url`, `www.` ignored) it
adds `utm_source` (the group's name as a slug plus its id — two groups can
share a name), `utm_medium=group` and `utm_campaign` (the announcement's title
as a slug plus its id). A tag already in the target wins. **Any other host
gets its address untouched** — an unknown parameter can break a ticket shop's
signed link.

## Waiting to join

`promotion_groups.membership` is `member` or `requested`; `join_requested_at`
starts when the band asked and an edit that leaves it waiting must not restart
it (`PromotionGroupController::attributes()`). `scopeJoining()` leaves archived
groups out, and so does `joiningGroups()` in the admin.

## One group, one row

A group's identity is its link, not its name: `PromotionGroup::urlKey()` drops
the scheme, `www.`/`m.`, case, a trailing slash, the query and the fragment,
and `registeredAs()` refuses a second row with the same key, archived rows
included (the message says to restore that one). Two groups may share a name.
**Validation only, no unique index:** a migration adding one would fail the
deploy if production already held a duplicate, and one admin types these.

## Countries

`promotion_groups.countries` is a JSON list of `ContactCodes::COUNTRIES` codes
and/or `INT` (`PromotionGroup::INTERNATIONAL`, mirrored in
`app/src/utils/promotion.ts`). The filter matches the tag exactly: *Poland*
does not include international groups. In the announcement form a ticked group
stays listed whatever the filter, because it will be planned on save.

## Prod-only tables

All three are in `PROD_ONLY_TABLES` (`scripts/prodsync/tables.py`). As content,
each click on production would change the placements checksum and make
`push --content` refuse, and a push that went through would overwrite
production's verdicts and clicks with a stale local copy.

## Admin side

`usePromotion()` is called once, by `PromotionBoard`, and handed down through
`usePromotionContext()` — a row calling it itself would add a list observer
per row. Every write invalidates the whole `['promotion']` key, because every
write moves a scorecard, a to-check count, or both. The pure logic (to-check
lists, the "worth it" score and its weights, the copy text) is
`src/utils/promotion.ts`, with its spec beside it.
