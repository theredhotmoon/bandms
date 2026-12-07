import { createRequire } from 'node:module'
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

const require = createRequire(import.meta.url)
const { createRebuilder, msFromEnv } = require('./rebuild-webhook.cjs')

type State = { status: string; startedAt: number | null; finishedAt: number | null }
type Rebuilder = { request: () => 'started' | 'queued'; state: () => State }

const quiet = { log: () => {}, error: () => {} }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function until(check: () => boolean, ms = 10_000): Promise<void> {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (check()) return
    await sleep(50)
  }
  throw new Error('condition not met in time')
}

/** True while a process with this pid exists. */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * A stand-in for rebuild.sh: starts a long-running grandchild (the
 * `pnpm build` of the real one) and records its pid, so the test can check
 * the timeout reached it and not only the shell.
 */
function stubScript(dir: string, body: string): string {
  const path = join(dir, 'rebuild.sh')
  writeFileSync(path, body)
  return path
}

// Process groups are POSIX: the webhook runs in a Linux container, and CI is
// Linux. On a Windows dev machine there is no negative-pid kill to test.
describe.skipIf(process.platform === 'win32')('rebuild webhook', () => {
  it('stops the whole build on a timeout, not just its shell', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'rebuild-'))
    const pidFile = join(dir, 'grandchild.pid')
    const script = stubScript(dir, `sleep 60 &\necho $! > ${pidFile}\nwait\n`)
    const r: Rebuilder = createRebuilder({ script, timeoutMs: 300, graceMs: 2000, log: quiet })

    expect(r.request()).toBe('started')
    await until(() => existsSync(pidFile) && readFileSync(pidFile, 'utf8').trim() !== '')
    const grandchild = Number(readFileSync(pidFile, 'utf8').trim())
    expect(alive(grandchild)).toBe(true)

    await until(() => r.state().status === 'error')
    // The old webhook killed only `sh`: the build kept running, reported as over.
    expect(alive(grandchild)).toBe(false)
  })

  it('reports `building` until the group is gone, and escalates to SIGKILL', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'rebuild-'))
    const pidFile = join(dir, 'grandchild.pid')
    // The grandchild ignores SIGTERM, like rebuild.sh's publish step.
    const script = stubScript(dir, `sh -c 'trap "" TERM; sleep 60' &\necho $! > ${pidFile}\nwait\n`)
    const r: Rebuilder = createRebuilder({ script, timeoutMs: 300, graceMs: 1500, log: quiet })

    r.request()
    await until(() => existsSync(pidFile) && readFileSync(pidFile, 'utf8').trim() !== '')
    const grandchild = Number(readFileSync(pidFile, 'utf8').trim())

    await sleep(900) // past the timeout, inside the grace period
    expect(alive(grandchild)).toBe(true)
    expect(r.state().status).toBe('building')

    await until(() => r.state().status === 'error')
    expect(alive(grandchild)).toBe(false)
  })

  it('queues one rebuild requested mid-build and runs it after', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'rebuild-'))
    const runs = join(dir, 'runs')
    const script = stubScript(dir, `echo run >> ${runs}\nsleep 0.4\n`)
    const r: Rebuilder = createRebuilder({ script, timeoutMs: 10_000, graceMs: 1000, log: quiet })

    expect(r.request()).toBe('started')
    expect(r.request()).toBe('queued')
    expect(r.request()).toBe('queued') // still one follow-up, not two

    await until(() => r.state().status === 'done')
    expect(readFileSync(runs, 'utf8').trim().split('\n')).toHaveLength(2)
  })

  it('reports a build that exits non-zero as an error', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'rebuild-'))
    const r: Rebuilder = createRebuilder({ script: stubScript(dir, 'exit 3\n'), timeoutMs: 10_000, graceMs: 1000, log: quiet })
    r.request()
    await until(() => r.state().status !== 'building')
    expect(r.state().status).toBe('error')
  })
})

describe('msFromEnv', () => {
  it('takes a positive number and falls back on anything else', () => {
    expect(msFromEnv('8000', 1)).toBe(8000)
    for (const bad of [undefined, '', 'five', '-1', '0', 'Infinity']) {
      expect(msFromEnv(bad, 1234)).toBe(1234)
    }
  })
})
