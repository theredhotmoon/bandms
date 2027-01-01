# Backend data

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

## A social link has exactly one owner — and the owner columns are a whitelist

`social_links` carries four owner FKs: `profile_id` (the band's own links),
`member_id`, `author_id`, `venue_id`. **Exactly one is set.** All four are
nullable; `profile_id` was `NOT NULL` until Sep 2026, which is what broke authors
and venues.

**The bug this caused, because the shape recurs.** `author_id`/`venue_id` were
added in `2026_06_28_000001` without relaxing `profile_id`, so every author- and
venue-owned insert died with `ERROR 1364: Field 'profile_id' doesn't have a
default value` — *after* `AuthorController::store()` had already committed the
author. The save both failed and succeeded: a 500 toast over a saved record, and
links that never persisted. No author or venue link had ever saved.

**Do not fix a missing owner by backfilling `profile_id`.** It satisfies the
constraint and silently publishes the row. `BandProfile::socialLinks()` filtered
on `whereNull('member_id')` — excluding member links *by name* rather than "links
owned by someone else" — so an author link, whose `member_id` is null, would have
surfaced in the band's public links, the EPK snapshot and `BandProfileResource`.
The insert error was loud; that leak would not have been. The relation now
excludes all three foreign owners, and **adding a fifth owner column means adding
it there too.**

**Ordering is explicit, not incidental.** Every write site sets `position` from
the payload index, and all four relations `orderBy('position')`. This used to
work by accident: `syncRelations()` deletes every link and recreates them in
array order, so auto-increment `id` happened to match. Anything that stops
recreating from scratch — a partial update, an upsert — silently scrambles the
editor's drag order. `AuthorTest` pins this by inverting `position` against `id`
and asserting the read follows `position`.

**Writes that touch a parent plus its links belong in a transaction.**
`AuthorController` wraps `store`/`update` in `DB::transaction`, so a failure in
the link loop cannot leave a half-saved parent behind.

## The activity log records every Eloquent write — and only those itemise

`App\Support\Activity\ActivityRecorder` listens to `eloquent.{created,updated,deleted}: *`
globally (`AppServiceProvider::recordActivity()`), so **a new model is logged
from its first line** with nothing to register. One `activity_logs` row per
request or job; its `activity_changes` hold `{field: [old, new]}` in `diff`
(not `changes` — Eloquent owns that name). The `RecordActivity` middleware
(appended to the `api` group) names the route and the record a request was
about, and records an authenticated write that itemised nothing — but only
when the route names a record, so a logout or an upload is not an "edit".

**What it cannot itemise:** anything that bypasses model events —
`DB::table()`, a query-builder `update()`/`delete()`, `sync()`/`attach()` on a
pivot, `saveQuietly()`. The request still shows up as an action on its record;
the field diff does not. Write through models when the history matters, or
call `recordField($subject, $field, $before, $after)` yourself —
`PostBlockSync` does, because a news body is a delete-and-bulk-insert. Two
lists are diffed per position (`blocks.2`), so one fixed paragraph stores one
paragraph.

**Rows are written through `DB::afterCommit()`, never inside the caller's
transaction.** The diff is taken when the event fires; the INSERT waits for
the commit. A rolled-back or retried transaction drops its pending rows, and
the log can never be the deadlock victim that takes a save down — the first
cut wrote inline, and review caught both: `PostController`'s retried
`post_blocks` transaction kept a stale log id whose row had rolled back, and
a swallowed exception from a log INSERT hid an already-aborted transaction.

- **A public-site rebuild is a `rebuilt` change on subject `PublicSite`**
  (`ActivityRecorder::recordRebuild()`, called from `SiteRebuild::rebuild()`
  — the one path both the button and auto-rebuild take). Its diff carries
  `trigger`, the pending `areas` read *before* they are cleared, and on a
  manual rebuild `changes`: snapshots of every log row after the previous
  rebuild — the edits that went live. An automatic one omits `changes`; it
  is filed inside the save that fired it. A rebuild a visitor's checkout
  fired is not logged, by the rule below.
- **Visitors are not logged.** An anonymous web request (sign-up, checkout)
  records nothing; jobs and commands are logged as the system.
- **People who are not users** (`ActivityRecorder::PERSONAL`: subscribers,
  fans, orders, tickets, allowed emails) are logged by field name only, with
  no label — a value in the log would outlive their own row after an erasure.
  A new model holding a non-user's personal data belongs on that list.
- **Redacted:** a model's `$hidden`, plus any column *or JSON-bag key*
  matching `ActivityRecorder::REDACTED` (password, secret, token, api key,
  credential, `ticket_code`) — stored as `***`, so the log still says it
  changed. A pattern, so a new secret column is covered without an edit here;
  a name it misses (a door code called something else) needs adding to it.
- **Skipped:** the log's own models, `SiteDirtyArea`, Passport's models, a
  timestamp-only update, and `db:seed`/`migrate*` runs.
- From/To filter in the **admin's** time zone: the SPA sends
  `tz_offset` (`getTimezoneOffset()`), `created_at` is UTC.
- `activity_logs`/`activity_changes` are **prod-only** in
  `scripts/prodsync/tables.py`: a `push --content` must not replace
  production's history with the local one.
- No pruning yet — nothing schedules `model:prune` in this stack.

Spec: `docs/superpowers/specs/2026-10-30-activity-log-design.md`.

## A replaced member photo is deleted a week later, never with the save

`BandMemberController` does not delete the old file when a photo is replaced,
removed or its member deleted. It calls `MemberPhotoFiles::retire()`, which
stamps the file's modification time, and `members:prune-photos` (nightly,
04:30 Warsaw) deletes files under `members/` that no member has shown for
`GRACE_DAYS` (7).

**Why not at once.** The public site is baked, so its pages keep the old
`/storage/members/…` address until the next build: a delete with the save is
a broken portrait for every visitor until someone rebuilds. An admin form
loaded before the change also sends its old path back on the next save, which
would put the row on a file already gone. Posters, covers and post images are
still deleted with the save and have that window.

The prune deletes nothing while `band-members` waits for a rebuild or the last
rebuild has not finished and worked (`SiteRebuild::settled()`), keeps a
file a published rider version froze (`snapshot` holds the photo path; nothing
prints it today), and only touches files directly under `members/`: an admin
can point `photo` at any path, a gallery picture included.

**The old cleanup never ran.** It compared the stored `/storage/members/x.jpg`
with `Storage::disk('public')->url('')`, which starts with `APP_URL`.
`Storage::fake('public')` answers a bare `/storage`, so it matched in tests
only. `MemberPhotoFilesTest` fakes the disk with a host in its URL for that
reason. `--dry-run` lists what a run would delete.

**Band logos work the same way** (`BandLogoFiles`, `logos:prune`, 04:35): the
public header can carry a logo on every page. It waits on the `band-profile`
area, and keeps a logo any rider version froze, because the rider prints it.
