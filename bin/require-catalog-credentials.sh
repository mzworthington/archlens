#!/usr/bin/env bash
# Fail closed when catalog publish credentials are absent.
# A scheduled job with a blank bucket must not continue into publish or compose.
set -euo pipefail

missing=()
[[ -n "${OBJECT_STORAGE_BUCKET:-}" ]] || missing+=("R2_BLUEPRINT_CATALOG_BUCKET")
[[ -n "${R2_ACCOUNT_ID:-}" ]] || missing+=("Cloudflare account id (infra/cloudflare/hosting.yaml)")
[[ -n "${R2_ACCESS_KEY_ID:-}" ]] || missing+=("R2_BLUEPRINT_CATALOG_ACCESS_KEY_ID")
[[ -n "${R2_SECRET_ACCESS_KEY:-}" ]] || missing+=("R2_BLUEPRINT_CATALOG_SECRET_ACCESS_KEY")

if ((${#missing[@]} > 0)); then
  echo "::error::Catalog credentials missing: ${missing[*]}. Refusing to publish an empty estate." >&2
  exit 1
fi
