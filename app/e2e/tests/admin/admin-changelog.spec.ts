import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'

/**
 * "What's new": the repo CHANGELOG.md, shown in the admin.
 *
 * The parser has its own unit spec against the real file; this pins the half
 * a person meets — the link is in the menu, the page shows the newest entry,
 * and the "new" dot goes away once the page has been opened.
 */
test.use({ storageState: 'e2e/.auth/admin.json' })

// The newest entry's title, read the way the page reads it, so the spec
// follows the file rather than a copy of today's top line.
const newestTitle = (() => {
  const md = readFileSync(new URL('../../../../CHANGELOG.md', import.meta.url), 'utf8')
  const m = /^## \[[^\]]+\]\s*[—–-]\s*\d{4}-\d{2}-\d{2}[^(\n]*\((.*)\)\s*$/m.exec(md)
  return m?.[1] ?? ''
})()

test.describe('Admin — What\'s new', () => {
  test('opens from the menu and shows the newest change first', async ({ page }) => {
    await page.goto('/admin')
    await page.getByTestId('nav-changelog').click()
    await expect(page).toHaveURL(/\/changelog$/)

    const first = page.getByTestId('changelog-release').first()
    await expect(first).toBeVisible()
    expect(newestTitle).not.toBe('')
    await expect(first.locator('.cl-title')).toHaveText(newestTitle, { ignoreCase: true })
    // Rendered, not raw Markdown.
    await expect(first).not.toContainText('**')
  })

  test('marks the changes as seen once the page is opened', async ({ page }) => {
    await page.goto('/admin')
    await expect(page.getByTestId('changelog-unseen')).toBeVisible()

    await page.getByTestId('nav-changelog').click()
    await expect(page.getByTestId('changelog-release').first()).toBeVisible()
    await expect(page.getByTestId('changelog-unseen')).toHaveCount(0)

    await page.reload()
    await expect(page.getByTestId('nav-changelog')).toBeVisible()
    await expect(page.getByTestId('changelog-unseen')).toHaveCount(0)
  })

  test('pages through older entries on request', async ({ page }) => {
    await page.goto('/admin/changelog')
    const releases = page.getByTestId('changelog-release')
    await expect(releases).toHaveCount(15)
    await page.getByRole('button', { name: /show older|pokaż starsze/i }).click()
    await expect(releases).toHaveCount(30)
  })
})
