import { anonymousVisitor } from '../../fixtures/visitor'
import { test, expect } from '@playwright/test'
import { failOnPageError } from '../../fixtures/page-errors'

/**
 * The header's cart icon belongs to the shop: switching the merch module off
 * in /admin/website-modules must take it away along with the Shop nav link.
 * It used to be rendered unconditionally, so a site with no shop still showed
 * a cart that opened an empty drawer.
 *
 * The header writes the build's own answer to "is the shop on?" as
 * `data-shop`, and the cart must agree with it. Reading the state from the
 * served page, not the live API, matters: the API can be ahead of the baked
 * site (clips-surfaces.spec.ts flips merch on for its run, and a slug edit or
 * a switch waits for a rebuild), so comparing with it would race. Inferring
 * it from the Shop nav link was the first cut, and review caught that the
 * nav also follows `module_order`, which the cart does not.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'

test.use({ storageState: anonymousVisitor() })

test.describe('Header cart icon', () => {
  failOnPageError()

  test('shows exactly when the build has the shop on', async ({ page }) => {
    await page.goto(`${WEB}/en`)

    const header = page.locator('header.ss-header')
    await expect(header).toHaveAttribute('data-shop', /^(on|off)$/)
    const shopOn = (await header.getAttribute('data-shop')) === 'on'

    // Located by island rather than test id, so a build from before the gate
    // existed fails here too. The drawer is the shop's as well.
    const cart = page.getByTestId('cart-icon')
    const islands = page.locator('astro-island[component-url*="/CartIcon."], astro-island[component-url*="/CartDrawer."]')
    if (shopOn) {
      await expect(cart).toBeVisible()
      await expect(islands).toHaveCount(2)
    } else {
      await expect(islands).toHaveCount(0)
    }
  })
})
