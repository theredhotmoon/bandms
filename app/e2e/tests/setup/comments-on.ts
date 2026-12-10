import fs from 'node:fs'
import { test as setup, expect } from '@playwright/test'
import { adminHeaders, rebuildAndWait } from '../../fixtures/admin-api'
import { COMMENTS_STATE } from './comments-state'

/**
 * Switches news comments on for the run.
 *
 * The site-wide `comments` website module may well be off in a database pulled
 * from production — the band keeps it off there. Left that way, every spec that
 * signs a fan in under a post or writes a comment meets "Comments are closed"
 * (403) and fails for a reason that has nothing to do with its code. So this
 * turns the switch on and records whether it did; `comments-restore.ts`, this
 * project's teardown, puts it back.
 *
 * Off is not left untested: comments-switch.spec.ts switches it off itself and
 * checks what the admin, the API and a visitor see then.
 *
 * Not named `*.setup.ts`: the `setup` project matches that, and this must run
 * after it (it needs the admin token) as its own project.
 */
setup('turn comments on for the run', async ({ request }) => {
  setup.setTimeout(240_000)
  const res = await request.get('/api/admin/modules', { headers: adminHeaders() })
  expect(res.ok(), `GET /api/admin/modules → ${res.status()}`).toBe(true)
  const row = ((await res.json()).data as { slug: string; enabled: boolean }[])
    .find((m) => m.slug === 'comments')
  // No row means the API fails open (App\Support\CommentSwitch): already on.
  const wasOff = row?.enabled === false

  // Written before the switch flips. A run killed before its teardown leaves
  // the file behind saying it turned comments on; the next run then finds them
  // on, and must keep that debt rather than overwrite it with "found it on".
  fs.writeFileSync(COMMENTS_STATE, JSON.stringify({ turnedOn: wasOff || leftOnByKilledRun() }))
  if (!wasOff) return

  const put = await request.put('/api/admin/modules/comments', {
    headers: adminHeaders(),
    data: { enabled: true },
  })
  expect(put.ok(), `PUT comments on → ${put.status()} ${await put.text()}`).toBe(true)
  // The rebuild looks optional and is not. An article built while off ships
  // the island's empty root and no form; the island hydrates `client:visible`
  // and only then asks the API. A visitor scrolling down gets there
  // (comments-switch.spec.ts pins it), but the comment specs go straight for
  // getByTestId('post-comments') and wait forever — 3 failed without this.
  // It runs only when the switch was off, so a run on an "on" DB pays nothing.
  await rebuildAndWait(request, Date.now())
})

function leftOnByKilledRun(): boolean {
  if (!fs.existsSync(COMMENTS_STATE)) return false
  return (JSON.parse(fs.readFileSync(COMMENTS_STATE, 'utf-8')) as { turnedOn?: boolean }).turnedOn === true
}
