import { test, expect, type APIRequestContext } from '@playwright/test'
import { adminHeaders } from '../../fixtures/admin-api'

/**
 * Shop → Shipping: the countries Stripe offers a fan for a merch address.
 * Checkout reads the list at the moment of payment, so this is a live setting
 * on a shared row — the spec puts back whatever it found.
 */
test.use({ storageState: 'e2e/.auth/admin.json' })

async function read(request: APIRequestContext): Promise<string[]> {
  const res = await request.get('/api/shop-shipping-countries', { headers: adminHeaders() })
  expect(res.ok(), 'reading the shipping countries').toBe(true)
  return (await res.json()).countries
}

test('adds a country, refuses one Stripe cannot ship to, and removes one', async ({ page, request }) => {
  const original = await read(request)
  // A country rarely on the list, so the spec is about its own change.
  const added = original.includes('IS') ? 'FO' : 'IS'

  try {
    await page.goto('/admin/shop')
    await page.getByTestId('shop-shipping').click()

    const modal = page.getByTestId('shipping-countries')
    await expect(modal.locator('.ship-chip')).toHaveCount(original.length)
    const save = modal.getByTestId('shipping-countries-save')
    await expect(save).toBeDisabled()

    // A real country Stripe does not ship to: refused in place, the list
    // untouched (one such code would stop every merch checkout).
    await modal.getByTestId('shipping-country-input').fill('ir')
    await modal.getByTestId('shipping-country-add').click()
    await expect(modal.getByText('Not a country the payment page can ship to, or already on the list.')).toBeVisible()
    await expect(modal.locator('.ship-chip')).toHaveCount(original.length)

    await modal.getByTestId('shipping-country-input').fill(added.toLowerCase())
    await modal.getByTestId('shipping-country-input').press('Enter')
    await expect(modal.locator(`.ship-chip[data-code="${added}"]`)).toBeVisible()

    const removed = original[0]
    await modal.locator(`.ship-chip[data-code="${removed}"] .ship-chip-rm`).click()

    await save.click()
    await expect(modal).toBeHidden()

    const expected = [...original.slice(1), added]
    await expect.poll(() => read(request)).toEqual(expected)

    // Reopening shows what was saved.
    await page.getByTestId('shop-shipping').click()
    await expect(modal.locator(`.ship-chip[data-code="${added}"]`)).toBeVisible()
    await expect(modal.locator(`.ship-chip[data-code="${removed}"]`)).toHaveCount(0)
  } finally {
    const res = await request.put('/api/shop-shipping-countries', { headers: adminHeaders(), data: { countries: original } })
    expect(res.ok(), 'restoring the shipping countries').toBe(true)
  }
})
