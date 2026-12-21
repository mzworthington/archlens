#!/usr/bin/env bash
# CLI release helper: detect whether to release, or publish the next v0.1.x GitHub release.
set -euo pipefail

ROOT="${ARCHLENS_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
cd "$ROOT"

CLI_CHANGE_PATHS=(
  app/packages/cli
  app/packages/core
  app/packages/storage
)

CLI_ASSETS=(
  dist/archlens-linux-x64.tar.gz
  dist/archlens-macos-x64.tar.gz
  dist/archlens-macos-arm64.tar.gz
  dist/archlens-windows-x64.zip
  dist/checksums.txt
)

last_cli_version_tag() {
  local from_gh=""
  if [[ -n "${GH_TOKEN:-${GITHUB_TOKEN:-}}" ]]; then
    from_gh="$(gh release list --limit 200 --json tagName -q '.[].tagName' \
      | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' \
      | sort -V \
      | tail -1 || true)"
  fi
  if [[ -n "$from_gh" ]]; then
    printf '%s' "$from_gh"
    return 0
  fi
  git tag -l 'v[0-9]*.[0-9]*.[0-9]*' 2>/dev/null \
    | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' \
    | sort -V \
    | tail -1
}

next_cli_version_tag() {
  local last version major minor patch
  last="$(last_cli_version_tag)"
  if [[ -z "$last" ]]; then
    echo "v0.1.0"
    return
  fi
  version="${last#v}"
  IFS='.' read -r major minor patch <<< "$version"
  echo "v${major}.${minor}.$((patch + 1))"
}

release_commit_for_tag() {
  local tag="$1"
  if [[ -z "${GH_TOKEN:-${GITHUB_TOKEN:-}}" ]]; then
    git rev-list -n 1 "$tag" 2>/dev/null || true
    return 0
  fi
  gh release view "$tag" --json targetCommitish -q .targetCommitish
}

cli_changed_since() {
  local since="${1:-}"
  local base=""
  if [[ -n "$since" ]]; then
    base="$(release_commit_for_tag "$since")"
  fi
  if [[ -z "$base" ]]; then
    git diff-tree --no-commit-id --name-only -r HEAD -- "${CLI_CHANGE_PATHS[@]}" | grep -q .
  else
    git diff --name-only "${base}"..HEAD -- "${CLI_CHANGE_PATHS[@]}" | grep -q .
  fi
}

delete_release_assets() {
  local tag="$1"
  local repo="${GITHUB_REPOSITORY:-}"
  if [[ -z "$repo" ]]; then
    repo="$(gh repo view --json nameWithOwner -q .nameWithOwner 2>/dev/null || true)"
  fi
  if [[ -z "$repo" ]]; then
    echo "GITHUB_REPOSITORY is required to delete release assets." >&2
    exit 1
  fi
  local id
  while read -r id; do
    [[ -n "$id" ]] || continue
    gh api -X DELETE "repos/${repo}/releases/assets/${id}"
  done < <(gh release view "$tag" --json assets -q '.assets[].id')
}

emit() {
  if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
    printf '%s\n' "$1" >>"$GITHUB_OUTPUT"
  else
    echo "$1"
  fi
}

cmd_detect() {
  local head_msg last_cli
  head_msg="$(git log -1 --format=%s)"
  if [[ "$head_msg" =~ ^chore\(changelog\): ]] \
    || [[ "$head_msg" =~ ^chore\(derived\): ]]; then
    emit "skip=true"
    emit "release_cli=false"
    echo "Skipping releases: HEAD is a derived-output commit."
    return 0
  fi

  emit "skip=false"

  if [[ "$head_msg" =~ ^chore\(artifacts\): ]]; then
    emit "release_cli=true"
    echo "Releasing CLI: HEAD is a derived sync commit."
    return 0
  fi

  last_cli="$(last_cli_version_tag)"

  if cli_changed_since "$last_cli"; then
    emit "release_cli=true"
    echo "CLI paths changed since ${last_cli:-initial commit}."
  else
    emit "release_cli=false"
    echo "No CLI changes since ${last_cli:-initial commit}."
  fi
}

cmd_publish() {
  local release_tag asset target_sha
  if [[ -z "${GH_TOKEN:-${GITHUB_TOKEN:-}}" ]]; then
    echo "GH_TOKEN or GITHUB_TOKEN is required." >&2
    exit 1
  fi

  for asset in "${CLI_ASSETS[@]}"; do
    if [[ ! -f "$asset" ]]; then
      echo "Missing release asset: $asset" >&2
      exit 1
    fi
  done

  release_tag="$(next_cli_version_tag)"
  target_sha="$(git rev-parse HEAD)"

  if gh release view "$release_tag" >/dev/null 2>&1; then
    echo "Re-publishing ${release_tag} (workflow re-run)."
    delete_release_assets "$release_tag"
    gh release upload "$release_tag" "${CLI_ASSETS[@]}" --clobber
  else
    gh release create "$release_tag" \
      --target "$target_sha" \
      --title "Release ${release_tag}" \
      --generate-notes \
      --latest \
      "${CLI_ASSETS[@]}"
  fi

  echo "Published CLI release ${release_tag} at ${target_sha}"
}

cmd_next_version() {
  next_cli_version_tag
}

cmd_compile() {
  local version="${ARCHLENS_VERSION:-$(next_cli_version_tag)}"
  export ARCHLENS_VERSION="$version"
  bun app/packages/cli/scripts/emitBuildVersion.ts
  mkdir -p dist/linux dist/macos-x64 dist/macos-arm64 dist/windows
  bun build app/packages/cli/src/cli/archlens.ts --compile --target=bun-linux-x64 --outfile=dist/linux/archlens
  bun build app/packages/cli/src/cli/archlens.ts --compile --target=bun-darwin-x64 --outfile=dist/macos-x64/archlens
  bun build app/packages/cli/src/cli/archlens.ts --compile --target=bun-darwin-arm64 --outfile=dist/macos-arm64/archlens
  bun build app/packages/cli/src/cli/archlens.ts --compile --target=bun-windows-x64 --outfile=dist/windows/archlens.exe
  bun app/packages/cli/scripts/copyTreeSitterWasms.ts \
    dist/linux dist/macos-x64 dist/macos-arm64 dist/windows

  rm -rf dist/archives
  mkdir -p dist/archives
  tar -czf dist/archives/archlens-linux-x64.tar.gz -C dist/linux .
  tar -czf dist/archives/archlens-macos-x64.tar.gz -C dist/macos-x64 .
  tar -czf dist/archives/archlens-macos-arm64.tar.gz -C dist/macos-arm64 .
  (cd dist/windows && zip -r ../archives/archlens-windows-x64.zip .)
  if command -v sha256sum >/dev/null 2>&1; then
    (cd dist/archives && sha256sum archlens-*.tar.gz archlens-*.zip > checksums.txt)
  elif command -v shasum >/dev/null 2>&1; then
    (cd dist/archives && shasum -a 256 archlens-*.tar.gz archlens-*.zip > checksums.txt)
  else
    echo "sha256sum or shasum is required to generate checksums.txt" >&2
    exit 1
  fi
  cp dist/archives/checksums.txt dist/checksums.txt
  echo "Compiled CLI ${version}"
}

usage() {
  echo "Usage: $(basename "$0") detect|publish|next-version|compile" >&2
  exit 1
}

case "${1:-}" in
  detect) cmd_detect ;;
  publish) cmd_publish ;;
  next-version) cmd_next_version ;;
  compile) cmd_compile ;;
  *) usage ;;
esac
