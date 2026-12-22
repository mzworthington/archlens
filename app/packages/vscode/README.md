# ArchLens IDE companion

The folder you have open already has a shape. ArchLens draws the systems and the links next to the code. Opening the map does not scan source. **Generate diagram from workspace** runs when you click the sparkle on **Systems**, or when you run that command, and replaces the scanned system folder under `.archlens/blueprints/` in the open repository. Other blueprint files in that folder stay. **New diagram** is the plus on **Systems** and **Files**. It asks for a name and writes `.archlens/blueprints/<name>/context.yaml`. When a diagram is selected in the list, the plus writes a child of that diagram in the generate folder layout. **Edit schema** opens the blueprint YAML in the editor and the right panel on **Catalog**. Saving that YAML redraws the map.

## Install

Search for **ArchLens IDE companion** in the Extensions view. Visual Studio Code installs from the [Marketplace](https://marketplace.visualstudio.com/items?itemName=mzworthington.archlens-ide-companion). Open VSX lists the same package for Antigravity, Cursor, Kiro, Positron, VS Code Insiders, VSCodium and Windsurf. Install from [Open VSX](https://open-vsx.org/extension/mzworthington/archlens-ide-companion).

## The map

Trust the workspace. Open an existing map, start a blank diagram with the plus on **Systems**, or generate from source with the sparkle. Choose **Whole workspace** when you generate.

![Architecture map, systems list, and TraceLens beside the editor](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-map.png)

An existing map opens ready to edit. Each card is a system in the trusted folder. The lines are the links between those systems. Drag a card to move it, connect nodes, or add a component from **Catalog**. Those edits write the open YAML. **Edit schema** opens that YAML in the editor. Save the YAML to redraw the map. **Code** opens the file for the system you selected. Search finds a node by name. The layout switches redraw the same links, and the export controls save a PNG or SVG, or copy Mermaid. **Open ArchLens App** leaves the editor for the web canvas, where live share and ChaosLens stay.

**Systems**, on the left, is that map as a tree. The title bar holds **New diagram**, **Generate diagram from workspace**, **Open Settings**, and **Clear diagrams**. **Files**, beside it, shows the workspace `.archlens/blueprints/` folder as a tree and starts collapsed. Expand a folder to see the YAML inside it. The plus on **Files** asks for a name. With no list selection it starts a blank system. With a diagram selected it writes a child of that diagram. Click a file to open its map. Right-click a file and choose **Open file** to open the YAML, **Create child** to ask for a name and write the next diagram down, **Copy diagram as Mermaid** to copy that file's flowchart, or **Delete diagram** to remove that file after you confirm. Right-click a diagram in **Systems** and choose **Create child** or **Delete diagram** for the same file. A system child is `<system>/<child>/containers.yaml`. A container child is `<child>-components.yaml` in that folder. A component child nests under a folder named for the parent component. Both trees select the diagram in context. **Workspace display** changes what the map draws: tests, externals, selected dependencies, the coupling lens, and the risk heatmap. Coupling lens and schema dependencies start on.

## TraceLens

Select a system. TraceLens reads that system. The left panel is the trend dashboard. The right panel is the same view, opened onto the metrics for that system.

<table>
<tr>
<td valign="top" width="50%">
<img alt="TraceLens trend cards for hotspot score, churn, authors, and complexity" src="https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-tracelens.png" width="280">
</td>
<td valign="top" width="50%">
<img alt="TraceLens metrics for complexity, source lines, churn, authors, and ownership" src="https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-heuristics.png" width="280">
</td>
</tr>
</table>

The header says what the panel is for: complexity from the source, and recent git history for hotspots, knowledge silos, and files that change together. **Hotspot score** is this week's complexity multiplied by this week's churn. It is not a history of earlier scans. **Churn** is the weekly commit count, oldest week on the left. **Authors** and **Complexity** show how the files under that system spread across people and across branching.

Generate attaches git hotspot data by default. Turn `archlens.forensics.enabled` off to skip that pass. A folder with no commits has no hotspot history.

## The numbers on a system

- **complexity** is branching in the syntax tree. A higher number is a harder review.
- **sloc** is source lines, excluding blanks and comments.
- **churn30** and **churn365** are commits in 30 days and in the lookback window. The default window is 90 days.
- **churnAccel** is how much faster the file is changing now than across that window.
- **authors** is the number of distinct git authors in the window.
- **ownership** is the share of recent commits by the top author.

## Commands

![Command Palette filtered to ArchLens](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-commands.png)

Open the Command Palette and type `ArchLens`.

- **Open architecture map** shows the systems and the links. It does not scan source.
- **Open file** opens a blueprint YAML file in the editor from the **Files** context menu.
- **New diagram** asks for a name, writes an empty BlueprintSpec to `.archlens/blueprints/<name>/context.yaml`, and opens that map. When a diagram is selected in **Systems** or **Files**, it writes a child of that diagram.
- **Create child** asks for a name, then writes the next diagram down from the selected **Files** file or **Systems** row, using the same folders as generate.
- **Generate diagram from workspace** asks for **Whole workspace**, **This folder**, or **Custom files**. When forensics is on, it then asks for the git lookback in days, starting from `archlens.forensics.sinceDays`. Change that number for this scan. It then replaces the scanned system folder under `.archlens/blueprints/` in the open repository. Other blueprint files in that folder stay.
- **Edit schema** opens the blueprint YAML for the open map in the editor.
- **Copy diagram as Mermaid** copies a flowchart of the systems on screen.
- **Reveal node in ArchLens** focuses the system for the file you have open.
- **Clear diagrams** deletes generated system folders under `.archlens/blueprints/`, after you confirm. Hand-authored files at the blueprints root stay. Settings stay.
- **Delete diagram** removes one blueprint file from **Files** or **Systems**, after you confirm.
- **Open Settings** opens the ArchLens settings.

## Settings

![ArchLens settings for the blueprints folder, forensics, and theme](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-settings.png)

| Setting                        | Default                | What it changes                                                                                                                                               |
| ------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `archlens.blueprintsFolder`    | `.archlens/blueprints` | Folder the map reads and writes.                                                                                                                              |
| `archlens.forensics.enabled`   | on                     | Attach git hotspot data when you generate. Turn off to skip git history.                                                                                      |
| `archlens.forensics.sinceDays` | `90`                   | Default days of git history. Generate asks for this number and lets you change it for that scan. The minimum is 1.                                            |
| `archlens.theme`               | `light`                | Map appearance: `light`, `dark`, or `system`. System follows the operating system appearance. Workspace display and TraceLens follow the editor colour theme. |
| `archlens.telemetry.enabled`   | off                    | Send anonymous editor usage to PostHog Cloud EU. Host telemetry must also be on.                                                                              |

## Tracking

The extension collects nothing until `archlens.telemetry.enabled` is on. The host telemetry switch must also be on. Restricted Mode never starts tracking.

When both are on, ArchLens sends anonymous usage to PostHog Cloud EU: command names, generate scope, language counts, file-count and duration buckets, map-open kind, and a failure class. It does not send source, YAML, file paths, repository names, git authors, or commit messages. Session replay stays off. Turn the setting off to stop sending. The privacy notice is [https://archlens.dev/privacy](https://archlens.dev/privacy).

## What the scan reads

TypeScript, JavaScript, C#, Python, Go, Java, Terraform, and Pulumi. Ignored paths are skipped.

In Restricted Mode, ArchLens does not read the folder.

Packaging for maintainers: [Package the editor extension](https://github.com/mzworthington/archlens/blob/main/docs/how-to/vscode-extension.md).
