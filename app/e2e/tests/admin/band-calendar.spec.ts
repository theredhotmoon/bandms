import { test, expect, type Page } from '@playwright/test'

/**
 * `/admin/band-calendar` — every current member's iCal feed on one calendar.
 *
 * Stubbed: the events come from remote feeds, which a spec must not reach (on
 * a database pulled from production they are the musicians' own calendars),
 * so `CalendarTest` pins the endpoint and the parsing, and this file pins
 * what the page does with the result. The rows below are that response's shape.
 * The band-wide shared calendar is stubbed off: `shared-calendar.spec.ts` owns
 * that setting and switches it on and off while this file runs.
 */

const today = new Date()
const MONTH = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`

// What a member plays comes from the members list, never from the feed.
const BASS = { id: 9601, name: 'Bass' }
const CURRENT = { id: 9501, first_name: 'Mia', last_name: 'Selfedit', is_current: true, has_calendar: true, main_instrument_id: BASS.id, main_instrument: BASS, instruments: [BASS] }
const NO_FEED = { id: 9502, first_name: 'Nofeed', last_name: 'Member', is_current: true, has_calendar: false, instruments: [] }
const EX_MEMBER = { id: 9503, first_name: 'Former', last_name: 'Member', is_current: false, has_calendar: true, instruments: [] }

function allDayEvent(title: string, start: string, end: string, description: string | null = null) {
  return {
    id: `9501-${title}`,
    title,
    start,
    end,
    allDay: true,
    color: '#f59e0b',
    extendedProps: { source: 'member', memberId: CURRENT.id, memberName: 'Mia Selfedit', description },
  }
}

const ONE_DAY = allDayEvent('Mia: Rehearsal', `${MONTH}-15`, `${MONTH}-16`, 'Bring the spare amp')
// The API sends iCal's exclusive end, so this one covers the 20th and the 21st.
const TWO_DAYS = allDayEvent('Mia: Holiday', `${MONTH}-20`, `${MONTH}-22`)

interface Range { start: string; end: string }

async function openCalendar(page: Page, members: object[], events: object[]): Promise<Range[]> {
  const ranges: Range[] = []
  await page.route('**/api/band-profile/members', (route) => route.fulfill({ json: { data: members } }))
  await page.route('**/api/band-profile/calendar/shared', (route) => route.fulfill({ json: { data: { url: null } } }))
  await page.route(/\/api\/band-profile\/calendar\/events\?/, (route) => {
    const url = new URL(route.request().url())
    ranges.push({ start: url.searchParams.get('start')!, end: url.searchParams.get('end')! })
    return route.fulfill({ json: { data: events } })
  })

  await page.goto('/admin/band-calendar')
  await expect(page.locator('.fc-daygrid')).toBeVisible()
  return ranges
}

test.describe('Band calendar', () => {
  test('the legend lists current members with a feed, and nobody else', async ({ page }) => {
    await openCalendar(page, [CURRENT, NO_FEED, EX_MEMBER], [])

    const legend = page.locator('.legend-item')
    await expect(legend).toHaveCount(1)
    await expect(legend).toContainText('Mia Selfedit')
    await expect(legend).toContainText('Bass')
    await expect(page.locator('.cal-notice')).toHaveCount(0)
  })

  test('with no feeds at all it says where to add one', async ({ page }) => {
    await openCalendar(page, [NO_FEED, EX_MEMBER], [])

    await expect(page.locator('.cal-notice')).toContainText('Band Members')
    await expect(page.locator('.cal-legend')).toHaveCount(0)
  })

  test('moving to the next month asks for that month', async ({ page }) => {
    const ranges = await openCalendar(page, [CURRENT], [])
    await expect.poll(() => ranges.length).toBe(1)
    const title = await page.locator('.fc-toolbar-title').textContent()

    await page.locator('.fc-next-button').click()

    await expect.poll(() => ranges.length).toBe(2)
    expect(ranges[1].start > ranges[0].start).toBe(true)
    await expect(page.locator('.fc-toolbar-title')).not.toHaveText(title!)
  })

  test('clicking an event shows who it belongs to and what it is', async ({ page }) => {
    await openCalendar(page, [CURRENT], [ONE_DAY])

    await page.locator('.fc-event').filter({ hasText: 'Mia: Rehearsal' }).click()

    const modal = page.locator('.ev-modal')
    await expect(modal.locator('.ev-member')).toHaveText('Mia Selfedit · Bass')
    await expect(modal.locator('.ev-title')).toHaveText('Mia: Rehearsal')
    await expect(modal.locator('.ev-desc')).toHaveText('Bring the spare amp')
  })

  // iCal's end is exclusive, so read as-is a one-day event would look like two.
  test('an all-day event reads as the days it really covers', async ({ page }) => {
    await openCalendar(page, [CURRENT], [ONE_DAY, TWO_DAYS])

    await page.locator('.fc-event').filter({ hasText: 'Mia: Rehearsal' }).click()
    await expect(page.locator('.ev-date')).not.toContainText('–')
    await page.locator('.ev-close').click()
    await expect(page.locator('.ev-modal')).toHaveCount(0)

    await page.locator('.fc-event').filter({ hasText: 'Mia: Holiday' }).click()
    await expect(page.locator('.ev-date')).toContainText('–')
  })

  test('the event panel closes from the backdrop as well', async ({ page }) => {
    await openCalendar(page, [CURRENT], [ONE_DAY])

    await page.locator('.fc-event').filter({ hasText: 'Mia: Rehearsal' }).click()
    await expect(page.locator('.ev-modal')).toBeVisible()
    await page.locator('.ev-backdrop').click({ position: { x: 5, y: 5 } })

    await expect(page.locator('.ev-modal')).toHaveCount(0)
  })

  test('the list view shows the same events', async ({ page }) => {
    await openCalendar(page, [CURRENT], [ONE_DAY])

    await page.locator('.fc-listMonth-button').click()

    await expect(page.locator('.fc-list-event').filter({ hasText: 'Mia: Rehearsal' })).toBeVisible()
  })

  test('an empty month says why it might be empty', async ({ page }) => {
    await openCalendar(page, [CURRENT], [])

    await page.locator('.fc-listMonth-button').click()

    await expect(page.getByText('make sure members have a Calendar URL set')).toBeVisible()
  })
})
