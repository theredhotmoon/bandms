import { describe, expect, it } from 'vitest'
import { movePlayedConcerts, postConcertsAnchor, splitPlayed } from './postConcerts'

// UTC instants: the day ends where the API checkout ends it (lib/concertDay).
const utc = (iso: string) => new Date(`${iso}Z`)
const NOW = utc('2026-12-08T20:00:00')

describe('splitPlayed', () => {
  it('keeps a show upcoming through its whole day and played from the next', () => {
    const shows = [{ id: 1, date: '2026-12-07' }, { id: 2, date: '2026-12-08' }, { id: 3, date: '2027-01-01' }]
    const { upcoming, played } = splitPlayed(shows, NOW)
    expect(upcoming.map(s => s.id)).toEqual([2, 3])
    expect(played.map(s => s.id)).toEqual([1])
  })

  it('keeps the linked order inside each half', () => {
    const shows = [{ id: 3, date: '2020-03-03' }, { id: 9, date: '2030-01-01' }, { id: 1, date: '2020-01-01' }]
    expect(splitPlayed(shows, NOW).played.map(s => s.id)).toEqual([3, 1])
  })
})

describe('postConcertsAnchor', () => {
  it('points at the top cards while any show is upcoming, else at the played ones', () => {
    expect(postConcertsAnchor(2)).toBe('#post-concerts')
    expect(postConcertsAnchor(0)).toBe('#post-concerts-played')
  })
})

describe('movePlayedConcerts', () => {
  // The few DOM calls the function makes, over plain objects (the suite runs in node).
  type Item = { day: string; getAttribute: () => string }
  const item = (day: string): Item => ({ day, getAttribute: () => day })
  const section = (items: Item[], hidden = false) => {
    const s = {
      hidden,
      items,
      querySelectorAll: () => [...s.items],
      querySelector: () => s.items[0] ?? null,
      append(el: Item) {
        for (const other of all) other.items = other.items.filter(i => i !== el)
        s.items.push(el)
      },
    }
    all.push(s)
    return s
  }
  let all: { items: Item[] }[] = []
  const page = (upcoming: unknown, played: unknown, links: { href: string }[] = []) => ({
    querySelector: (sel: string) => (sel === '#post-concerts' ? upcoming : played),
    querySelectorAll: () => links.map(l => ({ setAttribute: (_: string, v: string) => { l.href = v } })),
  }) as unknown as ParentNode

  it('moves only the concerts whose day is over, and reveals the played section', () => {
    all = []
    const past = item('2026-12-07'), today = item('2026-12-08'), later = item('2027-01-01')
    const upcoming = section([past, today, later])
    const played = section([], true)

    expect(movePlayedConcerts(page(upcoming, played), NOW)).toBe(1)
    expect(upcoming.items).toEqual([today, later])
    expect(played.items).toEqual([past])
    expect([upcoming.hidden, played.hidden]).toEqual([false, false])
  })

  it('adds to the shows the build already placed at the end, after them', () => {
    all = []
    const baked = item('2020-01-01'), since = item('2026-12-01')
    const upcoming = section([since, item('2027-01-01')])
    const played = section([baked])

    movePlayedConcerts(page(upcoming, played), NOW)
    expect(played.items).toEqual([baked, since])
  })

  it('hides the emptied top section and retargets the header link', () => {
    all = []
    const upcoming = section([item('2026-12-01'), item('2026-12-02')])
    const played = section([], true)
    const link = { href: '#post-concerts' }

    expect(movePlayedConcerts(page(upcoming, played, [link]), NOW)).toBe(2)
    expect([upcoming.hidden, played.hidden]).toEqual([true, false])
    expect(link.href).toBe('#post-concerts-played')
  })

  it('leaves a page with nothing played alone', () => {
    all = []
    const upcoming = section([item('2027-01-01')])
    const played = section([], true)
    const link = { href: '#post-concerts' }

    expect(movePlayedConcerts(page(upcoming, played, [link]), NOW)).toBe(0)
    expect([upcoming.hidden, played.hidden]).toEqual([false, true])
    expect(link.href).toBe('#post-concerts')
  })

  it('does nothing when either section is missing', () => {
    all = []
    expect(movePlayedConcerts(page(null, section([], true)), NOW)).toBe(0)
    expect(movePlayedConcerts(page(section([item('2020-01-01')]), null), NOW)).toBe(0)
  })
})
