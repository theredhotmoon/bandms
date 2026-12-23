import { concertDayOver } from './concertDay'

/**
 * Where a news post shows the concerts it is linked to.
 *
 * A show still to come is the point of the post, so its card sits right under
 * the text. Once the show has been played the card is a footnote: it goes to
 * the very end of the article, below the linked albums and videos.
 */
export const POST_CONCERTS_ID = 'post-concerts'
export const POST_CONCERTS_PLAYED_ID = 'post-concerts-played'

/** On a concert's card and its dialog: the day after which both count as played. */
export const CONCERT_DAY_ATTR = 'data-concert-day'

/** Splits a post's concerts by the site's one rule for "past" (lib/concertDay). */
export function splitPlayed<C extends { date: string }>(
  concerts: readonly C[],
  now: Date = new Date(),
): { upcoming: C[]; played: C[] } {
  return {
    upcoming: concerts.filter(c => !concertDayOver(c.date, now)),
    played: concerts.filter(c => concertDayOver(c.date, now)),
  }
}

/** The section a link to "the post's concerts" should jump to. */
export function postConcertsAnchor(upcomingCount: number): string {
  return `#${upcomingCount > 0 ? POST_CONCERTS_ID : POST_CONCERTS_PLAYED_ID}`
}

/**
 * Moves every concert whose day is over from the top section to the played
 * one. The site is static and rebuilt only on an admin save, so a post built
 * while its show was upcoming would keep the card on top for as long as
 * nobody saved anything — the very case the placement is for. The build
 * already puts played shows at the end; this, run in the browser, catches the
 * ones played since. A card's dialog moves with it: a dialog left inside a
 * hidden section could not open. Returns how many elements it moved.
 */
export function movePlayedConcerts(root: ParentNode, now: Date = new Date()): number {
  const upcoming = root.querySelector<HTMLElement>(`#${POST_CONCERTS_ID}`)
  const played = root.querySelector<HTMLElement>(`#${POST_CONCERTS_PLAYED_ID}`)
  if (!upcoming || !played) return 0

  let moved = 0
  upcoming.querySelectorAll<HTMLElement>(`[${CONCERT_DAY_ATTR}]`).forEach(el => {
    const day = el.getAttribute(CONCERT_DAY_ATTR)
    if (day && concertDayOver(day, now)) {
      played.append(el)
      moved++
    }
  })
  if (moved === 0) return 0

  played.hidden = false
  if (!upcoming.querySelector(`[${CONCERT_DAY_ATTR}]`)) {
    upcoming.hidden = true
    // The article header's "Event" link jumps to the cards, wherever they are now.
    root.querySelectorAll<HTMLElement>(`a[href="#${POST_CONCERTS_ID}"]`).forEach(a => {
      a.setAttribute('href', `#${POST_CONCERTS_PLAYED_ID}`)
    })
  }
  return moved
}
