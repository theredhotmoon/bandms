import { describe, expect, it } from 'vitest'
import { removeExpiredTicketLinks, ticketLink, ticketMode, ticketsOnSale } from './tickets'

// UTC instants: the day ends where the API checkout ends it (lib/concertDay).
const utc = (iso: string) => new Date(`${iso}Z`)

describe('ticketsOnSale', () => {
  it('is open through the whole concert day and closed from the next', () => {
    expect(ticketsOnSale('2026-12-10', utc('2026-12-09T12:00:00'))).toBe(true)
    expect(ticketsOnSale('2026-12-10', utc('2026-12-10T23:59:59'))).toBe(true)
    expect(ticketsOnSale('2026-12-10', utc('2026-12-11T00:00:00'))).toBe(false)
  })
})

describe('removeExpiredTicketLinks', () => {
  const link = (until: string) => {
    const node = { removed: false, getAttribute: () => until, remove() { node.removed = true } }
    return node
  }
  const fallback = (after: string) => ({ hidden: true, getAttribute: () => after })
  const rootOf = (links: unknown[], fallbacks: unknown[]) =>
    ({ querySelectorAll: (sel: string) => (sel.includes('tickets-until') ? links : fallbacks) }) as unknown as ParentNode

  it('removes only the links whose concert day is over', () => {
    const past = link('2026-12-07'), today = link('2026-12-08'), later = link('2027-01-01')
    expect(removeExpiredTicketLinks(rootOf([past, today, later], []), utc('2026-12-08T20:00:00'))).toBe(1)
    expect([past.removed, today.removed, later.removed]).toEqual([true, false, false])
  })

  it('reveals the stand-ins of expired links, and only those', () => {
    const past = fallback('2026-12-07'), today = fallback('2026-12-08')
    removeExpiredTicketLinks(rootOf([], [past, today]), utc('2026-12-08T20:00:00'))
    expect([past.hidden, today.hidden]).toEqual([false, true])
  })
})

const PAGE = '/en/concerts/show'

describe('ticketMode', () => {
  it('reads both sellers', () => {
    expect(ticketMode({ ticket_url: 'https://x', ticket_types_count: 2 })).toBe('both')
    expect(ticketMode({ ticket_url: 'https://x', ticket_types_count: 0 })).toBe('external')
    expect(ticketMode({ ticket_url: null, ticket_types_count: 1 })).toBe('own')
    expect(ticketMode({ ticket_url: null, ticket_types_count: 0 })).toBe('none')
  })

  it('assumes our own tickets when the API sends no count', () => {
    expect(ticketMode({ ticket_url: null })).toBe('own')
  })
})

describe('ticketLink', () => {
  it('goes off-site only when the external shop is the only seller', () => {
    expect(ticketLink({ ticket_url: 'https://x', ticket_types_count: 0 }, PAGE)).toEqual({ href: 'https://x', external: true })
  })

  it('lands on our ticket list when only we sell', () => {
    expect(ticketLink({ ticket_url: null, ticket_types_count: 1 }, PAGE)).toEqual({ href: `${PAGE}#tickets-section`, external: false })
  })

  it('goes to the show page, where the visitor chooses, when both sell', () => {
    expect(ticketLink({ ticket_url: 'https://x', ticket_types_count: 1 }, PAGE)).toEqual({ href: PAGE, external: false })
  })

  it('is null when nothing is sold, or our tickets have no built page', () => {
    expect(ticketLink({ ticket_url: null, ticket_types_count: 0 }, PAGE)).toBeNull()
    expect(ticketLink({ ticket_url: null, ticket_types_count: 1 }, null)).toBeNull()
    // The external shop needs no page of ours.
    expect(ticketLink({ ticket_url: 'https://x', ticket_types_count: 0 }, null)).toEqual({ href: 'https://x', external: true })
  })
})
