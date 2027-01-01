import { test, expect } from '@playwright/test'

test.use({ storageState: 'e2e/.auth/admin.json' })

// A timestamp alone collided across parallel workers before (see the
// SeedE2eTicket fixture-naming footgun in the root CLAUDE.md) — a random
// suffix avoids the same class of collision here.
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const QUESTION_EN = `e2e-rebuild-probe-${SUFFIX}`
const QUESTION_PL = `${QUESTION_EN}-pl`

/**
 * RebuildBar (mounted globally in AdminLayout) shows a global pending-areas
 * count and clears it via a manual rebuild — see RebuildBar.vue,
 * useSiteRebuild.ts and SiteRebuildController::rebuild(), which clears the
 * pending areas the moment the web container accepts a rebuild, not when it
 * finishes — and keeps them when it refuses (the second describe below).
 *
 * The dev database is shared with every other spec file, and this suite's
 * workers run two files at once, so other areas may already be pending before
 * this test starts. Assertions compare against a captured baseline rather
 * than an absolute count for that reason.
 */
type PendingArea = { area: string; changedAt: string }

const STATUS = '/api/admin/site/rebuild/status'

/**
 * The pending list as the API has it now, or null when it could not be read
 * (a poll tries again). Asked outside the page, with the page's token, so the
 * bar's own status requests stay the only ones the page sees.
 */
async function pendingAreas(page: import('@playwright/test').Page): Promise<PendingArea[] | null> {
  const token = await page.evaluate(() => localStorage.getItem('auth_token'))
  const res = await page.request.get(STATUS, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })
  return res.ok() ? (await res.json()).pendingAreas : null
}

test.describe('Rebuild Bar', () => {
  test.describe.configure({ mode: 'serial' })

  test('shows a pending change after a FAQ edit, names it in the popover, and clears it after a manual rebuild', async ({ page }) => {
    await page.goto('/admin/faqs')
    await page.waitForLoadState('networkidle')

    const pendingCount = page.locator('.pending-count')

    // A real write: FaqController::store() calls SiteRebuild::markDirty('faqs').
    await page.getByRole('button', { name: '+ Add question' }).click()
    await page.locator('#faq-q-en').fill(QUESTION_EN)
    await page.locator('#faq-q-pl').fill(QUESTION_PL)
    await page.locator('#faq-a-en').fill('Probe answer EN')
    await page.locator('#faq-a-pl').fill('Probe answer PL')
    await page.getByRole('button', { name: /^Save$/ }).click()
    await expect(page.locator('[data-sonner-toast]')).toContainText('Question added', { timeout: 8000 })

    // useSiteRebuild's rebuild-status query is deliberately decoupled from
    // useFaqs — the FAQ mutation only invalidates the 'faqs' query key, not
    // 'rebuild-status' — so a reload is what picks up the newly dirty area,
    // the same way hero-images.spec.ts reloads rather than trusting an
    // unrelated cache to have refreshed on its own.
    await page.reload()
    await page.waitForLoadState('networkidle')

    // pendingAreas is a SET keyed by area name (SiteDirtyArea::markDirty does an
    // updateOrCreate), not an event counter — so if another spec already left
    // 'faqs' dirty (faqs.spec.ts, which runs in this same suite, never triggers
    // a rebuild to clear it), this write only refreshes that area's timestamp
    // rather than growing the total count. A strict "greater than baseline"
    // assertion is therefore the wrong invariant on a shared dev database; a
    // non-zero count plus 'FAQs' actually named in the popover is what this
    // write can reliably guarantee regardless of what else is already pending.
    await expect
      .poll(async () => Number((await pendingCount.textContent())?.trim() || '0'), { timeout: 8000 })
      .toBeGreaterThan(0)

    // Open the popover and confirm the FAQs area is named in it.
    await page.getByRole('button', { name: /pending change/i }).click()
    await expect(page.locator('.pending-popover').getByText('FAQs', { exact: true })).toBeVisible()

    // Trigger a manual rebuild. The backend clears the pending areas once the
    // web container accepts (SiteRebuild::rebuild), so the badge should reach
    // 0 without another reload. That needs the dev `web` container up and on
    // the queueing webhook: a down one, or an image old enough to answer 409,
    // makes this a 503 and the badge stays — not a bug in the bar.
    //
    // Not "reaches 0": the other worker keeps saving. A rebuild clears what
    // was pending when it was asked for, and a save landing after that stays
    // pending for the next one (SiteRebuild::rebuild), so with posts.spec.ts
    // running beside this the badge went 12 -> 1 and sat there. What the
    // rebuild owes is that nothing pending before the click is still pending
    // unchanged, and what the bar owes is that it shows what it was last told.
    //
    // `before` is read here and not asserted on: another worker's rebuild may
    // already have cleared `faqs`, and the popover above has shown it pending.
    const before = (await pendingAreas(page)) ?? []

    // What the bar is told from the click on. It asks again once the rebuild
    // is accepted, and after that only every few seconds, so the badge is
    // held against the bar's last answer, not against the API this instant.
    let told: number | null = null
    page.on('response', async (res) => {
      if (!res.url().endsWith(STATUS) || !res.ok()) return
      const body = await res.json().catch(() => null)
      if (body) told = body.pendingAreas.length
    })

    const [asked] = await Promise.all([
      page.waitForResponse(res => res.url().endsWith('/api/admin/site/rebuild') && res.request().method() === 'POST'),
      page.getByRole('button', { name: /Rebuild Public Site/ }).click(),
    ])
    expect(asked.status(), 'the web container took the rebuild').toBeLessThan(300)

    await expect
      .poll(async () => {
        const now = await pendingAreas(page)
        if (now === null || told === null) return 'not read yet'
        const left = now.filter(a => before.some(b => b.area === a.area && b.changedAt === a.changedAt))
        const shown = Number((await pendingCount.textContent())?.trim() || '0')
        return { left: left.map(a => a.area), badgeShowsWhatTheBarWasTold: shown === told }
      }, { timeout: 8000 })
      .toEqual({ left: [], badgeShowsWhatTheBarWasTold: true })

    // Clean up the probe FAQ so it does not linger on the shared dev database
    // into the next real rebuild.
    page.on('dialog', (d) => d.accept())
    const row = page.locator('div.rounded-card').filter({ hasText: QUESTION_EN })
    await row.getByRole('button', { name: /^Delete question/ }).click()
    await expect(page.locator('[data-sonner-toast]')).toContainText('Question deleted', { timeout: 8000 })
  })
})

/**
 * When the public site cannot start a rebuild, the API keeps the pending
 * areas and answers 503 (SiteRebuild::rebuild). Served through page.route:
 * the state under test is a refusal, which the dev stack only produces with
 * its web container down.
 */
test.describe('Rebuild Bar — a rebuild that cannot start', () => {
  const PENDING = [{ area: 'faqs', changedAt: new Date().toISOString() }]

  function serveStatus(page: import('@playwright/test').Page, autoRebuild: boolean, pendingAreas: typeof PENDING) {
    return page.route('**/api/admin/site/rebuild/status', (route) =>
      route.fulfill({
        json: { status: 'idle', startedAt: null, finishedAt: null, autoRebuild, pendingAreas, serverNow: Date.now() },
      }),
    )
  }

  test('says so, and keeps the pending change listed', async ({ page }) => {
    await serveStatus(page, false, PENDING)
    let asked = 0
    await page.route('**/api/admin/site/rebuild', (route) => {
      asked++
      return route.fulfill({ status: 503, json: { status: 'unavailable', message: 'refused' } })
    })

    await page.goto('/admin/faqs')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('.pending-count')).toHaveText('1')

    await page.getByRole('button', { name: /Rebuild Public Site/ }).click()

    await expect(page.locator('[data-sonner-toast]')).toContainText('could not start a rebuild', { timeout: 8000 })
    await expect(page.locator('.pending-count')).toHaveText('1')
    expect(asked).toBe(1)
  })

  test('with auto-rebuild on, enables Rebuild only for changes left pending', async ({ page }) => {
    await serveStatus(page, true, PENDING)
    await page.goto('/admin/faqs')
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('button', { name: /Rebuild Public Site/ })).toBeEnabled()

    await page.unroute('**/api/admin/site/rebuild/status')
    await serveStatus(page, true, [])
    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('button', { name: /Rebuild Public Site/ })).toBeDisabled()
  })
})
