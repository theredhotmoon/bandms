import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import { adminHeaders, postRequiredFields, rebuildAndWait } from '../../fixtures/admin-api'
import { seedFanSession, type SeededFanSession } from '../../fixtures/seed'
import { anonymousVisitor } from '../../fixtures/visitor'

test.use({ storageState: 'e2e/.auth/admin.json' })

/*
 * The site-wide comments switch — the `comments` website module, flipped from
 * the Comments page and mirrored on Website modules.
 *
 * Runs in its own project (`comments-switch` in playwright.config.ts), last in
 * the run: switching comments off site-wide would fail every other comment
 * spec running beside it. afterAll puts the row back as it found it.
 *
 * Nothing here needs a rebuild: the public island asks the API on every page
 * view, and the API answers "disabled" from the switch. The public check uses
 * an article the built News page already links to.
 */
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'
const STAMP = `${Date.now()}${Math.floor(Math.random() * 1000)}`
const BODY = `E2E switch comment ${STAMP}`

let postId: number | null = null
let fan: SeededFanSession
let original: boolean | null = null
let article: string | null = null

async function moduleEnabled(request: APIRequestContext): Promise<boolean> {
  const res = await request.get('/api/admin/modules', { headers: adminHeaders() })
  if (!res.ok()) throw new Error(`Reading the modules failed: ${res.status()}`)
  const row = ((await res.json()) as { data: { slug: string; enabled: boolean }[] }).data
    .find((m) => m.slug === 'comments')
  if (!row) throw new Error('No `comments` module row — has the migration run?')
  return row.enabled
}

async function setModule(request: APIRequestContext, enabled: boolean): Promise<void> {
  const res = await request.put('/api/admin/modules/comments', { headers: adminHeaders(), data: { enabled } })
  expect(res.status()).toBe(200)
}

async function publicAnswer(request: APIRequestContext) {
  return (await request.get(`/api/posts/${postId}/comments`)).json()
}

/** What the article's comment island asked the API, after scrolling it into view. */
async function islandAnswer(page: Page, url: string): Promise<{ enabled: boolean } | null> {
  const answered = page.waitForResponse((r) => /\/api\/posts\/\d+\/comments$/.test(new URL(r.url()).pathname), { timeout: 10_000 })
  await page.goto(url)
  const anchor = page.locator('#comments')
  if (await anchor.count() === 0) return null
  await anchor.scrollIntoViewIfNeeded()
  return (await answered.catch(() => null))?.json() ?? null
}

/**
 * A built article, not another spec's fixture, whose island is baked and whose
 * own flag is on — so "the switch hid it" can only mean the switch. An article
 * with comments already closed would pass the off-test whatever the switch did.
 */
async function openArticleUrl(page: Page, request: APIRequestContext): Promise<string | null> {
  const config = await (await request.get('/api/site-config?lang=en')).json()
  if (config?.modules?.posts === false) return null
  const section = config?.module_config?.posts?.slug || 'posts'
  await page.goto(`${WEB}/en/${section}/`)
  const links = await page.locator('a.nf-featured, a.nf-card').evaluateAll((as) =>
    [...new Set(as.map((a) => a.getAttribute('href')).filter((h): h is string => !!h))])
  for (const href of links.filter((h) => !/\/e2e-/i.test(h)).slice(0, 5)) {
    const url = new URL(href, WEB).href
    if ((await islandAnswer(page, url))?.enabled === true) return url
  }
  return null
}

test.describe.serial('Admin — site-wide comments switch', () => {
  test.beforeAll(async ({ request, browser }) => {
    original = await moduleEnabled(request)
    if (!original) await setModule(request, true)

    const res = await request.post('/api/posts', {
      headers: adminHeaders(),
      data: {
        ...(await postRequiredFields(request)),
        title: { en: `E2E Comment Switch ${STAMP}` },
        published_at: new Date().toISOString(),
        blocks: [{ type: 'text', payload: { body: { en: '<p>Body</p>' } } }],
      },
    })
    if (!res.ok()) throw new Error(`Seeding the post failed: ${res.status()} ${await res.text()}`)
    postId = ((await res.json()) as { data: { id: number } }).data.id
    fan = seedFanSession(`E2E Switch Fan ${STAMP}`)
    // Written while on, so there is one to look after once comments are off.
    const comment = await request.post(`/api/fan/posts/${postId}/comments`, {
      headers: { Authorization: `Bearer ${fan.token}`, Accept: 'application/json' },
      data: { body: BODY },
    })
    if (!comment.ok()) throw new Error(`Seeding the comment failed: ${comment.status()} ${await comment.text()}`)

    const page = await browser.newPage({ storageState: anonymousVisitor() })
    article = await openArticleUrl(page, request)
    await page.close()
  })

  test.afterAll(async ({ request }) => {
    if (postId !== null) await request.delete(`/api/posts/${postId}`, { headers: adminHeaders() })
    if (original !== null) await setModule(request, original)
    // A test below rebuilds while comments are off, which bakes every article
    // with its section hidden until the island asks. Rebuild once more, so the
    // next run's comment specs start from the site as it was.
    if (article !== null) await rebuildAndWait(request, Date.now())
  })

  test('a failed read leaves the brake on the page', async ({ page }) => {
    await page.route('**/api/admin/comment-switch', (route) => route.fulfill({ status: 500, json: { message: 'down' } }))
    await page.goto('/admin/comments')
    await expect(page.getByTestId('comments-switch-load-failed')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('comments-site-switch')).toBeEnabled()
    await expect(page.getByTestId('comments-off-notice')).toHaveCount(0)
  })

  test('the Comments page switch turns comments off everywhere', async ({ page, request }) => {
    await page.goto('/admin/comments')
    const box = page.getByTestId('comments-site-switch')
    await expect(box).toBeChecked()
    await expect(page.getByTestId('comments-off-notice')).toHaveCount(0)

    await box.uncheck()
    await expect(page.getByTestId('comments-off-notice')).toBeVisible()
    await expect.poll(() => moduleEnabled(request)).toBe(false)

    expect(await publicAnswer(request)).toEqual({ data: [], enabled: false })
    const refused = await request.post(`/api/fan/posts/${postId}/comments`, {
      headers: { Authorization: `Bearer ${fan.token}`, Accept: 'application/json' },
      data: { body: 'spam' },
    })
    expect(refused.status()).toBe(403)

    // One setting: Website modules shows the same row as off.
    await page.goto('/admin/website-modules')
    await expect(page.getByTestId('module-row-comments')).toHaveAttribute('data-enabled', 'false')
  })

  // Comments stays in the menu while off because this is where the band looks
  // after what is already posted. Fails if moderation starts honouring the
  // switch, or the page stops listing while it is off.
  test('the comments already posted can still be moderated while off', async ({ page, request }) => {
    await page.goto('/admin/comments')
    await expect(page.getByTestId('comments-off-notice')).toBeVisible()
    const row = page.getByTestId('comment-row').filter({ hasText: BODY })
    await expect(row).toHaveCount(1)
    await expect(row).toHaveAttribute('data-hidden', 'false')

    await row.getByTestId('comment-toggle-hidden').click()
    await expect(row).toHaveAttribute('data-hidden', 'true')
    await row.getByTestId('comment-toggle-hidden').click()
    await expect(row).toHaveAttribute('data-hidden', 'false')

    // Still nothing public while off, whatever the comment's own state.
    expect(await publicAnswer(request)).toEqual({ data: [], enabled: false })
  })

  test('the post editor hides its checkbox while off, and keeps the post\'s own choice', async ({ page, request }) => {
    await page.goto(`/admin/posts?edit=${postId}`)
    await expect(page.locator('.modal-overlay')).toBeVisible()
    await expect(page.getByTestId('post-comments-enabled')).toHaveCount(0)

    // Save stays disabled on an untouched form, so change something else: the
    // save must still carry the hidden box's stored value.
    await page.getByTestId('trans-input-post.title-en').fill(`E2E Comment Switch ${STAMP} edited`)
    await page.locator('.modal-overlay').getByRole('button', { name: /^(Save|Update)/ }).click()
    await expect(page.locator('.modal-overlay')).toHaveCount(0)
    const stored = await (await request.get(`/api/admin/posts/${postId}`, { headers: adminHeaders() })).json() as
      { data: { title: string; comments_enabled: boolean } }
    expect(stored.data.title).toBe(`E2E Comment Switch ${STAMP} edited`)
    expect(stored.data.comments_enabled).toBe(true)
  })

  test('a built article loses its comment section without a rebuild', async ({ browser }) => {
    test.skip(article === null, 'Needs a published, non-E2E post with comments open')
    const visitor = await browser.newPage({ storageState: anonymousVisitor() })
    expect((await islandAnswer(visitor, article!))?.enabled).toBe(false)
    await expect(visitor.getByTestId('post-comments')).toHaveCount(0)
    await visitor.close()
  })

  test('a rebuild while off still bakes the island, so switching on needs no rebuild', async ({ browser, request }) => {
    test.skip(article === null, 'Needs a published, non-E2E post with comments open')
    await rebuildAndWait(request, Date.now())
    // Built while off, the page ships no comment form at all — not even for the
    // moment before the island asks — so no-JS visitors and crawlers see none.
    const html = await (await request.get(article!)).text()
    expect(html).toContain('id="comments"')
    expect(html).not.toContain('data-testid="post-comments"')

    const visitor = await browser.newPage({ storageState: anonymousVisitor() })
    expect((await islandAnswer(visitor, article!))?.enabled).toBe(false)
    await expect(visitor.getByTestId('post-comments')).toHaveCount(0)
    await visitor.close()
  })

  test('switching back on restores the section and the checkbox', async ({ page, request }) => {
    await page.goto('/admin/comments')
    await page.getByTestId('comments-site-switch').check()
    await expect(page.getByTestId('comments-off-notice')).toHaveCount(0)
    await expect.poll(() => moduleEnabled(request)).toBe(true)
    expect((await publicAnswer(request)).enabled).toBe(true)

    await page.goto(`/admin/posts?edit=${postId}`)
    await expect(page.getByTestId('post-comments-enabled')).toBeChecked()
  })

  test('the article shows its comments again, with no rebuild since switching on', async ({ browser }) => {
    test.skip(article === null, 'Needs a published, non-E2E post with comments open')
    const visitor = await browser.newPage({ storageState: anonymousVisitor() })
    expect((await islandAnswer(visitor, article!))?.enabled).toBe(true)
    await expect(visitor.getByTestId('post-comments')).toHaveAttribute('data-loaded', 'true')
    await visitor.close()
  })
})
