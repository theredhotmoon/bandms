import { describe, expect, it } from 'vitest'
import { concertDayOver } from './concertDay'

// UTC instants, so the cases mean the same on any machine's time zone.
const utc = (iso: string) => new Date(`${iso}Z`)

describe('concertDayOver', () => {
  it('is not over before the concert day', () => {
    expect(concertDayOver('2026-12-10', utc('2026-12-09T12:00:00'))).toBe(false)
  })

  it('is not over at any time on the concert day itself, in UTC', () => {
    expect(concertDayOver('2026-12-10', utc('2026-12-10T00:00:00'))).toBe(false)
    expect(concertDayOver('2026-12-10', utc('2026-12-10T23:59:59'))).toBe(false)
  })

  it('is over from the next UTC day — where the API checkout closes', () => {
    expect(concertDayOver('2026-12-10', utc('2026-12-11T00:00:00'))).toBe(true)
    expect(concertDayOver('2026-12-10', utc('2027-01-05T12:00:00'))).toBe(true)
  })

  it('reads a date that carries a time', () => {
    expect(concertDayOver('2026-12-10T00:00:00.000000Z', utc('2026-12-10T22:00:00'))).toBe(false)
  })
})
