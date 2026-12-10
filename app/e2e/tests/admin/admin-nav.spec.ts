import { test, expect, type Page } from '@playwright/test'
import { serveModuleSwitches } from '../../fixtures/module-switches'

/**
 * The admin sidebar, grouped by task (src/utils/adminNav.ts).
 *
 * Getting a gig ready used to mean opening three folded groups. These pin the
 * shape that fixed it, the way a person meets it: every group open on arrival,
 * the gig screens side by side, and a fold that survives a reload but never
 * hides the page you are on.
 *
 * Groups are selected by `data-group` and links by href, never by text: the
 * menu may be in either UI language.
 */
test.use({ storageState: 'e2e/.auth/admin.json' })

const group = (page: Page, id: string) => page.locator(`.accordion-header[data-group="${id}"]`)
// By href suffix, not '/admin/…': ADMIN_PATH can move the panel.
const link = (page: Page, segment: string) => page.locator(`.sidebar-nav a.nav-item[href$="/${segment}"]`)
const savedFolds = (page: Page) => page.evaluate(() => {
  const key = Object.keys(localStorage).find(k => k.startsWith('bandms.admin.navFolded.'))
  return key ? JSON.parse(localStorage.getItem(key) ?? '[]') as string[] : []
})

test.describe('Admin nav — grouped by task', () => {
  test('opens every group on a first visit, news first', async ({ page }) => {
    await page.goto('/admin')
    const headers = page.locator('.sidebar-nav .accordion-header')
    await expect(headers).toHaveCount(5)
    expect(await headers.evaluateAll(els => els.map(el => el.getAttribute('data-group'))))
      .toEqual(['content', 'shows', 'band', 'website', 'settings'])
    for (const header of await headers.all()) await expect(header).toHaveAttribute('aria-expanded', 'true')
  })

  test('keeps a gig\'s screens in one group', async ({ page }) => {
    await page.goto('/admin')
    const shows = page.locator('.accordion-header[data-group="shows"] + .accordion-body')
    for (const segment of ['concerts', 'setlists', 'tech-rider', 'band-calendar', 'door']) {
      await expect(shows.locator(`a[href$="/${segment}"]`)).toBeVisible()
    }
    // One click from the concert list to the setlists, no group to open first.
    await link(page, 'concerts').click()
    await link(page, 'setlists').click()
    await expect(page).toHaveURL(/\/setlists$/)
  })

  test('links Fan Accounts, which had no way in before', async ({ page }) => {
    await page.goto('/admin')
    await link(page, 'fan-accounts').click()
    await expect(page).toHaveURL(/\/fan-accounts$/)
  })

  test('remembers a fold across a reload', async ({ page }) => {
    await page.goto('/admin')
    await group(page, 'settings').click()
    await expect(group(page, 'settings')).toHaveAttribute('aria-expanded', 'false')
    await expect(link(page, 'tags')).toHaveCount(0)

    await page.reload()
    await expect(group(page, 'settings')).toHaveAttribute('aria-expanded', 'false')
    await expect(group(page, 'content')).toHaveAttribute('aria-expanded', 'true')
  })

  test('shows the open page\'s group without forgetting it was folded', async ({ page }) => {
    await page.goto('/admin')
    await group(page, 'settings').click()
    expect(await savedFolds(page)).toEqual(['settings'])

    // Land in the folded group, then move within it by a link inside the
    // app: it is drawn open so the active link shows, but the saved fold is
    // untouched either way.
    await page.goto('/admin/instruments')
    await expect(group(page, 'settings')).toHaveAttribute('aria-expanded', 'true')
    await link(page, 'tags').click()
    await expect(page).toHaveURL(/\/tags$/)
    await expect(group(page, 'settings')).toHaveAttribute('aria-expanded', 'true')
    await expect(link(page, 'tags')).toHaveClass(/nav-item--active/)

    // Folding something else here used to write back a set without Settings.
    await group(page, 'website').click()
    expect((await savedFolds(page)).sort()).toEqual(['settings', 'website'])

    // Leave for another group: Settings is folded again.
    await link(page, 'posts').click()
    await expect(page).toHaveURL(/\/posts$/)
    await expect(group(page, 'settings')).toHaveAttribute('aria-expanded', 'false')
  })

  test('leaves out a screen whose website section is off, and says so', async ({ page }) => {
    await serveModuleSwitches(page, { merch: false, press: true, newsletter: true })
    await page.goto('/admin')
    await expect(link(page, 'posts')).toBeVisible()
    await expect(link(page, 'shop')).toHaveCount(0)

    const note = page.getByTestId('nav-switched-off')
    await expect(note).toBeVisible()
    // The name as the menu would have shown it, in whichever UI language.
    await expect(note.locator('.switched-off-names')).toHaveText(/^(Shop|Sklep)$/)
    await note.locator('a').click()
    await expect(page).toHaveURL(/\/website-modules$/)
  })

  test('shows the screen, and no note, when its section is on', async ({ page }) => {
    await serveModuleSwitches(page, { merch: true, press: true, newsletter: true, comments: false })
    await page.goto('/admin')
    await expect(link(page, 'shop')).toBeVisible()
    await expect(link(page, 'press-releases')).toBeVisible()
    await expect(link(page, 'comments')).toBeVisible()
    await expect(page.getByTestId('nav-switched-off')).toHaveCount(0)
  })
})
