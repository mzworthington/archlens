#!/usr/bin/env bash
# Build the editor extension and open it in a VS Code or Cursor development host.
# The repo root is the fixture folder. Pass cursor or code to choose the host.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
EXT="${ROOT}/app/packages/vscode"
CHOICE="${1:-}"

case "${CHOICE}" in
  cursor) EDITOR="cursor" ;;
  code | vscode) EDITOR="code" ;;
  "")
    if command -v cursor >/dev/null 2>&1; then
      EDITOR="cursor"
    elif command -v code >/dev/null 2>&1; then
      EDITOR="code"
    else
      echo "Install the Cursor or VS Code shell command, or pass cursor or code." >&2
      exit 1
    fi
    ;;
  *)
    echo "Usage: scripts/open-dev-extension.sh [cursor|code]" >&2
    exit 1
    ;;
esac

if ! command -v "${EDITOR}" >/dev/null 2>&1; then
  echo "Missing shell command: ${EDITOR}" >&2
  exit 1
fi

cd "${ROOT}/app"
pnpm --filter ./packages/vscode compile

exec "${EDITOR}" --extensionDevelopmentPath="${EXT}" "${ROOT}"
