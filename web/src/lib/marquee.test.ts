import { describe, expect, it } from 'vitest'
import { marqueeDuration, marqueeItems, marqueeRepeats } from './marquee'

describe('marqueeItems', () => {
  it('splits one phrase per line', () => {
    expect(marqueeItems('Ska\nSka-jazz\nRocksteady')).toEqual(['Ska', 'Ska-jazz', 'Rocksteady'])
  })

  it('keeps commas inside a phrase', () => {
    expect(marqueeItems('Ska, but louder\nDub')).toEqual(['Ska, but louder', 'Dub'])
  })

  it('drops blank lines and padding, and reads Windows line endings', () => {
    expect(marqueeItems('  Ska \r\n\r\n   \nDub\n')).toEqual(['Ska', 'Dub'])
  })

  it('returns nothing for empty, whitespace-only or missing text', () => {
    expect(marqueeItems('')).toEqual([])
    expect(marqueeItems('  \n ')).toEqual([])
    expect(marqueeItems(undefined)).toEqual([])
    expect(marqueeItems(null)).toEqual([])
  })
})

describe('marqueeRepeats', () => {
  it('is zero when there is nothing to show', () => {
    expect(marqueeRepeats([])).toBe(0)
  })

  // The default phrases in the condensed 2-Tone face: each half must outrun a
  // 4K screen, or a blank gap scrolls in before the loop wraps.
  it('fills a 3840px bar with the default phrases in a condensed face', () => {
    const items = ['Ska', 'Ska-jazz', 'Rocksteady']
    const perRun = (3 + 3) + (8 + 3) + (10 + 3)
    const ANTON_28PX = 13
    expect(marqueeRepeats(items) * perRun * ANTON_28PX).toBeGreaterThan(3840)
  })

  it('never repeats fewer than twice, even for a long phrase', () => {
    expect(marqueeRepeats(['x'.repeat(600)])).toBe(2)
  })
})

describe('marqueeDuration', () => {
  it('keeps the same pace for short and long text', () => {
    const short = ['Ska', 'Dub']
    const long = ['x'.repeat(300)]
    const pace = (items: string[]) => {
      const repeats = marqueeRepeats(items)
      const chars = items.reduce((n, i) => n + i.length + 3, 0) * repeats
      return chars / marqueeDuration(items, repeats)
    }
    expect(pace(short)).toBeCloseTo(10, 0)
    expect(pace(long)).toBeCloseTo(10, 0)
  })
})
