# Editor

The ArchLens editor extension shows a BlueprintSpec map beside your code in Visual Studio Code and in other VS Code-compatible editors. The same package installs from the Visual Studio Marketplace and from Open VSX. Generate a map from the open workspace, then move between a system and its source file. Drag a system to reposition it. Links, notes, and live share stay in [ArchLens Canvas](./canvas.md). The map banner says **Read-only preview**.

![Architecture map beside the blueprint](../screenshots/editor-map.png)

![Systems for the open workspace](../screenshots/editor-systems.png)

![Container opened from a system](../screenshots/editor-container.png)

![Generate diagram from workspace](../screenshots/editor-generate.png)

![TraceLens for the selected system](../screenshots/editor-tracelens.png)

![ArchLens commands](../screenshots/editor-commands.png)

![ArchLens settings](../screenshots/editor-settings.png)

## What you get

**Canvas** is the web app at `/workspace`. **Browser scan** is that Canvas after **Investigate**, then **Browser lite scan**. **CLI** is that Canvas after `archlens scan`, plus the CLI jobs that stay on the command line. **Editor** is this extension in VS Code and in the editors that install from Open VSX.

|                           | Canvas | Browser scan | CLI | Editor |
| ------------------------- | ------ | ------------ | --- | ------ |
| Edit the diagram          | ✅     | ✅           | ✅  | ❌     |
| Live share                | ✅     | ✅           | ✅  | ❌     |
| ChaosLens                 | ✅     | ✅           | ✅  | ❌     |
| AdviceLens                | ✅     | ✅           | ✅  | ❌     |
| Mermaid import            | ✅     | ✅           | ✅  | ❌     |
| TraceLens                 | ✅     | ✅           | ✅  | ✅     |
| Generate from source      | ❌     | ✅           | ✅  | ✅     |
| Git hotspots              | ❌     | ✅           | ✅  | ✅     |
| `blueprints/` in the repo | ✅     | ✅           | ✅  | ❌     |
| Watch mode                | ❌     | ❌           | ✅  | ❌     |
| Publish a catalog         | ❌     | ❌           | ✅  | ❌     |
| Open the source file      | ✅     | ✅           | ✅  | ✅     |
| Follow the open file      | ❌     | ❌           | ❌  | ✅     |
| Problems list             | ❌     | ❌           | ❌  | ✅     |
| Rust                      | ❌     | ✅           | ✅  | ❌     |

Git hotspots need a folder with `.git`. A ZIP has none. The editor stays off until `archlens.forensics.enabled`. A browser scan writes `blueprints/` when you commit a folder. A ZIP does not. Generate in the editor writes extension storage. A browser scan stops at 2,000 files, 1 MB each, and 32 MB in total. The editor scan reads TypeScript, JavaScript, C#, Python, Go, Java, Terraform, and Pulumi. See [TraceLens](./tracelens.md), [ChaosLens](./chaoslens.md), and [AdviceLens](./advicelens.md). The path from this preview to Canvas jobs, including editor tracking, is the [Editor parity roadmap](../plans/editor-parity-roadmap.md).

## Commands

The extension reads a folder only after the workspace is trusted. In Restricted Mode it reports `ArchLens does not read this folder until the workspace is trusted.`

- **Open architecture map** shows the systems and the links. From the Command Palette, the focused YAML file is the map. A folder with no blueprint opens the panel and says **No map in this folder.**
- **Generate diagram from workspace** asks for **Whole workspace**, **This folder**, or **Custom files**, then writes BlueprintSpec into the extension's storage for this workspace and opens the map. The repository is unchanged. Dismissing the scope picker writes nothing.
- **Reveal node in ArchLens** focuses the system for the active file. A file with no matching node stays on the message **No ArchLens node matches this file yet.**
- **Code** on a system opens that source file in the editor. A system with no file stays on the map.
- Double-click a system, or press Enter, to open a child diagram. Alt+Left, or the parent in the breadcrumb, comes back. A system with no child diagram stays put.
- **Copy diagram as Mermaid** copies a flowchart of the systems on screen. The YAML file stays as it is. An empty diagram says **Nothing to copy.**
- **Clear generated diagrams**, on the Systems view, deletes diagrams this extension generated for the open workspace. It asks first. Blueprint files in the repository stay. Settings stay. The open map redraws from what remains.
- The **Systems** view in the Activity Bar lists the systems. When the blueprint stores forensics, a node can show a hotspot count.
- **Workspace display**, in the same Activity Bar, changes what the map draws: tests, externals, selected dependencies, the coupling lens, and the risk heatmap.
- **TraceLens**, in the same Activity Bar, shows the metrics and graphs for the open diagram and for the node selected on the map.
- Opening or saving a blueprint puts a cycle, or the first failed check, in Problems. YAML that is not a blueprint gets no ArchLens problem.

**Open architecture map** reads `blueprints/` in the workspace and the extension storage copy. When the same relative path exists in both, the map shows the stored file. Saving a blueprint YAML file redraws the open map.

Schema hints in the YAML editor come from the Red Hat YAML extension (`redhat.vscode-yaml`). This extension does not replace it.

## Settings

| Setting                        | Default      | Meaning                                                                                                                                                          |
| ------------------------------ | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `archlens.blueprintsFolder`    | `blueprints` | Folder the preview reads. A name with a slash or `..` falls back to `blueprints`.                                                                                |
| `archlens.theme`               | `light`      | Map appearance: `light`, `dark`, or `system`. System follows the operating system appearance. Workspace display and TraceLens follow the editor colour theme.    |
| `archlens.forensics.enabled`   | `false`      | When generating, attach git hotspot forensics. Off so generate stays fast.                                                                                       |
| `archlens.forensics.sinceDays` | `365`        | Git lookback in days when forensics is on. The minimum is 1.                                                                                                     |
| `archlens.telemetry.enabled`   | `false`      | Send anonymous editor usage to PostHog Cloud EU. Host telemetry must also be on. Restricted Mode never starts tracking. See the [privacy policy](../privacy.md). |

## Install

The extension needs a VS Code-compatible editor on `engines.vscode` `^1.95.0`. Visual Studio Code installs from the [Marketplace listing](https://marketplace.visualstudio.com/items?itemName=mzworthington.archlens-ide-companion). Search for **ArchLens IDE companion** in the Extensions view.

Open VSX lists the same package for these editors:

- Antigravity
- Cursor
- Kiro
- Positron
- VS Code Insiders
- VSCodium
- Windsurf

Install from the [Open VSX listing](https://open-vsx.org/extension/mzworthington/archlens-ide-companion).

![Listing page for ArchLens IDE companion on Open VSX](../screenshots/open-vsx-listing.png)

![Install menu on the Open VSX listing, naming Antigravity, Cursor, Kiro, Positron, VS Code Insiders, VSCodium and Windsurf](../screenshots/open-vsx-install.png)

A push to `main` publishes the Marketplace pre-release. Approving `vscode-marketplace` publishes that same build as the stable release to the Marketplace and to Open VSX in parallel. Install the pre-release VSIX, or the stable listing after that approval. Compile, sideload, and the publish steps are in [Package the editor extension](../how-to/vscode-extension.md).
