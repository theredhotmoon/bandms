import { concertDayOver } from './concertDay'
import type { Concert } from '@/types/concert'

/**
 * Where a concert's tickets are sold: an external shop (`ticket_url`), our own
 * ticket types, both, or neither. One rule for every surface that links to
 * tickets — the show page, the Shows list and a news post's concert dialog —
 * so they cannot send a visitor to different places.
 */
export type TicketMode = 'external' | 'own' | 'both' | 'none'

export function ticketMode(concert: Pick<Concert, 'ticket_url' | 'ticket_types_count'>): TicketMode {
  // An API that predates the count says nothing about our own tickets; treat
  // them as present rather than hide a ticket section that may be selling.
  const own = concert.ticket_types_count === undefined ? true : concert.ticket_types_count > 0
  const external = !!concert.ticket_url
  if (external && own) return 'both'
  if (external) return 'external'
  if (own) return 'own'
  return 'none'
}

/**
 * Whether a concert's tickets may still be offered: through the whole concert
 * day, never after it — the moment the API's checkout starts refusing
 * (lib/concertDay has the time-zone reasoning). The same rule as
 * `isUpcoming()`, so a show listed as upcoming never lacks its ticket link.
 */
export function ticketsOnSale(concertDate: string, now: Date = new Date()): boolean {
  return !concertDayOver(concertDate, now)
}

/** Marks an element as a ticket link that expires with the concert's day. */
export const TICKETS_UNTIL_ATTR = 'data-tickets-until'

/**
 * Marks a `hidden` element that stands in for an expired ticket link — the
 * Shows row's "Details" button, the "Links" heading — and is revealed once
 * the concert's day is over.
 */
export const TICKETS_AFTER_ATTR = 'data-tickets-after'

/**
 * Removes every ticket link whose concert day is over, and reveals what
 * stands in for it. The site is static and rebuilt only on an admin save, so
 * a page built while a show was upcoming kept "Buy tickets" for as long as
 * nobody saved anything. The build already leaves out links for past shows;
 * this, run in the browser, catches the ones that have expired since.
 * Returns how many links it removed.
 */
export function removeExpiredTicketLinks(root: ParentNode, now: Date = new Date()): number {
  let removed = 0
  root.querySelectorAll<HTMLElement>(`[${TICKETS_UNTIL_ATTR}]`).forEach(el => {
    const until = el.getAttribute(TICKETS_UNTIL_ATTR)
    if (until && !ticketsOnSale(until, now)) {
      el.remove()
      removed++
    }
  })
  root.querySelectorAll<HTMLElement>(`[${TICKETS_AFTER_ATTR}]`).forEach(el => {
    const after = el.getAttribute(TICKETS_AFTER_ATTR)
    if (after && !ticketsOnSale(after, now)) el.hidden = false
  })
  return removed
}

/**
 * The href a "Tickets" link elsewhere on the site should use. Off-site only
 * when the external shop is the only seller; otherwise the show page, where
 * our ticket list lives — and where, with both, the visitor chooses.
 * Null when nothing is sold, or when the show page is not built.
 */
export function ticketLink(
  concert: Pick<Concert, 'ticket_url' | 'ticket_types_count'>,
  showPage: string | null,
): { href: string; external: boolean } | null {
  const mode = ticketMode(concert)
  if (mode === 'external') return { href: concert.ticket_url!, external: true }
  if (!showPage || mode === 'none') return null
  return { href: mode === 'own' ? `${showPage}#tickets-section` : showPage, external: false }
}
