import { test, expect, type Page } from '@playwright/test'
import { promotionGroups, sweepPromotion } from '../../fixtures/promotion'

test.use({ storageState: 'e2e/.auth/admin.json' })

/**
 * The Promotion logbook, the way the manager uses it: define a group once,
 * write an announcement and tick the group, then walk the post through
 * posted → waiting for approval → live → verdict, and read the scorecard.
 *
 * Every selector is a test id: the admin's chrome language is the user's own
 * setting, so visible text is not a stable handle.
 */
const STAMP = `e2e-promo-${Date.now()}`
const GROUP = `${STAMP} group`
const TITLE = `${STAMP} gig`
const POST_URL = 'https://www.facebook.com/groups/e2e-ska/posts/1'

async function openTab(page: Page, tab: 'check' | 'announcements' | 'groups'): Promise<void> {
  await page.goto('/admin/promotion')
  await page.getByTestId(`promo-tab-${tab}`).click()
  await expect(page.getByTestId(`promo-tab-${tab}`)).toHaveAttribute('aria-selected', 'true')
}

const announcement = (page: Page) => page.getByTestId('promo-announcement').filter({ hasText: TITLE })
const groupRow = (page: Page) => page.locator(`[data-testid="promo-group"][data-group="${GROUP}"]`)

test.describe('Promotion logbook', () => {
  test.describe.configure({ mode: 'serial' })

  test.afterAll(async ({ request }) => {
    await sweepPromotion(request, STAMP)
  })

  test('the menu leads to the screen', async ({ page }) => {
    await page.goto('/admin')
    await page.getByTestId('nav-promotion').click()
    await expect(page).toHaveURL(/\/admin\/promotion$/)
    await expect(page.getByTestId('promo-tab-check')).toHaveAttribute('aria-selected', 'true')
  })

  test('a group is defined once, as moderated', async ({ page }) => {
    await openTab(page, 'groups')
    await page.getByTestId('promo-group-add').click()
    await page.getByTestId('promo-group-name').fill(GROUP)
    await page.getByTestId('promo-group-url').fill('https://www.facebook.com/groups/e2e-ska')
    await page.getByTestId('promo-group-moderated').check()
    await page.getByTestId('promo-group-save').click()

    await expect(groupRow(page)).toBeVisible()
    await expect(groupRow(page).locator('[data-col="posts"]')).toHaveText('0')
    // Nothing logged against it yet, so it can still be deleted outright.
    await expect(groupRow(page).getByTestId('promo-group-delete')).toBeVisible()
  })

  test('an announcement is written once and planned for the ticked group', async ({ page }) => {
    await openTab(page, 'announcements')
    await page.getByTestId('promo-ann-add').click()
    await page.getByTestId('promo-ann-title').fill(TITLE)
    await page.getByTestId('promo-ann-body').fill('Come dance with us!')
    await page.getByTestId('promo-ann-target').fill('https://example.com/shows/e2e')
    await page.getByTestId('promo-ann-group').filter({ hasText: GROUP }).locator('input').check()
    await page.getByTestId('promo-ann-save').click()

    const row = announcement(page).getByTestId('promo-row')
    await expect(row).toHaveCount(1)
    await expect(row).toHaveAttribute('data-status', 'planned')
    await expect(row).toContainText(GROUP)
  })

  test('"posted" in a moderated group waits for approval, on the to-check list and the dashboard', async ({ page }) => {
    await openTab(page, 'announcements')
    await announcement(page).getByTestId('promo-posted').click()
    await expect(announcement(page).getByTestId('promo-row')).toHaveAttribute('data-status', 'pending')

    await openTab(page, 'check')
    await expect(page.getByTestId('promo-check-pending').getByTestId('promo-row').filter({ hasText: TITLE })).toBeVisible()

    await page.goto('/admin')
    await expect(page.getByTestId('promotion-widget')).toBeVisible()
    await expect(page.getByTestId('promotion-widget-pending')).toContainText(/[1-9]/)
  })

  test('"it\'s live" takes the post link and leaves the to-check list', async ({ page }) => {
    await openTab(page, 'check')
    const waiting = page.getByTestId('promo-check-pending').getByTestId('promo-row').filter({ hasText: TITLE })
    await waiting.getByTestId('promo-live').click()

    await expect(page.getByTestId('promo-form-status')).toHaveValue('live')
    await page.getByTestId('promo-form-post-url').fill(POST_URL)
    await page.getByTestId('promo-form-save').click()
    await expect(page.getByTestId('promo-row').filter({ hasText: TITLE })).toHaveCount(0)

    await openTab(page, 'announcements')
    const row = announcement(page).getByTestId('promo-row')
    await expect(row).toHaveAttribute('data-status', 'live')
    await expect(row.locator(`a[href="${POST_URL}"]`)).toBeVisible()
  })

  test('a verdict on the live post reaches the group\'s scorecard', async ({ page, request }) => {
    await openTab(page, 'announcements')
    await announcement(page).getByTestId('promo-verdict').selectOption('lead')
    await expect.poll(async () => (await promotionGroups(request)).find(g => g.name === GROUP)?.leads).toBe(1)

    await openTab(page, 'groups')
    await expect(groupRow(page).locator('[data-col="posts"]')).toHaveText('1')
    await expect(groupRow(page).locator('[data-col="leads"]')).toHaveText('1')
    await expect(groupRow(page).locator('[data-col="score"]')).toHaveText('10')
    // History now hangs off it: archive, never delete.
    await expect(groupRow(page).getByTestId('promo-group-archive')).toBeVisible()
    await expect(groupRow(page).getByTestId('promo-group-delete')).toHaveCount(0)
  })

  test('"post again" adds a second planned row and keeps the first', async ({ page }) => {
    await openTab(page, 'announcements')
    await announcement(page).getByTestId('promo-repost').click()

    const rows = announcement(page).getByTestId('promo-row')
    await expect(rows).toHaveCount(2)
    await expect(announcement(page).locator('[data-testid="promo-row"][data-status="live"]')).toHaveCount(1)
    await expect(announcement(page).locator('[data-testid="promo-row"][data-status="planned"]')).toHaveCount(1)
  })
})
