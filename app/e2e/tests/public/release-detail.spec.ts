import { anonymousVisitor } from '../../fixtures/visitor'
import { test, expect } from '@playwright/test'
import { failOnPageError } from '../../fixtures/page-errors'
import { hydrated, removeCatalogue, seedCatalogue, type Catalogue } from '../../fixtures/releases'

/**
 * The release detail page.
 *
 * This is the page the Music PR missed: its discography linked straight here
 * while it was still on the pre-theme layout, so a visitor crossed from a 2-Tone
 * page to an unported one in one click. These specs check the port and, more
 * usefully, that the seam is closed — that arriving from the Music page lands on
 * a page built the same way.
 *
 * Over a catalogue of its own (fixtures/releases.ts), so nothing here skips on
 * missing data. It switches the releases module, so it runs in the chain of
 * specs that do (playwright.config.ts), never in the parallel pool.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'

test.use({ storageState: anonymousVisitor() })

test.describe.serial('Release detail page', () => {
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
    await page.goto(`${WEB}${music.path}/${music.newest.id}`)
  })

  test('renders the hero with breadcrumb, meta and title', async ({ page }) => {
    await expect(page.locator('h1.rd-h1')).toHaveText(music.newest.title)
    await expect(page.locator('.rd-crumb a')).toHaveText(/\S/)
    await expect(page.locator('.rd-kicker')).toContainText('9999')
    await expect(page.locator('.rd-artist')).toHaveText(/\S/)
  })

  test('a release titled in Polish only shows that title on its English page', async ({ page }) => {
    await page.goto(`${WEB}${music.path}/${music.oldest.id}`)

    await expect(page.locator('h1.rd-h1')).toHaveText(music.oldest.title)
    await expect(page.locator('.rd-crumb-cur')).toHaveText(music.oldest.title)
    await expect(page).toHaveTitle(new RegExp(music.oldest.title))
  })

  test('the breadcrumb goes back to the Music page', async ({ page }) => {
    await page.locator('.rd-crumb a').click()

    await expect(page.locator('.mu-featured-title')).toHaveText(music.newest.title, { timeout: 8000 })
  })

  test('carries no pre-theme layout classes in the rendered output', async ({ page }) => {
    // Scoped to <main>: this asserts about the page, not the site chrome.
    // Footer.astro is still on the old layout — a separate gap, tracked in
    // TODO.md — and judging it here would fail this spec for someone else's file.
    const stray = await page.evaluate(() => {
      const bad = /\b(?:max-w-4xl|font-black|text-3xl|text-4xl|accent-line)\b|\b(?:text|bg|border)-(?:zinc|gray|neutral)-\d{2,3}\b/
      return [...document.querySelectorAll('main [class]')]
        .map((el) => el.getAttribute('class') ?? '')
        .filter((c) => bad.test(c))
    })
    expect(stray).toEqual([])
  })

  test('shows the tracklist in order, numbered, a missing duration included', async ({ page }) => {
    const rows = page.locator('.tl-row')
    await expect(rows).toHaveCount(3)
    await expect(rows.locator('.tl-n')).toHaveText(['01', '02', '03'])
    await expect(rows.locator('.tl-title')).toContainText(music.newest.tracks)
    // Durations are right-aligned in monospace, so a missing one must not
    // collapse the row: the cell is there, empty.
    await expect(rows.locator('.tl-dur')).toHaveText(['3:21', '', '4:05'])
  })

  test('lyrics stay scoped to this release', async ({ page }) => {
    // The Music page pools lyrics across the catalogue; a detail page must
    // not. The older release has a song with lyrics, so a leak would show.
    await expect(page.locator('.ly-pick-title')).toHaveText(music.newest.songs)
    await expect(page.locator('.ly-pick-release')).toHaveText([music.newest.title, music.newest.title])
  })

  test('the tracklist lyrics button selects that song', async ({ page }) => {
    await hydrated(page, '.tl-lyric')
    await hydrated(page, '.ly-pick')

    // The last song: the sheet already opens on the first.
    const song = music.newest.songs[1]
    await expect(page.locator('.ly-sheet-title')).not.toHaveText(song)
    await page.locator('.tl-row').filter({ hasText: song }).locator('.tl-lyric').click()
    await expect(page.locator('.ly-sheet-title')).toHaveText(song)
  })

  test('platform links open safely', async ({ page }) => {
    const links = page.locator('.rd-plat, .rd-cta')
    await expect(links.first()).toBeVisible()

    for (const link of await links.all()) {
      await expect(link).toHaveAttribute('href', /^https?:\/\//)
      await expect(link).toHaveAttribute('target', '_blank')
      await expect(link).toHaveAttribute('rel', /noopener/)
    }
  })

  test('the Music page discography links here and lands on a ported page', async ({ page }) => {
    await page.goto(`${WEB}${music.path}`)
    await hydrated(page, '.dg-toggle')

    const card = page.locator('.dg-card').filter({ hasText: music.older.title })
    await card.locator('.dg-toggle').click()
    await card.locator('.dg-detail').click()

    // The seam this spec exists for: arriving from Music must land on the new layout.
    await expect(page.locator('.rd-hero .rd-h1')).toHaveText(music.older.title, { timeout: 8000 })
  })

  test('the legacy unlocalised route still works', async ({ page }) => {
    const res = await page.goto(`${WEB}/releases/${music.newest.id}`)
    expect(res?.status()).toBeLessThan(400)
    await expect(page.locator('h1.rd-h1')).toHaveText(music.newest.title)
  })

  test('every internal link resolves', async ({ request, page }) => {
    const hrefs = await page.locator('main a[href^="/"]').evaluateAll((els) =>
      [...new Set(els.map((el) => (el as HTMLAnchorElement).getAttribute('href') ?? ''))].filter(Boolean),
    )
    expect(hrefs).toContain(music.path)

    for (const href of hrefs) {
      if (href.startsWith('/storage/')) continue
      const res = await request.get(`${WEB}${href}`)
      expect(res.status(), `${href} should not 404`).toBeLessThan(400)
    }
  })
})
