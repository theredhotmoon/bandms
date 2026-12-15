import { test, expect, expectToast, confirmDelete } from '../../fixtures/test-base'
import { adminHeaders, TEST_PNG } from '../../fixtures/admin-api'

test.use({ storageState: 'e2e/.auth/admin.json' })

/**
 * The album the action and photo-grid tests work on: their own, seeded per
 * worker and deleted after. They used to take the list's first row — and
 * new albums go to the top of the list (the gallery's order), so that was
 * often an album another spec was creating or deleting at the same moment,
 * or one of the band's own, whose photo the "remove photo" test deletes.
 */
const OWN_ALBUM = `e2e-photos-spec-${Date.now()}${Math.random().toString(36).slice(2, 6)}`

function seedOwnAlbum(): void {
  let id: number | null = null
  test.beforeAll(async ({ request }) => {
    const res = await request.post('/api/albums/batch', {
      headers: adminHeaders(),
      timeout: 90_000,
      multipart: {
        title: OWN_ALBUM,
        'files[]': { name: 'e2e.png', mimeType: 'image/png', buffer: TEST_PNG },
        'captions[]': '',
      },
    })
    if (!res.ok()) throw new Error(`Seeding the album failed: ${res.status()} ${await res.text()}`)
    id = ((await res.json()) as { data: { id: number } }).data.id
    // Three photos, so removing one in a test still leaves a grid.
    for (let i = 0; i < 2; i++) {
      const more = await request.post(`/api/albums/${id}/photos`, {
        headers: adminHeaders(),
        timeout: 90_000,
        multipart: { 'files[]': { name: 'e2e.png', mimeType: 'image/png', buffer: TEST_PNG }, 'captions[]': '' },
      })
      if (!more.ok()) throw new Error(`Adding a photo failed: ${more.status()}`)
    }
  })
  test.afterAll(async ({ request }) => {
    if (id !== null) await request.delete(`/api/albums/${id}`, { headers: adminHeaders() })
  })
}

const ownRows = (page: import('@playwright/test').Page) => page.locator('tbody tr').filter({ hasText: OWN_ALBUM })

// ---------------------------------------------------------------------------
// Read-only / structural tests
// ---------------------------------------------------------------------------

test.describe('Admin Photos — page structure', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/admin/photos')
    await page.waitForLoadState('networkidle')
  })

  test('page loads and shows "Photo Albums" heading', async ({ page }) => {
    await expect(page.locator('h1')).toContainText('Photo Albums')
  })

  test('"+ New Album" button is visible', async ({ page }) => {
    await expect(page.getByRole('button', { name: '+ New Album' })).toBeVisible()
  })

  test('table or empty-state is shown — no error banner visible', async ({ page }) => {
    const tableOrEmpty = page.locator('table, .table-card')
    await expect(tableOrEmpty.first()).toBeVisible()
    await expect(page.getByText('Failed to load albums.')).not.toBeVisible()
  })

  test('empty state: shows "No albums yet." when there are no albums', async ({ page }) => {
    const hasRows = await page.locator('tbody tr').count()
    if (hasRows > 0) {
      test.skip(true, 'Albums exist — skipping empty-state assertion')
    }
    await expect(page.getByText('No albums yet.')).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// New Album modal tests
// ---------------------------------------------------------------------------

test.describe('Admin Photos — new album modal', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/admin/photos')
    await page.waitForLoadState('networkidle')
  })

  test('opens "New Photo Album" modal via "+ New Album" button', async ({ page }) => {
    await page.getByRole('button', { name: '+ New Album' }).click()
    await expect(page.locator('.modal-overlay')).toBeVisible()
    await expect(page.locator('.modal-overlay').getByText('New Photo Album')).toBeVisible()
  })

  test('closes modal via Cancel button inside BatchPhotoUpload', async ({ page }) => {
    await page.getByRole('button', { name: '+ New Album' }).click()
    await expect(page.locator('.modal-overlay')).toBeVisible()

    await page.locator('.modal-overlay').getByRole('button', { name: /cancel/i }).click()
    await expect(page.locator('.modal-overlay')).not.toBeVisible()
  })

  test('closes modal via X close button', async ({ page }) => {
    await page.getByRole('button', { name: '+ New Album' }).click()
    await expect(page.locator('.modal-overlay')).toBeVisible()

    await page.locator('.modal-overlay button[aria-label="Close"]').click()
    await expect(page.locator('.modal-overlay')).not.toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// Album-level actions — requires at least one album to exist
// ---------------------------------------------------------------------------

test.describe('Admin Photos — album actions', () => {
  seedOwnAlbum()

  test.beforeEach(async ({ page }) => {
    await page.goto('/admin/photos')
    await page.waitForLoadState('networkidle')
  })

  test('edit album: modal opens with "Edit album" title', async ({ page }) => {
    const rows = ownRows(page)
    const count = await rows.count()
    test.skip(count === 0, 'No albums — skipping edit test')

    await rows.first().getByRole('button', { name: 'Edit' }).click()

    await expect(page.locator('.modal-overlay')).toBeVisible()
    await expect(page.locator('.modal-overlay').getByText('Edit album')).toBeVisible()
    // The title is one row per language; at least one is filled. Which one
    // is the band's call (an album may be titled in Polish only), so no row
    // is picked by position.
    const filled = await page.locator('.modal-overlay [data-field-key="album.title"] input').evaluateAll(
      (els) => els.filter((el) => (el as HTMLInputElement).value.trim() !== '').length,
    )
    expect(filled).toBeGreaterThan(0)
  })

  test('edit album: save shows "Album updated" toast', async ({ page }) => {
    const rows = ownRows(page)
    const count = await rows.count()
    test.skip(count === 0, 'No albums — skipping edit toast test')

    await rows.first().getByRole('button', { name: 'Edit' }).click()
    await expect(page.locator('.modal-overlay')).toBeVisible()

    // Append a space to a filled title row to make a minimal change (the API
    // trims it, so the album is left as it was).
    const inputs = await page.locator('.modal-overlay [data-field-key="album.title"] input').all()
    let target = inputs[0]
    for (const input of inputs) if ((await input.inputValue()).trim() !== '') { target = input; break }
    await target.fill((await target.inputValue()).trim() + ' ')

    await page.locator('.modal-overlay').getByRole('button', { name: /save/i }).click()

    await expectToast(page, 'Album updated')
    await expect(page.locator('.modal-overlay')).not.toBeVisible()
  })

  test('edit album: cancel keeps modal closed without saving', async ({ page }) => {
    const rows = ownRows(page)
    const count = await rows.count()
    test.skip(count === 0, 'No albums — skipping cancel test')

    await rows.first().getByRole('button', { name: 'Edit' }).click()
    await expect(page.locator('.modal-overlay')).toBeVisible()

    await page.locator('.modal-overlay').getByRole('button', { name: /cancel/i }).click()
    await expect(page.locator('.modal-overlay')).not.toBeVisible()
  })

  test('edit album: empty title shows validation error', async ({ page }) => {
    const rows = ownRows(page)
    const count = await rows.count()
    test.skip(count === 0, 'No albums — skipping validation test')

    await rows.first().getByRole('button', { name: 'Edit' }).click()
    await expect(page.locator('.modal-overlay')).toBeVisible()

    // Every language blank: the band's first language's row becomes required.
    const titleInputs = page.locator('.modal-overlay [data-field-key="album.title"] input')
    for (const input of await titleInputs.all()) await input.clear()
    const titleInput = page.locator('.modal-overlay [data-field-key="album.title"] input[required]')

    await page.locator('.modal-overlay').getByRole('button', { name: /save/i }).click()

    // Either HTML5 native validation or a .field-error element must appear
    const isNativeInvalid = await titleInput.evaluate(
      (el) => !(el as HTMLInputElement).validity.valid,
    )
    if (!isNativeInvalid) {
      await expect(
        page.locator('.modal-overlay .field-error').first(),
      ).toBeVisible()
    } else {
      expect(isNativeInvalid).toBe(true)
    }

    // Modal must remain open
    await expect(page.locator('.modal-overlay')).toBeVisible()
  })

  test('delete album: ConfirmDialog appears on Delete click', async ({ page }) => {
    const rows = ownRows(page)
    const count = await rows.count()
    test.skip(count === 0, 'No albums — skipping delete dialog test')

    await rows.first().getByRole('button', { name: 'Delete' }).click()

    await expect(page.getByText('Confirm deletion')).toBeVisible()

    // Cancel — do not actually delete
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByText('Confirm deletion')).not.toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// Photo grid modal — tests for managing photos inside an album
// ---------------------------------------------------------------------------

test.describe('Admin Photos — photo grid inside album', () => {
  seedOwnAlbum()

  test.beforeEach(async ({ page }) => {
    await page.goto('/admin/photos')
    await page.waitForLoadState('networkidle')
  })

  test('clicking photo count button opens photo grid modal', async ({ page }) => {
    const rows = ownRows(page)
    const count = await rows.count()
    test.skip(count === 0, 'No albums — skipping photo grid test')

    const photoCountBtn = rows.first().locator('.photo-count-btn')
    await expect(photoCountBtn).toBeVisible()
    await photoCountBtn.click()

    await expect(page.locator('.modal-overlay')).toBeVisible()
    // Modal title matches the album title (or at least a modal is open)
    const modal = page.locator('.modal-overlay')
    await expect(modal).toBeVisible()
  })

  test('photo grid shows photos or "No photos in this album." message', async ({ page }) => {
    const rows = ownRows(page)
    const count = await rows.count()
    test.skip(count === 0, 'No albums — skipping photo grid content test')

    await rows.first().locator('.photo-count-btn').click()
    await expect(page.locator('.modal-overlay')).toBeVisible()

    const photosGrid = page.locator('.photos-grid')
    await expect(photosGrid).toBeVisible()

    const photoItems = photosGrid.locator('.photo-item')
    const photoCount = await photoItems.count()

    if (photoCount === 0) {
      await expect(page.getByText('No photos in this album.')).toBeVisible()
    } else {
      await expect(photoItems.first()).toBeVisible()
    }
  })

  test('EPK toggle (★) on a photo shows toast', async ({ page }) => {
    const rows = ownRows(page)
    const count = await rows.count()
    test.skip(count === 0, 'No albums — skipping EPK toggle test')

    await rows.first().locator('.photo-count-btn').click()
    await expect(page.locator('.modal-overlay')).toBeVisible()

    const photosGrid = page.locator('.photos-grid')
    const photoItems = photosGrid.locator('.photo-item')
    const photoCount = await photoItems.count()
    test.skip(photoCount === 0, 'No photos in album — skipping EPK toggle test')

    const epkBtn = photoItems.first().locator('.photo-epk')
    await expect(epkBtn).toBeVisible()
    await epkBtn.click()

    // Toast shows either "Added to EPK" or "Removed from EPK"
    const toastLocator = page.locator('[data-sonner-toast]')
    await expect(toastLocator).toBeVisible({ timeout: 8000 })
    const toastText = await toastLocator.textContent()
    expect(toastText?.toLowerCase()).toMatch(/epk/)
  })

  test('remove photo (✕) button triggers delete without ConfirmDialog', async ({ page }) => {
    const rows = ownRows(page)
    const count = await rows.count()
    test.skip(count === 0, 'No albums — skipping photo remove test')

    await rows.first().locator('.photo-count-btn').click()
    await expect(page.locator('.modal-overlay')).toBeVisible()

    const photosGrid = page.locator('.photos-grid')
    const photoItems = photosGrid.locator('.photo-item')
    const photoCount = await photoItems.count()
    test.skip(photoCount === 0, 'No photos in album — skipping photo remove test')

    const removeBtn = photoItems.first().locator('.photo-remove')
    await expect(removeBtn).toBeVisible()
    await removeBtn.click()

    // Photo removal shows "Photo removed" toast (no ConfirmDialog — direct delete)
    await expectToast(page, 'Photo removed')
  })

  test('reorder hint is shown when photos exist', async ({ page }) => {
    const rows = ownRows(page)
    const count = await rows.count()
    test.skip(count === 0, 'No albums — skipping reorder hint test')

    await rows.first().locator('.photo-count-btn').click()
    await expect(page.locator('.modal-overlay')).toBeVisible()

    const photosGrid = page.locator('.photos-grid')
    const photoItems = photosGrid.locator('.photo-item')
    const photoCount = await photoItems.count()
    test.skip(photoCount === 0, 'No photos in album — skipping reorder hint test')

    await expect(page.getByText('Drag photos to reorder')).toBeVisible()
  })

  test('closing photo grid modal hides it', async ({ page }) => {
    const rows = ownRows(page)
    const count = await rows.count()
    test.skip(count === 0, 'No albums — skipping modal close test')

    await rows.first().locator('.photo-count-btn').click()
    const modal = page.locator('.modal-overlay')
    await expect(modal).toBeVisible()

    await modal.locator('button[aria-label="Close"]').click()
    await expect(modal).not.toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// Serial CRUD flow — delete album end-to-end
// ---------------------------------------------------------------------------

test.describe.configure({ mode: 'serial' })

// This used to delete "the last album", whichever it was, and skip when there
// were none. On the seeded dev DB there were none, so it never ran — and the
// first time it met real albums (a prod pull) it deleted one of the band's,
// which no restore brings back. It now seeds its own through the API and
// deletes that one row through the UI.
test.describe('Admin Photos — album delete flow (serial)', () => {
  const ALBUM_TITLE = `e2e-album-${Date.now()}`
  let albumId: number | null = null

  test.beforeAll(async ({ request }) => {
    const res = await request.post('/api/albums/batch', {
      headers: adminHeaders(),
      multipart: {
        title: ALBUM_TITLE,
        'files[]': { name: 'e2e.png', mimeType: 'image/png', buffer: TEST_PNG },
      },
    })
    if (!res.ok()) throw new Error(`Seeding the album failed: ${res.status()} ${await res.text()}`)
    albumId = ((await res.json()) as { data: { id: number } }).data.id
  })

  // Only reached if the test did not get as far as deleting it.
  test.afterAll(async ({ request }) => {
    if (albumId === null) return
    await request.delete(`/api/albums/${albumId}`, { headers: adminHeaders() })
  })

  test.beforeEach(async ({ page }) => {
    await page.goto('/admin/photos')
    await page.waitForLoadState('networkidle')
  })

  test('delete album: confirm → "Album deleted" toast and row removed', async ({ page }) => {
    const row = page.locator('tbody tr').filter({ hasText: ALBUM_TITLE })
    await expect(row).toHaveCount(1)

    await row.getByRole('button', { name: 'Delete' }).click()

    // The row's own Delete button is still on the page behind the dialog, so
    // the confirming click must be scoped to the dialog.
    await expect(page.getByText('Confirm deletion')).toBeVisible()
    await confirmDelete(page)

    await expectToast(page, 'Album deleted')
    await expect(page.locator('tbody tr').filter({ hasText: ALBUM_TITLE })).toHaveCount(0)
    albumId = null
  })
})
