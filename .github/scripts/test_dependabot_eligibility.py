from __future__ import annotations

import json
import os
import tempfile
import unittest
from pathlib import Path

import dependabot_eligibility as eligibility

PYPROJECT = """
[project]
name = "demo"
dependencies = ["requests>=2.0", "Flask"]

[project.optional-dependencies]
docs = ["mkdocs>=1.6"]

[dependency-groups]
dev = ["pytest>=8", "ruff"]
lint = ["ruff"]
"""


class DecideEligibilityTests(unittest.TestCase):
    def test_direct_development_is_eligible_without_reading_the_manifest(self) -> None:
        result = eligibility.decide(
            dependency_type="direct:development",
            ecosystem="npm",
            updated_dependencies_json="[]",
            manifest_dir="/",
            workspace=".",
        )
        self.assertTrue(result.eligible)
        self.assertIn("direct:development", result.reason)

    def test_non_uv_production_update_is_not_eligible(self) -> None:
        result = eligibility.decide(
            dependency_type="direct:production",
            ecosystem="npm",
            updated_dependencies_json="[]",
            manifest_dir="/",
            workspace=".",
        )
        self.assertFalse(result.eligible)
        self.assertIn("direct:production", result.reason)

    def test_uv_development_packages_are_eligible(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            (workspace / "pyproject.toml").write_text(PYPROJECT, encoding="utf-8")
            result = eligibility.decide(
                dependency_type="",
                ecosystem="uv",
                updated_dependencies_json=json.dumps([{"dependencyName": "pytest"}, {"dependencyName": "mkdocs"}]),
                manifest_dir="/",
                workspace=workspace,
            )
        self.assertTrue(result.eligible)
        self.assertIn("pytest", result.reason)
        self.assertIn("mkdocs", result.reason)

    def test_uv_production_package_is_not_eligible(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            (workspace / "pyproject.toml").write_text(PYPROJECT, encoding="utf-8")
            result = eligibility.decide(
                dependency_type="",
                ecosystem="uv",
                updated_dependencies_json=json.dumps([{"dependencyName": "requests"}]),
                manifest_dir="/",
                workspace=workspace,
            )
        self.assertFalse(result.eligible)
        self.assertIn("requests", result.reason)

    def test_uv_mixed_update_is_not_eligible(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            (workspace / "pyproject.toml").write_text(PYPROJECT, encoding="utf-8")
            result = eligibility.decide(
                dependency_type="",
                ecosystem="uv",
                updated_dependencies_json=json.dumps([{"dependencyName": "pytest"}, {"dependencyName": "flask"}]),
                manifest_dir="/",
                workspace=workspace,
            )
        self.assertFalse(result.eligible)
        self.assertIn("flask", result.reason)

    def test_missing_pyproject_is_not_eligible(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            result = eligibility.decide(
                dependency_type="",
                ecosystem="uv",
                updated_dependencies_json=json.dumps([{"dependencyName": "pytest"}]),
                manifest_dir="/",
                workspace=Path(tmp),
            )
        self.assertFalse(result.eligible)
        self.assertIn("pyproject.toml", result.reason)

    def test_invalid_updated_dependencies_json_is_not_eligible(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            (workspace / "pyproject.toml").write_text(PYPROJECT, encoding="utf-8")
            result = eligibility.decide(
                dependency_type="",
                ecosystem="uv",
                updated_dependencies_json="{",
                manifest_dir="/",
                workspace=workspace,
            )
        self.assertFalse(result.eligible)
        self.assertIn("could not parse", result.reason)

    def test_empty_updated_dependency_names_are_not_eligible(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            (workspace / "pyproject.toml").write_text(PYPROJECT, encoding="utf-8")
            result = eligibility.decide(
                dependency_type="",
                ecosystem="uv",
                updated_dependencies_json=json.dumps([{"dependencyName": ""}, {"other": "pytest"}]),
                manifest_dir="/",
                workspace=workspace,
            )
        self.assertFalse(result.eligible)
        self.assertIn("no updated dependency names", result.reason)

    def test_unsafe_manifest_directory_is_not_eligible(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            (workspace / "pyproject.toml").write_text(PYPROJECT, encoding="utf-8")
            result = eligibility.decide(
                dependency_type="",
                ecosystem="uv",
                updated_dependencies_json=json.dumps([{"dependencyName": "pytest"}]),
                manifest_dir="/../etc",
                workspace=workspace,
            )
        self.assertFalse(result.eligible)
        self.assertIn("unsafe", result.reason)

    def test_reads_pyproject_from_the_manifest_directory(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            manifest = workspace / "apps" / "api"
            manifest.mkdir(parents=True)
            (manifest / "pyproject.toml").write_text(PYPROJECT, encoding="utf-8")
            result = eligibility.decide(
                dependency_type="",
                ecosystem="uv",
                updated_dependencies_json=json.dumps([{"dependencyName": "pytest"}]),
                manifest_dir="/apps/api",
                workspace=workspace,
            )
        self.assertTrue(result.eligible)

    def test_package_listed_as_production_stays_production_even_if_also_in_a_dev_group(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            (workspace / "pyproject.toml").write_text(
                PYPROJECT.replace(
                    'dev = ["pytest>=8", "ruff"]',
                    'dev = ["pytest>=8", "ruff", "requests"]',
                ),
                encoding="utf-8",
            )
            result = eligibility.decide(
                dependency_type="",
                ecosystem="uv",
                updated_dependencies_json=json.dumps([{"dependencyName": "requests"}]),
                manifest_dir="/",
                workspace=workspace,
            )
        self.assertFalse(result.eligible)


class CliTests(unittest.TestCase):
    def test_writes_eligible_output_from_environment(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            (workspace / "pyproject.toml").write_text(PYPROJECT, encoding="utf-8")
            output = workspace / "github_output"
            output.write_text("", encoding="utf-8")
            env = {
                **os.environ,
                "DEPENDENCY_TYPE": "",
                "PACKAGE_ECOSYSTEM": "uv",
                "UPDATED_DEPENDENCIES_JSON": json.dumps([{"dependencyName": "ruff"}]),
                "MANIFEST_DIR": "/",
                "GITHUB_OUTPUT": str(output),
            }
            code = eligibility.main(env=env, workspace=workspace)
            written = output.read_text(encoding="utf-8")
        self.assertEqual(code, 0)
        self.assertEqual(written, "eligible=true\n")


if __name__ == "__main__":
    unittest.main()
