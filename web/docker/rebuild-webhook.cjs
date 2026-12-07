'use strict'
const http = require('http')
const { spawn } = require('child_process')

const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000
// How long a timed-out rebuild gets to stop on SIGTERM before SIGKILL. Long,
// because rebuild.sh ignores SIGTERM while it publishes (publish.sh): the
// build is finished by then, and stopping would throw it away. A publish
// takes seconds; this is a ceiling for a stuck one.
const DEFAULT_GRACE_MS = 60 * 1000

/** A positive, finite number of milliseconds, or the default. */
function msFromEnv(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

/** True while any process of the group is alive. */
function groupAlive(pid) {
  try {
    process.kill(-pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Signal the rebuild's whole process group, not just its shell.
 *
 * `rebuild.sh` runs `pnpm build` and then `publish.sh`; killing only the `sh`
 * that started them left both running. The webhook then reported `error`
 * and accepted the next Rebuild press while the orphan was still writing
 * dist/ — two builds into one directory, and a half-written build published
 * into the volume the site serves from (which outlives the container).
 */
function killGroup(pid, signal) {
  try {
    process.kill(-pid, signal)
  } catch (err) {
    if (err.code !== 'ESRCH') console.error(`[webhook] kill ${signal} failed: ${err.message}`)
  }
}

/**
 * The rebuild runner. `request()` starts a rebuild, or — while one runs —
 * queues ONE more, which starts the moment the current one has ended. A
 * request is never dropped: a refusal used to be a save that never reached
 * the site (auto-rebuild saving twice inside one build). SiteRebuild now
 * keeps its pending changes on a refusal too, but a queued build ships them
 * without the band having to press anything.
 */
function createRebuilder({ script, timeoutMs, graceMs, log = console }) {
  let state = { status: 'idle', startedAt: null, finishedAt: null }
  let running = false
  let queued = false

  function finish(status) {
    running = false
    if (queued) {
      queued = false
      start()
      return
    }
    state = { ...state, status, finishedAt: Date.now() }
  }

  function start() {
    running = true
    const startedAt = Date.now()
    state = { status: 'building', startedAt, finishedAt: null }
    log.log('[webhook] Rebuild started')

    let timedOut = false
    let killTimer = null
    let pollTimer = null

    // detached: its own process group, so a timeout reaches the build and
    // the publish under the shell as well (killGroup).
    const child = spawn('sh', [script], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
      detached: true,
    })

    child.stdout.on('data', (d) => process.stdout.write(d))
    child.stderr.on('data', (d) => process.stderr.write(d))

    const timer = setTimeout(() => {
      // An exit already queued behind this timer is a build that finished.
      if (child.exitCode !== null || child.signalCode !== null) return
      timedOut = true
      log.error('[webhook] Rebuild timed out — stopping it')
      killGroup(child.pid, 'SIGTERM')
      killTimer = setTimeout(() => killGroup(child.pid, 'SIGKILL'), graceMs)
    }, timeoutMs)

    child.on('error', (err) => {
      clearTimeout(timer)
      log.error(`[webhook] Spawn failed: ${err.message}`)
      finish('error')
    })

    child.on('exit', (code) => {
      clearTimeout(timer)
      if (!timedOut) {
        log.log(`[webhook] Rebuild ${code === 0 ? 'done' : 'error'} (exit ${code})`)
        finish(code === 0 ? 'done' : 'error')
        return
      }
      // The shell goes on SIGTERM at once; what it started may take its
      // grace period (a publish ignores SIGTERM). The status stays
      // `building` until the whole group is gone, so nothing of this build
      // runs beside the next one.
      const settle = () => {
        if (groupAlive(child.pid)) {
          pollTimer = setTimeout(settle, 200)
          return
        }
        clearTimeout(killTimer)
        log.error('[webhook] Rebuild timed out — stopped')
        finish('error')
      }
      settle()
    })
  }

  return {
    /** 'started', or 'queued' when a rebuild is already running. */
    request() {
      if (running) {
        queued = true
        return 'queued'
      }
      start()
      return 'started'
    },
    state: () => state,
  }
}

if (require.main === module) {
  const rebuilder = createRebuilder({
    script: '/docker/rebuild.sh',
    timeoutMs: msFromEnv(process.env.REBUILD_TIMEOUT_MS, DEFAULT_TIMEOUT_MS),
    graceMs: msFromEnv(process.env.REBUILD_KILL_GRACE_MS, DEFAULT_GRACE_MS),
  })

  const server = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/rebuild') {
      const outcome = rebuilder.request()
      res.writeHead(202, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ status: outcome }))
    } else if (req.method === 'GET' && req.url === '/status') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(rebuilder.state()))
    } else {
      res.writeHead(404)
      res.end()
    }
  })

  server.listen(3001, '0.0.0.0', () => {
    console.log('[webhook] Listening on port 3001')
  })
}

module.exports = { createRebuilder, msFromEnv }
