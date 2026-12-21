#!/usr/bin/env bash
# Stamp the approved stable patch from the restored editor build, then package and publish to Open VSX.
set -euo pipefail

ROOT="${ARCHLENS_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
cd "$ROOT"

# A PAT takes precedence over trusted publishing, so drop leftover tokens.
unset OPEN_VSX_API_KEY OVSX_PAT

package_json="app/packages/vscode/package.json"
vsce=(npx --yes @vscode/vsce@4.1.1)
listing="https://open-vsx.org/extension/mzworthington/archlens-ide-companion"

write_output() {
  if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
    printf '%s\n' "$1" >>"$GITHUB_OUTPUT"
  fi
}

write_summary() {
  if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
    printf '%s\n' "$1" >>"$GITHUB_STEP_SUMMARY"
  fi
}

set +e
version=$(
  ARCHLENS_VSIX_REQUIRE_LATEST="${ARCHLENS_VSIX_REQUIRE_LATEST:?ARCHLENS_VSIX_REQUIRE_LATEST is required for stable}" \
    node --experimental-strip-types app/packages/vscode/src/release/nextExtensionVersion.ts "$package_json"
)
code=$?
set -e

if [[ "$code" -eq 10 ]]; then
  write_summary "## Open VSX"
  write_summary "- **channel:** stable"
  write_summary "- **result:** skipped"
  write_summary "- **reason:** a newer pre-release superseded \`${ARCHLENS_VSIX_REQUIRE_LATEST}\`"
  write_summary "- **sha:** \`${GITHUB_SHA:-}\`"
  write_output "skipped=true"
  echo "Open VSX publish skipped: a newer pre-release superseded ${ARCHLENS_VSIX_REQUIRE_LATEST}."
  exit 0
fi
if [[ "$code" -ne 0 ]]; then
  exit "$code"
fi
case "$version" in
  *.*.*) ;;
  *)
    echo "Next version is not major.minor.patch: ${version}" >&2
    exit 1
    ;;
esac

npm pkg set version="$version" --prefix app/packages/vscode
write_output "version=$version"
write_output "skipped=false"

rm -f app/packages/vscode/*.vsix
(
  cd app/packages/vscode
  "${vsce[@]}" package --no-dependencies --allow-missing-repository
)

vsix="app/packages/vscode/archlens-ide-companion-${version}.vsix"
if [[ ! -f "$vsix" ]]; then
  echo "No stable VSIX (${vsix}) after packaging archlens-vscode-build." >&2
  exit 1
fi

npx --yes ovsx@1.5.0 publish "$vsix" --skip-duplicate --trusted-publishing

write_summary "## Open VSX"
write_summary "- **channel:** stable"
write_summary "- **version:** \`${version}\`"
write_summary "- **package:** \`$(basename "$vsix")\`"
write_summary "- **sha:** \`${GITHUB_SHA:-}\`"
write_summary "- **listing:** ${listing}"
echo "Published archlens-ide-companion ${version} (stable) to Open VSX for ${GITHUB_SHA:-local}"
