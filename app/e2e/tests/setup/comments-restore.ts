import fs from 'node:fs'
import { test as teardown, expect } from '@playwright/test'
import { adminHeaders, rebuildAndWait } from '../../fixtures/admin-api'
import { COMMENTS_STATE } from './comments-state'

/**
 * Puts the `comments` module back the way `comments-on.ts` found it — off again
 * only if that setup is what turned it on — and rebuilds, so the served site
 * matches the band's setting after the run, not the suite's.
 */
teardown('restore the comments switch', async ({ request }) => {
  teardown.setTimeout(240_000)
  if (!fs.existsSync(COMMENTS_STATE)) return
  const { turnedOn } = JSON.parse(fs.readFileSync(COMMENTS_STATE, 'utf-8')) as { turnedOn: boolean }
  if (turnedOn) {
    const put = await request.put('/api/admin/modules/comments', {
      headers: adminHeaders(),
      data: { enabled: false },
    })
    expect(put.ok(), `PUT comments off → ${put.status()} ${await put.text()}`).toBe(true)
    await rebuildAndWait(request, Date.now())
  }
  fs.rmSync(COMMENTS_STATE)
})
