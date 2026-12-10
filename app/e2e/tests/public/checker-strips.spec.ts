import { test, expect, type Page } from '@playwright/test'
import { anonymousVisitor } from '../../fixtures/visitor'
import { failOnPageError } from '../../fixtures/page-errors'
import { moduleSectionSlug } from '../../fixtures/admin-api'

/**
 * Every two-tone checker strip is a real chessboard: two rows of square cells.
 *
 * A repeating-conic-gradient tile is a 2x2 board, so a strip draws squares
 * only when its tile is a square as tall as the strip. Each strip set its own
 * tile by hand (28x28, 29x14, 31x16, 32x14...), which drew a single row of
 * blocks on the homepage and squashed bricks elsewhere. Nothing failed: a
 * build has no opinion on how a gradient looks.
 *
 * Every strip carries `data-checker-strip` — the inline ones on the homepage
 * and sections, and the theme's section-divider slot (About, Contact, the
 * footer — only under a theme that fills that slot). Read-only: it writes
 * nothing, so it runs in the pool; a concurrent rebuild by home-marquee keeps
 * serving the previous build (#263), which has its strips too.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'

test.use({ storageState: anonymousVisitor() })

/**
 * `required`: the homepage's strips are its own markup, so they exist under
 * any theme. A section page's come only from the theme's section-divider
 * slot, which the base theme leaves empty — there, none is not a failure.
 */
async function expectSquareChecks(page: Page, required: boolean) {
  const strips = page.locator('[data-checker-strip]')
  const count = await strips.count()
  if (required) expect(count, 'no checker strips on this page').toBeGreaterThan(0)
  test.skip(count === 0, 'this theme draws no section-divider strips here')

  const shapes = await strips.evaluateAll((els) =>
    els.map((el) => {
      const [w, h] = getComputedStyle(el).backgroundSize.split(' ').map(parseFloat)
      return { cls: el.className, tileW: w, tileH: h, height: el.getBoundingClientRect().height }
    }),
  )
  // Every strip is the same, token-sized height: two rows of big squares,
  // not the 7px ones a 14px strip draws.
  const token = await page.evaluate(() =>
    parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--checker-strip')))
  expect(token, '--checker-strip').toBeGreaterThanOrEqual(24)
  for (const s of shapes) {
    expect(s.height, `${s.cls}: strip height`).toBe(token)
    // Square tile → square cells; tile as tall as the strip → exactly two rows.
    expect(s.tileW, `${s.cls}: tile ${s.tileW}x${s.tileH}`).toBe(s.tileH)
    expect(s.tileH, `${s.cls}: tile ${s.tileH}px tall in a ${s.height}px strip`).toBe(s.height)
  }
}

/**
 * No two strips touch on screen. Compared by position, not by DOM: the ones
 * that met were not siblings — the homepage's last strip and the footer's,
 * which hangs off the footer's top edge in a different parent.
 */
async function expectNoStackedStrips(page: Page) {
  const stacked = await page.locator('[data-checker-strip]').evaluateAll((els) => {
    const boxes = els
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.height > 0)
      .sort((a, b) => a.top - b.top)
    const touching: string[] = []
    for (let i = 1; i < boxes.length; i++) {
      if (Math.abs(boxes[i].top - boxes[i - 1].bottom) < 1) touching.push(`${boxes[i - 1].bottom}px`)
    }
    return touching
  })
  expect(stacked, `strips meeting at y=${stacked.join(', ')}`).toEqual([])
}

test.describe('Public — checker strips are chessboards', () => {
  failOnPageError()

  test('homepage', async ({ page }) => {
    await page.goto(`${WEB}/en/`)
    await expectSquareChecks(page, true)
  })

  // Each strip closes the section above it. When a section has nothing to
  // show (no releases yet, no posts), its strip must go with it: two strips
  // touching read as four rows of checks, where the design has two.
  test('homepage never stacks two strips', async ({ page }) => {
    await page.goto(`${WEB}/en/`)
    await expectNoStackedStrips(page)
  })

  // Phones and portrait tablets get smaller checks: the token drops below the
  // desktop size, every strip follows it, each is still a two-row board, and
  // none touch.
  for (const [device, width, height] of [['phone', 390, 844], ['tablet', 820, 1180]] as const) {
    test(`${device}s draw smaller squares, still two rows`, async ({ page }) => {
      await page.goto(`${WEB}/en/`)
      const token = () => page.evaluate(() =>
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--checker-strip')))
      const desktop = await token()

      await page.setViewportSize({ width, height })
      const small = await token()
      expect(small, `--checker-strip on a ${device}`).toBeLessThan(desktop)

      const shapes = await page.locator('[data-checker-strip]').evaluateAll((els) => els.map((el) => {
        const [w, h] = getComputedStyle(el).backgroundSize.split(' ').map(parseFloat)
        return { cls: el.className, tileW: w, tileH: h, height: el.getBoundingClientRect().height }
      }))
      expect(shapes.length).toBeGreaterThan(0)
      for (const s of shapes) {
        expect(s.height, `${s.cls}: strip height`).toBe(small)
        expect(s.tileW, `${s.cls}: tile ${s.tileW}x${s.tileH}`).toBe(s.tileH)
        expect(s.tileH, `${s.cls}: tile vs strip`).toBe(s.height)
      }
      await expectNoStackedStrips(page)
    })
  }

  for (const module of ['about', 'concerts', 'posts', 'contact'] as const) {
    test(`${module} page`, async ({ page, request }) => {
      const slug = await moduleSectionSlug(request, module, 'en')
      test.skip(slug === null, `${module} is switched off on this instance`)
      await page.goto(`${WEB}/en/${slug}`)
      await expectNoStackedStrips(page)
      await expectSquareChecks(page, false)
    })
  }
})
