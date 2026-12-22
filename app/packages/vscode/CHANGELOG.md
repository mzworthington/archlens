# Changelog

## 0.3.920

This line is the editor that opens, authors, and inspects BlueprintSpec beside the code. Opening the map does not scan source. Generate, **New diagram**, **Create child**, and map edits write `.archlens/blueprints/` in the open repository.

### Map and authoring

- **Open architecture map** reads the BlueprintSpec already in `.archlens/blueprints/`, or the focused YAML file. A folder with no blueprint opens the panel and offers **New diagram** and **Generate diagram from workspace**.
- **New diagram** asks for a name and writes `.archlens/blueprints/<name>/context.yaml`. With a diagram selected in **Systems** or **Files**, the plus writes a child of that diagram in the generate folder layout.
- **Create child** asks for a name, then writes the next diagram down. A system child is a container diagram. A container child is a component diagram. A component child is another component diagram.
- **Generate diagram from workspace** asks for **Whole workspace**, **This folder**, or **Custom files**. When forensics is on, it then asks for the git lookback in days, starting from `archlens.forensics.sinceDays`. Change that number for this scan. Dismissing the lookback box writes nothing. Generate then replaces the scanned system folder under `.archlens/blueprints/`. Other blueprint files in that folder stay. Dismissing the scope picker writes nothing.
- The map is editable. Add a component from **Catalog**, drag a system, or connect nodes. Those edits write the open YAML. **Edit schema** opens that YAML in the editor. Saving the YAML redraws the map.
- **Files** shows `.archlens/blueprints/` as a tree and starts collapsed. Click a file to open its map. Right-click **Open file** to edit the YAML, **Create child**, **Copy diagram as Mermaid**, or **Delete diagram**.
- **Systems** nests a component diagram under its container parent even when that container has no node on the open map. **Systems** and **Files** select the diagram that is open.
- **Clear diagrams** deletes generated system folders after you confirm and keeps hand-authored files at the blueprints root.
- The map stays beside the editor. Opening another diagram reuses the same Architecture map panel. The open file focuses the matching system and leaves the editor focus where it is. A file with no matching node leaves the map as it is. **Reveal node in ArchLens** focuses the same system from the Command Palette, and a file with no match shows **No ArchLens node matches this file yet.**
- **Code** opens the source file for the selected system. Double-click a system, or press Enter, to open a child diagram.
- Opening or saving a blueprint puts a cycle, or the first failed check, in Problems. YAML that is not a blueprint gets no ArchLens problem.

### TraceLens and display

- **Workspace display** changes what the map draws: tests, externals, selected dependencies, the coupling lens, and the risk heatmap. Coupling lens and schema dependencies start on.
- **TraceLens** shows the metrics and graphs for the open diagram and for the node selected on the map. Generate attaches git hotspot data by default and asks for the lookback days, starting from a 90-day default. Turn `archlens.forensics.enabled` off to skip git history.
- **Workspace display** and **TraceLens** follow the editor colour theme. `archlens.theme` sets the map to `light`, `dark`, or `system`. System follows the operating system appearance.

### Settings and tracking

- `archlens.blueprintsFolder` defaults to `.archlens/blueprints`. Empty, `..`, and absolute paths fall back to that folder.
- `archlens.telemetry.enabled` stays off. The extension sends nothing until that setting and the host telemetry switch are both on. Restricted Mode never starts tracking. The payload excludes source, YAML, file paths, repository names, git authors, and commit messages.

## 0.1.5

Pre-release. The plus on **Systems** and **Files** asks for a name. With no list selection it starts a blank system diagram and writes `.archlens/blueprints/<name>/context.yaml`. With a diagram selected it writes a child of that diagram in the generate folder layout. Generate from source runs only when you ask and writes `.archlens/blueprints/` in the open repository. **Files** shows that folder as a tree and starts collapsed. Click a file to open its map. Right-click **Open file** to edit the YAML, **Create child** to ask for a name and write the next diagram down, or copy its Mermaid. A system child is a container diagram. A container child is a component diagram. A component child is another component diagram. Opening another diagram reuses the same Architecture map panel. The map is editable: add a component from **Catalog**, drag a system, or connect nodes, and those edits write the open YAML. **Edit schema** opens the blueprint YAML in the editor. Saving that YAML redraws the map. Both trees select the diagram in context. **Clear diagrams** deletes generated system folders after you confirm and keeps hand-authored files at the blueprints root. Right-click a file or a diagram and choose **Delete diagram** to remove one file.

## 0.1.4

Pre-release. Nested file links on a rollup drill-down collapse onto the system that is on that diagram.

## 0.1.3

Pre-release. Drag a system to reposition it. Closing the map no longer reads a disposed webview. The listing shows the map and toolbar without the code view.

## 0.1.2

Pre-release. The listing icon is the light logo.

## 0.1.1

Pre-release. The map records the links between source files. The listing describes the architecture map drawn from the code and each git checkout. The repository stays unchanged.

## 0.1.0

Pre-release. Open an existing BlueprintSpec map in a trusted folder. Generate diagram from workspace reviews Added, Changed and Removed systems before it writes. There is no setting to turn that review off.
