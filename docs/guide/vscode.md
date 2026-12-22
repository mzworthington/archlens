# Editor

The ArchLens editor extension shows a BlueprintSpec map beside your code in Visual Studio Code and in other VS Code-compatible editors. The same package installs from the Visual Studio Marketplace and from Open VSX. Open an existing map, start a blank diagram, or generate from source when you ask. Edit the map: add a component from **Catalog**, drag a system, or connect nodes. Those edits write the open YAML. **Edit schema** opens that YAML in the editor. **New diagram** and **Generate diagram from workspace** write `.archlens/blueprints/` in the open repository. Saving the YAML redraws the map. Live share, ChaosLens, and Mermaid import stay in [ArchLens Canvas](./canvas.md).

![Architecture map beside the blueprint](../screenshots/editor-map.png)

![Systems for the open workspace](../screenshots/editor-systems.png)

![Container opened from a system](../screenshots/editor-container.png)

![Generate diagram from workspace](../screenshots/editor-generate.png)

![TraceLens for the selected system](../screenshots/editor-tracelens.png)

![ArchLens commands](../screenshots/editor-commands.png)

![ArchLens settings](../screenshots/editor-settings.png)

## What you get

**Canvas** is the web app at `/workspace`. **Browser scan** is that Canvas after **Investigate**, then **Browser lite scan**. **CLI** is that Canvas after `archlens scan`, plus the CLI jobs that stay on the command line. **Editor** is this extension in VS Code and in the editors that install from Open VSX.

|                                     | Canvas | Browser scan | CLI | Editor |
| ----------------------------------- | ------ | ------------ | --- | ------ |
| Edit the diagram                    | ✅     | ✅           | ✅  | ✅     |
| Live share                          | ✅     | ✅           | ✅  | ❌     |
| ChaosLens                           | ✅     | ✅           | ✅  | ❌     |
| AdviceLens                          | ✅     | ✅           | ✅  | ❌     |
| Mermaid import                      | ✅     | ✅           | ✅  | ❌     |
| TraceLens                           | ✅     | ✅           | ✅  | ✅     |
| Generate from source                | ❌     | ✅           | ✅  | ✅     |
| Git hotspots                        | ❌     | ✅           | ✅  | ✅     |
| `.archlens/blueprints/` in the repo | ✅     | ✅           | ✅  | ✅     |
| Watch mode                          | ❌     | ❌           | ✅  | ❌     |
| Publish a catalog                   | ❌     | ❌           | ✅  | ❌     |
| Open the source file                | ✅     | ✅           | ✅  | ✅     |
| Follow the open file                | ❌     | ❌           | ❌  | ✅     |
| Problems list                       | ❌     | ❌           | ❌  | ✅     |
| Rust                                | ❌     | ✅           | ✅  | ❌     |

Git hotspots need a folder with `.git`. A ZIP has none. Generate attaches git hotspots by default and asks for the lookback days, starting from `archlens.forensics.sinceDays`. Turn `archlens.forensics.enabled` off to skip that pass. A browser scan writes `.archlens/blueprints/` when you commit a folder. A ZIP does not. Opening the editor map does not scan source. **Generate diagram from workspace** writes `.archlens/blueprints/` in the open repository when you ask. **New diagram** writes `.archlens/blueprints/<name>/context.yaml` at once. Map edits write the open YAML. Saving the blueprint YAML redraws the open map. A browser scan stops at 2,000 files, 1 MB each, and 32 MB in total. The editor scan reads TypeScript, JavaScript, C#, Python, Go, Java, Terraform, and Pulumi. See [TraceLens](./tracelens.md), [ChaosLens](./chaoslens.md), and [AdviceLens](./advicelens.md). The path from this map to Canvas jobs, including editor tracking, is the [Editor parity roadmap](../plans/editor-parity-roadmap.md).

## Commands

The extension reads a folder only after the workspace is trusted. In Restricted Mode it reports `ArchLens does not read this folder until the workspace is trusted.`

- **Open architecture map** shows the systems and the links. From the Command Palette, the focused YAML file is the map. Opening the map does not scan source. A folder with no blueprint opens the panel and says **No map in this folder.** That panel offers **New diagram** and **Generate from workspace**. Later opens reuse that same Architecture map panel.
- **New diagram** asks for a name, writes an empty system BlueprintSpec to `.archlens/blueprints/<name>/context.yaml`, and opens that map. The plus on the **Systems** and **Files** title bars runs the same command. When a diagram is selected in the list, the plus asks for a name and writes a child of that diagram.
- **Edit schema** on an open map opens that blueprint YAML in the editor. The right panel opens on **Catalog**. Click an archetype to add that component. Adding a node, connecting systems, or saving the YAML writes the open blueprint and redraws the map.
- **Generate diagram from workspace** runs from the sparkle on **Systems**, the Command Palette, or the empty-map link. It asks for **Whole workspace**, **This folder**, or **Custom files**. When `archlens.forensics.enabled` is on, it then asks for the git lookback in days. The box starts at `archlens.forensics.sinceDays`, or `90` when that setting is unset. Change the number for this scan. Dismissing the lookback box writes nothing. Generate then replaces the scanned system folder under `.archlens/blueprints/` and opens the map. Other blueprint files in that folder stay. Dismissing the scope picker writes nothing.
- **Reveal node in ArchLens** focuses the system for the active file. A file with no matching node stays on the message **No ArchLens node matches this file yet.**
- **Code** on a system opens that source file in the editor. A system with no file stays on the map.
- Double-click a system, or press Enter, to open a child diagram. Alt+Left, or the parent in the breadcrumb, comes back. A system with no child diagram stays put.
- **Copy diagram as Mermaid** copies a flowchart of the systems on screen. With no map open, the same command copies the selected blueprint file. The YAML file stays as it is. An empty diagram says **Nothing to copy.**
- **Clear diagrams**, on the Systems view, deletes generated system folders under `.archlens/blueprints/`. Hand-authored files at the blueprints root stay. It asks first. Settings stay. The open map redraws from what remains.
- **Delete diagram** on a **Files** or **Systems** row removes that blueprint file. It asks first.
- **Create child** on a **Files** file or a **Systems** row asks for a name, then writes the next diagram down using the same folders as generate. A system child goes to `<system>/<child>/containers.yaml`. A container child goes to `<child>-components.yaml` in that container folder. A component child nests under a folder named for the parent component.
- The **Systems** view in the Activity Bar lists the systems. The title bar holds **New diagram**, generate, settings, and clear diagrams. When the blueprint stores forensics, a node can show a hotspot count. The view selects the diagram that matches the open map.
- The **Files** view shows the workspace `.archlens/blueprints/` folder as a tree. The group starts collapsed. Expand a folder to see the YAML inside it. The plus on the title bar starts a blank system, or a child when a file is selected. Click a file to open its map. Right-click a file and choose **Open file**, **Create child**, **Copy diagram as Mermaid**, or **Delete diagram**. The view selects the YAML for the diagram in context.
- **Workspace display**, in the same Activity Bar, changes what the map draws: tests, externals, selected dependencies, the coupling lens, and the risk heatmap.
- **TraceLens**, in the same Activity Bar, shows the metrics and graphs for the open diagram and for the node selected on the map.
- Opening or saving a blueprint puts a cycle, or the first failed check, in Problems. YAML that is not a blueprint gets no ArchLens problem.

**Open architecture map** reads `.archlens/blueprints/` in the workspace. Saving a blueprint YAML file redraws the open map.

Schema hints in the YAML editor come from the Red Hat YAML extension (`redhat.vscode-yaml`). This extension does not replace it.

## Settings

| Setting                        | Default                | Meaning                                                                                                                                                          |
| ------------------------------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `archlens.blueprintsFolder`    | `.archlens/blueprints` | Folder the map reads and writes. Empty, `..`, and absolute paths fall back to `.archlens/blueprints`.                                                            |
| `archlens.theme`               | `light`                | Map appearance: `light`, `dark`, or `system`. System follows the operating system appearance. Workspace display and TraceLens follow the editor colour theme.    |
| `archlens.forensics.enabled`   | `true`                 | When generating, attach git hotspot forensics. On by default. Turn off to skip git history.                                                                      |
| `archlens.forensics.sinceDays` | `90`                   | Default git lookback in days when forensics is on. Generate asks for this number and lets you change it for that scan. The minimum is 1.                         |
| `archlens.telemetry.enabled`   | `false`                | Send anonymous editor usage to PostHog Cloud EU. Host telemetry must also be on. Restricted Mode never starts tracking. See the [privacy policy](../privacy.md). |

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
