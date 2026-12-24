# Clips

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

## Clips are a library, attached polymorphically — posts reference, never own

**Clips and music videos are one library (Nov 2026).** The admin calls it
*Videos* (`/admin/clips`; `/admin/music-videos` redirects there). Every video
about the band is a clip, with `source` = `official` (the band made it) or
`fan` (someone else filmed it; the public site labels it *Fan video* and
credits `channel_name` → `channel_url` through `clipCredit()` in
`web/src/lib/clipCategory.ts`). `2026_11_16_000001_merge_music_videos_into_clips`
moved every `music_videos` row in as an official `music_video`-category clip
and repointed `memberables`, `shop_item_video` (→ `clippables`) and post
`ref` blocks (`music_video` → `clip`; refs to deleted videos dropped) — new
ids, because the two tables' ids overlapped. The Videos page lists every
video clip (audio providers excluded) and keeps the `music-videos` dirty
area; the Music page lists the `music_video` category. A `music_video` ref
entity, `/api/music-videos` and `MusicVideo` no longer exist. YouTube view
sync and Retrieve live in `ClipMetadataController`, key in a header.

`clips` holds every video; `clippables` is a
`morphToMany` pivot (`clippable_type` stores the **alias** from
`App\Support\ClipOwners::MAP`, enforced through `Relation::enforceMorphMap` —
never rename an alias, it is data). Owners get `->clips()` from the `HasClips`
trait, which also detaches on delete because a polymorphic column cannot carry
an FK. `Album` has the trait but the admin does not offer it: albums have no
public page.

**A model-event hook in a trait must not return a value.** `deleting` (like
`creating`, `saving`, `updating`) is a *halting* event: the first listener
that returns non-null stops every listener after it. `HasClips` used to
register `fn ($model) => $model->clips()->detach()`, and that arrow fn returns
`detach()`'s row count — so on any model with clips, `HasMembers`' own
`deleting` hook never ran and a deleted concert left its member links behind.
Both hooks are block closures returning `void` now; write new ones the same way.

**A post links a clip two ways, and they are different things.** A `ref`
block (`entity: clip`) places the clip *in* the article, where the block
sits. *Link to… → Videos* makes the post an owner (`post` alias, `clip_ids`
on the post endpoints), and the article lists those clips at its **foot** —
minus any a ref block already embeds (`footClips()`,
`web/src/lib/postClips.ts`), so a video never shows twice. A clip created
from the block editor's *Add a new clip…* is a real library row and
outlives the post.

**The clip form has no post picker, so it sends post owners back as it
loaded them.** `attach` is the full owner list and `syncOwners()` detaches
every omitted type, so a clip form that only knew concerts, releases and
merch would unlink the clip from every post on save. `ClipForm`'s
`keptOwners` carries any type it does not edit (posts, and albums, which it
used to drop the same way). A new owner type without a picker needs nothing
more; one *with* a picker goes in `EDITED_OWNERS`.

**Clip ids are referenced by post blocks, so no write path may
delete-and-recreate them.** `PUT /api/clips/{id}` updates in place and
`sync()`s owners; the concert form's quick-add goes through `POST /api/clips`
and `DELETE /api/clips/{id}/attach`, never through the concert PUT.

**`AttachedClipsField` reads the clips query, not the concert row.**
`ConcertForm` resets every field whenever its `initial` prop changes, so if
the field took `initial.clips` and the view re-derived `editing` from the
concerts query after each add, the refetch would wipe unsaved edits. The field
filters `useClips().query` by owner instead; `useClips` invalidates both
`['clips']` and `['concerts']`, so it stays current while the host form's
snapshot is left alone.

Category is free text with five presets (`ClipCategory::PRESETS`,
`app/src/utils/clipCategories.ts`). Public labels for the presets are copy on
the `site` module (`clipCategory*`); a custom category prints as typed. The
concert page heading is `CONCERTS_COPY.clipsTitle`. Rendering is
`ClipsGrid.astro` → `EmbedBlock.astro`, the same iframe a post embed uses. A
lone clip fills the row on every page (video capped at 520px tall); two or
more sit side by side.

**Audio is a provider, not a kind.** Spotify, SoundCloud and Apple Music are
entries in `EmbedProvider::HOSTS` like the video hosts; `EmbedProvider::AUDIO`
(mirrored by `isAudioProvider()` in `postBlocks.ts`) only tells the renderer
to size the frame from `EmbedBlock.astro`'s `SHAPE` map instead of the 16:9
box. Bandcamp is a plain link on purpose — its player wants a numeric id that
is not in the URL — until someone adds the page fetch.

A clip write marks **every owner's area** dirty plus `posts` (see
`ClipController::markDirty()`), and `band-profile` when `show_in_epk` is
involved.

**Four public surfaces read clips**: the show page and the news clip block
(PR 1, #122), the release page, the merch item page and the EPK (PR 2). The
EPK's list is `EpkSnapshotBuilder`'s `clips` — those flagged `show_in_epk`,
newest `recorded_on` first — and it is frozen in the published version like
everything else there: flagging a clip does nothing on `/epk` until someone
publishes a new EPK version. Snapshots published before the key existed carry
no `clips` at all, so the page reads `epk.clips ?? []`. `ClipsGrid` takes
`RenderableClip` (a `Clip` minus `show_in_epk`), which is what the snapshot
stores. The merch fetch passes `lang` for the same reason the release fetch
does — clip titles resolve per locale; the item's own fields are not
translated.

**Module state on the dev DB drifts — check it rather than assume it.**
`releases`, `merch` and `epk` have been off there, which makes `gallery` and
`epk-modal` skip most of their cases. `music` and `release-detail` did too,
until they were given a catalogue of their own (`e2e/fixtures/releases.ts`),
which a new spec needing releases should reuse. Specs that depend on a module either skip
on `modules.<key> === false` or, like `clips-surfaces.spec.ts`, switch it on
for their run and back after — with a trailing rebuild, because the served
site is what visitors (and the next spec) see, not the row.
`curl -s localhost:8081/api/site-config | grep -o '"modules":{[^}]*}'` shows
the current state.

**Two specs publish EPK versions for real, and they must not overlap.**
`epk-versions.spec.ts` and `clips-surfaces.spec.ts` each assert on whichever
version is live, so `app/playwright.config.ts` runs them in chained projects
(`epk-admin` → `epk-public`) and keeps them out of the `chromium` pool. A
third spec that publishes a version joins that chain, not `chromium`. With
*nothing* live beforehand `clips-surfaces` publishes nothing — the live
builder already serves the flagged clip, and a version published then could
never be deleted. The same applies to `band-profile-rider.spec.ts` and
`public/epk-modal.spec.ts`, which both write `epk_tech_rider_id`: they run in
the chained `rider-link-admin` → `rider-link-public` projects — two
single-file projects, not one project matching both files, because a shared
project still lets Playwright's default worker count run the two files
concurrently and reproduce the race the split exists to prevent.
`band-profile.spec.ts` joins the same chain (`band-profile-admin`, ahead of
`rider-link-admin`) for a related reason: its Bio/Career/Contacts saves
resend the *whole* form, including whatever `epk_tech_rider_id` it loaded, so
left in the parallel pool it can overwrite the rider specs' link mid-run or
resend a since-deleted rider's id and 422.
