import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { adminHeaders, attemptEach, moduleEnabled, moduleSectionSlug, rebuildAndWait } from './admin-api'

/**
 * A small catalogue for the public Music and release pages.
 *
 * Those specs used to read whatever releases the database held. A prod-synced
 * one holds none and has the module off, so nearly every test skipped — and
 * when another spec's leftover was the only release, they failed on its data.
 *
 * `newest` is the Music page's featured release; `older` and `oldest` are its
 * discography rows. Between them they carry everything the page can show.
 * `oldest` is titled in Polish only, as a band writing in one language would
 * leave it: the English pages must show that title, not an empty heading.
 */
export interface SeededRelease { id: number; title: string }
export interface Catalogue {
  newest: SeededRelease & { tracks: string[]; songs: string[] }
  older: SeededRelease & { songs: string[] }
  oldest: SeededRelease
  /** The Music page's path in English; a band may have renamed the section. */
  path: string
}

/** Marks a row as this fixture's, so an interrupted run's leftovers are found. */
const PREFIX = 'E2E Catalogue'

const API = process.env.E2E_API_URL ?? 'http://localhost:8081'

/** Undone by `removeCatalogue`; module-level because a failed seed returns nothing. */
let switchedOn = false

async function sweep(request: APIRequestContext): Promise<string[]> {
  const failed: string[] = []
  // In both languages: a one-language title must be found even if the API
  // ever stops filling it in for the other, or the row would be left behind.
  for (const [kind, lang] of [['releases', 'pl'], ['releases', 'en'], ['clips', 'en']]) {
    const res = await request.get(`${API}/api/${kind}?lang=${lang}`, { headers: adminHeaders() })
    if (!res.ok()) {
      failed.push(`GET ${kind} → ${res.status()}`)
      continue
    }
    const rows = ((await res.json()) as { data: { id: number; title: string | null }[] }).data
    for (const row of rows.filter(r => r.title?.startsWith(PREFIX))) {
      const gone = await request.delete(`${API}/api/${kind}/${row.id}`, { headers: adminHeaders() })
      if (!gone.ok()) failed.push(`DELETE ${kind}/${row.id} → ${gone.status()}`)
    }
  }
  return failed
}

async function setModule(request: APIRequestContext, enabled: boolean): Promise<void> {
  const res = await request.put(`${API}/api/admin/modules/releases`, { headers: adminHeaders(), data: { enabled } })
  expect(res.ok(), `PUT releases module → ${res.status()}`).toBe(true)
}

/** Call in `beforeAll` of a serial describe; always pair with `removeCatalogue`. */
export async function seedCatalogue(request: APIRequestContext): Promise<Catalogue> {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const post = async (path: string, data: Record<string, unknown>): Promise<number> => {
    const res = await request.post(`${API}/api/${path}`, { headers: adminHeaders(), data })
    expect(res.status(), await res.text()).toBe(201)
    return ((await res.json()) as { data: { id: number } }).data.id
  }

  expect(await sweep(request), 'clearing an interrupted run').toEqual([])

  if (!(await moduleEnabled(request, 'releases', API))) {
    await setModule(request, true)
    switchedOn = true
  }

  // Dated at the end of the calendar: the page puts the newest first and an
  // undated release (another spec's, say) sorts as "9999", just before these.
  const release = async (name: string, day: string, extra: Record<string, unknown>, titledIn = ['en', 'pl']): Promise<SeededRelease> => {
    const title = `${PREFIX} ${name} ${stamp}`
    const titles = Object.fromEntries(titledIn.map(lang => [lang, title]))
    return { title, id: await post('releases', { title: titles, release_date: `9999-12-${day}`, ...extra }) }
  }
  const tracks = [`Opener ${stamp}`, `Instrumental ${stamp}`, `Closer ${stamp}`]
  const olderSong = `Older song ${stamp}`

  const oldest = await release('Singiel', '26', { type: 'single' }, ['pl'])
  const older = await release('EP', '27', {
    type: 'EP',
    tracks: [{ title: olderSong, sort_order: 0, lyrics: 'Older verse' }],
    links: [{ platform: 'bandcamp', url: 'https://example.com/older-bandcamp' }],
  })
  const newest = await release('LP', '28', {
    type: 'LP',
    // The middle track has neither a duration nor lyrics: both are optional.
    tracks: [
      { title: tracks[0], sort_order: 0, duration: '3:21', lyrics: 'First verse\nsecond line\n\nSecond verse' },
      { title: tracks[1], sort_order: 1 },
      { title: tracks[2], sort_order: 2, duration: '4:05', lyrics: 'Closing verse' },
    ],
    links: [
      { platform: 'spotify', url: 'https://example.com/newest-spotify' },
      { platform: 'bandcamp', url: 'https://example.com/newest-bandcamp' },
    ],
  })
  await post('clips', {
    url: `https://www.youtube.com/watch?v=${`rc${stamp}`.slice(0, 11).padEnd(11, '0')}`,
    title: { en: `${PREFIX} video ${stamp}`, pl: null }, category: 'music_video', source: 'official', recorded_on: '2099-02-01',
  })

  await rebuildAndWait(request, Date.now(), API)

  return {
    newest: { ...newest, tracks, songs: [tracks[0], tracks[2]] },
    older: { ...older, songs: [olderSong] },
    oldest,
    path: `/en/${await moduleSectionSlug(request, 'releases', 'en', API)}`,
  }
}

/** Deletes the catalogue, restores the module switch and rebuilds, whatever failed before. */
export async function removeCatalogue(request: APIRequestContext): Promise<void> {
  const failed = await attemptEach([
    async () => expect(await sweep(request)).toEqual([]),
    async () => {
      if (!switchedOn) return
      await setModule(request, false)
      switchedOn = false
    },
    () => rebuildAndWait(request, Date.now(), API),
  ])
  expect(failed, 'catalogue cleanup failed').toEqual([])
}

/**
 * Wait for the island containing `selector` to finish hydrating.
 *
 * These sections use `client:visible`, so Astro server-renders the markup and
 * loads its JavaScript only once the element scrolls into view. Playwright
 * scrolls and clicks in the same breath, which lands the click on inert markup
 * and the test fails as though the component were broken.
 *
 * Astro marks an un-hydrated island with an `ssr` attribute and removes it when
 * the component mounts, so that is the signal to wait on. This is a harness
 * concern, not a reason to switch these islands to `client:load` — the race
 * window is milliseconds for a real visitor, and eager hydration would ship the
 * JavaScript to everyone who never scrolls that far.
 */
export async function hydrated(page: Page, selector: string): Promise<void> {
  await page.locator(selector).first().scrollIntoViewIfNeeded()
  await page.waitForFunction(
    (sel) => {
      const island = document.querySelector(sel)?.closest('astro-island')
      return Boolean(island) && !island!.hasAttribute('ssr')
    },
    selector,
    { timeout: 10_000 },
  )
}
