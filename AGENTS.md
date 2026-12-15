# Agent Handshake

Standards and lifecycle agents live in `~/.agents` ([Waykit](https://github.com/mzworthington/waykit)).

Start from `~/.agents/AGENTS.md`. Do not bulk-read philosophy, SOPs, or skills. Do not copy the kit routing table into this file.

## ArchLens invariants

- **Canonical format:** YAML `SystemSchema` (BlueprintSpec) linked by `entityRef`. Mermaid is a derived export (`serializeSchemaToMermaid` in `@archlens/core`).
- **Imports:** External diagrams enter via import wizards into `SystemSchema` with conflict preview. Do not make export-only views editable.
- **Workspaces:** Prefer merge-into-active-diagram. Disk writes go through the DiffMenu commit flow.
- **TDD for parsers/merge:** Red → green → refactor in `@archlens/core`. UI stays in canvas adapters. Core modules: `mermaidImport/`, `iacImport/`, `schema/schemaMerge.ts`. Terraform parsing lives in `terraformImport/` and stays off the canvas editor (CLI/analysis + import wizard only).

## Toolchain

Declared in `mise.toml` (node, bun, pnpm, go). Cloud: `.cursor/environment.json` → `bin/setup-dev-env.sh`. Details: [docs/setup.md](docs/setup.md).

MCP: kit `default` in `.cursor/mcp.json`, including the public build monitor at `https://monitor.mzworthington.co.uk/mcp`. Do not stack Cloudflare onto that file. For live CF work, compose `wk mcp cloudflare-ops --project` for that session, then restore `wk mcp default --project`.

Before handover: `agent-pre-commit` when `.husky/pre-commit` exists. If you touched `app/packages/canvas` or tests under `src/`, also `cd app && pnpm typecheck && pnpm build`.
