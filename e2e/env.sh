#!/bin/sh
# Manages the e2e environment (e2e/docker-compose.yml). Run from the repository root through npm:
#   npm run e2e:up      build the app, start everything
#   npm run e2e         run the Playwright tests against the running environment
#   npm run e2e:down    stop everything and delete its data
#   npm run e2e:ci      up, run the tests (extra arguments go to Playwright), down
#
# part-numbers and work-orders run from PART_NUMBERS_IMAGE and WORK_ORDERS_IMAGE, by default the images of the commits
# pinned in package.json.
set -eu

cd "$(dirname "$0")/.."
E2E_COMMIT="${E2E_COMMIT:-$(git rev-parse HEAD)}"
PART_NUMBERS_IMAGE="${PART_NUMBERS_IMAGE:-ghcr.io/team6083/part-numbers:sha-$(node -p "require('./package.json').config.partNumbersOpenapi.slice(0, 7)")}"
WORK_ORDERS_IMAGE="${WORK_ORDERS_IMAGE:-ghcr.io/team6083/work-orders:sha-$(node -p "require('./package.json').config.workOrdersOpenapi.slice(0, 7)")}"
# Any partbook with GET /categories does; pinned so that a run is repeatable.
PARTBOOK_IMAGE="${PARTBOOK_IMAGE:-ghcr.io/team6083/partbook:sha-94a07ca}"
export PART_NUMBERS_IMAGE WORK_ORDERS_IMAGE PARTBOOK_IMAGE

compose() {
  docker compose -f e2e/docker-compose.yml "$@"
}

up() {
  APP_COMMIT="$E2E_COMMIT" npm run build
  compose up -d --remove-orphans
}

down() {
  compose down -v --remove-orphans
}

cmd="${1:-}"
[ $# -gt 0 ] && shift
case "$cmd" in
  up) up ;;
  down) down ;;
  ci)
    trap down EXIT
    up
    npx playwright test "$@"
    ;;
  *)
    echo "usage: $0 up|down|ci [playwright args]" >&2
    exit 2
    ;;
esac
