import fs from 'fs'
import path from 'path'
import { test, type APIRequestContext } from '@playwright/test'

/**
 * Bearer auth for API calls made from a spec.
 *
 * `request.newContext({ storageState })` replays cookies only, and the admin
 * storage state holds none — this app keeps its token in localStorage. So an
 * API context built from the storage state is anonymous and every admin call
 * 401s, quietly: a beforeAll that reads state to restore later records "there
 * was nothing" and the afterAll then restores nothing. Read the token out of
 * the file and send it as a header instead, and throw rather than return an
 * empty result so a failed capture cannot become a destructive restore.
 *
 * Specs are ESM, so the path is relative to the Playwright cwd (`app/`), the
 * way `test.use({ storageState })` already is.
 */
const AUTH_FILE = path.resolve('e2e/.auth/admin.json')

let cachedToken: string | undefined

export function adminToken(): string {
  if (cachedToken) return cachedToken
  const state = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8'))
  for (const origin of state.origins ?? []) {
    const entry = (origin.localStorage ?? []).find((kv: { name: string }) => kv.name === 'auth_token')
    if (entry?.value) return (cachedToken = entry.value)
  }
  throw new Error('No auth_token in e2e/.auth/admin.json — did the auth setup run?')
}

export function adminHeaders(): Record<string, string> {
  return { Authorization: `Bearer ${adminToken()}`, Accept: 'application/json' }
}

/**
 * The band's content-language order, primary first. It decides which
 * locale's text the admin renders in a list, which locale's title input is
 * `required`, and which locale's textarea comes first in a block — so a spec
 * that types into or reads "the first language" has to ask rather than
 * assume English.
 */
export async function contentLocaleOrder(request: APIRequestContext): Promise<string[]> {
  const res = await request.get('/api/admin/content-locales', { headers: adminHeaders() })
  if (!res.ok()) throw new Error(`GET /api/admin/content-locales failed: ${res.status()} ${await res.text()}`)
  const body = (await res.json()) as { data: { order: string[] } }
  return body.data.order
}

export async function primaryLocale(request: APIRequestContext): Promise<string> {
  return (await contentLocaleOrder(request))[0]
}

/**
 * The fields every post needs before the API will save it — an intro and at
 * least one tag, drafts included. Spread into a seeded post's payload so a
 * spec spells out only what it is about.
 *
 * Uses a tag of its own, found by name and created once: "the first tag" could
 * be another spec's temporary fixture, deleted mid-run, after which every post
 * seed in this worker would 422 — a cross-spec failure that is hard to place.
 * That one tag is the single row this leaves behind.
 */
const REQUIRED_TAG = 'E2E required tag'

let requiredTagId: number | undefined

export async function postRequiredFields(
  request: APIRequestContext,
  apiBase = '',
): Promise<{ intro: Record<string, string>; tag_ids: number[] }> {
  if (requiredTagId === undefined) {
    const res = await request.get(`${apiBase}/api/tags`, { headers: adminHeaders() })
    if (!res.ok()) throw new Error(`GET /api/tags failed: ${res.status()} ${await res.text()}`)
    const tags = ((await res.json()) as { data: { id: number; name: string }[] }).data
    const mine = tags.find(t => t.name === REQUIRED_TAG)
    if (mine) {
      requiredTagId = mine.id
    } else {
      const created = await request.post(`${apiBase}/api/tags`, { headers: adminHeaders(), data: { name: { en: REQUIRED_TAG } } })
      if (!created.ok()) throw new Error(`POST /api/tags failed: ${created.status()} ${await created.text()}`)
      requiredTagId = ((await created.json()) as { data: { id: number } }).data.id
    }
  }
  return { intro: { en: 'E2E intro' }, tag_ids: [requiredTagId] }
}

/**
 * What every band member needs before the API will save one: an instrument
 * (vocals count; there is no free-text role any more). Spread into a seeded
 * member's payload. An instrument of its own, found by name, so another spec
 * deleting "the first instrument" cannot make this worker's seeds 422. Unlike
 * the tag above it is not left behind: the suite's `e2e:purge` teardown
 * removes it.
 */
const REQUIRED_INSTRUMENT = 'E2E required instrument'

export async function memberRequiredFields(
  request: APIRequestContext,
  apiBase = '',
): Promise<{ main_instrument_id: number; instrument_ids: number[] }> {
  // Looked up on every call, never cached: `e2e:purge` deletes the row (it is
  // content, and a content push would ship it), and a cached id outliving it
  // would 422 every later seed in the worker.
  const find = async (): Promise<number | undefined> => {
    const res = await request.get(`${apiBase}/api/instruments`, { headers: adminHeaders() })
    if (!res.ok()) throw new Error(`GET /api/instruments failed: ${res.status()} ${await res.text()}`)
    const list = ((await res.json()) as { data: { id: number; name: string }[] }).data
    return list.find(i => i.name === REQUIRED_INSTRUMENT)?.id
  }

  let id = await find()
  if (id === undefined) {
    const created = await request.post(`${apiBase}/api/instruments`, {
      headers: adminHeaders(),
      data: { name: { en: REQUIRED_INSTRUMENT, pl: REQUIRED_INSTRUMENT } },
    })
    if (created.ok()) {
      id = ((await created.json()) as { data: { id: number } }).data.id
    } else if (created.status() === 422) {
      // The name is unique, and two workers seeding at once both find none:
      // the one that loses the insert takes the row the other just made.
      id = await find()
    }
    if (id === undefined) throw new Error(`POST /api/instruments failed: ${created.status()} ${await created.text()}`)
  }
  return { main_instrument_id: id, instrument_ids: [id] }
}

/** A 1×1 transparent PNG — small enough to embed, real enough to pass Laravel's `image` rule. */
export const TEST_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

/**
 * `web` bakes the site once at container start; a record created via the API
 * never appears until something rebuilds it. Triggers the same rebuild the
 * admin's manual button uses and polls its status rather than sleeping a
 * fixed duration — a full Astro build is not a fixed-cost operation.
 *
 * `since` guards against a second concurrent spec file's beforeAll: two
 * workers can each seed and call this within moments of each other; the
 * webhook queues one follow-up build behind the one in flight (it answered
 * 409 until Dec 2026, which is still tolerated below). A
 * completed build is only accepted if it started at or after `since`, so a
 * build that read the database before this worker's seed is never trusted.
 *
 * It extends the calling test's or hook's time limit by its own budget. A
 * queued rebuild can take minutes, and a hook keeps Playwright's 30-second
 * default unless it says otherwise: four specs forgot to, so their setup timed
 * out mid-wait and every test after it was skipped.
 */
export async function rebuildAndWait(request: APIRequestContext, since: number, apiBase = ''): Promise<void> {
  const BUDGET = 180_000
  const info = test.info()
  if (info.timeout > 0) info.setTimeout(info.timeout + BUDGET)
  const deadline = Date.now() + BUDGET
  while (Date.now() < deadline) {
    const trigger = await request.post(`${apiBase}/api/admin/site/rebuild`, { headers: adminHeaders() })
    if (!trigger.ok() && trigger.status() !== 409) throw new Error(`POST /api/admin/site/rebuild → ${trigger.status()}`)
    while (Date.now() < deadline) {
      const res = await request.get(`${apiBase}/api/admin/site/rebuild/status`, { headers: adminHeaders() })
      const body = await res.json()
      if (body.status === 'error') throw new Error('Public site rebuild failed')
      if (body.status === 'done') {
        if ((body.startedAt ?? 0) >= since) return
        break // a build that started before our seed — trigger another
      }
      await new Promise((r) => setTimeout(r, 2000))
    }
  }
  throw new Error('Public site rebuild timed out')
}

/**
 * Whether a website module is switched on, from the admin's own list.
 *
 * Throws when it cannot tell. A seed that switches a module on also switches
 * it back off afterwards, so a failed read taken for "off" would leave a
 * section the band has on switched off. `moduleSectionSlug`'s null means
 * either, so it cannot decide this.
 */
export async function moduleEnabled(request: APIRequestContext, module: string, apiBase = ''): Promise<boolean> {
  const res = await request.get(`${apiBase}/api/admin/modules`, { headers: adminHeaders() })
  if (!res.ok()) throw new Error(`GET /api/admin/modules failed: ${res.status()} ${await res.text()}`)
  const row = ((await res.json()) as { data: { slug: string; enabled: boolean }[] }).data.find(m => m.slug === module)
  if (!row) throw new Error(`No website module "${module}"`)
  return row.enabled
}

/**
 * Runs every step in order even when one throws, and returns what failed.
 * For cleanup: a dropped connection while deleting must not also leave a
 * module switched on, or the deleted rows on the served site.
 */
export async function attemptEach(steps: (() => Promise<unknown>)[]): Promise<string[]> {
  const failed: string[] = []
  for (const step of steps) {
    try {
      await step()
    } catch (e) {
      failed.push(e instanceof Error ? e.message : String(e))
    }
  }
  return failed
}

/**
 * The public URL segment a module is served under for a locale, or null when
 * the module is switched off (a disabled module unbuilds its routes) or the
 * site config is unreachable. The slug is per locale and band-editable, so a
 * spec must ask rather than assume `news`.
 */
export async function moduleSectionSlug(
  request: APIRequestContext,
  module: string,
  lang: string,
  apiBase = '',
): Promise<string | null> {
  const res = await request.get(`${apiBase}/api/site-config?lang=${lang}`)
  if (!res.ok()) return null
  const body = await res.json()
  const cfg = body.data ?? body
  if (cfg.modules?.[module] === false) return null
  return cfg.module_config?.[module]?.slug ?? module
}
