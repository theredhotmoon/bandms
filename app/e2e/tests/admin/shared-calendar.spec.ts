import { test, expect } from '@playwright/test'
import { adminHeaders } from '../../fixtures/admin-api'

/**
 * The band-wide shared calendar: one iCal address, set on the Band Calendar
 * page, that counts beside each member's own calendar.
 *
 * Writes one site setting that only this spec touches, so it runs in the
 * normal pool; the value it found is put back in afterAll. The address is
 * fictitious — the backend fetching it and getting no iCal is harmless.
 */
test.use({ storageState: 'e2e/.auth/admin.json' })

const URL = 'https://calendar.google.com/calendar/ical/e2e-shared/private-e2e/basic.ics'

let original: string | null = null

test.beforeAll(async ({ request }) => {
  const res = await request.get('/api/band-profile/calendar/shared', { headers: adminHeaders() })
  expect(res.ok()).toBeTruthy()
  original = ((await res.json()) as { data: { url: string | null } }).data.url
})

test.afterAll(async ({ request }) => {
  await request.put('/api/band-profile/calendar/shared', { headers: adminHeaders(), data: { url: original } })
})

test.describe('Admin — shared band calendar', () => {
  test('saves the address, shows it in the legend, and clears it again', async ({ page, request }) => {
    await request.put('/api/band-profile/calendar/shared', { headers: adminHeaders(), data: { url: null } })

    await page.goto('/admin/band-calendar')
    const input = page.getByTestId('shared-calendar-url')
    const save = page.getByTestId('shared-calendar-save')
    await expect(input).toHaveValue('')
    await expect(page.getByTestId('legend-shared')).toHaveCount(0)
    await expect(save).toBeDisabled()

    await input.fill(URL)
    await save.click()
    await expect(page.getByTestId('legend-shared')).toBeVisible()
    await expect(save).toBeDisabled()

    // Survives a reload: it was stored, not just held in the form.
    await page.reload()
    await expect(page.getByTestId('shared-calendar-url')).toHaveValue(URL)

    // Never on the public members list, which the site builds from.
    const members = await request.get('/api/band-profile/members')
    expect(await members.text()).not.toContain('private-e2e')

    await page.getByTestId('shared-calendar-url').fill('')
    await page.getByTestId('shared-calendar-save').click()
    await expect(page.getByTestId('legend-shared')).toHaveCount(0)
  })
})
