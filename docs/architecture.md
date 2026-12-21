# System Architecture & Security

Contributor reference: high-level system architecture, dependency flow, module responsibilities and validation boundaries.

For languages, frameworks and hosting (React, Pulumi, Cloudflare, etc.), see [Technology stack](./tech-stack.md).

Hard-to-reverse design choices are recorded as sparse MADRs under [Architecture Decision Records](./ADRs/README.md).

Live share-link collaboration (Yjs working copy, named cursors, connected-user count): product [Collaborate](./guide/collaborate.md); contributor [Shared canvas collaboration](./plans/shared-canvas-collaboration.md). Production rooms are a Worker + Durable Object at `collab.archlens.dev`. Same-origin tabs can use BroadcastChannel without the Worker. Rooms stay unauthenticated (no product sign-in): the host can leave them open to anyone with the link or require a shared secret. They are ephemeral and do not replace local folder commit.

For using ArchLens products, start with the [Product guide](./guide/index.md).

---

## Web Application Architecture

ArchLens Canvas adheres to Hexagonal Architecture: UI adapters talk to a Zustand store, which uses pure domain rules from `@archlens/core` and talks to the browser via ports/adapters.

```mermaid
graph TD
    subgraph Driving [Driving UI Adapters]
        Canvas[Canvas.tsx - React Flow]
        CodeViewer[CodeViewer.tsx - Tabs/Editor]
        PropertyPanel[PropertyPanel.tsx - Sidebar]
    end

    subgraph Store [Zustand Store - State Sync]
        StoreEntry[store.ts - Composition Root]
        UiState[uiState.ts - Layout & Panels]
        DiagramState[diagramState/ - Canvas & Navigation]
        IoState[ioState/ - File Systems Sync]
        StoreEntry --> UiState
        StoreEntry --> DiagramState
        StoreEntry --> IoState
    end

    subgraph Core ["/core"]
        DomainSchema[schema.ts - Types & EntityRef]
        DomainGraph[graph.ts - Zod + Validation]
        DomainPath[path.ts - File Path Helpers]
    end

    subgraph Ports [Outbound Ports]
        FSPort[FileSystemPort]
        LoggerPort[LoggerPort]
        LayoutRegistry[LayoutRegistryPort]
        WorkingCopy[WorkingCopyPort]
        GraphChange[GraphChangePort]
    end

    subgraph Driven [Driven Infrastructure Adapters]
        FSAdapter[BrowserFileSystemAdapter]
        LogAdapter[ConsoleLoggerAdapter]
        LayoutAdapters[Dagre / ELK / d3-hierarchy adapters]
    end

    Canvas --> Store
    CodeViewer --> Store
    PropertyPanel --> Store
    DiagramState --> DomainGraph
    DiagramState --> DomainSchema
    IoState --> DomainPath
    IoState --> FSPort
    IoState --> LoggerPort
    DiagramState --> LayoutRegistry
    FSPort --> FSAdapter
    LoggerPort --> LogAdapter
    LayoutRegistry --> LayoutAdapters
```

---

## TypeScript CLI Architecture

The production CLI is `/cli` under `app/packages/cli/` (TypeScript / Bun). It uses hexagonal ports for parsing, layout, filesystem and logging and depends on `/core` for shared types and `EntityRef` helpers.

```mermaid
graph TD
    subgraph CLI_Drivers [Driving Adapters]
        CliEntry["cli/archlens.ts - Clack prompts / flags"]
        BunBinary[dist/archlens - Bun compile]
    end

    subgraph CLI_Core [Analysis Core]
        Analyzer[CodebaseAnalyzer]
        Extractor[ModelExtractor]
        Languages[domain/languages]
    end

    subgraph CLI_Ports [Outbound Ports]
        ParserPort[CodebaseParserPort]
        LayoutPort[LayoutPort]
        CliFsPort[AnalysisFileSystemPort]
        CliLogPort[LoggerPort]
    end

    subgraph CLI_Adapters [Driven Adapters]
        TsMorph[adapters/parsing/tsMorph]
        TreeSitter[adapters/parsing/treeSitter]
        Dagre[dagreLayout]
        Fs[node FS adapter]
    end

    CliEntry --> Analyzer
    BunBinary --> Analyzer
    Analyzer --> Extractor
    Analyzer --> Languages
    Analyzer --> CLI_Ports
    ParserPort --> TsMorph
    ParserPort --> TreeSitter
    LayoutPort --> Dagre
    CliFsPort --> Fs
```

Folder map: `src/cli/` (entry), `src/analysis/{domain,adapters}` (with `languages/` and `parsing/` / `pathFilter/` subgroups), `src/forensics/`, `src/writers/`. See `/cli` README “Source layout”.

### Web-to-CLI filesystem bridge

1. The **TypeScript CLI** writes YAML under `.archlens/blueprints/`.
2. **ArchLens Canvas** loads those files from an opened folder (File System Access API) or from **bundled demo YAML** mirrored from `samples/` into `/bundled-blueprints/` at compile time.
3. **Load sandbox** in ArchLens Canvas clears IndexedDB working copies and session caches, then reloads the bundled demo - it does not auto-hydrate stale drafts on startup.

> Experimental Rust sources under `/cli` are unmaintained and not part of the production pipeline.

---

## Architectural Components

### 1. Pure Domain Layer (`app/packages/core/src/`)

Shared by Canvas and CLI. TypeScript + Zod - no Protocol Buffers.

- **[schema.ts](../app/packages/core/src/models/schema.ts):** Domain types, `EntityRef` helpers, validation result types.
- **[graph/](../app/packages/core/src/rules/graph/):** Zod contracts, cycle detection, YAML/JSON parse & serialize, Mermaid export.
- **[mermaidImport/](../app/packages/core/src/rules/mermaidImport/) / [schemaMerge.ts](../app/packages/core/src/rules/schema/schemaMerge.ts):** Parse Mermaid → `SystemSchema` and merge plans (canvas import wizard).
- **[terraformImport/](../app/packages/core/src/rules/terraformImport/):** Static Terraform HCL/JSON → `SystemSchema` (CLI/analysis IaC pass; canvas import wizard delegates, no Terraform editor).
- **[iacImport/](../app/packages/core/src/rules/iacImport/):** Detect Terraform vs Pulumi and classify meaningful externals for the IaC import facade.
- **[workspaceExternals/](../app/packages/core/src/rules/workspaceExternals/):** Suggest / add external proxy nodes across loaded workspace schemas.
- **[resilience/](../app/packages/core/src/resilience/):** Fault specs, blast-radius propagation, SLA simulation (`/core/resilience` - Canvas resilience mode).
- **[path.ts](../app/packages/core/src/rules/path.ts):** Filesystem-agnostic relative path helpers for multi-file IO.
- **[entityRef.ts](../app/packages/core/src/lib/entityRef.ts):** Workspace FQN resolution. Hierarchy: child `schema.entityRef` equals parent node `entityRef`.

### 2. Canvas ports (`app/packages/canvas/src/core/models/ports.ts`)

- `FileSystemPort` / `WorkspacePort`: load and save schemas and directories.
- `LoggerPort`: structured logging.
- `LayoutRegistryPort` / `LayoutEnginePort`: client-side graph layout engines (dagre, ELK, d3-hierarchy).
- `WorkingCopyPort`: IndexedDB working-copy / baseline persistence and schema diffs.
- `GraphChangePort`: apply canvas node/edge change lists (React Flow adapter).
- `CollabSessionPort`: optional Yjs room (share-link); see [Shared canvas collaboration](./plans/shared-canvas-collaboration.md).

### 3. Canvas adapters & store (`app/packages/canvas/src/`)

- `infrastructure/fileSystem/` - browser FS Access adapters.
- `infrastructure/layout/` - graph layout adapters + `createBrowserLayoutRegistry` (engines lazy-loaded on first use).
- `infrastructure/db/` - IndexedDB working copy / baseline diffs.
- `infrastructure/collab/` - Yjs collab session + BroadcastChannel / WebSocket transports.
- Worker runtime: [`app/packages/collab`](../app/packages/collab) (`@archlens/collab`) - Durable Object rooms at `collab.archlens.dev`; not bundled into Pages.
- `infrastructure/network/` - online/offline status for the offline banner.
- `application/layout/` - pure layout use-case (`computeClientLayout`) and grid policy.
- `application/store/` - Zustand composition (`uiState`, `diagramState`, `ioState`, `resilienceState`).
- PWA (service worker via `vite-plugin-pwa`) caches the app shell for offline Canvas use.

### 4. Shared Analysis Core (`app/packages/analysis/src/`) & TypeScript CLI (`app/packages/cli/src/`)

- `@archlens/analysis` (`app/packages/analysis/src/`) - runtime-agnostic `CodebaseAnalyzer`, `ModelExtractor`, language strategies (`domain/languages/`) and C4 writers (`writers/`) shared by `@archlens/cli`, `@archlens/canvas` (browser lite scan) and `app/packages/vscode`.
- `@archlens/cli` (`app/packages/cli/src/`) - `cli/archlens.ts` entry/prompts, Tree-Sitter/ts-morph adapters (`analysis/adapters/parsing/`), git forensics (`forensics/`) and CLI re-exports.

---

## Security & Validation

### 1. Syntactic schema check (Zod)

YAML/JSON is validated against shared Zod contracts in `/core`:

- Entity refs match `ENTITY_REF_PATTERN` (no path-style ids).
- Node types must match domain enums.

The same Zod contract is exported as JSON Schema (`schemas/blueprint.schema.json`) for IDE hints. Regenerate with `pnpm generate:schema`. Pre-commit and CI run `generate:schema -- --check` when `app/packages/core/` changes and fail if the files are stale.

Hosted on the Canvas site after deploy:

- https://archlens.dev/schemas/v4/blueprint.schema.json
- https://archlens.dev/schemas/latest/blueprint.schema.json
- https://archlens.dev/schemas/v1/chaos.schema.json
- https://archlens.dev/schemas/latest/chaos.schema.json

Wire format: [YAML format (v4)](./setup.md#yaml-format-v4). Live render in the product guide: [BlueprintSpec](./guide/schema.md), [ChaosSpec](./guide/chaos-spec.md).

### 2. Structural dependency check (DFS)

- Circular dependency loops are flagged and highlighted on the canvas.

## Editor extension

The editor extension is [app/packages/vscode](../app/packages/vscode). It shows an editable map whose systems can be dragged and connected. Opening the map does not scan source. Generate writes BlueprintSpec into `.archlens/blueprints/` in the open repository when asked. **New diagram** asks for a name and writes `<name>/context.yaml` in that folder, matching generate. When a diagram is selected in **Systems** or **Files**, the plus writes a child of that diagram in the same layout. **Files** shows that folder as a tree and starts collapsed. Click a file to open its map. Right-click **Open file** to edit the YAML, or **Create child** to ask for a name and write the next diagram down. Map edits write the open YAML. **Edit schema** opens that YAML in the editor. It does not change Canvas or the CLI. VS Code and the editors that install from Open VSX load the same package. A push to `main` publishes the Visual Studio Marketplace pre-release from one compiled build. Approving the `vscode-marketplace` environment publishes that build as the stable release to the Marketplace and to Open VSX in parallel. What it includes: [Editor](./guide/vscode.md). Local sandbox and publish steps: [Package the editor extension](./how-to/vscode-extension.md).
