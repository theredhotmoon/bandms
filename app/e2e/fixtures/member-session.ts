import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { adminHeaders, memberRequiredFields } from './admin-api'

/**
 * A real `member`: a `users` row linked to a band member, signed in over
 * `/api/auth/login` for a genuine Passport token, plus a second band member for
 * the "someone else's record" checks. `/admin/my-*` matches the role exactly,
 * so the shared admin state cannot reach those pages.
 *
 * Call `deleteMemberSession` in `afterAll`. A leaked band member becomes a face
 * on the public About page at the next rebuild.
 */

const PASSWORD = 'Password1!'
export const MEMBERS = '/api/band-profile/members'

export interface MemberSession {
  firstName: string
  memberId: number
  otherId: number
  userId: number
  token: string
  user: Record<string, unknown>
}

async function seedBandMember(request: APIRequestContext, name: string): Promise<number> {
  const res = await request.post(MEMBERS, {
    headers: adminHeaders(),
    data: {
      first_name: name,
      last_name: 'Selfedit',
      login_email: `${name}@bandms.test`,
      is_current: true,
      // No page of their own: a rebuild another spec fires mid-run then bakes
      // one About card for the fixture, not a whole member page as well.
      public_page: false,
      ...(await memberRequiredFields(request)),
    },
  })
  expect(res.ok(), `Seeding ${name}: ${res.status()}`).toBe(true)
  return (await res.json()).data.id
}

export async function createMemberSession(request: APIRequestContext, label: string): Promise<MemberSession> {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`
  const firstName = `e2e${label}${stamp}`
  const email = `e2e-${label}-${stamp}@bandms.test`
  // What exists so far, user first: the order they have to be deleted in.
  const seeded: string[] = []

  try {
    const memberId = await seedBandMember(request, firstName)
    seeded.push(`${MEMBERS}/${memberId}`)
    const otherId = await seedBandMember(request, `e2eother${label}${stamp}`)
    seeded.push(`${MEMBERS}/${otherId}`)

    const userRes = await request.post('/api/users', {
      headers: adminHeaders(),
      data: {
        first_name: 'Self',
        last_name: 'Edit',
        email,
        password: PASSWORD,
        password_confirmation: PASSWORD,
        role: 'member',
        band_member_id: memberId,
      },
    })
    expect(userRes.ok(), `Seeding the user: ${userRes.status()}`).toBe(true)
    const userId: number = (await userRes.json()).id
    seeded.unshift(`/api/users/${userId}`)

    // Rate-limited (LOGIN_RATE_LIMIT, 10 a minute): a 429 here is the suite,
    // or a loop of runs, signing in too often, not this fixture.
    const login = await request.post('/api/auth/login', { data: { email, password: PASSWORD } })
    expect(login.ok(), `Signing in: ${login.status()}`).toBe(true)
    const body = await login.json()

    return { firstName, memberId, otherId, userId, token: body.token, user: body.user }
  } catch (e) {
    // `beforeAll` threw, so the spec has no session to hand to
    // `deleteMemberSession`: what was seeded would stay on the About page.
    for (const path of seeded) {
      await request.delete(path, { headers: adminHeaders() }).catch(() => undefined)
    }
    throw e
  }
}

export async function deleteMemberSession(request: APIRequestContext, session: MemberSession | undefined) {
  // Nothing to delete: `createMemberSession` failed and cleaned up after itself.
  if (!session) return
  // One at a time, user first: deleting the member nulls `users.band_member_id`,
  // so run side by side the two deletes contend for the same row.
  for (const path of [`/api/users/${session.userId}`, `${MEMBERS}/${session.memberId}`, `${MEMBERS}/${session.otherId}`]) {
    const res = await request.delete(path, { headers: adminHeaders() })
    expect(res.ok(), `Deleting ${path}: ${res.status()}`).toBe(true)
  }
}

export function memberHeaders(session: MemberSession) {
  return { Authorization: `Bearer ${session.token}`, Accept: 'application/json' }
}

/** `overrides` replaces fields of the stored user, for a state the row itself is not in. */
export async function signInAsMember(
  page: Page,
  session: MemberSession,
  overrides: Record<string, unknown> = {},
) {
  // The admin shell re-reads the signed-in user once per page load, which
  // would put the real row back over the overridden one.
  if (Object.keys(overrides).length > 0) {
    await page.route('**/api/user', (route) => route.fulfill({ json: { ...session.user, ...overrides } }))
  }
  await page.addInitScript(
    ([token, user]) => {
      localStorage.setItem('auth_token', token)
      localStorage.setItem('auth_user', user)
    },
    [session.token, JSON.stringify({ ...session.user, ...overrides })],
  )
}
