import type { Page } from '@playwright/test'

/** Local noon on `date` plus `days`, so no time zone can tip it into another day. */
export function dayOffset(date: string, days: number): Date {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d + days, 12)
}

/**
 * Opens `url` with the browser's clock at `when` — the stale-page case: the
 * HTML was built "before", the visitor arrives "after". The visitor's
 * first-visit answers are re-dated to that moment too: a consent decided
 * "today" has expired by a concert months ahead, and its banner would cover
 * the page.
 */
export async function visitAt(page: Page, url: string, when: Date) {
  await page.clock.setFixedTime(when)
  await page.addInitScript((at: string) => {
    for (const key of ['bandms:consent', 'bandms:welcome']) {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const v = JSON.parse(raw)
      if ('decidedAt' in v) v.decidedAt = at
      if ('seenAt' in v) v.seenAt = at
      localStorage.setItem(key, JSON.stringify(v))
    }
  }, when.toISOString())
  await page.goto(url)
}
