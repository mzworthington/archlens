# Technology stack

Contributor reference: languages, frameworks and infrastructure used to build, host and ship ArchLens.

For module boundaries and hexagonal layout, see [Architecture & security](./architecture.md). For hosting decisions, see [ADR-0009: Cloudflare Pages](./ADRs/0009-cloudflare-pages-static-hosting.md).

---

## At a glance

| Layer                      | Choices                                                                                         |
| -------------------------- | ----------------------------------------------------------------------------------------------- |
| **Canvas (web)**           | React 19, TypeScript, Vite, Tailwind CSS 4, Zustand, React Flow (`@xyflow/react`), Wouter       |
| **Shared domain**          | `@archlens/core` - Zod schemas, parsers, merge rules, resilience simulation                     |
| **CLI**                    | TypeScript, Bun compile → standalone `archlens` binary; ts-morph + tree-sitter                  |
| **ChaosLens engine**       | Go → WebAssembly (`resilience-engine/`), loaded in the browser                                  |
| **Persistence (browser)**  | IndexedDB (Dexie), File System Access API, service worker (PWA)                                 |
| **Collab**                 | Yjs shared working copy; BroadcastChannel locally; Worker + Durable Object (`@archlens/collab`) |
| **Hosting**                | Cloudflare Pages + CDN; custom domain `archlens.dev`; collab Worker `collab.archlens.dev`       |
| **Infrastructure as code** | Pulumi (TypeScript), `@pulumi/cloudflare`, stack state in Pulumi Cloud                          |
| **Deploy**                 | GitHub Actions → `pnpm build` → Wrangler `pages deploy` + collab `wrangler deploy`              |
| **Secrets**                | Bitwarden Secrets Manager (`bws`) locally; GitHub Actions secrets in CI                         |
| **Toolchain**              | Mise (`mise.toml`): Node, pnpm, Bun, Go                                                         |

---

## ArchLens Canvas

ArchLens Canvas is a **single-page app** served from `app/packages/canvas/`:

- **React 19** for UI; **Wouter** for client-side routing (`/`, `/guide/*`, `/workspace/*`, lens URLs).
- **Vite** for dev server, production bundle and syncing repo assets into `public/` at build time:
  - `samples/` → `/bundled-blueprints/*` (sandbox demo workspace)
  - `schemas/` → `/schemas/*` (public JSON Schema for BlueprintSpec and ChaosSpec)
  - `docs/screenshots/` → `/docs-assets/*` (production builds serve GIFs from `media.archlens.dev` instead)
- **Tailwind CSS 4** (`@tailwindcss/vite`) for styling.
- **Zustand** store split into `uiState`, `diagramState`, `ioState` and `resilienceState`.
- **React Flow** for the interactive canvas; **dagre**, **ELK** and **d3-hierarchy** for layout.
- **Mermaid** for import/export; **tree-sitter** WASM for syntax highlighting in the code viewer.
- **vite-plugin-pwa** + Workbox for offline shell caching and bundled-blueprint `CacheFirst` runtime rules.
- **Playwright** + axe for e2e and accessibility tests in CI.

Docs and the live product share one build - Markdown under `docs/` is imported at compile time and rendered in-app.

---

## Monorepo (`app/`)

| Package            | Role                                                                                                                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `@archlens/core`   | Pure domain: Zod contracts, YAML/Mermaid/Terraform parsers, workspace catalog, ChaosLens rules                              |
| `@archlens/canvas` | Canvas PWA, docs site, workspace adapters                                                                                   |
| `@archlens/cli`    | Static analysis CLI, blueprint writers, AdviceLens estate runner                                                            |
| `@archlens/collab` | Cloudflare Worker + Durable Object for Yjs share-link rooms (Wrangler; not in the Pages bundle)                             |
| editor             | VS Code extension in `app/packages/vscode`. Editable BlueprintSpec map. CI publishes the Marketplace and Open VSX listings. |

**pnpm** workspaces (`app/pnpm-workspace.yaml`). **Vitest** for unit tests; **oxlint** + **Prettier** for lint/format. **Knip** for unused-code checks in CI.

---

## ArchLens CLI

- Entry: `app/packages/cli/src/cli/archlens.ts`
- **Bun** compiles a standalone binary (`bun build --compile`) for macOS, Linux and Windows in release CI.
- Parses TypeScript/JavaScript (ts-morph), HCL and other languages via tree-sitter adapters.
- Writes `.archlens/blueprints/*.yaml` using the same `@archlens/core` types ArchLens Canvas loads.

---

## ChaosLens engine

- **Go** simulation core in `resilience-engine/`, compiled to **WASM** for the browser.
- `make copy-wasm` copies `chaoslens.wasm` into ArchLens Canvas `public/` tree before `pnpm build`.
- TypeScript fallback paths exist in `@archlens/core` for tests; production canvas prefers WASM.

See [ChaosLens engine](./chaoslens-engine.md).

---

## Production hosting (Cloudflare)

```mermaid
flowchart LR
  GHA[GitHub Actions] --> Build[pnpm build]
  Build --> Dist[canvas/dist]
  Dist --> PagesDeploy[wrangler pages deploy]
  GHA --> CollabDeploy[wrangler deploy collab]
  PagesDeploy --> CFP[Cloudflare Pages CDN]
  CollabDeploy --> CollabWorker[archlens-collab Worker]
  Pulumi[Pulumi stack prod] --> CFP
  Pulumi --> Domains[archlens.dev + www]
  Pulumi --> CollabHost[collab.archlens.dev]
  CollabHost --> CollabWorker
```

| Piece             | Location / tool                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------ |
| Pages project     | Pulumi `cloudflare.PagesProject` (`infra/cloudflare/`)                                           |
| Custom domains    | Pulumi `PagesDomain` (apex + `www`); `WorkersCustomDomain` (`collab.archlens.dev`)               |
| Static upload     | `wrangler pages deploy` from `.github/workflows/ci.yml`                                          |
| Collab Worker     | `pnpm --filter @archlens/collab run deploy` from the same workflow (`deploy-collab`)             |
| SPA routing       | Pages default SPA (no `404.html`); `_redirects` only for www→apex, asset 404s, `/index.html` 200 |
| IaC workflow      | `.github/workflows/pulumi-cloudflare.yml` → edge-dns reusable workflow                           |
| Bootstrap secrets | `setup-cloudflare-hosting` (edge-dns `cmd` on PATH), then `bin/setup-r2-catalog.sh`              |

Stack config with account/zone IDs and API tokens is **not** committed - see [cloudflare-secrets.md](./cloudflare-secrets.md) and `infra/cloudflare/Pulumi.prod.yaml.example`.

---

## CI/CD (GitHub Actions)

Canonical map of every workflow (purpose + triggers): [GitHub Actions workflows](./guide/ci-workflows.md).

`.github/workflows/ci.yml` on push/PR to `main`:

1. **quality** - format, lint, typecheck, schema check, knip, Go vet
2. **unit-tests** - Vitest coverage, Go tests, `docs/features-unit.md`
3. **e2e** - Playwright
4. **build** - verify canvas + CLI compile, in parallel with the other verify jobs
5. **canvas-dist** - production Canvas artifact with the fresh features-unit report (`main` deploy only)
6. **deploy-cloudflare** - Wrangler upload to Pages (`main` only)
7. **deploy-collab** - Wrangler deploy of `@archlens/collab` (`main` only)
8. **smoke** - live SHA + `/workspace` + collab `/health`; restore previous Pages/Worker identity on failure
9. **merge-gate** - required-check aggregator (verify on every run; smoke on main deploys)

CLI releases are a separate job chain (`release-cli.sh`) when conventional commits warrant a tag. Catalog publish and `samples/` publish live in sibling workflows (see the map above).

The editor extension publishes after verify. `publish-vscode-marketplace` in `ci.yml` sends the pre-release VSIX to the Visual Studio Marketplace on `main`. After the `vscode-marketplace` approval, the same workflow publishes that build as stable to the Marketplace and to Open VSX in parallel. Sandbox and sideload: [Package the editor extension](./how-to/vscode-extension.md). What it includes: [Editor](./guide/vscode.md).

---

## Secrets & local bootstrap

| Secret                 | Used for                                     |
| ---------------------- | -------------------------------------------- |
| `CLOUDFLARE_API_TOKEN` | Wrangler deploy + Pulumi Cloudflare provider |
| `PULUMI_ACCESS_TOKEN`  | Pulumi Cloud backend in CI                   |

Local maintainers use **Bitwarden Secrets Manager** (`bws run`) and `gh` to sync these - see [cloudflare-secrets.md](./cloudflare-secrets.md).

---

## Related docs

- [Setup & local development](./setup.md) - Mise, `pnpm dev`, builds
- [Architecture & security](./architecture.md) - hexagonal modules, validation
- [Cloudflare secrets checklist](./cloudflare-secrets.md) - bootstrap and cutover
- [infra/cloudflare/README.md](../infra/cloudflare/README.md) - Pulumi commands
- [Architecture Decision Records](./ADRs/README.md) - durable design choices
