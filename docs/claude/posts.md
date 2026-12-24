# Posts

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

## A post with no `published_at` is a draft — and the admin reads its own routes

`GET /api/posts` and `GET /api/posts/{post}` return **published posts only**
(`Post::scopePublished()`); a draft's detail URL 404s, indistinguishable from
one that never existed. The Astro build reads those endpoints anonymously, so a
draft is never built. Until Sep 2026 there was no filter at all and every
draft was live — the admin's *Draft* label was a lie.

**The admin must not read the public endpoints.** `app/src/api/posts.ts`
fetches `GET /api/admin/posts` and `/api/admin/posts/{post}` with the Bearer
token — the `FaqController::index` / `adminIndex` split, not "the same URL
returns more when a token is present". Point the editor back at `/api/posts`
and its Draft filter, dashboard count and *Edit* on any draft all quietly
break, with a 404 for the last one.

**`published_at` is a switch, not a timer.** Any non-null value publishes,
including a future date; scheduling needs both a `<= now()` clause *and* a
clock-driven rebuild, neither of which exists — `TODO.md` has the design. Do
not add the clause on its own.

**`Post::factory()` is always published.** Its default used to be
`optional(0.8)`, i.e. 20% drafts, which would make any public-GET test flaky
now that drafts are hidden. Use `->draft()` when the test needs one.

**The migration `2026_09_16_000001_backfill_post_published_at` stamped every
dateless post with its `created_at`**, so hiding drafts removed nothing that
was visible the day before. It runs once and is deliberately irreversible.

## A post's dates: `content_updated_at`, and days rather than times

`posts.content_updated_at` is the modified date search engines get (JSON-LD
`dateModified`, `article:modified_time`, the sitemap's `lastmod`). **Never use
`updated_at` for it**: pinning a post or linking an album moves that too, and
until this column existed an edit to the body alone did not. `PostController::update()` sets it when the
title, intro, main image or blocks of an *already published* post differ
(`App\Support\PostContent`). Null means "never edited since the column
existed", and then nothing is claimed. An article taken offline, rewritten and
put back is not counted: nothing tells it from a draft.

**Dates go out as a day, never a timestamp** (`web/src/lib/postDates.ts`).
`published_at` is what the band typed, stored as if it were UTC, so its time of
day has no zone; sent whole it told Google a post came out an hour or two later
than it did. A modified day no later than the published one is left out.

**The sitemap reads `noindex` and the article dates from the built page**
(`sitemapItem()`, via `serialize` in `astro.config.mjs`), so it cannot
disagree with the page. Non-articles get no `lastmod`, and neither does the
sitemap *index*: the package stamps a whole file with its newest article's
date, which would announce a later show as nothing new. The `sitemapDates`
integration corrects the written XML, so it must stay after `sitemap()`.

**`update()` locks and refreshes the post at the top of its transaction.** It
is retried on a deadlock, and a model whose `save()` was rolled back believes it holds no
changes: the retry saved nothing and answered 200.

## Draft previews are baked at a secret URL

Every post carries `preview_token` (40 random chars, set on create, never
fillable, `$hidden`). The build fetches every draft from
`GET /api/internal/post-previews` and bakes each, through the real
`PostDetail` with `preview`, at `/{lang}/post-preview/{token}/` — a banner,
`noindex`, no comments, out of the sitemap. The admin links it from a draft's
row and its editor footer (`PostPreviewLink`, `utils/postPreview.ts`).

**`/api/internal/*` is for the build only, and two locks keep it that way.**
Caddy answers it with a 404 (a `handle` block *above* `/api/*`), and the
`internal` middleware 404s any request carrying `X-Forwarded-For`/`-Host`,
which Caddy always adds. The build reaches `http://backend` directly on the
Docker network, so it sends neither. A Caddyfile edit that drops the block
still leaves the middleware; do not add a third route there without both.

**A preview is a build, so it lags the editor.** Unsaved edits, a build in
progress, and saved changes no build has run since (auto-rebuild off) all
leave it stale, and the link says which. A rebuild for a preview publishes
every other pending change too — there is no partial build.

**`getPostPreviews()` fails open to no previews** — a broken draft list must
never take the all-or-nothing build down. The token is checked
(`previewableDrafts()`) before it becomes a path segment. The token is
obscurity, like a rider link: anyone holding the URL sees the draft.

**So nothing may record that URL.** The preview passes `noAnalytics` to
`BaseLayout` — no consent card, no GA tag, because GA would store the token
as `page_location` for anyone with access to the property — and
`welcome.ts`'s `EXCLUDED_PATHS` keeps the welcome screen off it. The token
goes only to `admin`/`publisher` (the roles that may read drafts), never
to a member-role session. `post-preview` is in
`WebsiteModuleController::RESERVED_SLUGS`, because the static route would
otherwise shadow a module given that slug.

## A linked concert: under the text while upcoming, at the very end once played

`PostDetail` mounts `PostConcerts` twice (`web/src/lib/postConcerts.ts`):
shows still to come right after the blocks, played ones (`played`) after the
albums and videos. "Played" is the site's one rule, `concertDayOver()`.

**The build's split is not enough, because nothing rebuilds on the day after a
show.** A post that announced a gig would keep the card on top for as long as
nobody saved anything. So every card and dialog carries `data-concert-day`,
the played section is rendered even when empty (`hidden`), and
`movePlayedConcerts()` moves what has been played since, in the browser — the
`data-tickets-until` pattern. A card's `<dialog>` moves with it: left inside
the hidden top section it could not open. The header's event link is
retargeted when the top section empties.
