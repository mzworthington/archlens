# Changelog

## 0.3.920

- Nest component diagrams under their container parent in **Systems** even when container nodes are absent, and keep **Systems** and **Files** selection in sync when multiple diagrams share an `entityRef`.
- Match **Workspace display** and **TraceLens** to the editor colour theme, and let `archlens.theme: system` follow the operating system appearance.
- Author workspace diagrams under `.archlens/blueprints` by default.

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
