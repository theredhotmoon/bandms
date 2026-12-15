import { anonymousVisitor } from '../../fixtures/visitor'
import { test, expect } from '@playwright/test'
import { failOnPageError } from '../../fixtures/page-errors'
import { adminHeaders, postRequiredFields, rebuildAndWait, moduleSectionSlug, TEST_PNG } from '../../fixtures/admin-api'

/**
 * A news post linked to a photo album (admin → Link to… → Photo albums):
 * the post shows the album as a card, the card opens the album's own page,
 * that page's photos open in the lightbox, and the album page links back to
 * the post under "See also".
 *
 * Seeds a published album with two photos and a published post, a show, a
 * release and a merch item linking it, rebuilds the public site, checks, then deletes them
 * and rebuilds. The Gallery, News, Shows, Releases and Merch modules are switched
 * on for the run when they are off
 * (the dev database has had Gallery off), and back off afterwards — a spec
 * that skips whenever a module happens to be off proves nothing.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'
const API = process.env.E2E_API_URL ?? 'http://localhost:8081'

test.use({ storageState: anonymousVisitor() })

/** Wait for the island holding `selector` to hydrate (see gallery.spec.ts). */
async function hydrated(page: import('@playwright/test').Page, selector: string) {
  await page.locator(selector).first().scrollIntoViewIfNeeded()
  await page.waitForFunction(
    (sel) => {
      const island = document.querySelector(sel)?.closest('astro-island')
      return Boolean(island) && !island!.hasAttribute('ssr')
    },
    selector,
    { timeout: 10_000 },
  )
}

test.describe.serial('Public — albums linked from a post, show, release and merch', () => {
  failOnPageError()

  const stamp = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`
  const albumTitle = `E2E Linked Album ${stamp}`
  const postTitle = `E2E Album Post ${stamp}`
  let albumId: number | null = null
  let albumSlug = ''
  let postId: number | null = null
  let postSlug = ''
  let photosSection: string | null = null
  let postsSection: string | null = null
  let venueId: number | null = null
  let concertId: number | null = null
  let concertSlug = ''
  let releaseId: number | null = null
  let release2Id: number | null = null
  let concertsSection: string | null = null
  let releasesSection: string | null = null
  let merchId: number | null = null
  let merch2Id: number | null = null
  // A second album only one post links: its "See also" holds a single card.
  let loneAlbumId: number | null = null
  let loneAlbumSlug = ''
  let lonePostId: number | null = null
  // …and a tag only it carries, so the gallery's filter can leave it alone.
  let loneTagId: number | null = null
  const loneTagName = `E2E Lone ${stamp}`
  let merchSlug = ''
  let merchSection: string | null = null
  const enabledByUs: string[] = []

  test.beforeAll(async ({ request }) => {
    test.setTimeout(300_000)
    const modules = (await (await request.get(`${API}/api/admin/modules`, { headers: adminHeaders() })).json())
      .data as { slug: string; enabled: boolean }[]
    for (const slug of ['photos', 'posts', 'concerts', 'releases', 'merch']) {
      if (modules.find(m => m.slug === slug)?.enabled === false) {
        const on = await request.put(`${API}/api/admin/modules/${slug}`, { headers: adminHeaders(), data: { enabled: true } })
        expect(on.ok(), await on.text()).toBeTruthy()
        enabledByUs.push(slug)
      }
    }
    photosSection = await moduleSectionSlug(request, 'photos', 'en', API)
    postsSection = await moduleSectionSlug(request, 'posts', 'en', API)
    concertsSection = await moduleSectionSlug(request, 'concerts', 'en', API)
    releasesSection = await moduleSectionSlug(request, 'releases', 'en', API)
    merchSection = await moduleSectionSlug(request, 'merch', 'en', API)

    const album = await request.post(`${API}/api/albums/batch`, {
      headers: adminHeaders(),
      timeout: 90_000,
      multipart: {
        title: albumTitle,
        published_at: new Date(Date.now() - 86_400_000).toISOString().slice(0, 16),
        'files[]': { name: 'a.png', mimeType: 'image/png', buffer: TEST_PNG },
        'captions[]': 'first',
      },
    })
    expect(album.status(), await album.text()).toBe(201)
    albumId = (await album.json()).data.id
    albumSlug = (await album.json()).data.slug
    const more = await request.post(`${API}/api/albums/${albumId}/photos`, {
      headers: adminHeaders(),
      timeout: 90_000,
      multipart: { 'files[]': { name: 'b.png', mimeType: 'image/png', buffer: TEST_PNG }, 'captions[]': 'second' },
    })
    expect(more.ok(), await more.text()).toBeTruthy()

    const post = await request.post(`${API}/api/posts`, {
      headers: adminHeaders(),
      data: {
        ...(await postRequiredFields(request, API)),
        title: { en: postTitle },
        published_at: new Date(Date.now() - 3_600_000).toISOString().slice(0, 16),
        album_ids: [albumId],
      },
    })
    expect(post.status(), await post.text()).toBe(201)
    postId = (await post.json()).data.id
    postSlug = (await post.json()).data.translations?.slug?.en ?? (await post.json()).data.slug

    // Its own venue: a borrowed one's cleanup cascades to this show mid-run.
    const venue = await request.post(`${API}/api/venues`, { headers: adminHeaders(), data: { name: `E2E Album Venue ${stamp}` } })
    expect(venue.status(), await venue.text()).toBe(201)
    venueId = (await venue.json()).data.id
    const concert = await request.post(`${API}/api/concerts`, {
      headers: adminHeaders(),
      data: { venue_id: venueId, date: '2096-06-06', name: { en: `E2E Album Gig ${stamp}` }, album_ids: [albumId] },
    })
    expect(concert.status(), await concert.text()).toBe(201)
    concertId = (await concert.json()).data.id
    concertSlug = (await concert.json()).data.slug
    const release = await request.post(`${API}/api/releases`, {
      headers: adminHeaders(),
      data: { title: { en: `E2E Album Release ${stamp}` }, type: 'LP', release_date: '2025-06-06', album_ids: [albumId] },
    })
    expect(release.status(), await release.text()).toBe(201)
    releaseId = (await release.json()).data.id
    // A second, so the home page's Music block always has columns to measure.
    const release2 = await request.post(`${API}/api/releases`, {
      headers: adminHeaders(),
      data: { title: { en: `E2E Album Release B ${stamp}` }, type: 'EP', release_date: '2025-06-07' },
    })
    expect(release2.status(), await release2.text()).toBe(201)
    release2Id = (await release2.json()).data.id
    const merch = await request.post(`${API}/api/shop`, {
      headers: adminHeaders(),
      data: {
        name: `E2E Album Shirt ${stamp}`, type: 'apparel', is_available: true,
        prices: [{ currency: 'PLN', amount: 50 }], album_ids: [albumId],
      },
    })
    expect(merch.status(), await merch.text()).toBe(201)
    merchId = (await merch.json()).data.id
    merchSlug = (await merch.json()).data.slug
    // A second, so the shop page always has columns to measure.
    const merch2 = await request.post(`${API}/api/shop`, {
      headers: adminHeaders(),
      data: { name: `E2E Album Mug ${stamp}`, type: 'accessory', is_available: true, prices: [{ currency: 'PLN', amount: 30 }] },
    })
    expect(merch2.status(), await merch2.text()).toBe(201)
    merch2Id = (await merch2.json()).data.id

    const tag = await request.post(`${API}/api/tags`, { headers: adminHeaders(), data: { name: { en: loneTagName } } })
    expect(tag.status(), await tag.text()).toBe(201)
    loneTagId = (await tag.json()).data.id
    const lone = await request.post(`${API}/api/albums/batch`, {
      headers: adminHeaders(),
      timeout: 90_000,
      multipart: {
        title: `E2E Lone Album ${stamp}`,
        published_at: new Date(Date.now() - 86_400_000).toISOString().slice(0, 16),
        'files[]': { name: 'c.png', mimeType: 'image/png', buffer: TEST_PNG },
        'captions[]': 'only',
        'tag_ids[]': String(loneTagId),
      },
    })
    expect(lone.status(), await lone.text()).toBe(201)
    loneAlbumId = (await lone.json()).data.id
    loneAlbumSlug = (await lone.json()).data.slug
    const lonePost = await request.post(`${API}/api/posts`, {
      headers: adminHeaders(),
      data: {
        ...(await postRequiredFields(request, API)),
        title: { en: `E2E Lone Album Post ${stamp}` },
        published_at: new Date(Date.now() - 3_600_000).toISOString().slice(0, 16),
        album_ids: [loneAlbumId],
      },
    })
    expect(lonePost.status(), await lonePost.text()).toBe(201)
    lonePostId = (await lonePost.json()).data.id

    await rebuildAndWait(request, Date.now(), API)
  })

  test.afterAll(async ({ request }) => {
    test.setTimeout(240_000)
    if (postId !== null) await request.delete(`${API}/api/posts/${postId}`, { headers: adminHeaders() })
    if (concertId !== null) await request.delete(`${API}/api/concerts/${concertId}`, { headers: adminHeaders() })
    if (venueId !== null) await request.delete(`${API}/api/venues/${venueId}`, { headers: adminHeaders() })
    if (releaseId !== null) await request.delete(`${API}/api/releases/${releaseId}`, { headers: adminHeaders() })
    if (release2Id !== null) await request.delete(`${API}/api/releases/${release2Id}`, { headers: adminHeaders() })
    if (merchId !== null) await request.delete(`${API}/api/shop/${merchId}`, { headers: adminHeaders() })
    if (merch2Id !== null) await request.delete(`${API}/api/shop/${merch2Id}`, { headers: adminHeaders() })
    if (lonePostId !== null) await request.delete(`${API}/api/posts/${lonePostId}`, { headers: adminHeaders() })
    if (loneAlbumId !== null) await request.delete(`${API}/api/albums/${loneAlbumId}`, { headers: adminHeaders() })
    if (loneTagId !== null) await request.delete(`${API}/api/tags/${loneTagId}`, { headers: adminHeaders() })
    if (albumId !== null) await request.delete(`${API}/api/albums/${albumId}`, { headers: adminHeaders() })
    for (const slug of enabledByUs) {
      await request.put(`${API}/api/admin/modules/${slug}`, { headers: adminHeaders(), data: { enabled: false } })
    }
    await rebuildAndWait(request, Date.now(), API)
  })

  test('the post shows the album as a card leading to its page', async ({ page }) => {
    await page.goto(`${WEB}/en/${postsSection}/${postSlug}`)

    const cards = page.getByTestId('linked-albums').getByTestId('linked-album-card')
    await expect(cards).toHaveCount(1)
    await expect(cards.first()).toContainText(albumTitle)
    await expect(cards.first()).toContainText('2')
    await expect(cards.first()).toHaveAttribute('href', `/en/${photosSection}/${albumSlug}`)

    // A lone album fills the reading column rather than half of it…
    const section = page.getByTestId('linked-albums')
    const grid = (await section.locator('ul').boundingBox())!
    const card = (await cards.first().boundingBox())!
    expect(card.width).toBeGreaterThan(grid.width - 2)
    // …and the "Photos" heading keeps its distance from the text above it.
    const gap = await section.evaluate(el => parseFloat(getComputedStyle(el.parentElement!).marginTop))
    expect(gap).toBeGreaterThanOrEqual(48)

    await cards.first().click()
    await expect(page).toHaveURL(new RegExp(`/en/${photosSection}/${albumSlug}/?$`))
    await expect(page.getByRole('heading', { level: 1, name: albumTitle })).toBeVisible()
  })

  for (const where of ['show', 'release'] as const) {
    test(`a ${where} linking one album shows it full width, spaced from the section above`, async ({ page }) => {
      await page.goto(where === 'show'
        ? `${WEB}/en/${concertsSection}/${concertSlug}`
        : `${WEB}/en/${releasesSection}/${releaseId}`)

      const section = page.getByTestId('linked-albums')
      const cards = section.getByTestId('linked-album-card')
      await expect(cards).toHaveCount(1)
      await expect(cards.first()).toHaveAttribute('href', `/en/${photosSection}/${albumSlug}`)

      const grid = (await section.locator('ul').boundingBox())!
      const card = (await cards.first().boundingBox())!
      expect(card.width).toBeGreaterThan(grid.width - 2)
      // Full page width, yet the cover stays within the screen.
      expect((await section.locator('.ac-cover').boundingBox())!.height).toBeLessThanOrEqual(520)
      // The cap crops the cover; it must not narrow it inside a wide card.
      expect((await section.locator('.ac-cover').boundingBox())!.width).toBeGreaterThan(card.width - 8)
      const gap = await section.evaluate(el => parseFloat(getComputedStyle(el).paddingTop))
      expect(gap).toBeGreaterThanOrEqual(48)
    })
  }

  test('a merch item linking one album shows it full width, spaced from the details above', async ({ page }) => {
    await page.goto(`${WEB}/en/${merchSection}/${merchSlug}`)

    const section = page.getByTestId('linked-albums')
    const cards = section.getByTestId('linked-album-card')
    await expect(cards).toHaveCount(1)
    await expect(cards.first()).toHaveAttribute('href', `/en/${photosSection}/${albumSlug}`)

    const grid = (await section.locator('ul').boundingBox())!
    const card = (await cards.first().boundingBox())!
    expect(card.width).toBeGreaterThan(grid.width - 2)
    expect((await section.locator('.ac-cover').boundingBox())!.height).toBeLessThanOrEqual(520)
    // The cap crops the cover; it must not narrow it inside a wide card.
    expect((await section.locator('.ac-cover').boundingBox())!.width).toBeGreaterThan(card.width - 8)
    // Merch spaces the section from outside (it sits in the page's own box).
    const gap = await section.evaluate(el => parseFloat(getComputedStyle(el.parentElement!).marginTop))
    expect(gap).toBeGreaterThanOrEqual(48)
  })

  test('the album page opens its photos in the lightbox', async ({ page }) => {
    await page.goto(`${WEB}/en/${photosSection}/${albumSlug}`)
    await hydrated(page, '.ap-thumb')

    await page.getByRole('button', { name: 'Open photo 1' }).click()
    const dialog = page.getByTestId('album-lightbox')
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('aria-label', albumTitle)
    const counter = page.getByTestId('album-lightbox-counter')
    await expect(counter).toHaveText('1 / 2')

    await dialog.getByRole('button', { name: 'Next photo' }).click()
    await expect(counter).toHaveText('2 / 2')
    await expect(dialog).toContainText('second')

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    // Focus goes back to the photo that opened it.
    await expect(page.getByRole('button', { name: 'Open photo 1' })).toBeFocused()
  })

  test('the album page links back to the post, and to the gallery', async ({ page }) => {
    await page.goto(`${WEB}/en/${photosSection}/${albumSlug}`)

    const also = page.getByTestId('album-see-also')
    await expect(also).toBeVisible()
    const link = also.getByRole('link', { name: new RegExp(postTitle) })
    await expect(link).toHaveAttribute('href', `/en/${postsSection}/${postSlug}`)

    await expect(page.getByTestId('album-back')).toHaveAttribute('href', `/en/${photosSection}`)

    // Four links (post, show, release, merch) share the row in columns.
    const cards = also.locator('li')
    await expect(cards).toHaveCount(4)
    const list = (await also.locator('ul').boundingBox())!
    expect((await cards.first().boundingBox())!.width).toBeLessThan(list.width / 2)
  })

  test('an album only one post links shows that link full width under "See also"', async ({ page }) => {
    await page.goto(`${WEB}/en/${photosSection}/${loneAlbumSlug}`)

    const also = page.getByTestId('album-see-also')
    const cards = also.locator('li')
    await expect(cards).toHaveCount(1)
    const list = (await also.locator('ul').boundingBox())!
    expect((await cards.first().boundingBox())!.width).toBeGreaterThan(list.width - 2)
  })

  test('the gallery shows a lone album full width, and several in columns', async ({ page }) => {
    await page.goto(`${WEB}/en/${photosSection}`)
    await hydrated(page, '.gb-chip')
    const grid = page.locator('#gallery-grid')
    const cards = page.getByTestId('gallery-album-card')

    // This run seeded two albums, so "All" lays them out in columns.
    const all = (await grid.boundingBox())!
    expect((await cards.first().boundingBox())!.width).toBeLessThan(all.width / 1.5)

    // The lone album's own tag leaves it the only card: it fills the row.
    await page.locator('.gb-chip', { hasText: loneTagName }).click()
    await expect(cards).toHaveCount(1)
    const one = (await grid.boundingBox())!
    expect((await cards.first().boundingBox())!.width).toBeGreaterThan(one.width - 2)
    expect((await cards.first().locator('.gb-cover').boundingBox())!.height).toBeLessThanOrEqual(520)
    expect((await cards.first().locator('.gb-cover').boundingBox())!.width)
      .toBeGreaterThan((await cards.first().boundingBox())!.width - 8)

    // On a phone every card is full width already; the lone one keeps the
    // regular 240px cover rather than shrinking to a narrow 16:9.
    await page.setViewportSize({ width: 375, height: 800 })
    expect((await cards.first().locator('.gb-cover').boundingBox())!.height).toBeGreaterThanOrEqual(239)
  })

  test('several releases share the home page music block in columns', async ({ page }) => {
    await page.goto(`${WEB}/en`)
    const grid = page.getByTestId('home-releases')
    const cards = grid.locator('.release-card')
    // This run adds two releases, so there are always columns to measure.
    expect(await cards.count()).toBeGreaterThanOrEqual(2)
    await expect(grid).not.toHaveClass(/releases-grid--single/)
    const box = (await grid.boundingBox())!
    expect((await cards.first().boundingBox())!.width).toBeLessThan(box.width / 1.5)
  })

  // A lone product fills the row, laid out sideways (verified against a
  // one-product API stub: the shop's own products cannot be cut to one
  // here). This pins the other half: several stay in columns.
  test('several products share the shop grid in columns', async ({ page }) => {
    await page.goto(`${WEB}/en/${merchSection}`)
    const grid = page.locator('#merch-grid')
    const cards = grid.getByTestId('merch-card')
    expect(await cards.count()).toBeGreaterThanOrEqual(2)

    await expect(grid).not.toHaveClass(/merch-grid--single/)
    const box = (await grid.boundingBox())!
    expect((await cards.first().boundingBox())!.width).toBeLessThan(box.width / 1.5)
  })

  test('the gallery card opens the album page', async ({ page }) => {
    await page.goto(`${WEB}/en/${photosSection}`)

    const card = page.getByTestId('gallery-album-card').filter({ hasText: albumTitle })
    await expect(card).toHaveAttribute('href', `/en/${photosSection}/${albumSlug}`)
  })
})
