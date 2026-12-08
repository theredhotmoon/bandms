import { anonymousVisitor } from '../../fixtures/visitor'
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import { failOnPageError } from '../../fixtures/page-errors'
import { adminHeaders, postRequiredFields, rebuildAndWait } from '../../fixtures/admin-api'

/**
 * The News controls on one line: the tags most recently used first, as many as
 * fit beside the search box, the rest behind "All tags" — a modal with every
 * tag. A tag picked there (or arriving as ?tag=) shows in the row as the
 * active chip even when it would not have fitted. Phones get one "Tags"
 * button instead. Design:
 * docs/superpowers/specs/2026-12-08-news-live-search-design.md.
 *
 * Seeds fifteen long tags, each on its own post a minute apart (so the
 * recency order is known), rebuilds, and deletes them after.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'
const API = process.env.E2E_API_URL ?? 'http://localhost:8081'
const STAMP = `${Date.now()}${Math.floor(Math.random() * 1000)}`
const WORDS = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel',
  'India', 'Juliett', 'Kilo', 'Lima', 'Mike', 'November',
  // The oldest is long: swapped into the row as the active tag, it must not
  // push "All tags" out of it (it once did — chips do not shrink).
  'Oscar Extraordinarily Lengthy Festival Name']

test.use({ storageState: anonymousVisitor() })

let newsUrl = ''
/** Newest first — index 0 is on the newest post. */
const tags: Array<{ id: number; slug: string; name: string }> = []
const postIds: number[] = []
const postTitle = (i: number) => `E2E Row post ${STAMP} ${WORDS[i]}`

async function api(request: APIRequestContext, method: 'post' | 'delete', path: string, data?: unknown) {
  const res = await request[method](`${API}${path}`, { headers: adminHeaders(), data })
  if (!res.ok()) throw new Error(`${method.toUpperCase()} ${path} → ${res.status()} ${await res.text()}`)
  return res.status() === 204 ? null : res.json()
}

async function openNews(page: Page, width: number, query = '') {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(newsUrl + query)
  await expect(page.locator('astro-island[ssr]', { has: page.locator('.nf-controls') })).toHaveCount(0)
}

const rowChips = (page: Page) => page.locator('.nf-controls .nf-tag-btn:visible')

test.describe.serial('Public — news tag row', () => {
  failOnPageError()

  test.beforeAll(async ({ request }) => {
    const config = await (await request.get(`${API}/api/site-config?lang=en`)).json()
    test.skip(config?.modules?.posts === false, 'News module is off')
    newsUrl = `${WEB}/en/${config?.module_config?.posts?.slug ?? 'news'}`

    const required = await postRequiredFields(request, API)
    for (let i = 0; i < WORDS.length; i++) {
      const tag = (await api(request, 'post', '/api/tags', { name: { en: `E2E Row ${STAMP} ${WORDS[i]}` } })).data
      tags.push({ id: tag.id, slug: tag.slug, name: `E2E Row ${STAMP} ${WORDS[i]}` })
      const post = await api(request, 'post', '/api/posts', {
        ...required,
        title: { en: postTitle(i) },
        tag_ids: [tag.id],
        published_at: new Date(Date.now() - (i + 1) * 60_000).toISOString(),
        blocks: [{ type: 'text', payload: { body: { en: '<p>Body</p>' } } }],
      })
      postIds.push(post.data.id)
    }
    await rebuildAndWait(request, Date.now(), API)
  })

  test.afterAll(async ({ request }) => {
    for (const id of postIds) await api(request, 'delete', `/api/posts/${id}`)
    for (const t of tags) await api(request, 'delete', `/api/tags/${t.id}`)
    // The baked page still lists the deleted seeds until the site is rebuilt.
    await rebuildAndWait(request, Date.now(), API)
  })

  for (const width of [1280, 1024]) {
    test(`the controls sit on one line at ${width}px`, async ({ page }) => {
      await openNews(page, width)
      const controls = await page.locator('.nf-controls').evaluate(el => {
        const r = el.getBoundingClientRect()
        const pad = parseFloat(getComputedStyle(el).paddingRight)
        return { right: r.right - pad }
      })
      const search = page.locator('input.nf-search')
      const searchBox = (await search.boundingBox())!
      const middle = searchBox.y + searchBox.height / 2

      // "All", at least one tag, and the button for the rest.
      await expect.poll(() => rowChips(page).count()).toBeGreaterThan(1)
      await expect(page.getByTestId('all-tags')).toBeVisible()
      const boxes = [
        ...await rowChips(page).evaluateAll(els => els.map(e => e.getBoundingClientRect().toJSON())),
        await page.getByTestId('all-tags').evaluate(e => e.getBoundingClientRect().toJSON()),
      ] as DOMRect[]
      for (const b of boxes) {
        expect(Math.abs(b.y + b.height / 2 - middle)).toBeLessThanOrEqual(3)
        expect(b.right).toBeLessThanOrEqual(searchBox.x)
      }
      expect(searchBox.x + searchBox.width).toBeLessThanOrEqual(controls.right + 1)
    })
  }

  test('the most recently used tag comes first', async ({ page }) => {
    await openNews(page, 1280)
    // Judged among this run's tags only: a spec running alongside may seed a
    // newer post, whose tag then rightly comes first.
    await expect(rowChips(page).filter({ hasText: tags[0].name })).toBeVisible()
    const ours = (await rowChips(page).allTextContents()).map(t => t.trim()).filter(t => t.startsWith(`E2E Row ${STAMP}`))
    expect(ours).toEqual(tags.slice(0, ours.length).map(t => t.name))
  })

  test('"All tags" lists every tag; a hidden one picked there becomes the active chip', async ({ page }) => {
    await openNews(page, 1280)
    // Second-oldest: hidden, and of ordinary length (the oldest is the long one)
    const oldest = tags[tags.length - 2]
    await expect(rowChips(page).filter({ hasText: oldest.name })).toHaveCount(0)

    await page.getByTestId('all-tags').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    for (const t of tags) await expect(dialog.getByTestId('all-tags-chip').filter({ hasText: t.name })).toHaveCount(1)

    await dialog.getByTestId('all-tags-chip').filter({ hasText: oldest.name }).click()
    await expect(dialog).toHaveCount(0)
    const active = page.locator('.nf-controls .nf-tag-btn.active')
    await expect(active).toHaveText(oldest.name)
    await expect(active).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`[?&]tag=${oldest.slug}`))
    await expect(page.locator('#news-grid .nf-card')).toHaveCount(1)
    await expect(page.locator('#news-grid .nf-card')).toContainText(postTitle(tags.length - 2))
  })

  test('a long active tag never pushes "All tags" out of the row', async ({ page }) => {
    const oldest = tags[tags.length - 1]
    for (const width of [1280, 1024, 820]) {
      await openNews(page, width, `?tag=${oldest.slug}`)
      const more = page.getByTestId('all-tags')
      await expect(more).toBeVisible()
      const row = (await page.getByTestId('news-tag-row').boundingBox())!
      const moreBox = (await more.boundingBox())!
      expect(moreBox.x + moreBox.width, `at ${width}px`).toBeLessThanOrEqual(row.x + row.width + 0.5)

      // The active tag is on screen whole: as a chip left of the button, or —
      // with no room for it — as the button's own label.
      const chip = page.locator('.nf-controls .nf-tag-btn.active')
      if (await chip.count()) {
        const c = (await chip.boundingBox())!
        expect(c.x + c.width, `at ${width}px`).toBeLessThanOrEqual(moreBox.x)
      } else {
        await expect(more).toHaveClass(/active/)
        await expect(more).toHaveAttribute('title', oldest.name)
      }
    }
  })

  test('picking a tag puts focus back on the row, on its chip', async ({ page }) => {
    await openNews(page, 1280)
    await page.getByTestId('all-tags').click()
    await page.getByRole('dialog').getByTestId('all-tags-chip').filter({ hasText: tags[5].name }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('.nf-controls .nf-tag-btn.active')).toBeFocused()
  })

  test('closing the list with Escape returns focus to its button', async ({ page }) => {
    await openNews(page, 1280)
    await page.getByTestId('all-tags').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('all-tags')).toBeFocused()
  })

  test('a focused chip shows its focus ring inside the row, where it cannot be clipped', async ({ page }) => {
    await openNews(page, 1280)
    await page.locator('input.nf-search').focus()
    await page.keyboard.press('Shift+Tab')
    const focused = page.locator('.nf-controls .tb-chip:focus-visible')
    await expect(focused).toHaveCount(1)
    const ring = await focused.evaluate(el => {
      const cs = getComputedStyle(el)
      return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth), offset: parseFloat(cs.outlineOffset) }
    })
    expect(ring.style).not.toBe('none')
    expect(ring.offset + ring.width).toBeLessThanOrEqual(0)
  })

  test('Escape closes the tag list', async ({ page }) => {
    await openNews(page, 1280)
    await page.getByTestId('all-tags').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('?tag= of a tag that does not fit shows it active on load', async ({ page }) => {
    const oldest = tags[tags.length - 2] // hidden, ordinary length
    await openNews(page, 1280, `?tag=${oldest.slug}`)
    const active = page.locator('.nf-controls .nf-tag-btn.active')
    await expect(active).toHaveText(oldest.name)
    await expect(active).toBeVisible()
  })

  test('phones get one Tags button on the search line, which opens the list', async ({ page }) => {
    await openNews(page, 390)
    await expect(rowChips(page)).toHaveCount(0)
    const button = page.getByTestId('tags-button')
    await expect(button).toBeVisible()
    const [b, s] = [(await button.boundingBox())!, (await page.locator('input.nf-search').boundingBox())!]
    expect(Math.abs((b.y + b.height / 2) - (s.y + s.height / 2))).toBeLessThanOrEqual(3)

    await button.click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('dialog').getByTestId('all-tags-chip').filter({ hasText: tags[3].name }).click()
    await expect(button).toHaveText(tags[3].name)
  })
})
