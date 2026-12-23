# Promotion — a logbook of what we posted in which group

## Why

The band promotes itself in ska-related Facebook groups, posting as its Page.
Today nothing records what went where. The manager wants to:

1. See what was posted in which group and when.
2. Go back to a post to check for replies — and, in moderated groups, to find
   out whether it was ever approved.
3. After a month or so, judge each group: **is it worth posting there again,
   or should the effort go elsewhere?**

The look-back is for one person, the admin/manager. It is a decision aid, not
a report for anyone else.

## The constraint that shapes everything

Facebook offers no way for an app to post to a group or read a group's posts,
comments or reactions (the Groups API was shut down in 2024; the crawler's
`MetaOwnSource` already documents the same limit). So this is a **logbook the
admin keeps by hand**, and every field must earn the typing it costs. The one
thing the app can measure itself is visits through a link it issued.

## Goals

- Define a group **once**; attach every post to it.
- Write an announcement **once** and log it against many groups in one sitting.
- Per post per group: whether it is waiting for approval, live or rejected.
- Per live post: a five-second verdict, and automatically counted clicks.
- A scorecard per group that answers "post here again?".
- A "to check" list so nothing waiting is forgotten.

## Non-goals (first version)

- Posting to Facebook, or fetching anything from it.
- Typed like/comment/share counts (verdict + note replace them).
- Email reminders or a digest section.
- Picking a show / news post / release from the admin to link an announcement
  to it. The announcement carries a pasted URL instead (see "Calls made").
- Anything on the public site: no `web/` change, nothing baked, no
  `SiteRebuild::markDirty`.

## Anti-goals

- A tool that needs more clicks than the posting round itself. If logging a
  round of eight groups is a chore, it will not be used and the scorecard
  will be empty.
- Storing anything about the people who click a link.

## Approaches considered

| | Option | Trade-off | Picked |
|---|---|---|---|
| A | Own "Promotion" section: groups, announcements, placements (one row per announcement per group) | Most to build; text written once, and groups can be compared on the same announcement | **yes** (user's choice) |
| B | Groups + a flat log, eight groups = eight independent records | Less to build; a typo means eight edits, no like-for-like comparison | no |
| C | Placements as assistant-inbox items, reusing "Not now" | Cheapest; the inbox is for things the crawler found, has no groups and no scorecard | no |

How a group's usefulness is measured — chosen by the user: **a quick verdict
on each check (1) plus counted clicks (3)**; typed counts (2) rejected as the
chore that gets skipped.

## Data

Three tables, plain Eloquent models (writes go through the models so the
activity log records them). Nothing here is translatable content: the text is
whatever was posted, in whatever language it was posted.

**`promotion_groups`** — a place we post.
`name` (required), `url` (required, http/https), `is_moderated` (bool),
`notes` (free text: the group's rules, e.g. "promo only on Fridays"),
`archived_at` (nullable). A group with placements cannot be deleted, only
archived; an archived group keeps its history and scorecard but is not offered
when ticking groups for a new announcement. Not Facebook-specific: a forum or
subreddit is the same row.

**`promotion_announcements`** — what we posted.
`title` (required, the admin's own label, e.g. "Gig 14 Feb Kraków"), `body`
(the post text, plain textarea), `target_url` (nullable, http/https — the page
the post points at; may be on the band's site or anywhere else, e.g. YouTube),
`archived_at` (nullable). An announcement can be deleted only while every one
of its placements is still `planned` (nothing was posted yet); after that it
can only be archived, the same rule as groups. Deleting it would silently wipe
posts, rejections, verdicts and clicks out of every group's scorecard and kill
the counted links inside live Facebook posts.

**`promotion_placements`** — one posting of one announcement in one group.
**Not** unique on (announcement, group): a post that was rejected and tried
again, or the same announcement repeated in a group a week later, is a second
row with its own code, status, verdict and clicks. The first attempt keeps its
`rejected` status, so "Never approved" still counts it.

| Field | Meaning |
|---|---|
| `status` | `planned` → `pending` → `live`, or `rejected` |
| `code` | short random token, unique; makes the counted link |
| `post_url` | nullable; the Facebook post's own link, pasted once it exists |
| `posted_at`, `live_at`, `checked_at` | when each step happened |
| `verdict` | null, `nothing`, `some`, `conversation`, `lead` |
| `note` | free text from the last check |
| `clicks`, `last_clicked_at` | maintained by the counted link |

Status rules:

- Ticking a group for an announcement creates the placement as `planned`.
- **Posted** on a `planned` row sets `posted_at` and moves it to `pending` if
  the group is moderated, straight to `live` otherwise.
- **Live** / **Rejected** on a `pending` row. `rejected` also covers "was live,
  then removed by an admin", so it is reachable from `live` too.
- A verdict can be set only on a `live` row, and changed later; setting it
  stamps `checked_at`.
- Any status can be corrected by hand (a mis-click must be fixable).
- A `planned` row can be removed (the admin decided not to post there). A row
  that was posted cannot be removed.
- **Post again** on a row that is `live` or `rejected` adds a new `planned`
  row for the same announcement and group. Ticking groups never creates a
  second row for a group that already has one; only "Post again" does.

## The counted link

- Each placement whose announcement has a `target_url` gets the link
  `<site>/go/<code>`. The site origin is the same setting every emailed link
  uses (`config('newsletter.frontend_url')`, see `FanSignInLink`).
- `GET /go/{code}`: look up the placement, add one to `clicks`, stamp
  `last_clicked_at`, answer `302` to the announcement's `target_url` with
  `Cache-Control: no-store` and `X-Robots-Tag: noindex`.
- **Not counted** (still redirected): `HEAD` requests, and requests whose
  user-agent is a preview fetcher or crawler — at least `facebookexternalhit`,
  `Facebot`, and the generic `bot` / `crawler` / `spider` / `preview` markers.
  Facebook fetches the link itself to draw the preview card; counting that
  would give every post a phantom click.
- Unknown code, or a placement whose announcement has no target: `302` to the
  site's home page. An old post must never dead-end on an error page.
- The increment is a query-builder `increment()` on purpose: a click is not an
  edit and must not appear in the activity log.
- Nothing about the visitor is stored — no IP, no cookie, no row per click.
  The price is that a refresh counts twice; accepted, the scorecard only ranks
  groups against each other.
- **No cookie, no session.** `/go` cannot live in `routes/api.php` (everything
  there is under `/api`), and `routes/web.php` runs the `web` middleware
  group, which starts a session: production keeps sessions in the database
  with `ip_address` and `user_agent` columns, so every click would store
  exactly what this design promises not to. Register the route outside the
  `web` group (or with the session, cookie and CSRF middleware removed), and
  assert in Pest that the response carries no `Set-Cookie`.
- Rate-limited by a **named limiter with a custom response** (the pattern of
  `fan-social-redirect` in `AppServiceProvider`): over the limit the visitor
  is still redirected to the target, the click is just not counted. Never a
  429 page. The limiter's short-lived hashed per-address counter in the cache
  is the one accepted exception to "nothing about the visitor".
- Routing: a new `handle /go/*` block in `docker/caddy/Caddyfile` proxying to
  the backend, placed with the other backend blocks (above `@spa`). The
  target is only ever a URL an admin saved, so this is not an open redirect.

## Admin screens

One nav item, **Promotion** (`/admin/promotion`), admin role only, in the
`content` nav group after Newsletter. All API routes sit with the other
`role:admin` routes. Three tabs on one screen.

### To check (the default tab)

```
TO CHECK
 Waiting for approval
  Ska Polska          Gig 14 Feb Kraków     posted 2 days ago   [open] [live] [rejected]
  Reggae/Ska Europe   Gig 14 Feb Kraków     posted 2 days ago   [open] [live] [rejected]
 Due a look
  Ska Fans PL         New single            live 9 days · 12 clicks   [open] [verdict ▾]
```

- *Waiting for approval*: every `pending` placement, oldest first.
- *Due a look*: `live` placements with no verdict that have been live for
  **7 days or more**.
- **[open]** opens `post_url` in a new tab, or the group's `url` when no post
  link has been pasted yet (a post awaiting approval has no link of its own).
- Marking a row **live** offers a field to paste the post link (optional).
- **[verdict]** sets one of: nothing / a few likes / real conversation / led
  to something, with an optional note.

### Announcements

List of announcements, newest first, each showing how many groups it went to
and its total clicks. Creating one: title, text, optional link, then **tick
the groups** (active groups, each showing its note so "Fridays only" is seen
at the moment of choosing). Opening one shows the round:

```
Gig 14 Feb Kraków
  Ska Polska         planned    [copy] [open group] [posted]
  Ska Fans PL        live       3 clicks · a few likes        [open] [verdict ▾]
  Reggae/Ska Europe  pending    posted today                  [open] [live] [rejected]
```

- **[copy]** puts the post text on the clipboard, followed by a blank line and
  that group's counted link when the announcement has a target.
- Groups can be added to an existing announcement later.
- This is also the like-for-like comparison: one announcement, every group
  side by side.

### Groups

The directory and the scorecard in one table, sortable:

```
Group              Posts  Never approved  Conversations  Leads  Clicks  Last post
Ska Fans PL          9          0               2          1      71     3 Dec
Ska Polska           6          4               0          0       0     21 Dec
```

- *Posts* counts placements that were actually posted (not `planned`); a
  repeat posting counts again.
- *Never approved* counts `rejected`.
- Add / edit / archive a group here; archived groups are hidden behind a
  "show archived" switch. Opening a group lists its placements, newest first.

### Dashboard

A one-line widget beside the assistant's: "Promotion: 2 waiting for approval ·
3 due a look", linking to the To check tab. Hidden when both are zero.

## Production sync

The logbook is kept on production only. Add all three tables to
`PROD_ONLY_TABLES` in `scripts/prodsync/tables.py` (they reference each other,
so they move together), like the assistant's tables. Left as content — the
default for any new table — every click would change the placements table's
checksum and make `push --content` refuse with "pull first", and a push that
did go through would overwrite production's clicks, verdicts and statuses
with a stale local copy.

## Tests (per the repo's table)

- **Pest**: CRUD for groups and announcements (happy path, auth, admin-only,
  validation); placement transitions including moderated vs. unmoderated on
  "posted"; verdict refused unless `live`; "Post again" adds a second row and
  leaves the first untouched; group delete refused when it has placements;
  announcement delete refused once anything was posted; `/go/{code}` counts a
  browser, does not count a preview fetcher or `HEAD`, redirects an unknown
  code home, still redirects (uncounted) over the rate limit, sets no cookie,
  and writes no activity-log row. The prod-sync table classification has its
  own existing tests to extend.
- **Vitest** (`app/src/utils/*.spec.ts`): the "due a look" rule and the
  scorecard arithmetic if either is computed client-side.
- **Playwright admin** (`e2e/tests/admin/`): add a group, write an
  announcement, tick groups, mark posted → live, give a verdict, see the
  scorecard change. The spec creates its own rows and deletes them in
  `afterAll`.
- **Playwright, through the front door**: request `/go/<code>` on the Caddy
  port and assert it lands on the target and the click count rose — this is
  the test that catches a missing Caddy block, which no Pest test can see.

`CHANGELOG.md` entry in the same commit, written for the band.

## Calls made by the designer (not decided by the user — correct freely)

- The link target is a **pasted URL**, not a picked show/post/release. Public
  URLs here are per-locale with translated slugs, so resolving a record's URL
  inside the admin is a feature of its own; pasting works today and also
  covers YouTube/Spotify links.
- Short link lives at `/go/<code>` (needs the Caddy block) rather than under
  `/api/` (no Caddy change, uglier link).
- "Due a look" threshold fixed at 7 days, not configurable.
- Raw click counts, no de-duplication, nothing stored per visitor.
- Dashboard nudge only; no email.
- Admin role only; not superadmin-gated, not tied to a website module.
- `rejected` covers both "never approved" and "removed later".
- A posted announcement can be archived but not deleted.
- The same announcement can be posted in a group more than once ("Post
  again"); each attempt is its own row.
- The logbook lives on production only and is left out of `push --content`.
- Over the rate limit a link still redirects, uncounted.

## Left to the builder

Endpoint names and payload shapes, component breakdown (reuse `AdminModal`,
`TableToolbar`, `SortHeader`, `ConfirmDialog` and the existing form styles),
where the scorecard is computed (SQL aggregate vs. client), the nav icon, the
length and alphabet of `code`, the exact crawler user-agent list beyond the
ones named, and the admin strings (English and Polish catalogues).
