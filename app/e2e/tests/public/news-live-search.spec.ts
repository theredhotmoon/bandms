import { anonymousVisitor } from '../../fixtures/visitor'
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import { failOnPageError } from '../../fixtures/page-errors'
import { adminHeaders, postRequiredFields, rebuildAndWait } from '../../fixtures/admin-api'

/**
 * The News search box's live results: typing lists up to ten matching posts
 * under the box and leaves the grid alone; a result opens its post; Enter or
 * "Find more posts" hands the term to the grid. Design:
 * docs/superpowers/specs/2026-12-08-news-live-search-design.md.
 *
 * Seeds twelve posts sharing one new tag and this run's stamp in their
 * titles — more than the dropdown's ten — rebuilds, and deletes them after.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'
const API = process.env.E2E_API_URL ?? 'http://localhost:8081'
const STAMP = `${Date.now()}${Math.floor(Math.random() * 1000)}`
const TITLE = `E2E Live ${STAMP}`
const COUNT = 12

test.use({ storageState: anonymousVisitor() })

let newsUrl = ''
let tagId = 0
let tagName = ''
const postIds: number[] = []

async function api(request: APIRequestContext, method: 'post' | 'delete', path: string, data?: unknown) {
  const res = await request[method](`${API}${path}`, { headers: adminHeaders(), data })
  if (!res.ok()) throw new Error(`${method.toUpperCase()} ${path} → ${res.status()} ${await res.text()}`)
  return res.status() === 204 ? null : res.json()
}

/** The dropdown's own request — ten at most, which the grid never asks for. */
const isLiveRequest = (url: URL) =>
  url.pathname === '/api/posts' && url.searchParams.has('search') && url.searchParams.get('limit') === '10'

async function openNews(page: Page) {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(newsUrl)
  // client:idle — wait for hydration, or a value typed before it is wiped.
  await expect(page.locator('astro-island[ssr]', { has: page.locator('.nf-controls') })).toHaveCount(0)
}

/**
 * Every grid card matches. Polled as a whole: the seeds are the newest posts,
 * so the unfiltered grid already *starts* with matches and a first-card check
 * passes before the filtered list has arrived.
 */
async function expectGridFilteredTo(page: Page, term: string) {
  const cards = page.locator('#news-grid .nf-card')
  await expect.poll(async () => {
    const texts = await cards.allTextContents()
    return texts.length > 0 && texts.every(t => t.includes(term))
  }).toBe(true)
}

test.describe.serial('Public — news live search', () => {
  failOnPageError()

  test.beforeAll(async ({ request }) => {
    const config = await (await request.get(`${API}/api/site-config?lang=en`)).json()
    test.skip(config?.modules?.posts === false, 'News module is off')
    newsUrl = `${WEB}/en/${config?.module_config?.posts?.slug ?? 'news'}`

    tagName = `Live tag ${STAMP}`
    tagId = (await api(request, 'post', '/api/tags', { name: { en: tagName } })).data.id
    const required = await postRequiredFields(request, API)
    for (let i = 0; i < COUNT; i++) {
      const post = await api(request, 'post', '/api/posts', {
        ...required,
        title: { en: `${TITLE} #${i}` },
        tag_ids: [tagId],
        published_at: new Date(Date.now() - (i + 1) * 60_000).toISOString(),
        blocks: [{ type: 'text', payload: { body: { en: '<p>Body</p>' } } }],
      })
      postIds.push(post.data.id)
    }
    await rebuildAndWait(request, Date.now(), API)
  })

  test.afterAll(async ({ request }) => {
    for (const id of postIds) await api(request, 'delete', `/api/posts/${id}`)
    if (tagId) await api(request, 'delete', `/api/tags/${tagId}`)
    // The baked page still lists the deleted seeds until the site is rebuilt.
    await rebuildAndWait(request, Date.now(), API)
  })

  test('typing shows at most ten matches and does not touch the grid', async ({ page }) => {
    await openNews(page)
    const cards = page.locator('#news-grid .nf-card')
    const before = await cards.count()
    const firstBefore = await cards.first().textContent()

    await page.locator('input.nf-search').fill(STAMP)
    const options = page.getByRole('listbox').getByRole('option')
    await expect(options).toHaveCount(10)
    for (const text of await options.allTextContents()) expect(text).toContain(STAMP)

    expect(await cards.count()).toBe(before)
    expect(await cards.first().textContent()).toBe(firstBefore)
  })

  test('clicking a result opens that post', async ({ page }) => {
    await openNews(page)
    await page.locator('input.nf-search').fill(STAMP)
    const option = page.getByRole('option').first()
    const title = (await option.locator('.ls-title').textContent())?.trim() ?? ''
    expect(title).toContain(STAMP)
    await option.click()
    await expect(page).toHaveURL(/\/en\/[^/]+\/[^/?]+/)
    await expect(page.locator('h1')).toContainText(title)
  })

  test('"Find more posts" hands the term to the grid', async ({ page }) => {
    await openNews(page)
    await page.locator('input.nf-search').fill(STAMP)
    await expect(page.getByRole('option')).toHaveCount(10)
    await page.getByTestId('live-search-more').click()

    await expect(page.getByRole('listbox')).toHaveCount(0)
    await expectGridFilteredTo(page, STAMP)
  })

  test('Enter applies the typed text at once, without waiting for the pause', async ({ page }) => {
    await openNews(page)
    const search = page.locator('input.nf-search')
    await search.fill(STAMP)
    await search.press('Enter')
    await expectGridFilteredTo(page, STAMP)
  })

  test('arrow keys move through the results and Escape closes them', async ({ page }) => {
    await openNews(page)
    const search = page.locator('input.nf-search')
    await search.fill(STAMP)
    const options = page.getByRole('option')
    await expect(options).toHaveCount(10)

    await search.press('ArrowDown')
    await search.press('ArrowDown')
    const second = await options.nth(1).getAttribute('id')
    await expect(search).toHaveAttribute('aria-activedescendant', second!)
    await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true')

    await search.press('Escape')
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await expect(search).toBeFocused()
    await expect(search).toHaveValue(STAMP)
  })

  test('typing on after highlighting a result makes Enter search, not open the old result', async ({ page }) => {
    await openNews(page)
    const search = page.locator('input.nf-search')
    await search.fill(STAMP.slice(0, -1))
    await expect(page.getByRole('option').first()).toBeVisible()
    await search.press('ArrowDown')
    await expect(search).toHaveAttribute('aria-activedescendant', /.+/)
    await search.press(STAMP.slice(-1))
    await search.press('Enter')
    await expectGridFilteredTo(page, STAMP)
    await expect(page).toHaveURL(newsUrl)
  })

  test('the pointer leaving the list un-highlights its result', async ({ page }) => {
    await openNews(page)
    const search = page.locator('input.nf-search')
    await search.fill(STAMP)
    await page.getByRole('option').nth(2).hover()
    await expect(search).toHaveAttribute('aria-activedescendant', /.+/)
    await page.mouse.move(5, 5)
    await expect(search).not.toHaveAttribute('aria-activedescendant', /.+/)
  })

  test('an answer that lands after Escape does not reopen the list', async ({ page }) => {
    await openNews(page)
    await page.route(isLiveRequest, async (route) => {
      await new Promise(r => setTimeout(r, 1500))
      await route.continue().catch(() => { /* aborted by the island — the point */ })
    })
    const search = page.locator('input.nf-search')
    const sent = page.waitForRequest(r => isLiveRequest(new URL(r.url())))
    await search.fill(STAMP)
    await sent
    await search.press('Escape')
    await page.waitForTimeout(2500)
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await expect(page.getByTestId('live-search')).toHaveCount(0)
  })

  test('clearing the box clears the grid’s search too', async ({ page }) => {
    await openNews(page)
    const cards = page.locator('#news-grid .nf-card')
    const before = await cards.count()
    const search = page.locator('input.nf-search')
    await search.fill(STAMP)
    await search.press('Enter')
    await expectGridFilteredTo(page, STAMP)

    await search.fill('')
    await expect(cards).toHaveCount(before)
  })

  test('the list searches within the active tag', async ({ page }) => {
    await openNews(page)
    await page.locator('.nf-controls .nf-tag-btn', { hasText: tagName }).click()
    const live = page.waitForRequest(r => isLiveRequest(new URL(r.url())))
    await page.locator('input.nf-search').fill(STAMP)
    const url = new URL((await live).url())
    expect(url.searchParams.get('tag_id')).toBe(String(tagId))
  })

  test('on a phone the list stays on screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(newsUrl)
    await expect(page.locator('astro-island[ssr]', { has: page.locator('.nf-controls') })).toHaveCount(0)
    await page.locator('input.nf-search').fill(STAMP)
    const panel = page.getByTestId('live-search')
    await expect(panel).toBeVisible()
    const box = (await panel.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
  })

  test('no match is announced through a live region that was there before it', async ({ page }) => {
    await openNews(page)
    // Present (empty) before typing: a live region inserted already filled is
    // not announced by most screen readers.
    const status = page.getByTestId('live-search-status')
    await expect(status).toHaveCount(1)
    await expect(status).toHaveText('')
    const search = page.locator('input.nf-search')
    await search.fill(`zzzz${STAMP}`)
    await expect(page.getByTestId('live-search-empty')).toBeVisible()
    await expect(status).not.toHaveText('')
    // Heard, not seen: the visible "no match" line is the panel's own.
    const box = (await status.boundingBox())!
    expect(box.width * box.height).toBeLessThanOrEqual(1)
    // aria-expanded points at a list that exists, even an empty one.
    await expect(search).toHaveAttribute('aria-expanded', 'true')
    const controls = await search.getAttribute('aria-controls')
    await expect(page.locator(`[id="${controls}"]`)).toHaveCount(1)
  })

  test('a failed search says so, and still offers the grid', async ({ page }) => {
    await openNews(page)
    await page.route(isLiveRequest, route => route.abort())
    await page.locator('input.nf-search').fill(STAMP)
    await expect(page.getByTestId('live-search-error')).toBeVisible()
    await page.unroute(isLiveRequest)
    await page.getByTestId('live-search-more').click()
    await expectGridFilteredTo(page, STAMP)
  })

  test('ArrowDown after a tag change searches again instead of reopening old results', async ({ page }) => {
    await openNews(page)
    const search = page.locator('input.nf-search')
    await search.fill(STAMP)
    await expect(page.getByRole('option').first()).toBeVisible()
    await search.press('Escape')
    await page.locator('.nf-controls .nf-tag-btn', { hasText: tagName }).click()
    const again = page.waitForRequest(r => isLiveRequest(new URL(r.url())) && new URL(r.url()).searchParams.get('tag_id') === String(tagId))
    await search.focus()
    await search.press('ArrowDown')
    await again
  })

  test('ArrowDown during the typing pause asks again instead of highlighting old rows', async ({ page }) => {
    await openNews(page)
    const search = page.locator('input.nf-search')
    await search.fill(STAMP.slice(0, -1))
    await expect(page.getByRole('option').first()).toBeVisible()
    // Hold the next answer back so the old rows are still on screen.
    await page.route(isLiveRequest, async (route) => {
      await new Promise(r => setTimeout(r, 1500))
      await route.continue().catch(() => {})
    })
    await search.press(STAMP.slice(-1))
    await search.press('ArrowDown')
    // Read once, not retried: the held-back answer would clear it in time.
    expect(await search.getAttribute('aria-activedescendant')).toBeNull()
    await search.press('Enter')
    await expectGridFilteredTo(page, STAMP)
    await expect(page).toHaveURL(newsUrl)
  })

  test('Enter that confirms an input-method character does not search', async ({ page }) => {
    await openNews(page)
    const search = page.locator('input.nf-search')
    await search.fill(STAMP)
    await expect(page.getByRole('option').first()).toBeVisible()
    let gridAsked = false
    page.on('request', r => {
      const url = new URL(r.url())
      if (url.pathname === '/api/posts' && url.searchParams.has('search') && !isLiveRequest(url)) gridAsked = true
    })
    await search.dispatchEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })
    await page.waitForTimeout(800)
    expect(gridAsked).toBe(false)
    await expect(page.getByRole('listbox')).toBeVisible()
  })

  test('no match says so, with nothing to pick', async ({ page }) => {
    await openNews(page)
    await page.locator('input.nf-search').fill(`zzzz${STAMP}`)
    await expect(page.getByTestId('live-search-empty')).toBeVisible()
    await expect(page.getByRole('option')).toHaveCount(0)
  })
})
