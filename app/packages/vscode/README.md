# ArchLens IDE companion

Architecture as code in VS Code and in editors that install from Open VSX. ArchLens generates a BlueprintSpec map from the source in the open folder and keeps that map as YAML in `.archlens/blueprints/`. TraceLens reads AST complexity and git history on the selected system.

![Architecture map, systems list, and TraceLens beside the editor](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-map.png)

Install **ArchLens IDE companion** from the [Marketplace](https://marketplace.visualstudio.com/items?itemName=mzworthington.archlens-ide-companion) in Visual Studio Code, or from [Open VSX](https://open-vsx.org/extension/mzworthington/archlens-ide-companion) in Cursor and the other compatible editors.

## Architecture as code

The open map is BlueprintSpec YAML. Drag a system, connect nodes, or add a component from **Catalog**. Those edits write the open YAML. Save a YAML change and the map redraws. **Edit schema** opens that file in the editor.

**Code** opens the source file for the selected system. Double-click a system, or press Enter, to open a child diagram.

**Systems** lists the map as a tree. **Files** shows `.archlens/blueprints/`. **Open architecture map** draws YAML already in that folder. **Workspace display** changes what the map draws, including the risk heatmap and the coupling lens.

Live share and ChaosLens stay in ArchLens Canvas. Use **Open ArchLens App** for those jobs.

## Generate from code

Run **Generate diagram from workspace**, or click the sparkle on **Systems**. ArchLens scans the chosen scope in a trusted folder and writes the map. Opening the map does not scan source. Generate replaces the scanned system folder. Other blueprints stay.

The scan reads TypeScript, JavaScript, C#, Python, Go, Java, Terraform and Pulumi. Ignored paths are skipped. Restricted Mode does not read the folder.

## TraceLens

Select a system. TraceLens shows code heuristics from the syntax tree and git forensics: hotspot score, churn, authors, complexity and ownership.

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

**Hotspot score** is current complexity times that week's churn, ranked across the scan. Generate attaches git history by default. Turn `archlens.forensics.enabled` off to skip that pass. Hotspots need a git history for the folder.

Field meanings: [TraceLens](https://github.com/mzworthington/archlens/blob/main/docs/guide/tracelens.md). Command and tree details: [Editor guide](https://github.com/mzworthington/archlens/blob/main/docs/guide/vscode.md).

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

Packaging steps are in [Package the editor extension](https://github.com/mzworthington/archlens/blob/main/docs/how-to/vscode-extension.md).
