import { test, expect } from '@playwright/test'
import { adminToken, TEST_PNG } from '../../fixtures/admin-api'

test.use({ storageState: 'e2e/.auth/admin.json' })

/**
 * Album slugs are one translated bag (translated-slug series, table 2), and
 * the title is one too: each locale's slug follows that locale's title, and
 * either can be typed by hand.
 *
 * photos.spec.ts never uploads an album — every album case there skips on an
 * empty dev database — so without this the upload path the series rewrote
 * (multipart `slug[<locale>]`, the auto-follow flag) had no coverage at all.
 */



test('uploading an album saves a title per language, their slugs, and the gallery switch', async ({ page, request, baseURL }) => {
  // A batch upload stores the file and creates the photo row server-side; on a
  // loaded dev machine that answered in ~26 s, past the 30 s default.
  test.setTimeout(120_000)

  const stamp = Date.now()
  const title = `E2E Album ${stamp}`
  let albumId: number | null = null

  try {
    await page.goto('/admin/photos')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: '+ New Album' }).click()

    await page.getByTestId('trans-input-album.title-en').fill(title)
    await page.getByTestId('trans-input-album.title-pl').fill(`Album testowy ${stamp}`)
    // Each locale's slug follows its own title.
    await expect(page.locator('.slug-row[data-locale="en"] input')).toHaveValue(`e2e-album-${stamp}`)
    await expect(page.locator('.slug-row[data-locale="pl"] input')).toHaveValue(`album-testowy-${stamp}`)

    // A hand-typed slug wins over the title.
    await page.locator('.slug-row[data-locale="pl"] input').fill(`album-pl-${stamp}`)

    // On by default; switched off, the album is created out of the gallery.
    const toggle = page.getByTestId('album-show-in-gallery')
    await expect(toggle).toBeChecked()
    await toggle.uncheck()

    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'probe.png', mimeType: 'image/png', buffer: TEST_PNG,
    })

    const saved = page.waitForResponse(
      r => r.url().endsWith('/api/albums/batch') && r.request().method() === 'POST',
      { timeout: 90_000 },
    )
    await page.getByRole('button', { name: /Create album/ }).click()
    const response = await saved
    expect(response.status(), await response.text()).toBe(201)
    const body = (await response.json()).data
    albumId = body.id

    // The default locale went as null (auto) and the API generated it from the
    // English title; the Polish one went as typed.
    expect(body.slug).toBe(`e2e-album-${stamp}`)
    expect(body.translations.slug).toEqual({ en: `e2e-album-${stamp}`, pl: `album-pl-${stamp}` })
    expect(body.translations.title).toEqual({ en: title, pl: `Album testowy ${stamp}` })
    expect(body.show_in_gallery).toBe(false)

    // The list marks it as left out of the gallery.
    // Its title shows in the admin's content language — either one.
    const row = page.getByTestId('album-row').filter({ hasText: new RegExp(`${title}|Album testowy ${stamp}`) })
    await expect(row.getByTestId('album-not-in-gallery')).toBeVisible()
  } finally {
    // If the response never arrived the album may still have been created —
    // find it by title rather than leave it in the shared dev database.
    const headers = { Accept: 'application/json', Authorization: `Bearer ${adminToken()}` }
    if (albumId === null) {
      const list = (await (await request.get(`${baseURL}/api/albums`, { headers })).json()).data as { id: number; title: string }[]
      albumId = list.find(a => a.title === title)?.id ?? null
    }
    if (albumId !== null) {
      const res = await request.delete(`${baseURL}/api/albums/${albumId}`, { headers })
      expect(res.ok(), `cleanup delete failed with ${res.status()}`).toBeTruthy()
    }
  }
})
