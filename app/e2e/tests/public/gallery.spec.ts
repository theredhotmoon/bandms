import { anonymousVisitor } from '../../fixtures/visitor'
import { test, expect, type Locator, type Page } from '@playwright/test'
import { failOnPageError } from '../../fixtures/page-errors'
import { hydrated } from '../../fixtures/releases'
import { removeGallery, seedGallery, type Gallery, type SeededAlbum } from '../../fixtures/gallery'

/**
 * The Gallery page on the public Astro site, and the lightbox on the album
 * pages it leads to.
 *
 * Seeds its own albums (fixtures/gallery.ts) and asserts on those: the page
 * also lists the band's. It switches the photos module on when it is off, so
 * it runs in a chained project of its own — see playwright.config.ts.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'

test.use({ storageState: anonymousVisitor() })

test.describe.serial('Gallery page', () => {
  failOnPageError()

  let gallery: Gallery

  test.beforeAll(async ({ request }) => {
    test.setTimeout(120_000) // rebuildAndWait adds its own budget on top
    gallery = await seedGallery(request)
  })

  test.afterAll(async ({ request }) => {
    test.setTimeout(60_000)
    await removeGallery(request)
  })

  const cardOf = (page: Page, album: SeededAlbum): Locator => page.locator('.gb-card').filter({ hasText: album.title })

  test('renders the hero and album cards', async ({ page }) => {
    await page.goto(WEB + gallery.path)

    await expect(page.locator('h1.ph-title')).toHaveText(gallery.copy.title)
    for (const album of [gallery.several, gallery.single]) {
      await expect(cardOf(page, album)).toBeVisible()
      await expect(cardOf(page, album).locator('.gb-title')).toHaveText(album.title)
    }
  })

  test('each card shows its photo count', async ({ page }) => {
    await page.goto(WEB + gallery.path)

    // "3 photos" and "1 photo", unless the band reworded them.
    await expect(cardOf(page, gallery.several).locator('.gb-count')).toHaveText(gallery.copy.count(3))
    await expect(cardOf(page, gallery.single).locator('.gb-count')).toHaveText(gallery.copy.count(1))

    // A zero would mean a card leading to an empty album, the band's included.
    for (const count of await page.locator('.gb-count').allTextContents()) {
      expect(count.trim()).toMatch(/^[1-9]\d*\b/)
    }
  })

  test('the category filter narrows the grid', async ({ page }) => {
    await page.goto(WEB + gallery.path)
    await hydrated(page, '.gb-chip')

    const cards = page.locator('.gb-card')
    const total = await cards.count()
    const chip = page.locator('.gb-chip').filter({ hasText: gallery.several.tag })

    await chip.click()
    await expect(chip).toHaveAttribute('aria-pressed', 'true')
    await expect(cards).toHaveCount(1)
    await expect(cardOf(page, gallery.several)).toBeVisible()

    // "All" is synthetic and first.
    await page.locator('.gb-chip').first().click()
    await expect(cards).toHaveCount(total)
  })

  /** Open an album's own page from its gallery card; the lightbox lives there. */
  async function openAlbum(page: Page, album: SeededAlbum): Promise<void> {
    await page.goto(WEB + gallery.path)
    await cardOf(page, album).click()
    await expect(page.getByRole('heading', { level: 1, name: album.title })).toBeVisible()
    await hydrated(page, '.ap-thumb')
  }

  test('a card opens the album page, whose first photo opens the lightbox', async ({ page }) => {
    await openAlbum(page, gallery.single)
    await page.locator('.ap-thumb').first().click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible({ timeout: 8000 })
    await expect(dialog).toHaveAttribute('aria-label', gallery.single.title)
    await expect(dialog.locator('.ap-stage img')).toHaveAttribute('src', /.+/)
    await expect(dialog.locator('.ap-counter')).toHaveText('1 / 1')
    // Nowhere to step to, so no arrows.
    await expect(dialog.locator('.ap-nav')).toHaveCount(0)
  })

  test('lightbox arrows advance and wrap around', async ({ page }) => {
    await openAlbum(page, gallery.several)
    await page.locator('.ap-thumb').first().click()

    const dialog = page.getByRole('dialog')
    const counter = dialog.locator('.ap-counter')
    const next = dialog.getByRole('button', { name: gallery.copy.next })
    const previous = dialog.getByRole('button', { name: gallery.copy.prev })
    await expect(counter).toHaveText('1 / 3')

    await next.click()
    await expect(counter).toHaveText('2 / 3')

    // Stepping back from the first photo wraps to the last, as the design does.
    await previous.click()
    await expect(counter).toHaveText('1 / 3')
    await previous.click()
    await expect(counter).toHaveText('3 / 3')
    await next.click()
    await expect(counter).toHaveText('1 / 3')
  })

  test('arrow keys and Escape drive the lightbox', async ({ page }) => {
    await openAlbum(page, gallery.several)
    await page.locator('.ap-thumb').first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible({ timeout: 8000 })

    await page.keyboard.press('ArrowRight')
    await expect(dialog.locator('.ap-counter')).toHaveText('2 / 3')
    await page.keyboard.press('ArrowLeft')
    await expect(dialog.locator('.ap-counter')).toHaveText('1 / 3')

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden({ timeout: 8000 })
  })

  test('the press-ready badge only appears where a photo is flagged', async ({ page }) => {
    await page.goto(WEB + gallery.path)

    await expect(cardOf(page, gallery.several).locator('.gb-epk')).toHaveText(gallery.copy.pressReady)
    await expect(cardOf(page, gallery.single)).toBeVisible()
    await expect(cardOf(page, gallery.single).locator('.gb-epk')).toHaveCount(0)
  })

  test('scrolling is restored after the lightbox closes', async ({ page }) => {
    await openAlbum(page, gallery.several)

    await page.locator('.ap-thumb').first().click()
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 8000 })
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden({ timeout: 8000 })
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('')
  })
})
