# News — live search dropdown and a one-line tag row

## Why

The News page's controls should be quicker to use and take less room:

1. **Live search.** While someone types, a dropdown under the search box shows
   the most relevant posts, so they can jump straight to one without scrolling
   through a filtered grid.
2. **One line of controls.** Today every tag is a chip and the row wraps onto
   several lines as the band adds tags. Search and tags belong on one line.

## Behaviour

### Live search (approach A, chosen)

- Typing (300 ms debounce, as today) fills a **dropdown only**. The grid is
  not touched while typing.
- The dropdown lists up to **10** matching posts: title, date, small image.
  Clicking one (or Enter on a highlighted one) opens that post.
- Last row: **"Find more posts"**. It, or Enter with nothing highlighted,
  closes the dropdown and applies the term to the grid — the existing
  `searchTerm` filter path, unchanged.
- The dropdown respects the active tag: with "Gigs" selected, it searches
  Gigs posts only.
- Empty result: the dropdown says so (the existing `noMatch` copy) and still
  offers nothing to click but closes on Esc.
- Clearing the box clears the grid's search too (back to the baked list), so
  a stale grid filter never outlives the text that made it.
- Keyboard: ArrowUp/Down move through results, Enter opens/applies, Esc closes.
  WAI-ARIA combobox pattern (`role="combobox"` on the input, `listbox`/`option`
  in the dropdown, `aria-activedescendant`). Closes on outside click and on
  blur.
- Requests reuse `fetchPostBatch` (`GET /api/posts?search=&limit=10`), with the
  same abort/supersede guard as the grid so a slow answer never overwrites a
  newer one. **No backend change.** The featured post is *not* excluded here —
  it is a valid match.

### One-line tag row (approach 2, chosen)

- Order: tags sorted by **most recently used** — walk published posts newest
  first, keep each tag's first appearance. Computed at build time in
  `PostsSection.astro`; the island gets the list already ordered.
- Row: `[All] [tag] [tag] … [All tags (n)]  ………  [search]`. The island measures
  the row and shows **as many tags as fit** beside the search box; the rest go
  behind "All tags (n)", where n is the number hidden. Re-measured on resize
  and once the web font loads (ResizeObserver, like `measureTagRows`).
- If every tag fits, the "All tags" button is not shown.
- "All tags" opens a modal (`ModalShell.vue`) with every tag as a chip; picking
  one filters the grid and closes the modal.
- A tag picked in the modal that is not currently visible is **swapped into
  the row** as the active chip (replacing the last visible one), so the active
  filter is always on screen. `?tag=` on load gets the same treatment.
- **Phones (< 768 px):** one line cannot hold search plus tags. Search takes the
  full row; beside it a single "Tags" button (showing the active tag's name
  when one is set) opens the same modal.

## Approaches considered

| | Option | Trade-off | Picked |
|---|---|---|---|
| Search | A: typing fills dropdown only; Enter / "Find more" filters grid | One place shows matches at a time | **yes** |
| | B: typing fills dropdown and filters grid | Duplicate results; "Find more" becomes just a scroll | no |
| Tags | 1: fixed N most recent | Simple, but long (often Polish) names break the line | no |
| | 2: as many as fit, measured | Always one line, any width/locale; reuses the existing measuring pattern | **yes** |

## New copy (`packages/site-copy`, `posts` module, group "Filter & list")

`findMorePosts` ("Find more posts"), `allTags` ("All tags"), `tagsButton`
("Tags"), `allTagsTitle` (modal heading). New keys only — no renames.
Passed to the island through `copy`, as today.

## Tests

- **web unit** (`web/src/lib/*.test.ts`): the recency ordering of tags (pure
  function in `src/lib/`), and the "how many fit" calculation if extracted as a
  pure function of widths.
- **E2E** (`e2e/tests/public/`): type → dropdown shows results → click opens a
  post; type → "Find more posts" filters the grid; "All tags" opens the modal,
  picking a hidden tag filters the grid and shows it as the active chip; at
  1280 px the controls sit on one line (same top offset); at phone width the
  "Tags" button opens the modal.

## Non-goals

- No change to the search API, its ranking, or what it matches.
- No search page of its own — "results" remain the News grid.
- No per-band setting for the number of tags or dropdown results.

## Left to the builder

- Exact dropdown styling, within the theme tokens (borders/shadow like
  `.nf-card`).
- Whether the dropdown shows a loading state or keeps the previous results
  faded while the next ones load (prefer the latter, like `.nf-grid--stale`).
