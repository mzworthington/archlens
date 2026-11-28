#!/usr/bin/env bash
# Print true when this GitHub Actions run deploys production.
# REF is github.ref, EVENT is github.event_name, and DEPLOY is
# inputs.deploy_to_cloudflare (empty on push and pull_request).
set -euo pipefail

ref="${REF:?REF is required}"
event="${EVENT:?EVENT is required}"
deploy="${DEPLOY:-}"

if [ "$ref" = "refs/heads/main" ] && { [ "$event" = "push" ] || [ "$deploy" = "true" ]; }; then
  printf 'true\n'
else
  printf 'false\n'
fi
