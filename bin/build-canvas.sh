#!/usr/bin/env bash
# Compile Canvas. verify uses production URLs only on main; production always does.
set -euo pipefail

mode="${1:-}"
if [[ "$mode" != "verify" && "$mode" != "production" ]]; then
  echo "Usage: $(basename "$0") verify|production" >&2
  exit 1
fi

ROOT="${ARCHLENS_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
cd "$ROOT/app"

production=false
if [[ "$mode" == "production" ]]; then
  production=true
elif [[ "${GITHUB_REF:-}" == "refs/heads/main" ]] && {
  [[ "${GITHUB_EVENT_NAME:-}" == "push" ]] || [[ "${GITHUB_EVENT_NAME:-}" == "workflow_dispatch" ]]
}; then
  production=true
fi

if [[ "$production" == true ]]; then
  export VITE_REMOTE_CATALOG_BASE_URL="https://blueprints.archlens.dev/estates/samples/"
  export VITE_COLLAB_WS_URL="wss://collab.archlens.dev"
  export VITE_DOCS_MEDIA_BASE_URL="https://media.archlens.dev/guides"
  export POSTHOG_HOST="https://a.mzworthington.co.uk"
  pnpm generate:schema
else
  export VITE_REMOTE_CATALOG_BASE_URL=""
  export VITE_COLLAB_WS_URL=""
  export VITE_DOCS_MEDIA_BASE_URL=""
  export POSTHOG_HOST=""
fi

export VITE_ADVICELENS_CHAOSLENS="false"
pnpm build
