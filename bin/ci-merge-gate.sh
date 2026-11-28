#!/usr/bin/env bash
# Exit 0 when the required CI checks passed.
# Quality, unit tests, end-to-end, and build must succeed on every run.
# When IS_MAIN_DEPLOY is true, smoke must succeed. A skipped smoke is
# success only for runs that do not deploy. DEPLOY_CONTEXT must succeed
# so the deploy flag is trustworthy.
set -euo pipefail

fail=0

if [[ "${DEPLOY_CONTEXT:-}" != "success" ]]; then
  echo "DEPLOY_CONTEXT=${DEPLOY_CONTEXT:-}"
  fail=1
fi

case "${IS_MAIN_DEPLOY:-}" in
  true | false) ;;
  *)
    echo "IS_MAIN_DEPLOY=${IS_MAIN_DEPLOY:-} (expected true or false)"
    fail=1
    ;;
esac

check() {
  local name="$1"
  local val="$2"
  echo "$name=$val"
  if [[ "$val" != "success" ]]; then
    fail=1
  fi
}

check QUALITY "${QUALITY:-}"
check UNIT "${UNIT:-}"
check E2E "${E2E:-}"
check BUILD "${BUILD:-}"

echo "SMOKE=${SMOKE:-}"
echo "IS_MAIN_DEPLOY=${IS_MAIN_DEPLOY:-}"

if [[ "${IS_MAIN_DEPLOY:-}" == "true" ]]; then
  if [[ "${SMOKE:-}" != "success" ]]; then
    fail=1
  fi
elif [[ "${SMOKE:-}" != "success" && "${SMOKE:-}" != "skipped" ]]; then
  fail=1
fi

exit "$fail"
