import { test, expect } from '@playwright/test'

/**
 * The shared-calendar instructions on the Band Calendar page.
 *
 * The calendar itself lives in Google; what the band needs from the admin is
 * the "how to join" sheet beside the view that reads it. This pins that the
 * panel is there, starts folded, and opens to the member steps and the
 * admin's link to Band Members — not the wording, which is the band's.
 */
test.use({ storageState: 'e2e/.auth/admin.json' })

test.describe('Admin — Band Calendar how-to', () => {
  test('folds open to the member steps and the admin notes', async ({ page }) => {
    await page.goto('/admin/band-calendar')

    const howto = page.getByTestId('calendar-howto')
    await expect(howto).toBeVisible()
    await expect(howto).not.toHaveAttribute('open', '')
    await expect(page.getByTestId('calendar-howto-step').first()).toBeHidden()

    await howto.locator('summary').click()
    await expect(howto).toHaveAttribute('open', '')

    const steps = page.getByTestId('calendar-howto-step')
    await expect(steps).toHaveCount(4)
    for (const step of await steps.all()) {
      await expect(step).toBeVisible()
      // A missing catalogue key renders as its own path.
      await expect(step).not.toContainText('band.calendar.howto')
    }
    // The owner address survives vue-i18n's linked-message syntax.
    await expect(howto).toContainText('skankingstorks@gmail.com')
    await expect(howto.locator('strong')).toBeVisible()
  })
})
