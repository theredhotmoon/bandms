import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import { adminHeaders, attemptEach, rebuildAndWait, TEST_PNG } from '../../fixtures/admin-api'
import { anonymousVisitor } from '../../fixtures/visitor'
import { failOnPageError } from '../../fixtures/page-errors'

/**
 * The band's logo in the public header, both halves: the switch on Band
 * Profile → Logo (band_profiles.show_header_logo) and what the site bakes.
 *
 * Writes the shared band_profiles row and uploads a logo of its own, which it
 * pins as the website logo — so a single-file project (header-logo in
 * playwright.config.ts). afterAll puts the switch and the pin back, deletes the
 * logo and rebuilds, so the served header ends as it started.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'

test.use({ storageState: anonymousVisitor() })

interface Profile { name: string; show_header_logo: boolean; website_logo_id: number | null }

async function readProfile(request: APIRequestContext): Promise<Profile> {
  const res = await request.get('/api/band-profile')
  if (!res.ok()) throw new Error(`GET /api/band-profile → ${res.status()}`)
  return (await res.json()).data
}

async function saveProfile(request: APIRequestContext, data: Partial<Profile>): Promise<void> {
  const res = await request.put('/api/band-profile', { headers: adminHeaders(), data })
  if (!res.ok()) throw new Error(`PUT /api/band-profile → ${res.status()} ${await res.text()}`)
}

const headerHeight = async (page: Page) => (await page.locator('.ss-header').boundingBox())!.height

test.describe.serial('Public header logo', () => {
  failOnPageError()

  let original: Profile
  let logo: { id: number; url: string } | null = null
  let heightWithName = 0

  test.beforeAll(async ({ request }) => {
    original = await readProfile(request)
    const res = await request.post('/api/band-profile/logos', {
      headers: adminHeaders(),
      multipart: {
        file: { name: 'e2e-header-logo.png', mimeType: 'image/png', buffer: TEST_PNG },
        label: 'E2E header logo',
      },
    })
    if (!res.ok()) throw new Error(`Uploading the logo failed: ${res.status()} ${await res.text()}`)
    logo = (await res.json()).data
    await saveProfile(request, { show_header_logo: false, website_logo_id: logo!.id })
  })

  test.afterAll(async ({ request }) => {
    const failed = await attemptEach([
      () => saveProfile(request, { show_header_logo: original.show_header_logo, website_logo_id: original.website_logo_id }),
      async () => {
        if (!logo) return
        const res = await request.delete(`/api/band-profile/logos/${logo.id}`, { headers: adminHeaders() })
        if (!res.ok()) throw new Error(`Deleting the logo failed: ${res.status()}`)
      },
      () => rebuildAndWait(request, Date.now()),
    ])
    expect(failed).toEqual([])
  })

  test('switched off, the header shows the band name', async ({ request, page }) => {
    await rebuildAndWait(request, Date.now())
    await page.goto(`${WEB}/en/`)
    await expect(page.locator('a.ss-logo')).toHaveText(original.name)
    await expect(page.locator('a.ss-logo img')).toHaveCount(0)
    heightWithName = await headerHeight(page)
  })

  test('the admin switch puts the logo in the header', async ({ browser, baseURL, request, page }) => {
    const adminCtx = await browser.newContext({ storageState: 'e2e/.auth/admin.json', baseURL })
    try {
      const admin = await adminCtx.newPage()
      await admin.goto('/admin/band-profile')

      // An edit left unsaved on another tab must survive the switch's refetch.
      const name = admin.locator('input[placeholder="Your band name"]')
      await expect(name).toHaveValue(original.name)
      await name.fill(`${original.name} unsaved`)

      await admin.getByRole('tab', { name: 'Logo' }).click()
      const toggle = admin.getByTestId('header-logo-switch')
      await expect(toggle).not.toBeChecked()
      await toggle.click()
      await expect(admin.locator('[data-sonner-toast]').last()).toContainText('The logo will show')
      await expect(toggle).toBeChecked()
      await expect(admin.getByTestId('header-logo-missing')).toHaveCount(0)

      await admin.getByRole('tab', { name: 'Bio' }).click()
      await expect(name).toHaveValue(`${original.name} unsaved`)
    } finally {
      await adminCtx.close()
    }
    expect((await readProfile(request)).show_header_logo).toBe(true)

    await rebuildAndWait(request, Date.now())
    for (const path of ['/en/', '/pl/']) {
      await page.goto(`${WEB}${path}`)
      // Named by its alt text, so the home link reads the same as before.
      const link = page.locator('.ss-header').getByRole('link', { name: original.name, exact: true })
      await expect(link).toHaveAttribute('href', path.replace(/\/$/, ''))
      await expect(link.locator('img')).toHaveAttribute('src', logo!.url)
      await expect(link).toHaveText('')
    }
    expect(await headerHeight(page)).toBe(heightWithName)
  })

  test('switching it off again brings the name back', async ({ browser, baseURL, request, page }) => {
    const adminCtx = await browser.newContext({ storageState: 'e2e/.auth/admin.json', baseURL })
    try {
      const admin = await adminCtx.newPage()
      await admin.goto('/admin/band-profile')
      await admin.getByRole('tab', { name: 'Logo' }).click()
      const toggle = admin.getByTestId('header-logo-switch')
      await expect(toggle).toBeChecked()
      await toggle.click()
      await expect(admin.locator('[data-sonner-toast]').last()).toContainText('will show the band name')
    } finally {
      await adminCtx.close()
    }

    await rebuildAndWait(request, Date.now())
    await page.goto(`${WEB}/en/`)
    await expect(page.locator('a.ss-logo')).toHaveText(original.name)
    await expect(page.locator('a.ss-logo img')).toHaveCount(0)
  })
})
