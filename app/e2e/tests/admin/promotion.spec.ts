import { test, expect, type Page } from '@playwright/test'
import { createPromotionGroup, promotionAnnouncements, promotionGroups, sweepPromotion } from '../../fixtures/promotion'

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
const GROUP_URL = `https://www.facebook.com/groups/${STAMP}`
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
    await page.getByTestId('promo-group-url').fill(GROUP_URL)
    await page.getByTestId('promo-group-moderated').check()
    for (const code of ['INT', 'PL', 'DE']) await page.getByTestId('promo-country-add').selectOption(code)
    // A wrong pick is taken back before saving.
    await page.locator('[data-testid="promo-country-chip"][data-code="DE"] button').click()
    await page.getByTestId('promo-group-save').click()

    await expect(groupRow(page)).toBeVisible()
    await expect(groupRow(page).locator('[data-col="posts"]')).toHaveText('0')
    await expect(groupRow(page).getByTestId('promo-country-tag')).toHaveCount(2)
    await expect(groupRow(page).locator('[data-code="INT"]')).toBeVisible()
    await expect(groupRow(page).locator('[data-code="PL"]')).toBeVisible()
    await expect(groupRow(page).getByTestId('promo-group-unposted')).toBeVisible()
    // Nothing logged against it yet, so it can still be deleted outright.
    await expect(groupRow(page).getByTestId('promo-group-delete')).toBeVisible()
  })

  test('the same group cannot be added a second time, however its link was copied', async ({ page }) => {
    await openTab(page, 'groups')
    await page.getByTestId('promo-group-add').click()
    await page.getByTestId('promo-group-name').fill(`${STAMP} twin`)
    // The mobile site's address, shared, with a trailing slash.
    await page.getByTestId('promo-group-url').fill(`${GROUP_URL.replace('www.', 'm.')}/?ref=share`)
    await page.getByTestId('promo-group-save').click()

    await expect(page.getByTestId('promo-group-url-error')).toContainText(GROUP)
    await page.reload()
    await page.getByTestId('promo-tab-groups').click()
    await expect(page.locator(`[data-testid="promo-group"][data-group="${STAMP} twin"]`)).toHaveCount(0)
    await expect(groupRow(page)).toHaveCount(1)
  })

  test('the country filter narrows the groups on both screens, but never hides a ticked one', async ({ page, request }) => {
    const other = `${STAMP} french`
    await createPromotionGroup(request, other, false, ['FR'])

    await openTab(page, 'groups')
    const otherRow = page.locator(`[data-testid="promo-group"][data-group="${other}"]`)
    await expect(otherRow).toBeVisible()
    await page.getByTestId('promo-country-filter').selectOption('PL')
    await expect(otherRow).toHaveCount(0)
    await expect(groupRow(page)).toBeVisible()

    await openTab(page, 'announcements')
    await page.getByTestId('promo-ann-add').click()
    const tick = (name: string) => page.getByTestId('promo-ann-group').filter({ hasText: name })
    await page.getByTestId('promo-country-filter').selectOption('FR')
    await expect(tick(GROUP)).toHaveCount(0)
    await tick(other).locator('input').check()
    await page.getByTestId('promo-country-filter').selectOption('INT')
    await expect(tick(GROUP)).toBeVisible()
    await expect(tick(other).locator('input')).toBeChecked()
  })

  test('a group we asked to join waits on the to-check list until we are in', async ({ page, request }) => {
    const closed = `${STAMP} closed`
    await createPromotionGroup(request, closed, false, [], 'requested')
    const closedRow = page.locator(`[data-testid="promo-group"][data-group="${closed}"]`)

    await openTab(page, 'groups')
    await expect(closedRow.getByTestId('promo-group-joining')).toBeVisible()
    await expect(groupRow(page).getByTestId('promo-group-joining')).toHaveCount(0)
    await page.getByTestId('promo-group-view').selectOption('joining')
    await expect(closedRow).toBeVisible()
    await expect(groupRow(page)).toHaveCount(0)
    // Nobody posted in either yet, so "no posts" lists both.
    await page.getByTestId('promo-group-view').selectOption('unposted')
    await expect(closedRow).toBeVisible()
    await expect(groupRow(page)).toBeVisible()

    await openTab(page, 'check')
    const waiting = page.getByTestId('promo-check-joining').locator(`[data-testid="promo-join-row"][data-group="${closed}"]`)
    await expect(waiting).toBeVisible()
    await waiting.getByTestId('promo-joined').click()
    await expect(waiting).toHaveCount(0)

    await openTab(page, 'groups')
    await expect(closedRow).toBeVisible()
    await expect(closedRow.getByTestId('promo-group-joining')).toHaveCount(0)
  })

  test('pasting a link fills the name and the post text from the page — blanks only', async ({ page, context }) => {
    const link = 'https://example.com/shows/e2e-preview'
    const asked: string[] = []
    // The API fetches the page itself; a spec must not depend on a real site.
    // What the endpoint does with a real page is PromotionTest's job.
    await page.route('**/api/admin/promotion/link-preview', async (route) => {
      asked.push(route.request().postDataJSON().url)
      await route.fulfill({ json: { data: { title: `${STAMP} page title`, description: 'Doors 19:00, ska all night.' } } })
    })
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])

    await openTab(page, 'announcements')
    await page.getByTestId('promo-ann-add').click()
    const title = page.getByTestId('promo-ann-title')
    const body = page.getByTestId('promo-ann-body')
    await expect(page.getByTestId('promo-ann-preview')).toBeDisabled()

    // A real paste, the way the manager does it.
    await page.evaluate(text => navigator.clipboard.writeText(text), link)
    await page.getByTestId('promo-ann-target').focus()
    await page.keyboard.press('ControlOrMeta+V')

    await expect(title).toHaveValue(`${STAMP} page title`)
    await expect(body).toHaveValue('Doors 19:00, ska all night.')
    await expect(page.getByTestId('promo-ann-preview-note')).toHaveAttribute('data-note', 'filled')
    expect(asked).toEqual([link])

    // What was typed wins: only the emptied field is filled again.
    await title.fill('My own name')
    await body.fill('')
    await page.getByTestId('promo-ann-preview').click()
    await expect(body).toHaveValue('Doors 19:00, ska all night.')
    await expect(title).toHaveValue('My own name')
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

  test('"copy post" has a version written for the group, by the band\'s rules, and copies that', async ({ page, context, request }) => {
    // No spec may reach the text model: the capability and the writing are
    // served here. What the endpoint asks the model is PromotionTest's job.
    await page.route('**/api/admin/assistant/capabilities', route =>
      route.fulfill({ json: { data: { translate: false, rewrite: true } } }))
    let asked = 0
    await page.route('**/api/admin/promotion/placements/*/variant', async (route) => {
      asked++
      // The first call finds the assistant down.
      if (asked === 1) return route.fulfill({ status: 503, json: { message: 'The assistant is busy — try again in a minute.' } })
      const id = Number(route.request().url().match(/placements\/(\d+)\/variant/)?.[1])
      const placement = (await promotionAnnouncements(request)).flatMap(a => a.placements).find(p => p.id === id)
      await route.fulfill({ json: { data: { ...placement, body: 'Own words for this group.' } } })
    })
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])

    // The rules field exists only where the assistant does, and is saved.
    await openTab(page, 'announcements')
    await announcement(page).getByTestId('promo-ann-edit').click()
    await page.getByTestId('promo-ann-rules').fill('Write in Polish. No emoji.')
    await page.getByTestId('promo-ann-save').click()
    await expect.poll(async () => (await promotionAnnouncements(request)).find(a => a.title === TITLE)?.ai_rules)
      .toBe('Write in Polish. No emoji.')
    await expect(announcement(page).getByTestId('promo-row')).toHaveCount(1)

    // With the assistant down the band can still post: the text as written is copied.
    await announcement(page).getByTestId('promo-copy').click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Come dance with us!')

    await announcement(page).getByTestId('promo-copy').click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Own words for this group.')
    // Windows hands line breaks back from the clipboard as CRLF.
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Own words for this group\.\r?\n\r?\nhttps?:\/\/\S+\/go\/[a-z0-9]+$/)
    expect(asked).toBe(2)
  })

  test('the version is edited by hand before posting, and "copy post" copies the edit as it is', async ({ page, context }) => {
    await page.route('**/api/admin/assistant/capabilities', route =>
      route.fulfill({ json: { data: { translate: false, rewrite: true } } }))
    // A copy must never replace a hand edit with a freshly written version.
    let asked = 0
    await page.route('**/api/admin/promotion/placements/*/variant', (route) => {
      asked++
      return route.fulfill({ status: 503, json: { message: 'Not in this test.' } })
    })
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])

    await openTab(page, 'announcements')
    const row = announcement(page).getByTestId('promo-row')
    // The version the last test "wrote" was served by the route, never saved.
    await expect(row.getByTestId('promo-version')).toHaveCount(0)

    await row.getByTestId('promo-edit-text').click()
    await expect(page.getByTestId('promo-form-body')).toHaveValue('')
    await page.getByTestId('promo-form-body').fill('Edited by hand before posting.')
    await page.getByTestId('promo-form-save').click()

    await expect(page.getByTestId('promo-form-body')).toHaveCount(0)
    await expect(row.getByTestId('promo-version')).toHaveText('Edited by hand before posting.')
    await expect(row).toHaveAttribute('data-status', 'planned')

    await row.getByTestId('promo-copy').click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Edited by hand before posting.')
    expect(asked).toBe(0)

    // The saved text is what the form opens with the next time.
    await row.getByTestId('promo-edit-text').click()
    await expect(page.getByTestId('promo-form-body')).toHaveValue('Edited by hand before posting.')
  })

  test('changing the post text warns before it clears a planned text, and Cancel loses nothing', async ({ page }) => {
    await openTab(page, 'announcements')
    const row = announcement(page).getByTestId('promo-row')
    const question = page.getByRole('dialog').filter({ has: page.locator('.btn-danger') })
    await expect(row.getByTestId('promo-version')).toHaveText('Edited by hand before posting.')

    // A new link clears nothing, so nothing is asked.
    await announcement(page).getByTestId('promo-ann-edit').click()
    await page.getByTestId('promo-ann-target').fill('https://example.com/shows/e2e-2')
    await page.getByTestId('promo-ann-save').click()
    await expect(page.getByTestId('promo-ann-body')).toHaveCount(0)
    await expect(row.getByTestId('promo-version')).toHaveText('Edited by hand before posting.')

    await announcement(page).getByTestId('promo-ann-edit').click()
    await page.getByTestId('promo-ann-body').fill('Come dance with us at eight!')
    await page.getByTestId('promo-ann-save').click()
    await expect(question).toContainText(GROUP)
    await question.locator('.btn-ghost').click()

    // Back in the form, the edit still there and nothing saved.
    await expect(question).toHaveCount(0)
    await expect(page.getByTestId('promo-ann-body')).toHaveValue('Come dance with us at eight!')
    await expect(row.getByTestId('promo-version')).toHaveText('Edited by hand before posting.')

    await page.getByTestId('promo-ann-save').click()
    await question.locator('.btn-danger').click()
    await expect(page.getByTestId('promo-ann-body')).toHaveCount(0)
    await expect(row.getByTestId('promo-version')).toHaveCount(0)
    await expect(row).toHaveAttribute('data-status', 'planned')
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
