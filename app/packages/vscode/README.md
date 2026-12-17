# ArchLens IDE companion

See the architecture of the repository you already have open. ArchLens reads the source and each git checkout, then draws the systems and the links in the editor.

![Architecture map in the editor](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-map.png)

![Systems for the open workspace](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-systems.png)

![A system opened to its containers](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-container.png)

![Generate the map from the workspace](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-generate.png)

![TraceLens for the selected system](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-tracelens.png)

![ArchLens commands](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-commands.png)

![ArchLens settings](https://raw.githubusercontent.com/mzworthington/archlens/main/app/packages/vscode/media/marketplace/editor-settings.png)

## What you see

- Your code as a map. Systems and the links between them come from the source in the trusted folder.
- TraceLens heuristics on the selected system. Complexity is read from the code. Churn, hotspots, and coupling over time come from git after `archlens.forensics.enabled` is on and you generate again.
- Export the map as a PNG or SVG image, or copy it as Mermaid.
- Jump from a system to its source with **Code**, and from the open file to its node with **Reveal node in ArchLens**.

## Start

Trust the workspace, then run **ArchLens: Generate diagram from workspace** and choose **Whole workspace**. The map opens.

The scan reads TypeScript, JavaScript, C#, Python, Go, Java, Terraform, and Pulumi. It skips ignored paths.

Git hotspots stay off until you turn on `archlens.forensics.enabled`. A folder with no git history has no hotspots.

In Restricted Mode, ArchLens does not read the folder.

Packaging for maintainers: [Package the editor extension](https://github.com/mzworthington/archlens/blob/main/docs/how-to/vscode-extension.md).
