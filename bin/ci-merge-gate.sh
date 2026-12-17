#!/usr/bin/env bash
# Require verify jobs; require smoke on a main production deploy.
set -euo pipefail

fail=0
for name in QUALITY UNIT E2E BUILD VSIX; do
  eval "val=\${$name-}"
  echo "$name=$val"
  if [[ "$val" != "success" ]]; then
    fail=1
  fi
done
echo "SMOKE=${SMOKE-}"
echo "IS_MAIN_DEPLOY=${IS_MAIN_DEPLOY-}"
if [[ "${IS_MAIN_DEPLOY-}" == "true" ]]; then
  if [[ "${SMOKE-}" != "success" ]]; then
    fail=1
  fi
elif [[ "${SMOKE-}" != "success" && "${SMOKE-}" != "skipped" ]]; then
  fail=1
fi
exit "$fail"
