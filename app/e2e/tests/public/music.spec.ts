import { anonymousVisitor } from '../../fixtures/visitor'
import { test, expect } from '@playwright/test'
import { failOnPageError } from '../../fixtures/page-errors'
import { hydrated, removeCatalogue, seedCatalogue, type Catalogue } from '../../fixtures/releases'

/**
 * The Music page on the public Astro site, over a catalogue of its own: see
 * fixtures/releases.ts. Nothing here skips on missing data.
 *
 * It switches the releases module, so it runs in the chain of specs that do
 * (playwright.config.ts), never in the parallel pool.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'

test.use({ storageState: anonymousVisitor() })

test.describe.serial('Music page', () => {
  failOnPageError()

  let music: Catalogue

  test.beforeAll(async ({ request }) => {
    test.setTimeout(240_000)
    music = await seedCatalogue(request)
  })

  test.afterAll(async ({ request }) => {
    test.setTimeout(240_000)
    await removeCatalogue(request)
  })

  test.beforeEach(async ({ page }) => {
    await page.goto(`${WEB}${music.path}`)
  })

  test('renders the hero and features the newest release', async ({ page }) => {
    await expect(page.locator('.ph-title')).toHaveText(/\S/)

    const featured = page.locator('.mu-featured')
    await expect(featured.locator('.mu-featured-title')).toHaveText(music.newest.title)
    await expect(featured.locator('.tl-row')).toHaveCount(music.newest.tracks.length)
  })

  test('the other releases are discography rows, newest first', async ({ page }) => {
    // The last one has a Polish title only, and is listed by it here too.
    const titles = await page.locator('.dg-title').allTextContents()
    expect(titles.slice(0, 2)).toEqual([music.older.title, music.oldest.title])
    expect(titles).not.toContain(music.newest.title)
  })

  test('discography rows expand to a tracklist and collapse again', async ({ page }) => {
    await hydrated(page, '.dg-toggle')
    const card = page.locator('.dg-card').filter({ hasText: music.older.title })
    const toggle = card.locator('.dg-toggle')
    const track = card.locator('.tl-row').filter({ hasText: music.older.songs[0] })

    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(track).toBeHidden()

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(track).toBeVisible()

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(track).toBeHidden()
  })

  test('only one discography row is open at a time', async ({ page }) => {
    await hydrated(page, '.dg-toggle')
    const toggles = page.locator('.dg-toggle')

    await toggles.nth(0).click()
    await expect(toggles.nth(0)).toHaveAttribute('aria-expanded', 'true')

    await toggles.nth(1).click()
    await expect(toggles.nth(1)).toHaveAttribute('aria-expanded', 'true')
    await expect(toggles.nth(0)).toHaveAttribute('aria-expanded', 'false')
  })

  test('the lyrics button on a track selects that song in the sheet', async ({ page }) => {
    await hydrated(page, '.tl-lyric')
    await hydrated(page, '.ly-pick')

    // The closing track, not the first: the sheet opens on the first song, so
    // choosing that one would pass with a dead button.
    const song = music.newest.songs[1]
    const sheet = page.locator('.ly-sheet-title')
    await expect(sheet).not.toHaveText(song)

    // The sheet is the cross-island handoff: the tracklist and the viewer are
    // separate islands talking through a nanostore.
    await page.locator('.mu-featured .tl-row').filter({ hasText: song }).locator('.tl-lyric').click()
    await expect(sheet).toHaveText(song)
  })

  test('only a track with lyrics offers them', async ({ page }) => {
    const row = (title: string) => page.locator('.mu-featured .tl-row').filter({ hasText: title })
    await expect(row(music.newest.tracks[0]).locator('.tl-lyric')).toHaveCount(1)
    await expect(row(music.newest.tracks[1]).locator('.tl-lyric')).toHaveCount(0)
  })

  test('the lyrics picker pools the catalogue and switches songs', async ({ page }) => {
    await hydrated(page, '.ly-pick')
    const pick = (title: string) => page.locator('.ly-pick').filter({ hasText: title })
    const [first, other] = [pick(music.newest.songs[0]), pick(music.older.songs[0])]

    await expect(first).toHaveAttribute('aria-pressed', 'true')
    await expect(other.locator('.ly-pick-release')).toHaveText(music.older.title)

    await other.click()
    await expect(other).toHaveAttribute('aria-pressed', 'true')
    await expect(first).toHaveAttribute('aria-pressed', 'false')
  })

  test('lyrics render as separate verses, not one block', async ({ page }) => {
    // The first song has one blank line, so two verses.
    await expect(page.locator('.ly-sheet .ly-verse')).toHaveText([/First verse\s*second line/, 'Second verse'])
  })

  test('a video card opens the lightbox with an embedded player', async ({ page }) => {
    await hydrated(page, '.vg-card')
    await page.locator('.vg-card').first().locator('.vg-open').click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible({ timeout: 8000 })
    await expect(dialog.locator('iframe')).toHaveAttribute('src', /youtube/)

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })

  test('every platform pill and release link points outward', async ({ page }) => {
    // One pill per platform, though two releases are on Bandcamp.
    await expect(page.locator('.mu-where-pill').filter({ hasText: 'Bandcamp' })).toHaveCount(1)
    await expect(page.locator('.mu-plat')).toHaveCount(2)

    for (const link of await page.locator('.mu-where-pill, .mu-plat').all()) {
      await expect(link).toHaveAttribute('href', /^https?:\/\//)
      await expect(link).toHaveAttribute('target', '_blank')
      await expect(link).toHaveAttribute('rel', /noopener/)
    }
  })

  test('every internal link resolves', async ({ page, request }) => {
    const hrefs = await page.locator('main a[href^="/"]').evaluateAll((els) =>
      [...new Set(els.map((el) => (el as HTMLAnchorElement).getAttribute('href') ?? ''))].filter(Boolean),
    )
    // The two discography rows' detail pages, at least.
    expect(hrefs).toEqual(expect.arrayContaining([music.older.id, music.oldest.id].map(id => `${music.path}/${id}`)))

    for (const href of hrefs) {
      const res = await request.get(`${WEB}${href}`)
      expect(res.status(), `${href} should not 404`).toBeLessThan(400)
    }
  })
})
