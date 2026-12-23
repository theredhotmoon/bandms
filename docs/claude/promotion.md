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
