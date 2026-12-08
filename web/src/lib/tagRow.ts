/**
 * The News page's one-line tag row: which tags, in what order, and how many.
 *
 * The row sits beside the search box and never wraps. Tags come most recently
 * used first (decided at build time), the island measures how many of them fit
 * and puts the rest behind "All tags". Pure functions, so the rules are unit
 * tested here rather than only through a browser.
 */

export interface NewsTag { id: number; slug: string; name: string }

interface TaggedPost {
  published_at: string | null
  created_at: string
  tags: NewsTag[]
}

/** Every tag on these posts, the one on the newest post first, each once. */
export function tagsByRecency(posts: TaggedPost[]): NewsTag[] {
  // An unreadable date sorts last: NaN in a comparator leaves the whole
  // order up to the engine, not just that post's place.
  const when = (p: TaggedPost): number => {
    const t = Date.parse(p.published_at ?? p.created_at)
    return Number.isNaN(t) ? -Infinity : t
  }
  const seen = new Map<number, NewsTag>()
  for (const post of [...posts].sort((x, y) => { const [tx, ty] = [when(x), when(y)]; return tx === ty ? 0 : ty - tx })) {
    for (const t of post.tags) {
      if (!seen.has(t.id)) seen.set(t.id, { id: t.id, slug: t.slug, name: t.name })
    }
  }
  return [...seen.values()]
}

/** How many of the leading chips fit in `available` px, `gap` px between each two. */
export function fitCount(chipWidths: number[], available: number, gap: number): number {
  let used = 0
  for (let i = 0; i < chipWidths.length; i++) {
    used += chipWidths[i] + (i > 0 ? gap : 0)
    if (used > available) return i
  }
  return chipWidths.length
}

export interface RowLayout {
  /** Indexes into the ordered tags, in row order. */
  shown: number[]
  /** Whether the "All tags" button is needed — some tag is not shown. */
  more: boolean
}

/**
 * Which tags the row shows, given every chip's measured width.
 *
 * As many leading tags as fit beside the "All tags" button — with the active
 * one (`activeIndex`, -1 for none) swapped in for the last of them when it
 * would otherwise be hidden, so the filter in force is always on screen.
 * The swap is measured too: a long active tag drops leading ones until it
 * fits, rather than pushing the button out of the row. When not even the
 * active tag fits, the row is empty and the button carries its name.
 */
export function layoutRow(widths: number[], room: number, moreWidth: number, gap: number, activeIndex: number): RowLayout {
  const all = widths.map((_, i) => i)
  if (fitCount(widths, room, gap) === widths.length) return { shown: all, more: false }

  const span = (idx: number[]) => idx.reduce((sum, i, n) => sum + widths[i] + (n > 0 ? gap : 0), 0)
  for (let k = fitCount(widths, room, gap); k > 0; k--) {
    const shown = all.slice(0, k)
    if (activeIndex >= k) shown[k - 1] = activeIndex
    if (span(shown) + gap + moreWidth <= room) return { shown, more: true }
  }
  return { shown: [], more: true }
}
