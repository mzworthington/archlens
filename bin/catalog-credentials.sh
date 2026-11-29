#!/usr/bin/env bash
# Fail closed when R2 catalog credentials are missing so a schedule cannot compose an empty estate.
set -euo pipefail

missing=()
for name in OBJECT_STORAGE_BUCKET R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY; do
  eval "val=\${$name-}"
  if [[ -z "${val}" ]]; then
    missing+=("$name")
  fi
done

if [[ ${#missing[@]} -gt 0 ]]; then
  echo "Missing catalog credentials: ${missing[*]}" >&2
  echo "Refusing to publish or compose an empty estate." >&2
  exit 1
fi
