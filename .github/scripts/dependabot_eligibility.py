"""Decide whether a Dependabot pull request is development-only."""

from __future__ import annotations

import json
import os
import sys
import tomllib
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Eligibility:
    eligible: bool
    reason: str


def package_name(spec: str) -> str:
    token = spec.split(";", 1)[0].strip()
    for separator in ("[", ">", "<", "=", "~", "!"):
        token = token.split(separator, 1)[0]
    return token.strip().lower()


def _unsafe_manifest_dir(manifest_dir: str) -> bool:
    relative = "" if manifest_dir in ("/", "") else manifest_dir.strip("/")
    return any(part in (".", "..") for part in relative.split("/") if part)


def _manifest_root(workspace: Path, manifest_dir: str) -> Path:
    relative = "" if manifest_dir in ("/", "") else manifest_dir.strip("/")
    return workspace if not relative else workspace / relative


def _development_packages(pyproject: Path) -> set[str]:
    data = tomllib.loads(pyproject.read_text(encoding="utf-8"))
    production = {package_name(spec) for spec in (data.get("project", {}).get("dependencies", []) or [])}
    development: set[str] = set()
    optional = data.get("project", {}).get("optional-dependencies", {}) or {}
    for specs in optional.values():
        development.update(package_name(spec) for spec in (specs or []))
    for specs in (data.get("dependency-groups", {}) or {}).values():
        development.update(package_name(spec) for spec in (specs or []) if isinstance(spec, str))
    return development - production


def decide(
    *,
    dependency_type: str,
    ecosystem: str,
    updated_dependencies_json: str,
    manifest_dir: str,
    workspace: Path | str,
) -> Eligibility:
    if dependency_type == "direct:development":
        return Eligibility(True, "Dependabot classified this pull request as direct:development")
    if ecosystem != "uv":
        label = dependency_type or "unknown"
        return Eligibility(False, f"Skipping auto-merge: dependency-type={label}")

    if _unsafe_manifest_dir(manifest_dir):
        return Eligibility(False, f"Skipping auto-merge: unsafe directory {manifest_dir}")

    root = _manifest_root(Path(workspace), manifest_dir)
    pyproject = root / "pyproject.toml"
    if not pyproject.is_file():
        return Eligibility(False, f"Skipping auto-merge: {pyproject} not found on base branch")
    development = _development_packages(pyproject)
    try:
        updated = json.loads(updated_dependencies_json or "[]")
    except json.JSONDecodeError:
        return Eligibility(False, "Skipping auto-merge: could not parse updated dependencies")
    names = [str(item.get("dependencyName", "")).strip().lower() for item in updated if item.get("dependencyName")]
    if not names:
        return Eligibility(False, "Skipping auto-merge: no updated dependency names")
    if all(name in development for name in names):
        return Eligibility(
            True,
            "uv pull request only updates development packages: " + ", ".join(names),
        )
    return Eligibility(
        False,
        "Skipping auto-merge: uv pull request includes production packages: " + ", ".join(names),
    )


def main(
    env: Mapping[str, str] | None = None,
    workspace: Path | str | None = None,
) -> int:
    values = os.environ if env is None else env
    root = Path(workspace or values.get("GITHUB_WORKSPACE") or ".")
    result = decide(
        dependency_type=values.get("DEPENDENCY_TYPE", ""),
        ecosystem=values.get("PACKAGE_ECOSYSTEM", ""),
        updated_dependencies_json=values.get("UPDATED_DEPENDENCIES_JSON", "") or "[]",
        manifest_dir=values.get("MANIFEST_DIR", "/") or "/",
        workspace=root,
    )
    output_path = values.get("GITHUB_OUTPUT")
    if output_path:
        with Path(output_path).open("a", encoding="utf-8") as handle:
            handle.write(f"eligible={'true' if result.eligible else 'false'}\n")
    print(result.reason)
    return 0


if __name__ == "__main__":
    sys.exit(main())
