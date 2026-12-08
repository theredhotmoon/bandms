import { anonymousVisitor } from '../../fixtures/visitor'
import { test, expect, type Page } from '@playwright/test'
import { failOnPageError } from '../../fixtures/page-errors'
import { adminHeaders, postRequiredFields, rebuildAndWait } from '../../fixtures/admin-api'
import { seedTicket } from '../../fixtures/seed'

/**
 * A ticket link lives only until the concert's day is over.
 *
 * The public site is static and rebuilt only when an admin saves, so a show
 * page baked while the concert was upcoming kept "Buy tickets" — and its
 * ticket list — for as long as nobody saved anything, though the checkout
 * refuses a past concert. Each ticket link now carries data-tickets-until and
 * the page drops it once that day has passed. This moves the browser's clock
 * instead of the concert's date, which is exactly the stale-page case: the
 * HTML was built "before", the visitor arrives "after".
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'
const API = process.env.E2E_API_URL ?? 'http://localhost:8081'

test.use({ storageState: anonymousVisitor() })

let showUrl = ''
let listUrl = ''
let showPath = ''
let concertDate = ''
let postUrl = ''
let postId: number | null = null

/** Local noon on `date` plus `days`, so no time zone can tip it into another day. */
function dayOffset(date: string, days: number): Date {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d + days, 12)
}

/**
 * Opens `url` with the browser's clock at `when`. The visitor's first-visit
 * answers are re-dated to that moment too: a consent decided "today" has
 * expired by a concert months ahead, and its banner would cover the page.
 */
async function visitAt(page: Page, url: string, when: Date) {
  await page.clock.setFixedTime(when)
  await page.addInitScript((at: string) => {
    for (const key of ['bandms:consent', 'bandms:welcome']) {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const v = JSON.parse(raw)
      if ('decidedAt' in v) v.decidedAt = at
      if ('seenAt' in v) v.seenAt = at
      localStorage.setItem(key, JSON.stringify(v))
    }
  }, when.toISOString())
  await page.goto(url)
}

test.describe.serial('Public — ticket links expire with the concert', () => {
  failOnPageError()

  test.beforeAll(async ({ request }) => {
    test.setTimeout(180_000)
    const config = await (await request.get(`${API}/api/site-config?lang=en`)).json()
    test.skip(config?.modules?.concerts === false, 'Concerts module is off')

    const seeded = seedTicket(1)
    const concert = (await (await request.get(`${API}/api/concerts/${seeded.concert_id}`)).json()).data as { slug: string; date: string }
    const section = config?.module_config?.concerts?.slug ?? 'concerts'
    concertDate = concert.date
    showPath = `/en/${section}/${concert.slug}`
    showUrl = `${WEB}${showPath}`
    listUrl = `${WEB}/en/${section}`

    // A news post about the show, for the concert dialog's ticket link.
    const since = Date.now()
    const post = await request.post(`${API}/api/posts`, {
      headers: adminHeaders(),
      data: {
        ...(await postRequiredFields(request, API)),
        title: `E2E Ticket Expiry ${since}`, published_at: new Date().toISOString(), concert_ids: [seeded.concert_id],
      },
    })
    if (!post.ok()) throw new Error(`POST /api/posts failed: ${post.status()} ${await post.text()}`)
    const created = (await post.json()).data as { id: number; slug: string }
    postId = created.id
    postUrl = `${WEB}/en/${config?.module_config?.posts?.slug ?? 'posts'}/${created.slug}`

    await rebuildAndWait(request, since, API)
  })

  test.afterAll(async ({ request }) => {
    test.setTimeout(180_000)
    // The concert goes with the fixture purge; the post is ours to remove,
    // and the baked site must lose it too.
    if (!postId) return
    const since = Date.now()
    await request.delete(`${API}/api/posts/${postId}`, { headers: adminHeaders() })
    await rebuildAndWait(request, since, API)
  })

  test('the show page offers tickets through the concert day', async ({ page }) => {
    await visitAt(page, showUrl, dayOffset(concertDate, 0))
    await expect(page.getByTestId('cta-tickets')).toBeVisible()
    await expect(page.locator('#tickets-section')).toBeAttached()
  })

  test('the show page drops every ticket link the day after', async ({ page }) => {
    await visitAt(page, showUrl, dayOffset(concertDate, 1))
    // The page itself still renders — only the ticket links are gone.
    await expect(page.locator('.status-badge')).toBeVisible()
    await expect(page.getByTestId('cta-tickets')).toHaveCount(0)
    await expect(page.locator('#tickets-section')).toHaveCount(0)
    await expect(page.locator('[data-tickets-until]')).toHaveCount(0)
  })

  test('the Shows list drops the row\'s ticket button the day after', async ({ page }) => {
    const ticketBtn = page.locator(`.gig-row .ticket-btn[href^="${showPath}"]`)
    const detailsBtn = page.locator(`.gig-row .details-btn[href="${showPath}"]`)

    // Attached, not visible: the row may sit behind "Show more".
    await visitAt(page, listUrl, dayOffset(concertDate, -1))
    await expect(ticketBtn).toBeAttached()
    await expect(detailsBtn).toBeHidden()

    await visitAt(page, listUrl, dayOffset(concertDate, 1))
    await expect(page.locator(`.gig-row a.row-main[href="${showPath}"]`)).toBeAttached()
    await expect(ticketBtn).toHaveCount(0)
    // The row keeps an action: "Details" takes the ticket button's place.
    await expect(detailsBtn).not.toHaveAttribute('hidden')
  })

  test('a news post concert dialog drops its ticket link the day after', async ({ page }) => {
    const tickets = page.getByTestId('post-concert-tickets')

    await visitAt(page, postUrl, dayOffset(concertDate, 0))
    await page.getByTestId('post-concert-card').click()
    await expect(tickets).toBeVisible()
    await expect(tickets).toHaveAttribute('href', `${showPath}#tickets-section`)

    await visitAt(page, postUrl, dayOffset(concertDate, 1))
    await page.getByTestId('post-concert-card').click()
    await expect(page.getByTestId('post-concert-page-link')).toBeVisible()
    await expect(tickets).toHaveCount(0)
  })
})
