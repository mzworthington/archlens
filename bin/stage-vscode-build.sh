#!/usr/bin/env bash
# Stage the compiled editor dist and media for the archlens-vscode-build artifact.
set -euo pipefail

stage="${1:?stage directory is required}"
ROOT="${ARCHLENS_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
cd "$ROOT"

mkdir -p "$stage"
cp -a app/packages/vscode/dist "$stage/dist"
cp -a app/packages/vscode/media "$stage/media"
