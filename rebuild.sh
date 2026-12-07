#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────────────────
#  BandMS — Docker rebuild & restart script
#
#  Usage:
#    ./rebuild.sh                 # Rebuild all images + run pending migrations
#    ./rebuild.sh --backend-only  # Rebuild only the backend image (faster, PHP changes)
#    ./rebuild.sh --fresh-db      # Rebuild all images + wipe DB + re-migrate + seed
#    ./rebuild.sh --no-cache      # Force Docker builds without layer cache
#    ./rebuild.sh --help          # Show this help
#
#  Logs are written to: rebuild.log (same directory as this script)
# ──────────────────────────────────────────────────────────────────────────────

set -euo pipefail

# ── Resolve script location first (needed for log path) ──────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

LOG_FILE="$SCRIPT_DIR/rebuild.log"

# ── Logging setup ─────────────────────────────────────────────────────────────
exec > >(tee "$LOG_FILE") 2>&1

START_TS=$(date +%s)

echo "════════════════════════════════════════════════════════════════════════"
echo "  BandMS rebuild — $(date '+%Y-%m-%d %H:%M:%S')"
echo "  Log: $LOG_FILE"
echo "════════════════════════════════════════════════════════════════════════"

# ── Colours ───────────────────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
RESET='\033[0m'

step() { echo -e "\n${CYAN}${BOLD}▶ $*${RESET}"; }
ok()   { echo -e "${GREEN}✔  $*${RESET}"; }
warn() { echo -e "${YELLOW}⚠  $*${RESET}"; }
die()  { echo -e "${RED}✖  $*${RESET}" >&2; exit 1; }

# ── Step timing helpers ───────────────────────────────────────────────────────
declare -a STEP_NAMES=()
declare -a STEP_STATUS=()   # "ok" or "fail"
declare -a STEP_DURATIONS=()

_STEP_START=0

begin_step() {
  _STEP_START=$(date +%s)
  step "$1"
  STEP_NAMES+=("$1")
}

end_step() {
  local elapsed=$(( $(date +%s) - _STEP_START ))
  ok "$1 (${elapsed}s)"
  STEP_STATUS+=("ok")
  STEP_DURATIONS+=("${elapsed}s")
}

# ── Error trap ────────────────────────────────────────────────────────────────
_on_error() {
  local exit_code=$?
  local line_no=$1
  # Mark the last step as failed
  STEP_STATUS+=("FAIL")
  STEP_DURATIONS+=("—")

  echo ""
  echo -e "${RED}${BOLD}════════════════════════════════════════════${RESET}"
  echo -e "${RED}${BOLD}  REBUILD FAILED${RESET}"
  echo -e "${RED}  Exit code : $exit_code${RESET}"
  echo -e "${RED}  Line      : $line_no${RESET}"
  echo -e "${RED}  Command   : ${BASH_COMMAND}${RESET}"
  echo -e "${RED}${BOLD}════════════════════════════════════════════${RESET}"
  echo ""
  _print_summary
  echo "  Full log saved to: $LOG_FILE"
  echo ""
}

trap '_on_error $LINENO' ERR

# ── Summary printer ───────────────────────────────────────────────────────────
_print_summary() {
  local total_elapsed=$(( $(date +%s) - START_TS ))
  echo ""
  echo -e "${BOLD}  Step summary:${RESET}"
  echo "  ──────────────────────────────────────────────────────"
  for i in "${!STEP_NAMES[@]}"; do
    local name="${STEP_NAMES[$i]}"
    local status="${STEP_STATUS[$i]:-pending}"
    local dur="${STEP_DURATIONS[$i]:-—}"
    if [[ "$status" == "ok" ]]; then
      printf "  ${GREEN}✔${RESET}  %-42s %s\n" "$name" "$dur"
    else
      printf "  ${RED}✖${RESET}  %-42s %s\n" "$name" "$dur"
    fi
  done
  echo "  ──────────────────────────────────────────────────────"
  printf "  Total elapsed: %ds\n" "$total_elapsed"
  echo ""
}

# ── Test runner helper ───────────────────────────────────────────────────────
# Delegates to scripts/test-all.sh rather than re-implementing test running here,
# so rebuild.sh and `make test-all` never drift out of sync. Runs backend unit
# (Pest), frontend unit (Vitest, app/ + web/) and E2E (Playwright) — the backend
# is already up and migrated by this point in both rebuild modes, which is what
# E2E needs.
_run_tests() {
  begin_step "Running full test suite (frontend unit + backend unit + E2E)"
  bash scripts/test-all.sh
  end_step "All tests passed"
}

# ── Defaults ─────────────────────────────────────────────────────────────────
FRESH_DB=false
BACKEND_ONLY=false
RUN_TESTS=true
NO_CACHE=false
BACKEND_CONTAINER="bandms_backend"

# ── Argument parsing ──────────────────────────────────────────────────────────
for arg in "$@"; do
  case "$arg" in
    --fresh-db)      FRESH_DB=true ;;
    --backend-only)  BACKEND_ONLY=true ;;
    --no-cache)      NO_CACHE=true ;;
    --run-tests)     RUN_TESTS=true ;;   # kept for backwards-compat
    --skip-tests)    RUN_TESTS=false ;;
    --help|-h)
      echo -e "${BOLD}BandMS rebuild script${RESET}"
      echo ""
      echo "  Usage: ./rebuild.sh [--backend-only | --fresh-db] [--no-cache] [--skip-tests]"
      echo ""
      echo "  (no flags)       Rebuild all Docker images, start containers, run migrations, run tests"
      echo "  --backend-only   Rebuild only the backend image — faster for PHP-only changes"
      echo "  --fresh-db       Rebuild all images + wipe DB volumes + re-migrate + seed"
      echo "  --no-cache       Build Docker images without layer cache"
      echo "  --skip-tests     Skip the full test suite after rebuild (frontend unit + backend unit + E2E; runs by default)"
      echo "  --run-tests      (alias for default behaviour — kept for backwards-compat)"
      echo "  --help           Show this message"
      echo ""
      echo "  IMPORTANT: Always use this script instead of raw docker commands."
      echo "  It ensures migrations run after every rebuild."
      exit 0
      ;;
    *) die "Unknown argument: $arg  (try --help)" ;;
  esac
done

# --fresh-db and --backend-only are mutually exclusive
if [[ "$FRESH_DB" == true && "$BACKEND_ONLY" == true ]]; then
  die "--fresh-db and --backend-only cannot be used together"
fi

# ── Sanity checks ─────────────────────────────────────────────────────────────
command -v docker >/dev/null 2>&1 || die "docker not found — is Docker Desktop running?"
command -v docker-compose >/dev/null 2>&1 || docker compose version >/dev/null 2>&1 \
  || die "docker compose not found"

[[ -f "docker-compose.yml" || -f "compose.yml" ]] \
  || die "No docker-compose.yml found in $SCRIPT_DIR — run from the project root"

# ── Warn on --fresh-db ────────────────────────────────────────────────────────
if [[ "$FRESH_DB" == true ]]; then
  echo ""
  warn "--fresh-db will WIPE all database data. This is irreversible."
  read -rp "  Are you sure? (y/N) " confirm
  [[ "$confirm" =~ ^[Yy]$ ]] || { echo "Aborted."; exit 0; }
fi

# ──────────────────────────────────────────────────────────────────────────────
#  BACKEND-ONLY MODE — just rebuild backend image and restart it
# ──────────────────────────────────────────────────────────────────────────────
if [[ "$BACKEND_ONLY" == true ]]; then
  echo ""
  echo -e "${YELLOW}  Mode: backend-only (PHP changes)${RESET}"

  if [[ "$NO_CACHE" == true ]]; then
    begin_step "Rebuilding backend image (no-cache)"
    docker compose build --no-cache backend
  else
    begin_step "Rebuilding backend image"
    docker compose build backend
  fi
  end_step "Backend image rebuilt"

  begin_step "Restarting backend container"
  docker compose up -d --no-deps backend
  end_step "Backend container restarted"

  begin_step "Waiting for backend to be healthy"
  WAIT_SECONDS=60; ELAPSED=0
  until docker exec "$BACKEND_CONTAINER" php artisan --version >/dev/null 2>&1; do
    sleep 2; ELAPSED=$((ELAPSED + 2))
    [[ $ELAPSED -ge $WAIT_SECONDS ]] && die "Backend did not become ready after ${WAIT_SECONDS}s"
    echo -n "."
  done
  echo ""
  end_step "Backend is ready"

  begin_step "Running pending migrations"
  docker exec "$BACKEND_CONTAINER" php artisan migrate --force
  end_step "Migrations complete"

  begin_step "Clearing and rebuilding caches"
  docker exec "$BACKEND_CONTAINER" php artisan optimize:clear
  docker exec "$BACKEND_CONTAINER" php artisan optimize
  end_step "Caches rebuilt"

  if [[ "$RUN_TESTS" == true ]]; then
    _run_tests
  fi

  echo ""
  echo -e "${GREEN}${BOLD}✔  Backend rebuilt and running.${RESET}"
  echo -e "   Completed at: $(date '+%Y-%m-%d %H:%M:%S')"
  _print_summary
  if [[ "$RUN_TESTS" == true ]]; then
    echo -e "  ${CYAN}ℹ  Full test suite (frontend unit + backend unit + E2E) ran above.${RESET}"
  else
    echo -e "  ${YELLOW}⚠  Tests skipped — run: ${BOLD}bash scripts/test-all.sh${RESET}${YELLOW} (or make test-all) before shipping${RESET}"
  fi
  echo ""
  exit 0
fi

# ──────────────────────────────────────────────────────────────────────────────
#  FULL REBUILD MODE
# ──────────────────────────────────────────────────────────────────────────────

# ── 1. Stop containers ────────────────────────────────────────────────────────
begin_step "Stopping containers"
# Force-remove any containers stuck in an uninterruptible state before compose down.
# This handles the Docker daemon zombie case: "tried to kill container, but did
# not receive an exit event".  'docker rm -f' bypasses the signal path entirely.
for cid in $(docker compose ps -q 2>/dev/null); do
  docker rm -f "$cid" >/dev/null 2>&1 || true
done
if [[ "$FRESH_DB" == true ]]; then
  docker compose down -v
  end_step "Containers stopped and volumes removed"
else
  docker compose down
  end_step "Containers stopped"
fi

# ── 2. Rebuild images ─────────────────────────────────────────────────────────
if [[ "$NO_CACHE" == true ]]; then
  begin_step "Rebuilding Docker images (no-cache)"
  docker compose build --no-cache
else
  begin_step "Rebuilding Docker images"
  docker compose build
fi
end_step "Images built"

# ── 3. Start containers ───────────────────────────────────────────────────────
begin_step "Starting containers"
docker compose up -d
end_step "Containers started"

# ── 4. Wait for backend ───────────────────────────────────────────────────────
begin_step "Waiting for backend container to be healthy"
WAIT_SECONDS=60; ELAPSED=0
until docker exec "$BACKEND_CONTAINER" php artisan --version >/dev/null 2>&1; do
  sleep 2; ELAPSED=$((ELAPSED + 2))
  [[ $ELAPSED -ge $WAIT_SECONDS ]] && die "Backend did not become ready after ${WAIT_SECONDS}s — check: docker logs $BACKEND_CONTAINER"
  echo -n "."
done
echo ""
end_step "Backend is ready"

# ── 5. Database step ──────────────────────────────────────────────────────────
if [[ "$FRESH_DB" == true ]]; then
  begin_step "Fresh DB: dropping tables, migrating, seeding"
  docker exec "$BACKEND_CONTAINER" php artisan migrate:fresh --seed --force
  end_step "Database wiped, migrated and seeded"

  begin_step "Installing Passport keys & clients"
  docker exec "$BACKEND_CONTAINER" sh -c 'php artisan passport:keys --force && php artisan passport:client --personal --name="BandMS Personal Access Client" --no-interaction'
  end_step "Passport installed"
else
  begin_step "Running pending migrations"
  docker exec "$BACKEND_CONTAINER" php artisan migrate --force
  end_step "Migrations complete"
fi

# ── 6. Rebuild caches ────────────────────────────────────────────────────────
begin_step "Clearing and rebuilding caches"
docker exec "$BACKEND_CONTAINER" php artisan optimize:clear
docker exec "$BACKEND_CONTAINER" php artisan optimize
end_step "Caches rebuilt"

# ── 6b. Wait for the public site's new build ─────────────────────────────────
# The web container serves the PREVIOUS build from its volume while it makes
# the new one, so :4322 answers at once — with the old code. Tests started
# now would check yesterday's site. start.sh touches /tmp/site-built once the
# new build is published and served.
begin_step "Waiting for the public site's new build"
WAIT_SECONDS=600; ELAPSED=0
until MSYS_NO_PATHCONV=1 docker exec bandms_web test -f /tmp/site-built 2>/dev/null; do
  [[ "$(docker inspect -f '{{.RestartCount}}' bandms_web)" -gt 0 ]] && die "The public site's build failed (bandms_web restarted) — check: docker logs bandms_web"
  sleep 3; ELAPSED=$((ELAPSED + 3))
  [[ $ELAPSED -ge $WAIT_SECONDS ]] && die "The public site was not built after ${WAIT_SECONDS}s — check: docker logs bandms_web"
  echo -n "."
done
echo ""
end_step "Public site published"

# ── 7. Tests (optional) ──────────────────────────────────────────────────────
if [[ "$RUN_TESTS" == true ]]; then
  _run_tests
fi

# ── Done ──────────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}${BOLD}✔  All done! Stack is up and running.${RESET}"
echo -e "   Completed at: $(date '+%Y-%m-%d %H:%M:%S')"
_print_summary

if [[ "$RUN_TESTS" == true ]]; then
  echo -e "  ${CYAN}ℹ  Full test suite (frontend unit + backend unit + E2E) ran above.${RESET}"
else
  echo -e "  ${YELLOW}⚠  Tests skipped — run: ${BOLD}bash scripts/test-all.sh${RESET}${YELLOW} (or make test-all) before shipping${RESET}"
fi
echo ""
echo "  Useful next steps:"
echo "    make logs          # tail all service logs"
echo "    make health        # check /api/health"
echo "    make test-all      # unit + E2E tests"
echo ""
