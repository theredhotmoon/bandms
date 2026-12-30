import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import { expectToast } from '../../fixtures/test-base'
import {
  createMemberSession,
  deleteMemberSession,
  memberHeaders,
  signInAsMember,
  MEMBERS,
  type MemberSession,
} from '../../fixtures/member-session'

/**
 * `/admin/my-setups` — a musician's own library of rigs, through the real stack
 * as a real `member`. The rider-confirmation banner is the one stubbed part:
 * a real ask needs a rider, a concert and a request, and
 * `TechRiderPhaseFiveTest` already pins those endpoints. What only this page
 * can prove is that the ask shows up on arrival and goes away once answered.
 */

const FIRST_RIG = 'Festival rig'
const RENAMED_RIG = 'Club rig'
const SECOND_RIG = 'Fly-in rig'

let session: MemberSession

function rigRow(page: Page, name: string) {
  return page.locator('.setup-item').filter({ hasText: name })
}

async function rigs(request: APIRequestContext) {
  const res = await request.get(`${MEMBERS}/${session.memberId}/setups`, { headers: memberHeaders(session) })
  expect(res.ok()).toBe(true)
  return (await res.json()).data as Array<{ id: number; name: string; is_default: boolean }>
}

test.beforeAll(async ({ request }) => {
  session = await createMemberSession(request, 'rigs')
})

test.afterAll(async ({ request }) => {
  await deleteMemberSession(request, session)
})

test('an admin is sent away: the page is member-only', async ({ page }) => {
  await page.goto('/admin/my-setups')

  await expect(page).toHaveURL(/\/admin$/)
  await expect(page.locator('.my-setups-shell')).toHaveCount(0)
})

// Serial, because each step works on the rigs the one before it left.
test.describe.serial('the rig library', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/my-rider-confirmations', (route) => route.fulfill({ json: { data: [] } }))
    await signInAsMember(page, session)
    await page.goto('/admin/my-setups')
    await expect(page.locator('.setups-list')).toBeVisible()
  })

  test('a musician starts with an empty library', async ({ page }) => {
    await expect(page.getByText('No saved rigs yet.')).toBeVisible()
    await expect(page.getByText('Select a saved rig, or create one.')).toBeVisible()
  })

  test('a new rig is saved and opened in the editor', async ({ page, request }) => {
    await page.getByTitle('New setup').click()
    await page.locator('.new-input').fill(FIRST_RIG)
    await page.getByRole('button', { name: 'Add', exact: true }).click()

    await expectToast(page, 'Setup created')
    await expect(rigRow(page, FIRST_RIG)).toHaveClass(/setup-item--open/)
    await expect(page.locator('.meta-input').first()).toHaveValue(FIRST_RIG)
    expect((await rigs(request)).map((r) => r.name)).toEqual([FIRST_RIG])
  })

  test('a rename is saved and survives a reload', async ({ page }) => {
    await rigRow(page, FIRST_RIG).click()
    const save = page.locator('.btn-save')
    await expect(save).toBeDisabled()

    await page.locator('.meta-input').first().fill(RENAMED_RIG)
    await expect(page.locator('.dirty-hint')).toBeVisible()
    await save.click()

    await expectToast(page, 'Setup saved')
    await page.reload()
    await expect(rigRow(page, RENAMED_RIG)).toBeVisible()
    await expect(rigRow(page, FIRST_RIG)).toHaveCount(0)
  })

  test('making a rig the default takes the badge off the old one', async ({ page, request }) => {
    const res = await request.post(`${MEMBERS}/${session.memberId}/setups`, {
      headers: memberHeaders(session),
      data: { name: SECOND_RIG, signal_chain_type: 'amp_mic', is_default: true },
    })
    expect(res.ok(), `Seeding the second rig: ${res.status()}`).toBe(true)
    await page.reload()
    await expect(rigRow(page, SECOND_RIG).locator('.badge-default')).toBeVisible()

    await rigRow(page, RENAMED_RIG).locator('.mini-action').first().click()

    await expectToast(page, 'Default setup updated')
    await expect(rigRow(page, RENAMED_RIG).locator('.badge-default')).toBeVisible()
    await expect(rigRow(page, SECOND_RIG).locator('.badge-default')).toHaveCount(0)
    const defaults = (await rigs(request)).filter((r) => r.is_default).map((r) => r.name)
    expect(defaults).toEqual([RENAMED_RIG])
  })

  test('deleting a rig removes it for good', async ({ page, request }) => {
    await rigRow(page, SECOND_RIG).locator('.mini-action--del').click()

    await expectToast(page, 'Setup deleted')
    await expect(rigRow(page, SECOND_RIG)).toHaveCount(0)
    expect((await rigs(request)).map((r) => r.name)).toEqual([RENAMED_RIG])
  })
})

test.describe('the rider waiting on this musician', () => {
  const RIDER_ID = 9301
  const CONFIRMATION = {
    id: 9401,
    tech_rider_id: RIDER_ID,
    band_member_id: 1,
    requested_at: '2026-11-01T10:00:00Z',
    confirmed_at: null,
    rider: { id: RIDER_ID, name: 'Winter rider', concert: { date: '2026-12-05', venue: 'Klub Stodola' } },
  }

  /** The list empties once a confirm has succeeded, as the real one does. */
  async function stubAsk(page: Page, confirmStatus: number, row: unknown = CONFIRMATION) {
    let answered = false
    await page.route('**/api/my-rider-confirmations', (route) =>
      route.fulfill({ json: { data: answered ? [] : [row] } }),
    )
    await page.route(`**/api/tech-riders/${RIDER_ID}/confirm`, (route) => {
      answered = confirmStatus < 400
      return route.fulfill({ status: confirmStatus, json: { data: {} } })
    })
    await signInAsMember(page, session)
    await page.goto('/admin/my-setups')
  }

  test('the ask is on the page on arrival and goes once it is answered', async ({ page }) => {
    await stubAsk(page, 200)

    const banner = page.locator('.confirm-banner')
    await expect(banner).toContainText('A rider is waiting on you')
    await expect(banner.locator('.confirm-gig')).toContainText('Klub Stodola')

    await banner.getByRole('button', { name: 'Confirm my rig' }).click()

    await expectToast(page, 'Confirmed your rig for')
    await expect(banner).toHaveCount(0)
  })

  test('a rider with no concert is named by the rider itself', async ({ page }) => {
    await stubAsk(page, 200, { ...CONFIRMATION, rider: { ...CONFIRMATION.rider, concert: null } })

    await expect(page.locator('.confirm-gig')).toHaveText('Winter rider')
  })

  test('a refused confirm leaves the ask in place', async ({ page }) => {
    await stubAsk(page, 500)

    await page.getByRole('button', { name: 'Confirm my rig' }).click()

    await expect(page.locator('[data-sonner-toast]').first()).toBeVisible()
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Confirmed your rig' })).toHaveCount(0)
    await expect(page.locator('.confirm-banner')).toBeVisible()
  })
})

// An account can exist before an admin links it to a band member.
test('an account linked to nobody is told to ask an admin', async ({ page }) => {
  await signInAsMember(page, session, { band_member_id: null })
  await page.goto('/admin/my-setups')

  await expect(page.getByText('Ask an admin to link your account.')).toBeVisible()
  await expect(page.locator('.setups-list')).toHaveCount(0)
})
