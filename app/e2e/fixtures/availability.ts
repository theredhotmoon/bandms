import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Answer the calendar with months that are open except for a last day in a
 * known state, in this page only.
 *
 * Whether the calendar holds a booked day at all is up to the band's data, and
 * a seeded concert would not settle it: the API caches each month for five
 * minutes, so the day shows up late and outlives the cleanup, and any other
 * spec's rebuild would bake the concert into the public pages meanwhile. Nor
 * is the real answer patched: that endpoint is rate-limited and reads members'
 * remote calendars, so it can be slow or refuse. Which days the server calls
 * booked is covered by the API's CalendarTest, and the calendar against the
 * real endpoint by the other tests in availability.spec.ts.
 *
 * The last day, because it is the one day of the current month that is never
 * in the past. Call before opening the calendar, then take it from `lastDay()`.
 */
export async function serveLastDayAs(page: Page, status: 'open' | 'booked'): Promise<void> {
  await page.route('**/api/band-profile/calendar/availability-range*', async (route) => {
    // The calendar always asks for one whole month: `start` is its 1st, `end` its last day.
    const end = new URL(route.request().url()).searchParams.get('end') ?? ''
    const data = Array.from({ length: Number(end.slice(8)) }, (_, i) => {
      const date = `${end.slice(0, 8)}${String(i + 1).padStart(2, '0')}`
      return { date, status: date === end ? status : 'open' }
    })
    await route.fulfill({ json: { data } })
  })
}

/**
 * The day `serveLastDayAs` set, once the month has loaded. Until the answer
 * arrives every day renders as unknown, so counting days straight after the
 * dialog opens finds none and proves nothing.
 */
export async function lastDay(dialog: Locator, status: 'open' | 'booked'): Promise<Locator> {
  const day = dialog.locator('.am-day').last()
  await expect(day).toHaveClass(new RegExp(`\\bis-${status}\\b`), { timeout: 8000 })
  return day
}
