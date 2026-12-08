# Docker disk and buildkit

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

## Docker goes read-only — `wsl --shutdown`, not Docker Desktop's Restart

**Symptom:** every build dies with `read-only file system` (on
`buildkit/containerdmeta.db`, `overlay2/…`, or a `COPY` step). `docker exec`
returns nothing at all. The stack looks fine in `docker ps` and `/api/health`
still answers 200 — because that is a read path. Anything that writes 500s.

**Confirm it in one command** — the container's own filesystem is the tell:

```bash
docker exec bandms_backend sh -c 'touch /tmp/probe && echo WRITE_OK'
# touch: /tmp/probe: Read-only file system
```

**"`docker exec` returns nothing" is not proof on its own — check your own
timeout first.** Immediately after a `--no-cache` rebuild the disk is saturated
and a loaded MySQL can simply be slow: in Sep 2026 `docker exec bandms_mysql`
wrapped in `timeout 90` returned empty output and looked exactly like this
failure, and the same command under `timeout 240` answered `mysqld is alive`
with correct row counts. Re-run with a generous timeout before concluding the
VM is broken; the write probe above is the signal that actually distinguishes
them.

**Root cause is almost always the Windows host disk being full.** The WSL VM's
`ext4.vhdx` cannot grow, writes fail with I/O errors, and ext4 does what ext4
does on an I/O error: it remounts itself read-only to protect the data.

**Check the drive the VHDX actually lives on — `F:`, not `C:`.** This section
said "check `C:` free space first" long after the disk was moved off it (see
*Moving Docker's disk to another drive* below), and that is the wrong drive:
`C:` free space says nothing about how full Docker's disk is. Following it in
Sep 2026 during a failed build produced a reassuring **214 GB free on `C:`**
that was entirely irrelevant — the answer happened to be "not a disk problem",
but the reading could not have told you either way. And `F:` free space is
only the second check; the VM's own `df` below comes first.

```powershell
Get-PSDrive F | Select-Object @{n='FreeGB';e={[math]::Round($_.Free/1GB,1)}}
```

**Two things that look like fixes and are not:**

- **Docker Desktop → Restart.** It restarts the daemon *inside the same VM*, so
  the read-only mount survives. This is the one that wastes the most time,
  because it is the obvious thing to try and it reports success.
- **Freeing host disk space alone.** Once ext4 has latched read-only it stays
  that way for the life of that VM, however much room appears underneath it.

**The fix is to take the VM down so it remounts clean:**

```bash
wsl --shutdown        # then start Docker Desktop again
```

**A full VM disk does not always present as read-only.** In Sep 2026 builds died
with `failed to copy files: copy file range failed: no space left on device`
while `C:` had **259 GB free** and the write probe above returned `WRITE_OK`. The
VHDX was full, the host was not, and ext4 had never latched read-only — so no
`wsl --shutdown` was needed and pruning alone fixed it. Run the probe before
reaching for the VM restart; the two failures share a cause but not a remedy.

**`F:` free space is not the answer either — ask the VM.** The VHDX has a hard
ceiling of about **251 GB**, so it fills up however much room `F:` has. On
2026-10-09 `F:` had 224 GB free while the VM reported `251.0G used 248.5G,
0 available`. A `--no-cache` `rebuild.sh` used up the last of it, and **MySQL
crash-looped** with `Cannot resize redo log file … (Failed to set size)`. The
write probe still said `WRITE_OK`, because a small `touch` fits where an
InnoDB resize does not. Run this check first, before any host-drive check:

```bash
MSYS_NO_PATHCONV=1 docker run --rm alpine df -h /
```

`MSYS_NO_PATHCONV=1` matters in Git Bash: without it, `/` is rewritten to
`C:/Program Files/Git/`. That time, `builder prune -af` freed 200 GB and
`image prune -f` 12 GB. MySQL came back on its own once there was room, with
every row intact.

**Then reclaim, because the disk will fill again.** `rebuild.sh` builds
`--no-cache`, so every run adds several GB of buildkit cache *and* leaves the
previous image untagged. A VHDX never shrinks on its own.

**Prune both — dangling images are usually the bigger half.** An earlier version
of this file said the build cache is "where the bloat actually is". That held in
Aug 2026 and was wrong the next time it mattered: in Sep 2026 the cache returned
24 GB and dangling images returned **227 GB**.

```bash
docker builder prune -af         # build cache — safe
docker image prune -f            # untagged images only — safe
```

**Keep `image prune` at `-f`, never `-a`.** Without `-a` it removes only
*dangling* (untagged) images, so everything a compose file references survives.
`-a` removes every image not currently used by a *running* container, which takes
out the rest of the stack the moment anything is stopped.

**`docker builder prune` returns `0B` while a build is running** — the in-flight
build holds the cache mount. That reads as "nothing to reclaim" and is the wrong
conclusion. Re-run it once the build finishes.

**`docker system df` can fail outright in this state**
(`error getting build cache usage: … too many levels of symbolic links`), so the
obvious "what is using space?" command is unavailable exactly when it is needed.
Prune first, measure after.

**Do not reach for `docker system prune -a --volumes`.** After a WSL shutdown the
containers are stopped, so *every* volume counts as unused — including
`bandms_mysql_data` (the dev database, with published riders and EPK versions
that no seeder restores) and the unrelated `workflow-manager_*` and
`backend_sail-pgsql` volumes from other projects on this machine.

**Pruning frees space inside the VHDX, not on `C:`.** The file stays fully
allocated — 236 GB here while nearly empty inside. Returning it to Windows needs
a compact, with WSL shut down:

```powershell
wsl --shutdown
Optimize-VHD -Path "$env:LOCALAPPDATA\Docker\wsl\data\ext4.vhdx" -Mode Full
```

**Neither compaction route works on this machine** — checked, and worth not
rediscovering:

| Route | Why it fails here |
|---|---|
| `Optimize-VHD` | needs the Hyper-V PowerShell module, which is not installed |
| `wsl --manage … --set-sparse true` | needs WSL 2.0+; `wsl --version` is rejected outright |
| `diskpart` → `compact vdisk` | works without Hyper-V, but needs an **elevated** shell |

So on this box the only way to give space back to Windows is to move the file to
a drive that has room — see below.

## Builds die with `no active session` — BuildKit is wedged, and it is *not* the read-only failure

**Symptom:** every `docker compose build` fails with
`no active session for <id>: context deadline exceeded`, wrapped in
`failed to solve: rpc error`. It dies at a **different stage each run** — `load
build definition` once, `load build context` the next — which reads like a
flaky Dockerfile and is not.

**Everything else works, which is what makes this confusing.** `docker version`,
`docker run`, `docker ps` and `docker compose up` are all fine; containers start
and serve traffic normally. Only the build API is dead.

**Tell it apart from the read-only failure above in two commands.** They present
similarly — builds fail — and have completely different remedies:

```bash
docker run --rm alpine sh -c 'touch /tmp/probe && echo WRITE_OK'
# WRITE_OK        → not read-only; keep reading
docker buildx ls
# "driver not connecting" on desktop-linux AND default → BuildKit is wedged
```

A healthy `buildx ls` lists `running` against each node with its platform list.

**But `running` does not mean healthy — there is a second variant those two
commands clear.** On 2026-09-22 a `rebuild.sh` died in `apk add` with an
`ECONNRESET` storm against npm while *every* check above came back clean:
`WRITE_OK`, both buildx nodes `running`, and `apk update` in a plain
`docker run` returning `APK_OK` — so container networking was fine **outside**
BuildKit. The tell was the command you would never think to run:

```bash
docker system df
# error getting build cache usage: … too many levels of symbolic links
```

That is a **corrupt build cache**, whose broken overlay mounts starve the
build's network stack. Reclaim it — both of these are safe, and between them
they returned 120 GB here:

```bash
docker builder prune -af         # 72 GB
docker image prune -f            # 48 GB — dangling only, never -a
```

**Two traps in that variant.** The corrupt cache *record* can survive the
prune **and** a `wsl --shutdown`, so `docker system df` keeps printing the same
error long after builds are fine again — it is stale bookkeeping, not a live
fault. **Test with an actual build, not with `df`:**

```bash
printf 'FROM alpine\nRUN apk add --no-cache curl\n' | DOCKER_BUILDKIT=1 docker build -
```

Two seconds means BuildKit is healthy whatever `df` says. And note `docker
system df` is *also* the "what is using space?" command, so in this state you
cannot measure before pruning — prune first, measure after.

**It silently degrades container networking too, and that is the trap.** In
Sep 2026 a build's `pnpm install` took ~900 s and filled the log with
`ECONNRESET` and `EAI_AGAIN` against every npm host, while the *host* fetched
`registry.npmjs.org` in 0.19 s. After the fix the same step took **10.8 s**. The
registry errors are a symptom; reading them as "npm is slow today" sends you
tuning retries instead of fixing the daemon.

**Two fixes, cheapest first:**

1. **Bypass BuildKit** — no restart, nothing else disturbed:

   ```bash
   DOCKER_BUILDKIT=0 COMPOSE_DOCKER_CLI_BUILD=0 docker compose build frontend web
   ```

   The legacy builder is unaffected. This is enough to unblock a rebuild.

2. **`wsl --shutdown`, then relaunch Docker Desktop.** Verified 2026-09-03:
   `buildx ls` went from `driver not connecting` to `running`, and a full
   `--no-cache` `rebuild.sh` that had never once completed finished in 232 s
   with all eight steps green.

`com.docker.service` refuses `Stop-Process` without elevation. That is harmless
— it holds no VM state, and `wsl --shutdown` still stops both distros.

**Check restart policies before you cycle Docker.** Everything in
`docker-compose.yml` is `unless-stopped` and comes back on its own; other
projects on this machine may not be. `epr_core_postgres` is `restart: no` and
needs `docker start epr_core_postgres` by hand afterwards — easy to leave down
without noticing.

**Verify the data, not just that containers came up.** Same rule as the disk
move below: record `docker volume ls` and real row counts first, and diff them
after. ext4 mounts a damaged image happily, so the damage only surfaces when
InnoDB reads a page that is not there.

```bash
docker exec bandms_mysql sh -c 'mysql -ubandms -psecret bandms -N -e \
  "SELECT \"concerts\", COUNT(*) FROM concerts UNION ALL \
   SELECT \"website_modules\", COUNT(*) FROM website_modules;"'
```

**Do not reach for `docker system prune -a --volumes`.** After a WSL shutdown
every volume counts as unused, including `bandms_mysql_data` — see the warning
under *Docker goes read-only* above.

## Moving Docker's disk to another drive

Done once, in Aug 2026: `C:` had hit 0 GB free, which is what drove the
read-only failure above. The 236.7 GB VHDX now lives on `F:`, and `C:` went from
23.9 GB to 260.6 GB free.

**The registry `BasePath` is the only thing that controls placement.** Every
guide tells you to edit `dataFolder` in `%APPDATA%\Docker\settings.json`. That
key is a **Hyper-V-backend leftover and is inert on a WSL2 backend** — it reads
`C:\ProgramData\DockerDesktop\vm-data` here, which is not even where the disk
is. Editing it appears to work and moves nothing. The real key, under `HKCU`
(so no elevation needed):

```
HKCU\Software\Microsoft\Windows\CurrentVersion\Lxss\{guid}\BasePath
```

Pick the child key whose `DistributionName` is `docker-desktop-data` — that is
the volumes and images. `docker-desktop` is the tiny runtime distro; leave it.

**The value must keep its `\\?\` prefix**, matching the sibling entry's shape.
Getting this wrong is the worst failure available here: WSL cannot resolve the
path, and Docker's response is to initialise a **fresh empty** distro — which
looks like a clean start while silently orphaning `bandms_mysql_data` and every
other project's volumes. Verify by character codes rather than by re-typing the
string; a bash heredoc silently collapsed `\\?\` to `\?\` when this was first
attempted, and the check that "confirmed" it compared against the same corrupted
literal, so it passed.

**Sequence** — the order matters, and nothing is deleted until the end:

1. Quit Docker Desktop, kill `com.docker.*`, then `wsl --shutdown`
2. Confirm the VHDX is unlocked before copying (open it `ReadWrite`/`None`)
3. Copy with `robocopy <src> <dst> ext4.vhdx /J` — **without `/MOVE`**, so the
   source survives until the copy is proven
4. Verify (below), *then* set `BasePath`, *then* start Docker
5. Confirm volumes and data, and only then delete the source

**Run the copy detached, not as a session-owned background task.** The first
attempt used the agent's background shell; the session ended, the task was torn
down, and robocopy died about a quarter of the way in — leaving a file that
looked complete. `Start-Process robocopy … -WindowStyle Hidden` survives.
Expect ~10 min at ~445 MB/s for 236 GB.

**Size and mtime cannot tell you whether the copy finished.** `/J` (unbuffered
I/O) **pre-allocates the destination**, so it reaches its full final size in
seconds and Explorer shows two identical files. The killed first attempt carried a
*newer* mtime than the source, which reads as "finished later". Both signals are
structurally incapable of reporting progress.

- **Progress while it runs:** the destination is exclusively locked, so it
  cannot be read. Use the copier's own counter —
  `(Get-CimInstance Win32_Process -Filter "ProcessId=<pid>").WriteTransferCount`.
- **Integrity when it ends:** compare MD5 of blocks read at *identical offsets*
  in both files (96 × 8 MB spanning the file is enough, and takes seconds). A
  truncated copy shows up as a repeating all-zero hash past the frontier.
  Robocopy's `Bytes: … copied / FAILED 0` summary is the tool grading its own
  work, and it is written only if the run finishes — the killed attempt left an
  **empty log**, so there was no failure to notice, just a full-size file and
  silence. Absence of a summary is easy to miss; the block comparison is what
  actually settles it.

**Confirm which disk is actually in use** before trusting anything: after Docker
starts, the *new* VHDX must be **locked** by WSL and the old one **unlocked**.
That single check distinguishes "running from F:" from "running from a fresh
empty distro".

Then verify the data, not just that containers came up — `docker volume ls`
against a known baseline, plus real row counts (`concerts`,
`tech_rider_versions`, `website_modules`). ext4 will happily mount an image
whose later blocks are zeros; the damage only surfaces when InnoDB reads a page
that is not there, so counts force those reads.
