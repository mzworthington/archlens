# Editor parity roadmap

The ArchLens editor in VS Code and in editors that install from Open VSX shows an editable BlueprintSpec map beside the source. Authoring writes `.archlens/blueprints/`. This plan iterates that extension until a developer can complete the Canvas jobs that belong next to the code, and it adds opt-in tracking so each slice is judged from use.

**Status:** Draft · **Last updated:** 2026-12-21 · **Package:** `app/packages/vscode` (`archlens-ide-companion`)

What the extension includes today: [Editor](../guide/vscode.md). How to compile and publish it: [Package the editor extension](../how-to/vscode-extension.md). Canvas analytics and the privacy notice: [Privacy policy](../privacy.md).

One package serves VS Code from the Visual Studio Marketplace and the editors that search Open VSX. Later IDE hosts wait until those two listings reach parity.

## Next

Tracking shipped. `archlens.telemetry.enabled` stays off by default. The host telemetry switch must also be on. The payload excludes user data. Workspace blueprints and editor authoring have shipped. The next unshipped slice is scan parity.

1. **Tracking.** Shipped. No collection until `archlens.telemetry.enabled` is on. That setting ships off. The host telemetry switch must also be on. The payload excludes user data.
2. **Workspace blueprints.** Shipped. Open the YAML already in `.archlens/blueprints/`. Generate only when that folder is empty, or when someone asks to replace the map.
3. **Scan when asked.** Rust, git forensics on by default, and generate into `.archlens/blueprints/`.
4. **Author in the editor.** Shipped. New diagram, Create child, Catalog, and map edits write `.archlens/blueprints/`. Mermaid import stays later.
5. **ChaosLens and AdviceLens.** Simulate and read the ranking on the open map.
6. **Collaboration.** Start or join a live share room from the editor.

## Parity

Feature parity means the editor covers the Canvas jobs that start from an open folder: open the blueprints already in the repo, then generate only when asked, then inspect, author, simulate, and collaborate. YAML BlueprintSpec stays the canonical format. Mermaid stays a derived export. Map edits, **New diagram**, **Create child**, and generate write `.archlens/blueprints/`.

The editor keeps the jobs Canvas does not have: follow the open file, and put blueprint cycles in Problems.

Jobs that need a pipeline stay on the CLI: catalog publish, estate compose, `validate`, and `diff`.

## Current baseline

**Canvas** is `/workspace`. **Editor** is this extension. The map reuses Canvas. The map is editable. Share, ChaosLens, Mermaid import, and browser scan stay hidden.

| Capability           | Canvas | Editor today                                                                                     |
| -------------------- | ------ | ------------------------------------------------------------------------------------------------ |
| Read the map         | Yes    | Yes                                                                                              |
| Open existing YAML   | Yes    | A focused file or `.archlens/blueprints/` opens                                                  |
| Generate from source | Scan   | When asked. Writes `.archlens/blueprints/` in the open repository. Opening the map does not scan |
| TraceLens complexity | Yes    | Yes                                                                                              |
| Git hotspots         | CLI    | On by default (`archlens.forensics.enabled`)                                                     |
| Write blueprints     | Commit | Generate, **New diagram**, **Create child**, and map edits write `.archlens/blueprints/`         |
| Edit the diagram     | Yes    | Map edits, **Catalog**, and YAML. Mermaid import stays later                                     |
| Mermaid import       | Yes    | Hidden                                                                                           |
| ChaosLens            | Yes    | Hidden                                                                                           |
| AdviceLens           | Yes    | Hidden                                                                                           |
| Live share           | Yes    | Hidden. Required later in this plan                                                              |
| Open the source file | Yes    | Yes                                                                                              |
| Follow the open file | No     | Yes                                                                                              |
| Problems list        | No     | Yes                                                                                              |
| Rust                 | Scan   | Source glob lists `.rs`; the scan skips Rust                                                     |
| Watch / regenerate   | No     | No                                                                                               |
| Product analytics    | Opt-in | Opt-in (`archlens.telemetry.enabled`, default off)                                               |
| Open VSX listing     | —      | Published. CI publishes the approved stable VSIX                                                 |

The Marketplace bet currently counts pre-release installs and GitHub Discussion opens. A click in the development host stays local. On 2027-02-06, stop generate-from-code if fewer than 30 people have installed the pre-release, or if 30 or more have installed it and under 10% have opened the discussion.

## Sequence

```mermaid
flowchart LR
  Now[Editable map]
  Track[Opt-in tracking]
  Files[Workspace blueprints]
  Scan[Scan when asked]
  Author[Author in the editor]
  Lenses[ChaosLens and AdviceLens]
  Collab[Live share]
  Now --> Track --> Files --> Scan --> Author --> Lenses --> Collab
```

Each slice ships on both hosts. Tracking lands first so later slices have usage, failure, and drop-off signals.

### Slice 0 — shipped

Map, generate into `.archlens/blueprints/` in the open repository, TraceLens, git forensics on by default, C4 drill, **Code**, follow the open file, Problems, Mermaid copy, PNG and SVG export, workspace display, Restricted Mode.

**Open architecture map** reads `.archlens/blueprints/` and a focused YAML file. Generate and **New diagram** write that folder.

### Slice 1 — tracking and listing

Shipped. The default stays off.

Add `archlens.telemetry.enabled`, boolean, default `false`, tagged `telemetry` and `usesOnlineServices`. Off means the extension does not load PostHog and does not transmit usage or personal data. On is still not enough: `env.isTelemetryEnabled` must be true, and a later `onDidChangeTelemetryEnabled` false stops sending. Do not read `telemetry.telemetryLevel` alone. The [VS Code telemetry guide](https://code.visualstudio.com/api/extension-guides/telemetry) requires that host gate even when an extension has its own setting.

Events use the Canvas PostHog Cloud EU project, tagged `surface=editor`. Do not call `identify()`. Do not enable session replay. Do not send a name, an email, a repository name, a folder name, a file path, source text, YAML, a git author, a commit message, or a room secret. Language counts, file-count buckets, and duration buckets are the usage payload. An anonymous PostHog id and connection metadata can still be personal data under the publisher agreement, so the privacy policy and both listings describe that before the first build that can send an event.

CI publishes the approved stable VSIX to Open VSX so editors that search that registry receive the same default install as the Marketplace. The Marketplace bet can then use consented editor events beside install counts.

Exit: with the setting off, or with host telemetry off, a generate sends nothing. With both on, generate, map open, and failure class are recorded, and the event has no user content. The [privacy policy](../privacy.md) and the Marketplace and Open VSX listings name what is sent, why, that PostHog in the EU receives it, and how to turn it off.

### Slice 2 — expose workspace blueprints

The default job is the BlueprintSpec already in the folder. Generate from source is the fallback.

- When `archlens.blueprintsFolder` holds BlueprintSpec, open that map. Do not scan source.
- The map reads workspace `.archlens/blueprints/` only.
- The Systems view and the map name the workspace file. The Files view lists that YAML. Click a file to open its map. Right-click **Open file** to edit that YAML.
- **Generate diagram from workspace** stays available when the folder has no blueprint, and when the person asks to replace the map. It still asks before it writes.

Exit: a repo that already has `.archlens/blueprints/` opens that map with no generate step. The YAML is a file the person can open. A folder with no blueprint still offers generate.

### Slice 3 — scan and TraceLens parity

Match the CLI and browser scan when the person asks to generate:

- Read Rust with the tree-sitter grammar core already maps.
- Git forensics is on by default, with a setting to turn it off, matching the CLI.
- Write generated BlueprintSpec into the workspace `.archlens/blueprints/` folder after the person picks a scan scope.
- Regenerate, or mark the map stale, when source in scope is saved.

Exit: a trusted Rust checkout generates a map. Git hotspot cards fill without a hidden setting. Generate writes `.archlens/blueprints/` after the person picks a scan scope.

### Slice 4 — author in the editor

**New diagram** writes `.archlens/blueprints/<name>/context.yaml`. **Create child** writes the next C4 level in the generate folder layout. Map edits write the open YAML. **Edit schema** opens that YAML in the editor. Type BlueprintSpec, watch the map, and add a component from **Catalog**. Saving the YAML redraws the map. Mermaid import with conflict preview stays later in this slice. Keep **Open ArchLens App** for docs, catalogs, and jobs the editor still hides.

Exit for the shipped authoring slice: create a diagram, edit the map or the YAML, add a component, and keep YAML in `.archlens/blueprints/` without leaving the editor. An untrusted folder still refuses to read the tree. The remaining exit is import Mermaid.

### Slice 5 — ChaosLens and AdviceLens

Show ChaosLens simulate, blast radius, and SLA bands on the open diagram. Show AdviceLens rankings from TraceLens and ChaosLens. ChaosSpec browse and export follow in the same slice when the panel can load a `diagramRef`.

Exit: simulate a fault on the editor map and read the AdviceLens ranking for that diagram.

### Slice 6 — collaboration

Live share is a required editor job, the same room Canvas already runs. See [Collaborate](../guide/collaborate.md).

- **Share live diagram** on the open map copies a `?room=` link.
- The host sets a display name and can require a secret. Guests join from the editor or from Canvas.
- The shared working copy is `SystemSchema`: nodes, dependencies, `entityRef`, and layout. Named cursors and the connected-user count include you.
- TraceLens overlays and ChaosLens heat stay local to each window.
- Disk commit stays on the host that owns the folder. A room is not a second copy of the repository.
- A published catalog stays read-only in the editor. Watch mode can follow Slice 3 once authoring is stable.

Exit: two editor windows share one working copy of the open blueprint. A Canvas guest can join that room. The repository changes only when someone commits.

## Tracking

Canvas already uses PostHog Cloud EU after an explicit opt-in. The extension ships the same default: `archlens.telemetry.enabled` stays off, and nothing is sent until that setting and host telemetry are both on.

### Terms

Two listing agreements apply. This plan is not legal advice.

- [Visual Studio Marketplace Publisher Agreement](https://cdn.vsassets.io/v/M261_20250904.11/_content/Visual-Studio-Marketplace-Publisher-Agreement.pdf), section 8: a privacy policy is required if the offering collects or transmits personal data, and the publisher must tell customers about that policy. Personal data includes an online identifier.
- [Open VSX Publisher Agreement](https://www.eclipse.org/legal/documents/eclipse-openvsx-publisher-agreement.pdf), section 6: any use data must be described in the listing: what is collected, why, with whom it is shared, and how long it is kept.
- [VS Code telemetry guide](https://code.visualstudio.com/api/extension-guides/telemetry): respect `isTelemetryEnabled` and `onDidChangeTelemetryEnabled`. A custom setting does not override a host telemetry refusal. Do not collect personally identifiable information.

Until Slice 1 ships, the extension stays inside the "collect nothing" path. No privacy-policy change is required for a build that cannot send events.

### Gates

Tracking starts only when all of these are true:

1. `archlens.telemetry.enabled` is `true`. The default is `false`.
2. `env.isTelemetryEnabled` is true. A change to false stops sending on the next event.
3. A PostHog token is present in the packaged build.
4. The workspace is trusted, for any event that would otherwise describe a scan.

The map, generate, and TraceLens keep working while the setting is off. Restricted Mode never starts tracking. Turning the ArchLens setting on while host telemetry is off still sends nothing.

### What to send

Use the same PostHog project as Canvas. Tag every event with `surface=editor`, host (`vscode` or `cursor`), extension version, and listing channel (`marketplace`, `open-vsx`, or `sideload`). Do not call `identify()`. Do not enable session replay in the webview: the editor shows source and diagrams.

| Event                   | Why it exists                                  |
| ----------------------- | ---------------------------------------------- |
| `editor_activate`       | Install to first use                           |
| `editor_consent`        | Granted or denied                              |
| `editor_command`        | Which ArchLens command ran                     |
| `editor_generate`       | Scope, language counts, duration, outcome      |
| `editor_forensics`      | On or off, lookback bucket, outcome            |
| `editor_map_open`       | Empty, workspace blueprint, or generated copy  |
| `editor_share`          | Start or join a room, without the room secret  |
| `editor_tracelens_open` | TraceLens beside the map                       |
| `editor_export`         | Mermaid, PNG, or SVG                           |
| `editor_open_app`       | Hand-off to Canvas                             |
| `editor_error`          | Failure class, with no path or message body    |
| `editor_parity_feature` | First use of an author, lens, or share control |

Language counts are totals per language. File counts are buckets. Duration is a bucket. Do not send repository names, folder names, file paths, source text, YAML, git author names, or commit messages.

### Privacy

Update [Privacy policy](../privacy.md) in the same change that ships tracking. State `archlens.telemetry.enabled`, the host telemetry gate, the EU PostHog project, what is not sent, and the deletion path. Put that URL on the Marketplace listing and in the Open VSX listing text before the first build that can send an event. Marketplace install reports stay a separate, host-owned count.

A later collaboration slice sends a display name to the room. That name is personal data. The privacy policy covers it in the same change that adds **Share live diagram**, not in the tracking slice.

## Exit for parity

The editor reaches Canvas parity for folder work when a trusted workspace can:

1. Open BlueprintSpec that is already in `.archlens/blueprints/`, and open that YAML as a file.
2. Generate BlueprintSpec, including Rust and git forensics, only when asked or when the folder has no blueprint.
3. Write that YAML into `.archlens/blueprints/`.
4. Edit the diagram on the map or in the YAML.
5. Run TraceLens, ChaosLens, and AdviceLens on the open map.
6. Start or join a live share room from the editor, including a guest who joins from Canvas.
7. Leave `archlens.telemetry.enabled` off and send no usage or personal data, or turn it on only while host telemetry is also on.

CLI publish, catalog compose, and CI gates stay on the command line.

## Non-goals

- A second extension package per host
- JetBrains, Visual Studio, or Neovim in this plan
- Sending source or BlueprintSpec to ArchLens servers for analysis
- Session replay inside the IDE
- Silent telemetry, tracking while `archlens.telemetry.enabled` is off, or tracking while host telemetry is off
- Making Mermaid an editable source of truth
- Replacing Canvas as the docs, catalog, and installable web app

## How a slice ships

Record the slice in this plan when it ships. Update [Editor](../guide/vscode.md) so the comparison table matches the package. Keep parsers and merge in `@archlens/core`. Keep the webview as a Canvas adapter. Add the consented events for that slice before calling the slice done.
