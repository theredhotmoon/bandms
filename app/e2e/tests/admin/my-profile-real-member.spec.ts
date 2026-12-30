import { test, expect, type APIRequestContext } from '@playwright/test'
import { adminHeaders, TEST_PNG } from '../../fixtures/admin-api'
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
 * My Profile through the real stack, as a real `member`. `my-profile.spec.ts`
 * stubs the API to pin what the form does with a member's row; this file is
 * what proves the role middleware and the own-record check let that member save
 * and upload, and stop them at anyone else's record.
 */

const PHOTO_FILE = { name: 'me.png', mimeType: 'image/png', buffer: TEST_PNG }

let fixture: MemberSession

async function memberRow(request: APIRequestContext, id: number) {
  const res = await request.get(MEMBERS, { headers: adminHeaders() })
  expect(res.ok()).toBe(true)
  const rows = (await res.json()).data as Array<{ id: number; nickname: string | null; photo: string | null }>
  return rows.find((m) => m.id === id)
}

test.beforeAll(async ({ request }) => {
  fixture = await createMemberSession(request, 'self')
})

test.afterAll(async ({ request }) => {
  await deleteMemberSession(request, fixture)
})

test('an admin is sent away: the page is member-only', async ({ page }) => {
  await page.goto('/admin/my-profile')

  await expect(page).toHaveURL(/\/admin$/)
  await expect(page.locator('.my-profile-shell')).toHaveCount(0)
})

test.describe.serial('as the member', () => {
  test.beforeEach(async ({ page }) => {
    await signInAsMember(page, fixture)
    await page.goto('/admin/my-profile')
    await expect(page.locator('input[placeholder="Jane"]')).toHaveValue(fixture.firstName)
  })

  test('editing a field saves it for real', async ({ page, request }) => {
    await page.locator('input[placeholder="JJ"]').fill('Rhythm')
    await page.getByRole('button', { name: 'Update member' }).click()

    await expectToast(page, 'Profile updated')
    expect((await memberRow(request, fixture.memberId))?.nickname).toBe('Rhythm')
  })

  test('uploading a photo stores it and it survives a reload', async ({ page, request }) => {
    await page.locator('input[type="file"]').setInputFiles(PHOTO_FILE)
    await page.getByRole('button', { name: 'Update member' }).click()

    await expectToast(page, 'Profile updated')
    const stored = (await memberRow(request, fixture.memberId))?.photo
    expect(stored).toContain('/storage/members/')

    // The form stays open on this page, so the chosen file must not outlive
    // the save: a later save would upload it all over again.
    await expect(page.locator('.aside-avatar-wrap img')).toHaveAttribute('src', stored!)
    const uploads: string[] = []
    page.on('request', (r) => {
      if (r.url().endsWith(`/members/${fixture.memberId}/photo`)) uploads.push(r.url())
    })
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'PUT' && r.url().endsWith(`${MEMBERS}/${fixture.memberId}`),
    )
    await page.getByRole('button', { name: 'Update member' }).click()
    expect((await saved).ok()).toBe(true)
    expect(uploads).toEqual([])

    await page.reload()
    await expect(page.locator('.aside-avatar-wrap img')).toHaveAttribute('src', stored!)
  })

  test('removing the photo clears it', async ({ page, request }) => {
    await page.locator('.aside-clear').click()
    await page.getByRole('button', { name: 'Update member' }).click()

    await expectToast(page, 'Profile updated')
    expect((await memberRow(request, fixture.memberId))?.photo).toBeNull()
  })
})

// An account can exist before an admin links it to a band member.
test('an account linked to nobody is told to ask an admin', async ({ page }) => {
  await signInAsMember(page, fixture, { band_member_id: null })
  await page.goto('/admin/my-profile')

  await expect(page.getByText('Ask an admin to link your account.')).toBeVisible()
  await expect(page.locator('input[placeholder="Jane"]')).toHaveCount(0)
})

test.describe("another member's record", () => {
  test('a member cannot edit it', async ({ request }) => {
    const res = await request.put(`${MEMBERS}/${fixture.otherId}`, {
      headers: memberHeaders(fixture),
      data: { nickname: 'Hijacked' },
    })

    expect(res.status()).toBe(403)
    expect((await memberRow(request, fixture.otherId))?.nickname ?? null).toBeNull()
  })

  test('a member cannot upload a photo to it', async ({ request }) => {
    const res = await request.post(`${MEMBERS}/${fixture.otherId}/photo`, {
      headers: memberHeaders(fixture),
      multipart: { photo: PHOTO_FILE },
    })

    expect(res.status()).toBe(403)
    expect((await memberRow(request, fixture.otherId))?.photo ?? null).toBeNull()
  })
})
