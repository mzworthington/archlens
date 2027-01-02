#!/usr/bin/env bash
# Install ArchLens CLI from GitHub releases.
# Usage: curl -fsSL https://raw.githubusercontent.com/mzworthington/archlens/v0.1.184/scripts/install.sh | bash -s -- --version v0.1.184
# Prefer `| bash` (not `| sh`): this script needs bash features such as `pipefail`.
if [[ -z "${BASH_VERSION:-}" ]]; then
  echo "error: run this installer with bash, e.g.:" >&2
  echo "  curl -fsSL https://raw.githubusercontent.com/mzworthington/archlens/v0.1.184/scripts/install.sh | bash -s -- --version v0.1.184" >&2
  exit 1
fi
set -euo pipefail

GITHUB_REPO="${ARCHLENS_GITHUB_REPO:-mzworthington/archlens}"
INSTALL_DIR="${ARCHLENS_INSTALL_DIR:-}"
REQUESTED_VERSION=""
USE_SYSTEM=0
UNINSTALL=0

usage() {
  cat <<'EOF'
ArchLens CLI install script

Usage:
  install.sh [options]

Options:
  --dir <path>       Install directory (default: $HOME/.local/bin)
  --system           Install to /usr/local/bin (may require write access)
  --version <tag>    Install a specific release (e.g. v0.1.5)
  --uninstall        Remove archlens and bundled tree-sitter WASMs
  -h, --help         Show this help

Environment:
  ARCHLENS_GITHUB_REPO   GitHub owner/repo (default: mzworthington/archlens)
  ARCHLENS_INSTALL_DIR  Same as --dir
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dir)
      if [[ $# -lt 2 || -z "${2:-}" ]]; then
        echo "Missing value for --dir" >&2
        usage >&2
        exit 1
      fi
      INSTALL_DIR="$2"
      shift 2
      ;;
    --system)
      USE_SYSTEM=1
      shift
      ;;
    --version)
      if [[ $# -lt 2 || -z "${2:-}" ]]; then
        echo "Missing value for --version" >&2
        usage >&2
        exit 1
      fi
      REQUESTED_VERSION="$2"
      shift 2
      ;;
    --uninstall)
      UNINSTALL=1
      shift
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

detect_platform() {
  local os arch asset
  os="$(uname -s)"
  arch="$(uname -m)"

  case "$os" in
    Darwin)
      case "$arch" in
        arm64) asset="archlens-macos-arm64.tar.gz" ;;
        x86_64) asset="archlens-macos-x64.tar.gz" ;;
        *)
          echo "Unsupported macOS architecture: $arch" >&2
          exit 1
          ;;
      esac
      ;;
    Linux)
      case "$arch" in
        x86_64) asset="archlens-linux-x64.tar.gz" ;;
        *)
          echo "Unsupported Linux architecture: $arch" >&2
          exit 1
          ;;
      esac
      ;;
    *)
      echo "Unsupported OS: $os (use scripts/install.ps1 on Windows)" >&2
      exit 1
      ;;
  esac

  printf '%s' "$asset"
}

resolve_install_dir() {
  if [[ -n "$INSTALL_DIR" ]]; then
    printf '%s' "$INSTALL_DIR"
    return
  fi
  if [[ "$USE_SYSTEM" -eq 1 ]]; then
    printf '%s' "/usr/local/bin"
    return
  fi
  printf '%s' "${HOME}/.local/bin"
}

path_contains_dir() {
  local dir="$1"
  case ":${PATH}:" in
    *":${dir}:"*) return 0 ;;
    *) return 1 ;;
  esac
}

print_path_hint() {
  local dir="$1"
  if path_contains_dir "$dir"; then
    return
  fi
  cat <<EOF

Add ArchLens CLI to your PATH:

  export PATH="${dir}:\$PATH"

Add that line to ~/.zshrc or ~/.bashrc, then restart your shell.
EOF
}

remove_install() {
  local dir="$1"
  local removed=0
  if [[ -x "${dir}/archlens" ]]; then
    rm -f "${dir}/archlens"
    removed=1
  fi
  shopt -s nullglob
  for wasm in "${dir}"/tree-sitter*.wasm; do
    rm -f "$wasm"
    removed=1
  done
  shopt -u nullglob
  if [[ "$removed" -eq 0 ]]; then
    echo "No ArchLens CLI install found in ${dir}" >&2
    exit 1
  fi
  echo "Removed ArchLens CLI from ${dir}"
}

resolve_release_tag() {
  local requested="$1"
  local effective_url tag

  if [[ -n "$requested" ]]; then
    case "$requested" in
      main | master | HEAD | origin/main)
        echo "Refusing to install from mutable ${requested}; pass a release tag such as v0.1.184" >&2
        exit 1
        ;;
    esac
    printf '%s' "$requested"
    return 0
  fi

  effective_url="$(curl --proto '=https' --tlsv1.2 -fsSL -o /dev/null -w '%{url_effective}' "https://github.com/${GITHUB_REPO}/releases/latest")"
  if [[ "$effective_url" != */releases/tag/* ]]; then
    echo "Failed to resolve latest release tag for ${GITHUB_REPO}" >&2
    exit 1
  fi
  tag="${effective_url##*/}"
  if [[ -z "$tag" ]]; then
    echo "Failed to resolve latest release tag for ${GITHUB_REPO}" >&2
    exit 1
  fi
  printf '%s' "$tag"
}

download_release() {
  local version="$1"
  local asset="$2"
  local work_dir="$3"
  local archive url

  archive="${work_dir}/${asset}"
  url="https://github.com/${GITHUB_REPO}/releases/download/${version}/${asset}"

  echo "Downloading ${url}" >&2
  curl --proto '=https' --tlsv1.2 -fsSL -o "$archive" "$url"

  verify_checksum "$archive" "$asset" "$version" "$work_dir"
}

verify_checksum() {
  local archive="$1"
  local asset="$2"
  local version="$3"
  local work_dir="$4"
  local checksums_url sums_file expected actual

  checksums_url="https://github.com/${GITHUB_REPO}/releases/download/${version}/checksums.txt"
  sums_file="${work_dir}/checksums.txt"
  if ! curl --proto '=https' --tlsv1.2 -fsSL -o "$sums_file" "$checksums_url"; then
    echo "Failed to download checksums.txt from ${checksums_url}" >&2
    exit 1
  fi

  expected="$(awk -v asset="$asset" '{ sub(/^\*/, "", $2); if ($2 == asset) { print $1; exit } }' "$sums_file")"
  if [[ -z "$expected" ]]; then
    echo "No checksum entry found for ${asset} in checksums.txt" >&2
    exit 1
  fi

  if command -v sha256sum >/dev/null 2>&1; then
    actual="$(sha256sum "$archive" | awk '{ print $1 }')"
  elif command -v shasum >/dev/null 2>&1; then
    actual="$(shasum -a 256 "$archive" | awk '{ print $1 }')"
  else
    echo "sha256sum or shasum is required for checksum verification" >&2
    exit 1
  fi

  if [[ "$actual" != "$expected" ]]; then
    echo "Checksum mismatch for ${asset}" >&2
    exit 1
  fi
  echo "Checksum verified" >&2
}

install_files() {
  local archive="$1"
  local dir="$2"
  local work_dir="$3"
  local extract_dir="${work_dir}/extract"

  mkdir -p "$extract_dir"
  tar -xzf "$archive" -C "$extract_dir"
  mkdir -p "$dir"
  cp -f "${extract_dir}/archlens" "${dir}/archlens"
  chmod +x "${dir}/archlens"
  shopt -s nullglob
  # Includes runtime tree-sitter.wasm and language tree-sitter-*.wasm parsers.
  for wasm in "${extract_dir}"/tree-sitter*.wasm; do
    cp -f "$wasm" "${dir}/$(basename "$wasm")"
  done
  shopt -u nullglob
}

WORK_DIR=""
cleanup() {
  if [[ -n "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}

main() {
  local dir asset archive tag

  dir="$(resolve_install_dir)"
  if [[ "$UNINSTALL" -eq 1 ]]; then
    remove_install "$dir"
    exit 0
  fi

  if [[ "$USE_SYSTEM" -eq 1 && "$EUID" -ne 0 && ! -w "/usr/local/bin" ]]; then
    echo "Warning: /usr/local/bin may not be writable; re-run with sudo or use --dir" >&2
  fi

  WORK_DIR="$(mktemp -d)"
  trap cleanup EXIT

  asset="$(detect_platform)"
  archive="${WORK_DIR}/${asset}"
  tag="$(resolve_release_tag "$REQUESTED_VERSION")"
  download_release "$tag" "$asset" "$WORK_DIR"
  install_files "$archive" "$dir" "$WORK_DIR"

  echo ""
  echo "Installed archlens to ${dir}/archlens"
  if [[ -x "${dir}/archlens" ]]; then
    echo "Version: $("${dir}/archlens" --version 2>/dev/null || echo unknown)"
  fi
  print_path_hint "$dir"
}

main "$@"
