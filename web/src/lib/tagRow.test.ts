import { describe, expect, it } from 'vitest'
import { fitCount, layoutRow, tagsByRecency, type NewsTag } from './tagRow'

const tag = (slug: string, id = slug.charCodeAt(0)): NewsTag => ({ id, slug, name: slug.toUpperCase() })
const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(s => tag(s))

describe('tagsByRecency', () => {
  it('orders tags by the newest post that carries them, each once', () => {
    const posts = [
      { published_at: '2026-01-01T00:00:00Z', created_at: '2025-12-01T00:00:00Z', tags: [a, b] },
      { published_at: '2026-06-01T00:00:00Z', created_at: '2026-05-01T00:00:00Z', tags: [b, c] },
    ]
    expect(tagsByRecency(posts).map(t => t.slug)).toEqual(['b', 'c', 'a'])
  })

  it('falls back to created_at for a post without published_at', () => {
    const posts = [
      { published_at: '2026-01-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z', tags: [a] },
      { published_at: null, created_at: '2026-03-01T00:00:00Z', tags: [d] },
    ]
    expect(tagsByRecency(posts).map(t => t.slug)).toEqual(['d', 'a'])
  })

  it('puts a post with an unreadable date last, without scrambling the rest', () => {
    const posts = [
      { published_at: '2026-01-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z', tags: [a] },
      { published_at: 'not a date', created_at: '', tags: [d] },
      { published_at: null, created_at: 'garbage', tags: [d] },
      { published_at: '2026-03-01T00:00:00Z', created_at: '2026-03-01T00:00:00Z', tags: [b] },
      { published_at: '2026-02-01T00:00:00Z', created_at: '2026-02-01T00:00:00Z', tags: [c] },
    ]
    expect(tagsByRecency(posts).map(t => t.slug)).toEqual(['b', 'c', 'a', 'd'])
  })

  it('does not reorder the posts it was given', () => {
    const posts = [
      { published_at: '2026-01-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z', tags: [a] },
      { published_at: '2026-02-01T00:00:00Z', created_at: '2026-02-01T00:00:00Z', tags: [b] },
    ]
    tagsByRecency(posts)
    expect(posts[0].tags[0]).toBe(a)
  })
})

describe('fitCount', () => {
  it('counts the leading chips that fit, gaps between them', () => {
    expect(fitCount([50, 60, 70], 200, 10)).toBe(3)
    expect(fitCount([50, 60, 70], 199, 10)).toBe(2)
  })

  it('is 0 when not even the first chip fits, or there are none', () => {
    expect(fitCount([300], 200, 10)).toBe(0)
    expect(fitCount([], 200, 10)).toBe(0)
  })
})

describe('layoutRow', () => {
  // Four chips of 50px, 10px gaps; the "All tags" button is 80px.
  const widths = [50, 50, 50, 50]
  const more = 80
  const gap = 10

  it('shows every tag, and no button, when they all fit', () => {
    expect(layoutRow(widths, 230, more, gap, -1)).toEqual({ shown: [0, 1, 2, 3], more: false })
  })

  it('shows the leading tags that fit beside the button', () => {
    // 50+10+50 + 10 + 80 = 200
    expect(layoutRow(widths, 200, more, gap, -1)).toEqual({ shown: [0, 1], more: true })
  })

  it('swaps a hidden active tag in for the last one shown', () => {
    expect(layoutRow(widths, 200, more, gap, 3)).toEqual({ shown: [0, 3], more: true })
  })

  it('drops leading tags until a wide active tag fits beside the button', () => {
    // A 150px active tag: [0, 3] would be 50+10+150+10+80 = 300 > 250.
    expect(layoutRow([50, 50, 50, 150], 250, more, gap, 3)).toEqual({ shown: [3], more: true })
  })

  it('shows nothing but the button when not even the active tag fits', () => {
    expect(layoutRow([50, 50, 50, 300], 250, more, gap, 3)).toEqual({ shown: [], more: true })
    expect(layoutRow(widths, 100, more, gap, -1)).toEqual({ shown: [], more: true })
  })

  it('has nothing to lay out without tags', () => {
    expect(layoutRow([], 200, more, gap, -1)).toEqual({ shown: [], more: false })
  })
})
