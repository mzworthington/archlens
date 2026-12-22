# ArchLens IDE companion

ArchLens draws the architecture of the open folder beside the code in VS Code and in editors that install from Open VSX. Generate from source, start a blank diagram, or open YAML already in `.archlens/blueprints/`. Install the extension, trust the folder, then run **Open architecture map**. Opening the map does not scan source.

![Architecture map, systems list, and TraceLens beside the editor](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-map.png)

## Install

In the Extensions view, search for **ArchLens IDE companion**.

- Visual Studio Code installs from the [Marketplace](https://marketplace.visualstudio.com/items?itemName=mzworthington.archlens-ide-companion).
- Antigravity, Cursor, Kiro, Positron, VS Code Insiders, VSCodium and Windsurf install from [Open VSX](https://open-vsx.org/extension/mzworthington/archlens-ide-companion).

Trust the workspace before ArchLens reads the folder. Restricted Mode leaves the folder unread.

## Open a map

**Open architecture map** draws BlueprintSpec files already in `.archlens/blueprints/`. A folder with no blueprint offers **New diagram** and **Generate diagram from workspace**.

Run **Generate diagram from workspace**, or click the sparkle on **Systems**. Pick **Whole workspace**, **This folder**, or **Custom files**. When git forensics is on, generate asks for the lookback in days. It replaces the scanned system folder under `.archlens/blueprints/`. Other blueprint files in that folder stay. Dismissing a prompt writes nothing.

**New diagram** asks for a name and a C4 level. When other diagrams exist, it can nest the new file under a parent. The plus on **Systems** and **Files** runs the same command.

## Edit and navigate

Drag a system, connect nodes, or add a component from **Catalog**. Those edits write the open YAML. **Edit schema** opens that YAML in the editor. Save the YAML to redraw the map.

**Code** opens the source file for the selected system. Double-click a system, or press Enter, to open a child diagram. The open file focuses the matching node. **Reveal node in ArchLens** does the same from the Command Palette.

**Systems** lists the map as a tree. **Files** shows `.archlens/blueprints/` and starts collapsed. **Workspace display** changes what the map draws: tests, externals, selected dependencies, the coupling lens and the risk heatmap.

Live share and ChaosLens stay in ArchLens Canvas. Use **Open ArchLens App** for those jobs.

See the [Editor guide](https://github.com/mzworthington/archlens/blob/main/docs/guide/vscode.md) for commands and tree actions.

## TraceLens

Select a system. The left panel is the trend view. The right panel is the metrics for that system.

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

**Hotspot score** is this week's complexity multiplied by this week's churn. Generate attaches git history by default. Turn `archlens.forensics.enabled` off to skip that pass. A folder with no commits has no hotspot history.

The panel also shows complexity, source lines, churn, authors and ownership. Field meanings: [TraceLens](https://github.com/mzworthington/archlens/blob/main/docs/guide/tracelens.md).

## Commands

![Command Palette filtered to ArchLens](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-commands.png)

Open the Command Palette and type `ArchLens`.

- **Open architecture map** shows systems and links already on disk. It does not scan source.
- **Generate diagram from workspace** scans the chosen scope and writes `.archlens/blueprints/`.
- **New diagram** writes a blank BlueprintSpec, or a child of an existing diagram.
- **Edit schema** opens the YAML for the open map.
- **Reveal node in ArchLens** focuses the system for the open file.
- **Copy diagram as Mermaid** copies a flowchart of the systems on screen.
- **Clear diagrams** deletes generated system folders after you confirm. Hand-authored files at the blueprints root stay.

## Settings

![ArchLens settings for the blueprints folder, forensics, and theme](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-settings.png)

| Setting                        | Default                | What it changes                                                                                                                                               |
| ------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `archlens.blueprintsFolder`    | `.archlens/blueprints` | Folder the map reads and writes.                                                                                                                              |
| `archlens.forensics.enabled`   | on                     | Attach git hotspot data when you generate. Turn off to skip git history.                                                                                      |
| `archlens.forensics.sinceDays` | `90`                   | Default days of git history. Generate asks for this number and lets you change it for that scan. The minimum is 1.                                            |
| `archlens.theme`               | `light`                | Map appearance: `light`, `dark`, or `system`. System follows the operating system appearance. Workspace display and TraceLens follow the editor colour theme. |
| `archlens.telemetry.enabled`   | off                    | Send anonymous editor usage to PostHog Cloud EU. Host telemetry must also be on.                                                                              |

## Privacy

The extension collects nothing until `archlens.telemetry.enabled` is on and the host telemetry switch is on. Restricted Mode never starts tracking.

When both are on, ArchLens sends anonymous usage to PostHog Cloud EU: command names, generate scope, language counts, file-count and duration buckets, map-open kind, and a failure class. It does not send source, YAML, file paths, repository names, git authors, or commit messages. Session replay stays off. Privacy notice: [https://archlens.dev/privacy](https://archlens.dev/privacy).

## What generate reads

TypeScript, JavaScript, C#, Python, Go, Java, Terraform and Pulumi. Ignored paths are skipped.

Packaging steps are in [Package the editor extension](https://github.com/mzworthington/archlens/blob/main/docs/how-to/vscode-extension.md).
