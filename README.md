# ArchLens - catch architecture risk before it becomes an outage

[![CI](https://img.shields.io/github/actions/workflow/status/mzworthington/archlens/ci.yml?branch=main&style=for-the-badge&logo=github-actions&label=CI)](https://github.com/mzworthington/archlens/actions/workflows/ci.yml)
[![CodeQL](https://img.shields.io/github/actions/workflow/status/mzworthington/archlens/codeql.yml?branch=main&style=for-the-badge&logo=github&label=CodeQL)](https://github.com/mzworthington/archlens/actions/workflows/codeql.yml)
[![archlens.dev](https://img.shields.io/badge/archlens.dev-open%20app-00f0ff?style=for-the-badge)](https://archlens.dev)
[![GitHub last commit](https://img.shields.io/github/last-commit/mzworthington/archlens?style=for-the-badge)](https://github.com/mzworthington/archlens/commits/main)
[![Quality gate](https://img.shields.io/sonar/alert_status/mzworthington_archlens?server=https%3A%2F%2Fsonarcloud.io&style=for-the-badge&logo=sonarqube)](https://sonarcloud.io/summary/new_code?id=mzworthington_archlens)

Architecture as code. ArchLens generates a **BlueprintSpec** from application code and IaC, in the browser, from the CLI, or in your pipeline. TraceLens identifies risk signals from the code and its history. In Canvas, draw on that architecture with your peers, or start from a blank board. ChaosLens simulates failures on that map.

**Local authoring:** open a folder in ArchLens Canvas, edit the map, commit when ready - drafts stay on your machine.  
**Published estate:** scan in CI, publish to object storage and open a shared read-only catalog without redeploying the app.

---

## ArchLens Canvas

![ArchLens Interface Tour & Catalog](./docs/screenshots/1-panels-expanded.png)

A workspace in the browser. Double-click boundary nodes to drill into container and component diagrams. Explorer stays in sync with the canvas.

Package notes: [app/packages/canvas/README.md](./app/packages/canvas/README.md).

---

## ArchLens CLI

![ArchLens CLI Interactive Prompts](./docs/screenshots/cli.gif)

A command-line static analysis scanner. It parses source, extracts modules and dependencies, lays them out with Dagre and writes BlueprintSpec under `.archlens/blueprints/`.

**Install (macOS / Linux):**

```bash
curl -fsSL https://raw.githubusercontent.com/mzworthington/archlens/main/scripts/install.sh | bash
```

CLI reference: [docs/reference/cli.md](./docs/reference/cli.md) · [Getting started](./docs/tutorials/getting-started.md)

---

## Workspace Component Catalog

| Component                                                                             | Path                                               | Language/Framework                       | Description                                                                                                                                                     |
| :------------------------------------------------------------------------------------ | :------------------------------------------------- | :--------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`@archlens/canvas`**                                                                | [app/packages/canvas/](./app/packages/canvas/)     | TypeScript / React / Vite / React Flow   | Front-end visual diagramming client                                                                                                                             |
| **`@archlens/cli`**                                                                   | [app/packages/cli/](./app/packages/cli/)           | TS / Node / Bun / Ts-Morph / Tree-Sitter | Production codebase scanner & Bun binary (`archlens` executable)                                                                                                |
| **`@archlens/analysis`**                                                              | [app/packages/analysis/](./app/packages/analysis/) | TypeScript                               | Shared runtime-agnostic static analysis domain, language strategies, model extractor and writers                                                                |
| **`@archlens/core`**                                                                  | [app/packages/core/](./app/packages/core/)         | TypeScript / Zod                         | Shared domain types, validation, entityRef rules (BlueprintSpec)                                                                                                |
| **`@archlens/collab`**                                                                | [app/packages/collab/](./app/packages/collab/)     | TypeScript / Cloudflare Workers / Yjs    | Ephemeral Yjs room Durable Object and Worker (`collab.archlens.dev`)                                                                                            |
| **ArchLens editor**                                                                   | [app/packages/vscode/](./app/packages/vscode/)     | TypeScript / VS Code                     | Editable BlueprintSpec map in VS Code and in editors that install from Open VSX. [Guide](./docs/guide/vscode.md). [Package](./docs/how-to/vscode-extension.md). |
| **`@archlens/storage`**                                                               | [app/packages/storage/](./app/packages/storage/)   | TypeScript                               | Object-storage port (R2/S3/Azure/HTTP) for publish + remote catalog                                                                                             |
| **ChaosLens engine**                                                                  | [resilience-engine/](./resilience-engine/)         | Go / WASM                                | Monte Carlo blast-radius sim for Canvas (WASM) + TS fallback                                                                                                    |
| Schema source of truth is TypeScript + Zod in `@archlens/core` (no Protocol Buffers). |

## C# and .NET analysis

Tree-sitter (default) and the C# language strategy resolve:

- **`.csproj` `<ProjectReference>`** edges across projects in the scan root
- **Cross-namespace `using`** dependencies when types resolve inside the scanned tree
- **Outbound HTTP** calls (`fetch`, Axios, `HttpClient` verbs) as edges a failure simulation can fault

Roadmap (not shipped): Aspire resource graphs, integration-event wiring and gRPC client detection.

---

## Development & Build Commands

### Visual frontend & packages (`/app`)

```bash
cd app

pnpm install
pnpm dev                 # docs at / + canvas at /workspace
pnpm build
pnpm lint
pnpm format:check
pnpm test                # all workspace packages
pnpm test:canvas
pnpm test:cli
pnpm test:e2e
```

### TypeScript CLI (`/app/packages/cli`)

```bash
cd app

pnpm dev:cli
pnpm dev:cli --headless --glob="packages/**/*.ts" --output=".archlens/blueprints"
pnpm --filter @archlens/cli build
pnpm test:cli
```

---

## Deep-dive documentation

Product guide and reference live as Markdown under [`docs/`](./docs/) (same files locally, in git and on the site):

- **[Product guide](./docs/guide/index.md)** - overview, Canvas, CLI, TraceLens, ChaosLens
- **[E2E Journeys & Interface Tour](./docs/journeys.md)**
- **[Changelog](./docs/changelog.md)** - what shipped day by day (also at `/changelog`; root `CHANGELOG.md` symlinks here)
- **[Architecture Decision Records](./docs/ADRs/README.md)** - sparse MADR records for hard-to-reverse choices
- **[Unit test features](./docs/features-unit.md)** - generated Vitest feature report (`pnpm generate:features-unit`)
- **[System Architecture & Security](./docs/architecture.md)**
- **[Setup & Local Development](./docs/setup.md)**
- **[Editor](./docs/guide/vscode.md)** - VS Code and Open VSX editors, compared with Canvas, a browser scan, and the CLI
- **[Package the editor extension](./docs/how-to/vscode-extension.md)** - local sandbox, Marketplace pre-release, and Open VSX

```bash
cd app
pnpm dev   # docs (/) + workspace (/workspace) in one Vite app
```

Live site: [archlens.dev](https://archlens.dev) - documentation at `/`, canvas at `/workspace`.
