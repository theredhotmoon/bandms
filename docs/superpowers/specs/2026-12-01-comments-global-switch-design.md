# Comments — one site-wide switch over the per-post one

## Why

Two uses, one switch:

1. **Spam brake.** If someone floods the news comments, the band must be able
   to turn every comment section off in one click, and back on later.
2. **Setup flag.** Not every band wants comments at all. A band that does not
   should never see a comment section on its site or a comment checkbox on
   its posts.

## Behaviour

| Site-wide switch | Post's own checkbox | Visitors see | Post editor shows |
|---|---|---|---|
| on  | on (default) | comments | the checkbox |
| on  | off          | nothing  | the checkbox |
| off | either       | nothing  | no checkbox |

- Switching **off** keeps every post's own choice stored; switching back
  **on** restores exactly what was there. Existing comments are hidden, never
  deleted.
- **Off takes effect immediately, without a rebuild.** The comment island
  already asks `GET /api/posts/{post}/comments` on every page view and hides
  itself on `enabled: false`; that answer becomes "site-wide on AND post on".
  Writing (`POST /api/fan/posts/{post}/comments`) 403s on the same rule. The
  module is not a build gate (see Public build), so on is as immediate as off.

## Approaches

- **A — a `comments` row in `website_modules` (chosen).** The band already
  switches features on and off there (Shop, EPK, Welcome screen), so it is
  where a band setting up their site looks. The **Comments** admin page carries
  the same toggle at the top, because that is where the band is while dealing
  with spam. Both write the same row through `PUT /api/admin/modules/comments`.
- B — a plain `site_settings` flag toggled only on the Comments page. Smaller,
  but invisible to a band configuring its site alongside the other features.

## Design

- **Migration** inserts `website_modules` row `comments` (display name
  "Comments", PL "Komentarze"), modelled on the `welcome` row. *My call:* it is
  inserted **enabled**, so production keeps working exactly as today; the
  seeder does the same. A band that does not want comments turns it off.
- **Admin config:** `comments` joins `NON_PAGE_MODULES` (no route, no slug
  input, no hero/FAQ scope). Its name is reserved as a slug by the existing
  effective-slug uniqueness check.
- **API:** one helper (e.g. `Post::commentsOpen()` / a `Comments::enabled()`
  check on the module row) used by `PostCommentController::index` and `store`.
  `PostResource`'s `comments_enabled` stays the post's own value (the editor
  needs it). As built: `App\Support\CommentSwitch::on()` plus
  `PostCommentController::open()`.
- **Public build:** `PostDetail.astro` mounts the island on the post's own flag
  only. *Changed after review:* it first also gated on
  `siteConfig.modules.comments`, so a rebuild while off left no island to
  switch back on.
- **Post editor:** `PostForm.vue` hides the "allow comments" checkbox while the
  module is off, and still sends the stored value back so it is not lost.
- **Comments page:** a switch at the top ("Comments on the site: on/off") with
  a one-line explanation; when off, the moderation list stays usable (old
  comments can still be deleted/hidden) under a notice that nothing is shown.

## Tests

- Pest: index returns `enabled: false` and store 403s when the module is off,
  whatever the post says; post flag preserved across an off/on cycle.
- E2E admin: toggling on the Comments page flips the Website modules row and
  hides the post-form checkbox.
- E2E public: with the module off, a post's comment section is gone without a
  rebuild (served page, runtime answer); restored afterwards. Specs restore the
  row in `afterAll`.

## Non-goals

- No per-category or per-author comment rules.
- No automatic spam detection; this is the manual brake.
- Fan accounts and sign-in stay as they are (tickets and orders use them).
