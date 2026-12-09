import { test, expect, type APIRequestContext } from '@playwright/test'
import { adminHeaders, rebuildAndWait } from '../../fixtures/admin-api'
import { anonymousVisitor } from '../../fixtures/visitor'
import { failOnPageError } from '../../fixtures/page-errors'

/**
 * The homepage's scrolling bar, both halves: the Website Modules → Homepage
 * "Scrolling bar" switch (visibility.show_marquee) and what the public
 * homepage then bakes.
 *
 * Writes the `home` module row: the API PUTs touch only its visibility bag,
 * but the admin Save resends the whole form (copy, width) as loaded. So it
 * runs in its own single-file project (home-marquee in playwright.config.ts),
 * not the pool, and restores the switch in afterAll with a rebuild, so the
 * served homepage ends as it started.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'

test.use({ storageState: anonymousVisitor() })

async function homeVisibility(request: APIRequestContext): Promise<Record<string, boolean>> {
  const res = await request.get('/api/admin/modules', { headers: adminHeaders() })
  expect(res.ok()).toBeTruthy()
  const modules = (await res.json()).data as { slug: string; visibility?: Record<string, boolean> }[]
  return modules.find((m) => m.slug === 'home')?.visibility ?? {}
}

async function setMarquee(request: APIRequestContext, on: boolean): Promise<void> {
  const res = await request.put('/api/admin/modules/home', {
    headers: adminHeaders(),
    data: { visibility: { show_marquee: on } },
  })
  expect(res.ok(), `PUT /api/admin/modules/home → ${res.status()}`).toBeTruthy()
}

test.describe.serial('Homepage scrolling bar', () => {
  failOnPageError()

  let original = true

  test.beforeAll(async ({ request }) => {
    original = (await homeVisibility(request)).show_marquee !== false
  })

  test.afterAll(async ({ request }) => {
    test.setTimeout(240_000)
    await setMarquee(request, original)
    await rebuildAndWait(request, Date.now())
  })

  test('the admin switch turns the bar off, and the homepage drops it', async ({ browser, baseURL, request, page }) => {
    test.setTimeout(240_000)
    await setMarquee(request, true)

    // Admin half — its own signed-in context, as this file browses anonymously.
    const adminCtx = await browser.newContext({ storageState: 'e2e/.auth/admin.json', baseURL })
    try {
      const admin = await adminCtx.newPage()
      await admin.goto('/admin/website-modules')
      await admin.waitForLoadState('networkidle')
      await admin.getByRole('button', { name: 'Edit Homepage settings' }).click()

      const toggle = admin.locator('#visibility-show_marquee')
      await expect(toggle).toBeChecked({ timeout: 8000 })
      // The bar's text is page copy in the same panel.
      await expect(admin.locator('[data-copy-group="Scrolling bar"]')).toHaveCount(1)

      await toggle.uncheck()
      await admin.getByRole('button', { name: /^Save$/ }).click()
      await expect(toggle).not.toBeVisible({ timeout: 8000 })
    } finally {
      await adminCtx.close()
    }
    expect((await homeVisibility(request)).show_marquee).toBe(false)

    // Public half.
    await rebuildAndWait(request, Date.now())
    await page.goto(`${WEB}/en/`)
    await expect(page.locator('.hero')).toBeVisible()
    await expect(page.getByTestId('home-marquee')).toHaveCount(0)
    // With the bar off, the checker strip divides the hero from the shows.
    await expect(page.getByTestId('hero-checker-strip')).toBeVisible()
  })

  test('switched on, the bar scrolls the phrases and its button pauses it', async ({ request, page }) => {
    test.setTimeout(240_000)
    await setMarquee(request, true)
    await rebuildAndWait(request, Date.now())

    await page.goto(`${WEB}/en/`)
    const bar = page.getByTestId('home-marquee')
    await expect(bar).toBeVisible()
    await expect(bar.locator('.mq-item').first()).not.toBeEmpty()
    // The bar is the divider now; a strip under it would be two in a row.
    await expect(page.getByTestId('hero-checker-strip')).toHaveCount(0)

    const track = bar.locator('.mq-track')
    const playState = () => track.evaluate((el) => getComputedStyle(el).animationPlayState)
    expect(await playState()).toBe('running')

    const button = page.getByTestId('home-marquee-toggle')
    await expect(button).toHaveAccessibleName('Pause the scrolling bar')
    await button.click()
    await expect(button).toHaveAccessibleName('Play the scrolling bar')
    expect(await playState()).toBe('paused')
    await button.click()
    await expect(button).toHaveAccessibleName('Pause the scrolling bar')
    expect(await playState()).toBe('running')
  })
})
