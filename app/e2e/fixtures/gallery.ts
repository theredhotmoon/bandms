import { expect, type APIRequestContext } from '@playwright/test'
import { PHOTOS_COPY, resolveCopy, resolveCountedCopy } from '@bandms/site-copy'
import { adminHeaders, attemptEach, moduleEnabled, rebuildAndWait, TEST_PNG } from './admin-api'

/**
 * Two albums for the public Gallery page.
 *
 * Its spec used to read whatever albums the database held. A dev copy has the
 * module off and hardly an album with photos, so every test skipped, always.
 *
 * `several` has three photos, one of them press-ready; `single` has one plain
 * photo. Each carries a tag of its own, so the filter can tell them apart.
 */
export interface SeededAlbum { title: string; tag: string; photos: number }
export interface Gallery {
  several: SeededAlbum
  single: SeededAlbum
  /** The Gallery's path in English; a band may have renamed the section. */
  path: string
  /** The page's English wording; a band may have edited that too. */
  copy: { title: string; pressReady: string; prev: string; next: string; count: (n: number) => string }
}

/** Marks a row as this fixture's, so an interrupted run's leftovers are found. */
const PREFIX = 'E2E Gallery page'

const API = process.env.E2E_API_URL ?? 'http://localhost:8081'

/** Undone by `removeGallery`; module-level because a failed seed returns nothing. */
let switchedOn = false

async function sweep(request: APIRequestContext): Promise<string[]> {
  const failed: string[] = []
  for (const [kind, field] of [['albums', 'title'], ['tags', 'name']]) {
    const res = await request.get(`${API}/api/${kind}?lang=en`, { headers: adminHeaders() })
    if (!res.ok()) {
      failed.push(`GET ${kind} → ${res.status()}`)
      continue
    }
    const rows = ((await res.json()) as { data: ({ id: number } & Record<string, unknown>)[] }).data
    for (const row of rows.filter(r => String(r[field] ?? '').startsWith(PREFIX))) {
      const gone = await request.delete(`${API}/api/${kind}/${row.id}`, { headers: adminHeaders() })
      if (!gone.ok()) failed.push(`DELETE ${kind}/${row.id} → ${gone.status()}`)
    }
  }
  return failed
}

async function setModule(request: APIRequestContext, enabled: boolean): Promise<void> {
  const res = await request.put(`${API}/api/admin/modules/photos`, { headers: adminHeaders(), data: { enabled } })
  expect(res.ok(), `PUT photos module → ${res.status()}`).toBe(true)
}

/** Where the page is and what it says, resolved as the site itself does (web/src/lib/copy.ts). */
async function pageConfig(request: APIRequestContext): Promise<Pick<Gallery, 'path' | 'copy'>> {
  const res = await request.get(`${API}/api/site-config?lang=en`)
  if (!res.ok()) throw new Error(`GET /api/site-config failed: ${res.status()}`)
  const body = await res.json()
  const cfg = (body.data ?? body).module_config.photos
  const { title, pressReady, prev, next } = resolveCopy(PHOTOS_COPY, 'en', cfg.settings, cfg.settings_fallback)
  const unit = (n: number): string => resolveCountedCopy(PHOTOS_COPY, 'en', 'photos', n, cfg.settings, cfg.settings_fallback)
  return {
    path: `/en/${cfg.slug}`,
    copy: { title, pressReady, prev, next, count: n => `${n} ${unit(n)}` },
  }
}

/** Call in `beforeAll` of a serial describe; always pair with `removeGallery`. */
export async function seedGallery(request: APIRequestContext): Promise<Gallery> {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

  expect(await sweep(request), 'clearing an interrupted run').toEqual([])

  if (!(await moduleEnabled(request, 'photos', API))) {
    await setModule(request, true)
    switchedOn = true
  }

  const album = async (name: string, photos: number): Promise<SeededAlbum & { photoIds: number[] }> => {
    const title = `${PREFIX} ${name} ${stamp}`
    const tag = `${PREFIX} tag ${name} ${stamp}`
    const tagged = await request.post(`${API}/api/tags`, { headers: adminHeaders(), data: { name: { en: tag, pl: tag } } })
    expect(tagged.status(), await tagged.text()).toBe(201)

    const file = { name: 'a.png', mimeType: 'image/png', buffer: TEST_PNG }
    const created = await request.post(`${API}/api/albums/batch`, {
      headers: adminHeaders(),
      timeout: 90_000,
      multipart: {
        'title[en]': title,
        'title[pl]': title,
        published_at: new Date(Date.now() - 86_400_000).toISOString().slice(0, 16),
        'tag_ids[]': String((await tagged.json()).data.id),
        'files[]': file,
      },
    })
    expect(created.status(), await created.text()).toBe(201)
    let data = (await created.json()).data as { id: number; photos: { id: number }[] }
    // One request per photo: a multipart object cannot repeat its `files[]` key.
    for (let n = 1; n < photos; n++) {
      const added = await request.post(`${API}/api/albums/${data.id}/photos`, {
        headers: adminHeaders(),
        timeout: 90_000,
        multipart: { 'files[]': file },
      })
      expect(added.ok(), await added.text()).toBe(true)
      data = (await added.json()).data
    }
    return { title, tag, photos, photoIds: data.photos.map(p => p.id) }
  }

  const several = await album('several', 3)
  const single = await album('single', 1)

  const flagged = await request.put(`${API}/api/photos/${several.photoIds[0]}`, {
    headers: adminHeaders(),
    data: { epk_featured: true },
  })
  expect(flagged.ok(), await flagged.text()).toBe(true)

  await rebuildAndWait(request, Date.now(), API)

  return { several, single, ...(await pageConfig(request)) }
}

/** Deletes the albums and tags, restores the module switch and rebuilds, whatever failed before. */
export async function removeGallery(request: APIRequestContext): Promise<void> {
  const failed = await attemptEach([
    async () => expect(await sweep(request)).toEqual([]),
    async () => {
      if (!switchedOn) return
      await setModule(request, false)
      switchedOn = false
    },
    () => rebuildAndWait(request, Date.now(), API),
  ])
  expect(failed, 'gallery cleanup failed').toEqual([])
}
