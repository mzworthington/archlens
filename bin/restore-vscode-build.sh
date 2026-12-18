#!/usr/bin/env bash
# Copy the compiled editor dist and media from the archlens-vscode-build artifact.
set -euo pipefail

build="${1:?artifact directory is required}"
ROOT="${ARCHLENS_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
cd "$ROOT"

if [[ -d "$build/dist" ]]; then
  src="$build"
elif [[ -d "$build/archlens-vscode-build/dist" ]]; then
  src="$build/archlens-vscode-build"
else
  echo "Compiled dist is missing from archlens-vscode-build." >&2
  find "$build" -maxdepth 3 -type d >&2 || true
  exit 1
fi

rm -rf app/packages/vscode/dist app/packages/vscode/media
cp -a "$src/dist" app/packages/vscode/dist
cp -a "$src/media" app/packages/vscode/media
