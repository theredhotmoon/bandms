import { anonymousVisitor } from '../../fixtures/visitor'
import { test, expect } from '@playwright/test'
import { failOnPageError } from '../../fixtures/page-errors'
import { adminHeaders, rebuildAndWait, moduleSectionSlug, TEST_PNG } from '../../fixtures/admin-api'

/**
 * The public Gallery honours what the band set in Photo Albums:
 * - the album titles in the page's own language;
 * - "Show in public gallery" off leaves an album out of the listing, while
 *   its own page is still built (posts and shows link to it);
 * - the order the band saved, not the date order.
 *
 * Seeds three published albums and saves a gallery order that puts them
 * first, rebuilds, checks, then deletes them, puts back the order it found
 * and rebuilds again. The Gallery module is switched on for the run when it
 * is off, and back off afterwards.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'
const API = process.env.E2E_API_URL ?? 'http://localhost:8081'

test.use({ storageState: anonymousVisitor() })

type Seeded = { id: number; slug: string; en: string; pl: string }

test.describe.serial('Public — gallery visibility, titles per language and order', () => {
  failOnPageError()

  const stamp = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`
  const albums: Record<'first' | 'hidden' | 'second', Seeded | null> = { first: null, hidden: null, second: null }
  let originalOrder: number[] = []
  let sectionEn: string | null = null
  let sectionPl: string | null = null
  let enabledByUs = false

  async function seed(request: import('@playwright/test').APIRequestContext, key: string, taken: string, show: boolean): Promise<Seeded> {
    const en = `E2E Gallery ${key} ${stamp}`
    const pl = `E2E Galeria ${key} ${stamp}`
    const res = await request.post(`${API}/api/albums/batch`, {
      headers: adminHeaders(),
      timeout: 90_000,
      multipart: {
        'title[en]': en,
        'title[pl]': pl,
        taken_at: taken,
        published_at: new Date(Date.now() - 86_400_000).toISOString().slice(0, 16),
        show_in_gallery: show ? '1' : '0',
        'files[]': { name: 'a.png', mimeType: 'image/png', buffer: TEST_PNG },
        'captions[]': '',
      },
    })
    expect(res.status(), await res.text()).toBe(201)
    const data = (await res.json()).data
    return { id: data.id, slug: data.slug, en, pl }
  }

  test.beforeAll(async ({ request }) => {
    test.setTimeout(300_000)
    const modules = (await (await request.get(`${API}/api/admin/modules`, { headers: adminHeaders() })).json())
      .data as { slug: string; enabled: boolean }[]
    if (modules.find(m => m.slug === 'photos')?.enabled === false) {
      const on = await request.put(`${API}/api/admin/modules/photos`, { headers: adminHeaders(), data: { enabled: true } })
      expect(on.ok(), await on.text()).toBeTruthy()
      enabledByUs = true
    }
    sectionEn = await moduleSectionSlug(request, 'photos', 'en', API)
    sectionPl = await moduleSectionSlug(request, 'photos', 'pl', API)

    originalOrder = ((await (await request.get(`${API}/api/albums`)).json()).data as { id: number }[]).map(a => a.id)

    // "first" is the OLDER album: the saved order, not the date, must put it first.
    albums.first = await seed(request, 'first', '2001-01-01T12:00', true)
    albums.hidden = await seed(request, 'hidden', '2002-01-01T12:00', false)
    albums.second = await seed(request, 'second', '2003-01-01T12:00', true)

    const order = await request.put(`${API}/api/albums/reorder`, {
      headers: adminHeaders(),
      data: { ids: [albums.first.id, albums.second.id, albums.hidden.id] },
    })
    expect(order.ok(), await order.text()).toBeTruthy()

    await rebuildAndWait(request, Date.now(), API)
  })

  test.afterAll(async ({ request }) => {
    test.setTimeout(240_000)
    for (const a of Object.values(albums)) {
      if (a) await request.delete(`${API}/api/albums/${a.id}`, { headers: adminHeaders() })
    }
    // Put back the order this spec found. An album another spec made since
    // is not in the list and keeps its place after these.
    const live = new Set(((await (await request.get(`${API}/api/albums`)).json()).data as { id: number }[]).map(a => a.id))
    const restore = originalOrder.filter(id => live.has(id))
    if (restore.length) await request.put(`${API}/api/albums/reorder`, { headers: adminHeaders(), data: { ids: restore } })
    if (enabledByUs) {
      await request.put(`${API}/api/admin/modules/photos`, { headers: adminHeaders(), data: { enabled: false } })
    }
    await rebuildAndWait(request, Date.now(), API)
  })

  test('the gallery lists the albums in the saved order and leaves out the hidden one', async ({ page }) => {
    await page.goto(`${WEB}/en/${sectionEn}`)

    const titles = (await page.locator('.gb-card .gb-title').allTextContents()).map(t => t.trim())
    const ours = titles.filter(t => t.endsWith(stamp))
    expect(ours).toEqual([albums.first!.en, albums.second!.en])
  })

  test('the Polish gallery shows the Polish titles', async ({ page }) => {
    await page.goto(`${WEB}/pl/${sectionPl}`)

    const titles = (await page.locator('.gb-card .gb-title').allTextContents()).map(t => t.trim())
    expect(titles.filter(t => t.endsWith(stamp))).toEqual([albums.first!.pl, albums.second!.pl])
  })

  test('an album left out of the gallery still has its own page', async ({ page }) => {
    const res = await page.goto(`${WEB}/en/${sectionEn}/${albums.hidden!.slug}`)
    expect(res?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(albums.hidden!.en)
  })
})
