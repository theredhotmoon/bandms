import { test, expect } from '@playwright/test'
import {
  createPromotionAnnouncement, createPromotionGroup, markPromotionPosted, promotionAnnouncements, sweepPromotion,
} from '../../fixtures/promotion'

/**
 * The counted link through the front door. The link a fan clicks in a
 * Facebook group is `<site>/go/<code>` on Caddy's port — not `/api/…` — and
 * only a request sent there proves the Caddyfile routes it to Laravel. Without
 * that block the path falls through to the public site and every link the
 * band ever posted is a 404, with every backend test still green.
 */
const SITE = process.env.E2E_API_URL ?? 'http://localhost:8081'
const STAMP = `e2e-golink-${Date.now()}`
const TARGET = 'https://example.com/shows/e2e-golink'
const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

test.describe('Promotion: the counted link', () => {
  let goPath = ''

  const clicks = async (request: Parameters<typeof promotionAnnouncements>[0]): Promise<number | undefined> =>
    (await promotionAnnouncements(request)).find(a => a.title.includes(STAMP))?.placements[0]?.clicks

  test.beforeAll(async ({ request }) => {
    const group = await createPromotionGroup(request, `${STAMP} group`)
    const announcement = await createPromotionAnnouncement(request, `${STAMP} gig`, TARGET, [group.id])
    await markPromotionPosted(request, announcement.placements[0].id)
    goPath = new URL(announcement.placements[0].go_url ?? '').pathname
    expect(goPath).toMatch(/^\/go\/[a-z0-9]+$/)
  })

  test.afterAll(async ({ request }) => {
    await sweepPromotion(request, STAMP)
  })

  test('a visitor is sent to the page and counted, with no cookie set', async ({ request }) => {
    const res = await request.get(`${SITE}${goPath}`, { maxRedirects: 0, headers: { 'User-Agent': BROWSER } })

    expect(res.status()).toBe(302)
    expect(res.headers()['location']).toBe(TARGET)
    expect(res.headers()['set-cookie']).toBeUndefined()
    await expect.poll(() => clicks(request)).toBe(1)
  })

  test('Facebook\'s own preview fetch is redirected but not counted', async ({ request }) => {
    const before = await clicks(request)
    const res = await request.get(`${SITE}${goPath}`, {
      maxRedirects: 0,
      headers: { 'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)' },
    })

    expect(res.status()).toBe(302)
    expect(res.headers()['location']).toBe(TARGET)
    expect(await clicks(request)).toBe(before)
  })

  test('an unknown link lands on the home page, never an error', async ({ request }) => {
    const res = await request.get(`${SITE}/go/nosuchcode`, { maxRedirects: 0, headers: { 'User-Agent': BROWSER } })

    expect(res.status()).toBe(302)
    expect(new URL(res.headers()['location']).pathname).toBe('/')
  })
})
