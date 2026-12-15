import { test, expect } from '@playwright/test'
import { adminHeaders, TEST_PNG } from '../../fixtures/admin-api'

test.use({ storageState: 'e2e/.auth/admin.json' })

/**
 * Photo Albums → an album's title per language, its "Show in public gallery"
 * switch, and the gallery order set by moving rows in the album list.
 *
 * Seeds two albums of its own and deletes them after. The order test never
 * lets its save reach the server: it answers PUT /api/albums/reorder itself
 * and asserts what the page sent. The order is one list shared by every
 * album, so a real save here would reshuffle the dev database's gallery
 * under every spec running beside it. The real save is covered end to end by
 * public/album-gallery.spec.ts, which restores the order it found.
 */
const API = process.env.E2E_API_URL ?? 'http://localhost:8081'

test.describe.serial('Admin Photos — album titles, gallery switch and order', () => {
  const stamp = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`
  const ids: number[] = []

  test.beforeAll(async ({ request }) => {
    test.setTimeout(240_000)
    // Two albums: the second created is the newest, so it lists first.
    for (const n of ['One', 'Two']) {
      const res = await request.post(`${API}/api/albums/batch`, {
        headers: adminHeaders(),
        timeout: 90_000,
        multipart: {
          'title[en]': `E2E Order ${n} ${stamp}`,
          'title[pl]': `E2E Kolejność ${n} ${stamp}`,
          'files[]': { name: 'a.png', mimeType: 'image/png', buffer: TEST_PNG },
          'captions[]': '',
        },
      })
      expect(res.status(), await res.text()).toBe(201)
      ids.push((await res.json()).data.id)
    }
  })

  test.afterAll(async ({ request }) => {
    for (const id of ids) await request.delete(`${API}/api/albums/${id}`, { headers: adminHeaders() })
  })

  const rowOf = (page: import('@playwright/test').Page, n: string) =>
    page.getByTestId('album-row').filter({ hasText: new RegExp(`E2E (Order|Kolejność) ${n} ${stamp}`) })

  test('editing an album saves both titles and switches it out of the gallery', async ({ page, request }) => {
    await page.goto('/admin/photos')
    await rowOf(page, 'One').getByRole('button', { name: 'Edit' }).click()

    const modal = page.locator('.modal-overlay')
    await expect(modal.getByTestId('trans-input-album.title-en')).toHaveValue(`E2E Order One ${stamp}`)
    await expect(modal.getByTestId('trans-input-album.title-pl')).toHaveValue(`E2E Kolejność One ${stamp}`)

    await modal.getByTestId('trans-input-album.title-pl').fill(`E2E Kolejność Jeden ${stamp}`)
    const toggle = modal.getByTestId('album-show-in-gallery')
    await expect(toggle).toBeChecked()
    await toggle.uncheck()

    const saved = page.waitForResponse(r => r.url().endsWith(`/api/albums/${ids[0]}`) && r.request().method() === 'PUT')
    await modal.getByRole('button', { name: /save/i }).click()
    expect((await saved).status()).toBe(200)

    const album = (await (await request.get(`${API}/api/albums/${ids[0]}`)).json()).data
    expect(album.translations.title).toEqual({ en: `E2E Order One ${stamp}`, pl: `E2E Kolejność Jeden ${stamp}` })
    expect(album.show_in_gallery).toBe(false)

    await expect(page.getByTestId('album-row').filter({ hasText: new RegExp(`E2E (Order One|Kolejność Jeden) ${stamp}`) })
      .getByTestId('album-not-in-gallery')).toBeVisible()
  })

  test('moving an album with the keyboard and saving sends the new gallery order', async ({ page }) => {
    let sent: number[] | null = null
    await page.route('**/api/albums/reorder', async (route) => {
      sent = (route.request().postDataJSON() as { ids: number[] }).ids
      // Answer as the API would: the list, in the order given.
      const list = (await (await route.fetch({ url: `${API}/api/albums`, method: 'GET', headers: { Accept: 'application/json' } })).json()).data as { id: number }[]
      const byId = new Map(list.map(a => [a.id, a]))
      await route.fulfill({ json: { data: sent.map(id => byId.get(id)).filter(Boolean) } })
    })

    await page.goto('/admin/photos')
    await expect(rowOf(page, 'Two')).toBeVisible()
    await expect(rowOf(page, '(One|Jeden)')).toBeVisible()
    const order = async () => (await page.getByTestId('album-row').allTextContents())
      .map(text => (text.includes(`One ${stamp}`) || text.includes(`Jeden ${stamp}`) ? 'one' : text.includes(`Two ${stamp}`) ? 'two' : null))
      .filter(Boolean)
    // Newest first.
    expect(await order()).toEqual(['two', 'one'])
    await expect(page.getByTestId('album-order-bar')).toHaveCount(0)

    // Up arrow on One's handle, as many times as it takes to pass Two (an
    // album another spec created meanwhile may sit between them).
    const handle = rowOf(page, '(One|Jeden)').getByTestId('album-drag-handle')
    await handle.focus()
    for (let i = 0; i < 10 && (await order())[0] !== 'one'; i++) await page.keyboard.press('ArrowUp')
    expect(await order()).toEqual(['one', 'two'])
    // Focus stays on the moved album's handle.
    await expect(rowOf(page, '(One|Jeden)').getByTestId('album-drag-handle')).toBeFocused()

    await page.getByTestId('album-order-save').click()
    await expect(page.getByTestId('album-order-bar')).toHaveCount(0)

    expect(sent).not.toBeNull()
    expect(sent!.indexOf(ids[0])).toBeLessThan(sent!.indexOf(ids[1]))
  })

  test('dragging a handle with the mouse moves the row', async ({ page }) => {
    let calls = 0
    await page.route('**/api/albums/reorder', route => { calls++; return route.abort() })

    await page.goto('/admin/photos')
    await expect(rowOf(page, 'Two')).toBeVisible()
    await expect(rowOf(page, '(One|Jeden)')).toBeVisible()
    const isOne = (text: string) => text.includes(`One ${stamp}`) || text.includes(`Jeden ${stamp}`)
    const oneIndex = async () => (await page.getByTestId('album-row').allTextContents()).findIndex(isOne)
    const before = await oneIndex()
    expect(before).toBeGreaterThan(0)

    // Drag One's handle onto the very first row.
    await rowOf(page, '(One|Jeden)').getByTestId('album-drag-handle')
      .dragTo(page.getByTestId('album-row').first())
    await expect.poll(oneIndex).toBe(0)
    await expect(page.getByTestId('album-order-bar')).toBeVisible()

    // Nothing is saved until Save; discard to leave the shared order alone.
    await page.getByTestId('album-order-bar').getByRole('button', { name: 'Discard' }).click()
    await expect.poll(oneIndex).toBe(before)
    expect(calls).toBe(0)
  })

  test('Discard puts the list back without saving', async ({ page }) => {
    let calls = 0
    await page.route('**/api/albums/reorder', route => { calls++; return route.abort() })

    await page.goto('/admin/photos')
    await expect(rowOf(page, 'Two')).toBeVisible()
    const two = rowOf(page, 'Two').getByTestId('album-drag-handle')
    await two.focus()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByTestId('album-order-bar')).toBeVisible()

    await page.getByTestId('album-order-bar').getByRole('button', { name: 'Discard' }).click()
    await expect(page.getByTestId('album-order-bar')).toHaveCount(0)
    expect(calls).toBe(0)
  })
})
