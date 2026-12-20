# ArchLens IDE companion

The folder you have open already has a shape. ArchLens reads the source, and the git history when you ask, then draws the systems and the links next to the code. The repository stays as it is.

## Install

Search for **ArchLens IDE companion** in the Extensions view. Visual Studio Code installs from the [Marketplace](https://marketplace.visualstudio.com/items?itemName=mzworthington.archlens-ide-companion). Open VSX lists the same package for Antigravity, Cursor, Kiro, Positron, VS Code Insiders, VSCodium and Windsurf. Install from [Open VSX](https://open-vsx.org/extension/mzworthington/archlens-ide-companion).

## The map

Trust the workspace, run **ArchLens: Generate diagram from workspace**, and choose **Whole workspace**.

![Architecture map, systems list, and TraceLens beside the editor](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-map.png)

The panel is a read-only preview. Each card is a system found in the trusted folder. The lines are the links between those systems. Drag a card to move it. **Code** opens the file for the system you selected. Search finds a node by name. The layout switches redraw the same links, and the export controls save a PNG or SVG, or copy Mermaid. **Open ArchLens App** leaves the editor for the web canvas, where the diagram can be edited and shared.

**Systems**, on the left, is that map as a tree. **Workspace display** changes what the map draws: tests, externals, selected dependencies, the coupling lens, and the risk heatmap. Coupling lens and schema dependencies start on.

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

Those git cards stay empty until `archlens.forensics.enabled` is on and you generate again. A folder with no commits has no hotspot history.

## The numbers on a system

- **complexity** is branching in the syntax tree. A higher number is a harder review.
- **sloc** is source lines, excluding blanks and comments.
- **churn30** and **churn365** are commits in 30 days and in the lookback window. The default window is 365 days.
- **churnAccel** is how much faster the file is changing now than across that window.
- **authors** is the number of distinct git authors in the window.
- **ownership** is the share of recent commits by the top author.

## Commands

![Command Palette filtered to ArchLens](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-commands.png)

Open the Command Palette and type `ArchLens`.

- **Open architecture map** shows the systems and the links.
- **Generate diagram from workspace** asks for **Whole workspace**, **This folder**, or **Custom files**, then stores the map for this workspace. The repository stays as it is.
- **Copy diagram as Mermaid** copies a flowchart of the systems on screen.
- **Reveal node in ArchLens** focuses the system for the file you have open.
- **Clear generated diagrams** deletes maps this extension generated for the workspace, after you confirm. Files you committed stay.
- **Open Settings** opens the ArchLens settings.

## Settings

![ArchLens settings for the blueprints folder, forensics, and theme](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-settings.png)

| Setting                        | Default      | What it changes                                                                                                                                               |
| ------------------------------ | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `archlens.blueprintsFolder`    | `blueprints` | Folder the preview reads.                                                                                                                                     |
| `archlens.forensics.enabled`   | off          | Attach git hotspot data the next time you generate.                                                                                                           |
| `archlens.forensics.sinceDays` | `365`        | How many days of git history that pass reads. The minimum is 1.                                                                                               |
| `archlens.theme`               | `light`      | Map appearance: `light`, `dark`, or `system`. System follows the operating system appearance. Workspace display and TraceLens follow the editor colour theme. |
| `archlens.telemetry.enabled`   | off          | Send anonymous editor usage to PostHog Cloud EU. Host telemetry must also be on.                                                                              |

## Tracking

The extension collects nothing until `archlens.telemetry.enabled` is on. The host telemetry switch must also be on. Restricted Mode never starts tracking.

When both are on, ArchLens sends anonymous usage to PostHog Cloud EU: command names, generate scope, language counts, file-count and duration buckets, map-open kind, and a failure class. It does not send source, YAML, file paths, repository names, git authors, or commit messages. Session replay stays off. Turn the setting off to stop sending. The privacy notice is [https://archlens.dev/privacy](https://archlens.dev/privacy).

## What the scan reads

TypeScript, JavaScript, C#, Python, Go, Java, Terraform, and Pulumi. Ignored paths are skipped.

In Restricted Mode, ArchLens does not read the folder.

Packaging for maintainers: [Package the editor extension](https://github.com/mzworthington/archlens/blob/main/docs/how-to/vscode-extension.md).
