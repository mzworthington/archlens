#!/usr/bin/env bash
# Stamp the next Marketplace patch from the restored editor build, then package and publish.
set -euo pipefail

channel="${1:-}"
if [[ "$channel" != "pre-release" && "$channel" != "stable" ]]; then
  echo "Usage: $(basename "$0") pre-release|stable" >&2
  exit 1
fi

ROOT="${ARCHLENS_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
cd "$ROOT"

package_json="app/packages/vscode/package.json"
vsce=(npx --yes @vscode/vsce@4.1.1)
listing="https://marketplace.visualstudio.com/items?itemName=mzworthington.archlens-ide-companion"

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

stamp_version() {
  local version code
  set +e
  if [[ "$channel" == "stable" ]]; then
    version=$(
      ARCHLENS_VSIX_REQUIRE_LATEST="${ARCHLENS_VSIX_REQUIRE_LATEST:?ARCHLENS_VSIX_REQUIRE_LATEST is required for stable}" \
        node --experimental-strip-types app/packages/vscode/src/release/nextExtensionVersion.ts "$package_json"
    )
  else
    version=$(
      node --experimental-strip-types app/packages/vscode/src/release/nextExtensionVersion.ts "$package_json"
    )
  fi
  code=$?
  set -e

  if [[ "$channel" == "stable" && "$code" -eq 10 ]]; then
    write_summary "## Visual Studio Marketplace"
    write_summary "- **channel:** stable"
    write_summary "- **result:** skipped"
    write_summary "- **reason:** a newer pre-release superseded \`${ARCHLENS_VSIX_REQUIRE_LATEST}\`"
    write_summary "- **sha:** \`${GITHUB_SHA:-}\`"
    write_output "skipped=true"
    echo "Stable publish skipped: a newer pre-release superseded ${ARCHLENS_VSIX_REQUIRE_LATEST}."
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
  stamped_version="$version"
}

stamp_version
version="$stamped_version"

rm -f app/packages/vscode/*.vsix
if [[ "$channel" == "pre-release" ]]; then
  (
    cd app/packages/vscode
    "${vsce[@]}" package --pre-release --no-dependencies --allow-missing-repository
  )
else
  (
    cd app/packages/vscode
    "${vsce[@]}" package --no-dependencies --allow-missing-repository
  )
fi

vsix="app/packages/vscode/archlens-ide-companion-${version}.vsix"
if [[ ! -f "$vsix" ]]; then
  echo "No ${channel} VSIX (${vsix}) after packaging archlens-vscode-build." >&2
  exit 1
fi

if [[ "$channel" == "pre-release" ]]; then
  "${vsce[@]}" publish --oidc --pre-release --packagePath "$vsix" --skip-duplicate
else
  "${vsce[@]}" publish --oidc --packagePath "$vsix" --skip-duplicate
fi

write_summary "## Visual Studio Marketplace"
write_summary "- **channel:** ${channel}"
write_summary "- **version:** \`${version}\`"
write_summary "- **package:** \`$(basename "$vsix")\`"
write_summary "- **sha:** \`${GITHUB_SHA:-}\`"
write_summary "- **listing:** ${listing}"
echo "Published archlens-ide-companion ${version} (${channel}) for ${GITHUB_SHA:-local}"
