import { anonymousVisitor } from '../../fixtures/visitor'
import { test, expect, type APIRequestContext } from '@playwright/test'
import { failOnPageError } from '../../fixtures/page-errors'
import { rebuildAndWait } from '../../fixtures/admin-api'
import { lastDay, serveLastDayAs } from '../../fixtures/availability'

/**
 * With no gigs announced, the concerts page and the homepage offer
 * "Subscribe" and "Book us". "Book us" opens the availability calendar, and
 * since those pages have no contact form, a picked date travels to the
 * contact page in the URL (`?booking=YYYY-MM-DD`).
 *
 * The URL half runs everywhere. The buttons need a site with no upcoming
 * concerts, so that half runs only when the instance really has none: a
 * prod-synced database may, a freshly seeded one has a 2099 show. "Subscribe"
 * leads to the newsletter page, so it is there only while that module is on.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'
const API = process.env.E2E_API_URL ?? 'http://localhost:8081'

test.use({ storageState: anonymousVisitor() })

async function publicSiteIsUp(request: APIRequestContext) {
  try {
    return (await request.get(`${WEB}/en/contact`, { timeout: 5000 })).ok()
  } catch {
    return false
  }
}

async function hasUpcoming(request: APIRequestContext): Promise<boolean> {
  const concerts = (await (await request.get(`${API}/api/concerts?lang=en`)).json()).data as { date: string }[]
  const today = new Date().toISOString().slice(0, 10)
  return concerts.some((c) => c.date >= today)
}

/** The rule the page itself uses: on unless the config says `false`. */
async function newsletterIsOn(request: APIRequestContext): Promise<boolean> {
  const res = await request.get(`${API}/api/site-config?lang=en`)
  expect(res.ok(), `GET /api/site-config → ${res.status()}`).toBe(true)
  const body = await res.json()
  return (body.data ?? body).modules?.newsletter !== false
}

test.describe('Public — no gigs announced', () => {
  failOnPageError()

  test.beforeEach(async ({ request }) => {
    test.skip(!(await publicSiteIsUp(request)), `Astro site not reachable at ${WEB}`)
  })

  test('a date carried in the URL pre-fills the contact form, then leaves the URL', async ({ page }) => {
    await page.goto(`${WEB}/en/contact?booking=2099-05-05#contact-form`)

    await expect(page.locator('#cf-subject')).toHaveValue(/Booking request —/, { timeout: 8000 })
    await expect(page.getByRole('button', { name: 'Booking', exact: true })).toHaveAttribute('aria-pressed', 'true')
    // Consumed once: a reload or a shared link must not prefill it again.
    await expect(page).toHaveURL(`${WEB}/en/contact#contact-form`)
  })

  test('a malformed date in the URL is ignored', async ({ page }) => {
    await page.goto(`${WEB}/en/contact?booking=not-a-date`)
    await expect(page.locator('#cf-subject')).toHaveValue('')
  })

  test('the homepage offers Book us, plus Subscribe while the newsletter is on, and Book us reaches the contact form', async ({ page, request }) => {
    const why = 'This instance has upcoming concerts, so the empty state is not built'
    test.skip(await hasUpcoming(request), why)

    const subscribeLinks = await newsletterIsOn(request) ? 1 : 0
    await serveLastDayAs(page, 'open')

    const empty = page.getByTestId('home-no-gigs')
    const subscribe = empty.getByTestId('no-gigs-subscribe')

    // The page may lag behind the API: seeded concerts are purged without a
    // rebuild, and a spec beside this one can have a concert in the database
    // just as a build reads it. Rebuild when the two disagree, twice at most.
    await page.goto(`${WEB}/en`)
    for (let i = 0; i < 2; i++) {
      if (await empty.isVisible() && await subscribe.count() === subscribeLinks) break
      await rebuildAndWait(request, Date.now(), API)
      test.skip(await hasUpcoming(request), why)
      await page.goto(`${WEB}/en`)
    }
    await expect(empty).toBeVisible()
    await expect(subscribe).toHaveCount(subscribeLinks)
    await empty.getByTestId('no-gigs-book').click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible({ timeout: 8000 })
    await (await lastDay(dialog, 'open')).click()
    await dialog.getByRole('button', { name: /Request this date/i }).click()

    await expect(page).toHaveURL(/\/en\/[^/]+(\/)?#contact-form$/, { timeout: 8000 })
    await expect(page.locator('#cf-subject')).toHaveValue(/Booking request —/, { timeout: 8000 })
  })
})
