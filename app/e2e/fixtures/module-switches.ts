import type { Page } from '@playwright/test'

/**
 * Make the admin see some website modules as on or off, in this page only.
 *
 * The sidebar hides screens whose module is switched off (src/utils/adminNav.ts),
 * and the shared dev DB is often a prod pull with half the modules off. A spec
 * that needs a link present — or absent — states it here instead of depending
 * on, or writing to, the shared `website_modules` rows.
 *
 * Rewrites the real GET /api/admin/modules response, so every other module
 * keeps its stored state. Call before page.goto().
 */
export async function serveModuleSwitches(page: Page, switches: Record<string, boolean>): Promise<void> {
  await page.route('**/api/admin/modules', async route => {
    if (route.request().method() !== 'GET') return route.continue()
    try {
      const res = await route.fetch()
      const body = await res.json() as { data: { slug: string; enabled: boolean }[] }
      body.data = body.data.map(m => (m.slug in switches ? { ...m, enabled: switches[m.slug] } : m))
      await route.fulfill({ response: res, json: body })
    } catch (e) {
      // A test that navigates away (or ends) while this request is in flight
      // disposes the response under us; nothing is left to answer.
      if (page.isClosed() || /disposed|closed/i.test(String(e))) return
      throw e
    }
  })
}
