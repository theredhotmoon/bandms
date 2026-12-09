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
  for (const s of shapes) {
    // Square tile → square cells; tile as tall as the strip → exactly two rows.
    expect(s.tileW, `${s.cls}: tile ${s.tileW}x${s.tileH}`).toBe(s.tileH)
    expect(s.tileH, `${s.cls}: tile ${s.tileH}px tall in a ${s.height}px strip`).toBe(s.height)
  }
}

test.describe('Public — checker strips are chessboards', () => {
  failOnPageError()

  test('homepage', async ({ page }) => {
    await page.goto(`${WEB}/en/`)
    await expectSquareChecks(page, true)
  })

  for (const module of ['about', 'concerts', 'posts', 'contact'] as const) {
    test(`${module} page`, async ({ page, request }) => {
      const slug = await moduleSectionSlug(request, module, 'en')
      test.skip(slug === null, `${module} is switched off on this instance`)
      await page.goto(`${WEB}/en/${slug}`)
      await expectSquareChecks(page, false)
    })
  }
})
