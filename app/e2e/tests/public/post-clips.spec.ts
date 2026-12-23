import { anonymousVisitor } from '../../fixtures/visitor'
import { test, expect } from '@playwright/test'
import { failOnPageError } from '../../fixtures/page-errors'
import { adminHeaders, postRequiredFields, rebuildAndWait, moduleSectionSlug } from '../../fixtures/admin-api'
import { expectLoneClipFillsRow } from '../../fixtures/clips-grid'
import { dayOffset, visitAt } from '../../fixtures/clock'

/**
 * Videos linked to a news post (admin → Link to… → Videos) are listed at the
 * foot of the article — except one a reference block already embeds in the
 * text, which shows where the band placed it and never a second time.
 *
 * Seeds two clips and a published post that links both and embeds the
 * second, plus a post that only links both (so its foot lists two) and a show
 * with one clip, rebuilds, checks, then deletes everything and rebuilds.
 *
 * The two-clip post is also linked to that show (still to come) and to one
 * long played: a show to come sits right under the text, a played one at the
 * very end of the article, below the videos.
 */
const GIG_DATE = '2096-07-07'
// Played a month ago, not decades: the API lists shows oldest first, and other
// specs take concerts[0] as shared ground, so ours must not become it.
const PLAYED_DATE = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:4322'
const API = process.env.E2E_API_URL ?? 'http://localhost:8081'

test.use({ storageState: anonymousVisitor() })

test.describe.serial('Public — videos linked from a news post', () => {
  failOnPageError()

  const stamp = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`
  const footTitle = `E2E Foot Clip ${stamp}`
  const inlineTitle = `E2E Inline Clip ${stamp}`
  const postTitle = `E2E Clips Post ${stamp}`
  const clipIds: number[] = []
  let gigClipId: number | null = null
  let postId: number | null = null
  let postSlug = ''
  let pairPostId: number | null = null
  let pairPostSlug = ''
  let venueId: number | null = null
  let concertId: number | null = null
  let playedConcertId: number | null = null
  let concertSlug = ''
  let concertsSection: string | null = null
  let postsSection: string | null = null
  let enabledPosts = false

  test.beforeAll(async ({ request }) => {
    test.setTimeout(300_000)
    const modules = (await (await request.get(`${API}/api/admin/modules`, { headers: adminHeaders() })).json())
      .data as { slug: string; enabled: boolean }[]
    if (modules.find(m => m.slug === 'posts')?.enabled === false) {
      const on = await request.put(`${API}/api/admin/modules/posts`, { headers: adminHeaders(), data: { enabled: true } })
      expect(on.ok(), await on.text()).toBeTruthy()
      enabledPosts = true
    }
    postsSection = await moduleSectionSlug(request, 'posts', 'en', API)

    for (const [title, v] of [[footTitle, 'aaa'], [inlineTitle, 'bbb']]) {
      const clip = await request.post(`${API}/api/clips`, {
        headers: adminHeaders(),
        data: { url: `https://vimeo.com/${Date.now() % 1e8}${v === 'aaa' ? 1 : 2}`, title: { en: title }, category: 'live' },
      })
      expect(clip.status(), await clip.text()).toBe(201)
      clipIds.push((await clip.json()).data.id)
    }

    // Its own show: concerts[0] is shared, and other specs hang clips on it.
    concertsSection = await moduleSectionSlug(request, 'concerts', 'en', API)
    const venue = await request.post(`${API}/api/venues`, { headers: adminHeaders(), data: { name: `E2E Clip Venue ${stamp}` } })
    expect(venue.status(), await venue.text()).toBe(201)
    venueId = (await venue.json()).data.id
    const concert = await request.post(`${API}/api/concerts`, {
      headers: adminHeaders(),
      data: { venue_id: venueId, date: GIG_DATE, name: { en: `E2E Clip Gig ${stamp}` } },
    })
    expect(concert.status(), await concert.text()).toBe(201)
    concertId = (await concert.json()).data.id
    concertSlug = (await concert.json()).data.slug
    const playedConcert = await request.post(`${API}/api/concerts`, {
      headers: adminHeaders(),
      data: { venue_id: venueId, date: PLAYED_DATE, name: { en: `E2E Played Gig ${stamp}` } },
    })
    expect(playedConcert.status(), await playedConcert.text()).toBe(201)
    playedConcertId = (await playedConcert.json()).data.id
    const gigClip = await request.post(`${API}/api/clips`, {
      headers: adminHeaders(),
      data: {
        url: `https://vimeo.com/${Date.now() % 1e8}3`, title: { en: `E2E Gig Clip ${stamp}` }, category: 'live',
        attach: [{ type: 'concert', id: concertId }],
      },
    })
    expect(gigClip.status(), await gigClip.text()).toBe(201)
    gigClipId = (await gigClip.json()).data.id

    const post = await request.post(`${API}/api/posts`, {
      headers: adminHeaders(),
      data: {
        ...(await postRequiredFields(request, API)),
        title: { en: postTitle },
        published_at: new Date(Date.now() - 3_600_000).toISOString().slice(0, 16),
        clip_ids: clipIds,
        blocks: [{ type: 'ref', payload: { entity: 'clip', id: clipIds[1] } }],
      },
    })
    expect(post.status(), await post.text()).toBe(201)
    const body = (await post.json()).data
    postId = body.id
    postSlug = body.translations?.slug?.en ?? body.slug

    const pairPost = await request.post(`${API}/api/posts`, {
      headers: adminHeaders(),
      data: {
        ...(await postRequiredFields(request, API)),
        title: { en: `E2E Two Clips Post ${stamp}` },
        published_at: new Date(Date.now() - 3_600_000).toISOString().slice(0, 16),
        clip_ids: clipIds,
        concert_ids: [concertId, playedConcertId],
      },
    })
    expect(pairPost.status(), await pairPost.text()).toBe(201)
    const pairBody = (await pairPost.json()).data
    pairPostId = pairBody.id
    pairPostSlug = pairBody.translations?.slug?.en ?? pairBody.slug

    await rebuildAndWait(request, Date.now(), API)
  })

  test.afterAll(async ({ request }) => {
    test.setTimeout(240_000)
    if (postId !== null) await request.delete(`${API}/api/posts/${postId}`, { headers: adminHeaders() })
    if (pairPostId !== null) await request.delete(`${API}/api/posts/${pairPostId}`, { headers: adminHeaders() })
    for (const id of clipIds) await request.delete(`${API}/api/clips/${id}`, { headers: adminHeaders() })
    if (gigClipId !== null) await request.delete(`${API}/api/clips/${gigClipId}`, { headers: adminHeaders() })
    if (concertId !== null) await request.delete(`${API}/api/concerts/${concertId}`, { headers: adminHeaders() })
    if (playedConcertId !== null) await request.delete(`${API}/api/concerts/${playedConcertId}`, { headers: adminHeaders() })
    if (venueId !== null) await request.delete(`${API}/api/venues/${venueId}`, { headers: adminHeaders() })
    if (enabledPosts) {
      await request.put(`${API}/api/admin/modules/posts`, { headers: adminHeaders(), data: { enabled: false } })
    }
    await rebuildAndWait(request, Date.now(), API)
  })

  test('lists linked videos at the foot, skipping one already embedded in the text', async ({ page }) => {
    await page.goto(`${WEB}/en/${postsSection}/${postSlug}`)

    const foot = page.getByTestId('post-clips')
    // One video at the foot, so the heading is singular.
    await expect(foot.getByRole('heading', { name: 'Video', exact: true })).toBeVisible()
    await expect(foot.locator('.clips-item')).toHaveCount(1)
    await expect(foot).toContainText(footTitle)
    await expect(foot).not.toContainText(inlineTitle)

    // The embedded one is still on the page — once, in the article text.
    await expect(page.getByText(inlineTitle)).toHaveCount(1)
  })

  test('a lone video fills the article width', async ({ page }) => {
    await page.goto(`${WEB}/en/${postsSection}/${postSlug}`)

    await expectLoneClipFillsRow(page.getByTestId('post-clips'))
  })

  test('a lone video fills the row on a show page, within the screen', async ({ page }) => {
    await page.goto(`${WEB}/en/${concertsSection}/${concertSlug}`)

    await expectLoneClipFillsRow(page.getByTestId('clips-grid'))
  })

  test('two videos share the row, half each', async ({ page }) => {
    await page.goto(`${WEB}/en/${postsSection}/${pairPostSlug}`)

    const foot = page.getByTestId('post-clips')
    const items = foot.locator('.clips-item')
    await expect(items).toHaveCount(2)
    await expect(foot.getByRole('heading', { name: 'Videos', exact: true })).toBeVisible()
    const list = (await foot.locator('.clips-list').boundingBox())!
    const [a, b] = [(await items.nth(0).boundingBox())!, (await items.nth(1).boundingBox())!]
    expect(a.width).toBeLessThan(list.width / 2)
    expect(Math.abs(a.y - b.y)).toBeLessThan(2)
  })

  test('a show to come sits under the text, a played one below the videos', async ({ page }) => {
    await page.goto(`${WEB}/en/${postsSection}/${pairPostSlug}`)

    const toCome = page.getByTestId('post-concerts').getByTestId('post-concert-card')
    const played = page.getByTestId('post-concerts-played').getByTestId('post-concert-card')
    await expect(toCome).toHaveCount(1)
    await expect(toCome).toContainText(`E2E Clip Gig ${stamp}`)
    await expect(played).toHaveCount(1)
    await expect(played).toContainText(`E2E Played Gig ${stamp}`)

    const clips = (await page.getByTestId('post-clips').boundingBox())!
    expect((await toCome.boundingBox())!.y).toBeLessThan(clips.y)
    expect((await played.boundingBox())!.y).toBeGreaterThan(clips.y + clips.height - 1)

    // Moved, not broken: the played card still opens its dialog.
    await played.click()
    await expect(page.getByTestId('post-concert-dialog').filter({ hasText: `E2E Played Gig ${stamp}` })).toBeVisible()
  })

  test('a show played since the page was built joins the played ones at the end', async ({ page }) => {
    // The clock moves, not the concert: the HTML still has the card on top.
    await visitAt(page, `${WEB}/en/${postsSection}/${pairPostSlug}`, dayOffset(GIG_DATE, 2))

    await expect(page.getByTestId('post-concerts')).toBeHidden()
    const played = page.getByTestId('post-concerts-played').getByTestId('post-concert-card')
    await expect(played).toHaveCount(2)

    const clips = (await page.getByTestId('post-clips').boundingBox())!
    for (const card of await played.all()) {
      expect((await card.boundingBox())!.y).toBeGreaterThan(clips.y + clips.height - 1)
    }
    // The header's event link follows the cards, and a moved card still opens.
    await expect(page.getByTestId('post-event-trigger')).toHaveAttribute('href', '#post-concerts-played')
    await played.filter({ hasText: `E2E Clip Gig ${stamp}` }).click()
    await expect(page.getByTestId('post-concert-dialog').filter({ hasText: `E2E Clip Gig ${stamp}` })).toBeVisible()
  })
})
