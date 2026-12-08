/**
 * Whether a concert's day is over — the one rule for "past" on the public
 * site: the Upcoming/Past split, the status badge, and whether tickets are
 * still offered (`ticketsOnSale()` in lib/tickets).
 *
 * A concert stays current through its whole day and is past from the next.
 * The day ends in **UTC**, because that is where the API's checkout closes it:
 * `ConcertTicketType::isOnSale()` uses `date->endOfDay()` in the app time
 * zone, and `APP_TIMEZONE` is unset, so UTC. Using the visitor's own zone
 * would keep a "Buy tickets" link up for a visitor west of UTC after the
 * checkout had started refusing, and hide it early for one further east.
 * (For Warsaw that is 00:59–01:59 the next morning, so a show stays bookable
 * until the venue has long closed.)
 *
 * Calendar days, not instants. The old `new Date(date) >= new Date()` read
 * `YYYY-MM-DD` as UTC midnight, so a show turned "past" at the very start of
 * its own day — before the doors had opened.
 */
export function concertDayOver(concertDate: string, now: Date = new Date()): boolean {
  return now.toISOString().slice(0, 10) > concertDate.slice(0, 10)
}
