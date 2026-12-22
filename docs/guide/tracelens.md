# TraceLens

**TraceLens** attaches git signals to architecture nodes. Those signals are churn, authors, and temporal coupling, plus structural metrics such as AST complexity and lines of code, and blueprint connections such as schema dependencies and import overlays.

![TraceLens ranked offenders](../screenshots/tracelens.gif)

Git analysis is on by default in the ArchLens CLI. Pass `--no-git` to skip it. Set the window with `--git-since=365`, in days. The editor extension also attaches git forensics on generate by default, over a 90-day window. Turn `archlens.forensics.enabled` off to skip that pass.

<!-- vale Google.Contractions = NO -->
<!-- vale Google.Passive = NO -->

## What is stored

<!-- vale Google.Contractions = YES -->
<!-- vale Google.Passive = YES -->

On component nodes, joined by `properties.filepath`.

| Field                                | Meaning                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------- |
| `complexity`                         | Cyclomatic complexity from the AST                                        |
| `cognitiveComplexity`                | Cognitive complexity from the AST                                         |
| `complexityPeak`                     | Highest per-function Cyclomatic complexity in the module                  |
| `loc` and `sloc`                     | Lines, and source lines, of code                                          |
| `churn`                              | Edits in the lookback window                                              |
| `churn30` and `churn365`             | Recent 30-day and 365-day edit counts for acceleration detection          |
| `authorCount` and `topAuthorPercent` | How concentrated ownership is                                             |
| `authors`                            | Per-author commit counts in the lookback window                           |
| `hotspotScore`                       | Relative risk from complexity times churn                                 |
| `hotspotScoreByWeek`                 | Weekly relative hotspot score, oldest week first                          |
| `classifications`                    | For example `hotspot` and `knowledge-silo`                                |
| `coupledFiles`                       | Temporally coupled peers. Each row has a score and a shared-commit count. |
| `importedFiles`                      | Direct AST import peers used to distinguish hidden temporal coupling      |
| `sinceDays`                          | Lookback window used for this run                                         |

Containers and context systems get rollups: `fileCount`, `hotspotCount`, `knowledgeSiloCount`, max and sum metrics, and the same `sinceDays`.

Example YAML fragment:

```yaml
forensics:
  complexity: 22
  churn: 8
  hotspotScore: 0.9
  sinceDays: 90
  hotspotScoreByWeek: [0.1, 0.2, 0.4, 0.9]
  classifications:
    - hotspot
  coupledFiles:
    - path: src/other.ts
      score: 0.8
      sharedCommits: 6
```

## In ArchLens Canvas

### Explorer panel

Open the **Explorer** panel on the left. On desktop that's the chevron rail. On mobile it's the **Explorer** chip. Select the **TraceLens** tab for architecture signal tools.

- **Workspace display** covers test components, externals, dependency focus, the risk heatmap, and the coupling lens.
- **Node details** shows git metrics, schema dependencies, coupled and import peers, and a mini-graph for the Canvas node you select.
- **View worst offenders** opens the full TraceLens estate page.

The **Schema** tab in the same panel shows YAML, JSON, and Mermaid for the active diagram. Mermaid is export-only.

### TraceLens estate

Open `/workspace?lens=tracelens`. The header badge reads `TRACELENS`. You can also use **View worst offenders** in the TraceLens tab.

The page title is **TraceLens**. The tabs are **TraceLens** and **AdviceLens**.

**Workspace complexity**, at the top of the page, summarizes the loaded estate: diagrams, nodes, dependencies, forensics file coverage, lines of code, max and average complexity, and hotspot and knowledge-silo counts. Totals come from TraceLens blocks on blueprint nodes. Re-scan with git enabled if those blocks are missing.

### Snapshot and trend

`hotspotScore` is one number for the whole `--git-since` window. It says this file is high relative to the rest of the scan. It doesn't say whether the file is heating up.

When git history is present, TraceLens also stores `hotspotScoreByWeek`, oldest week on the left. Each week uses today's complexity and that week's churn. It's not a stash of previous CLI scans, and it doesn't reconstruct old AST complexity.

On the estate list and in Explorer, then TraceLens, the sparkline next to a hotspot uses that series. The label **getting worse**, **easing**, or **steady** compares the last four weeks with the four before them. Dual-window `churn30` against `churn365` still shows raw commit acceleration.

The **Trend dashboard** on a selected node shows the hotspot score sparkline first, then weekly commit churn, then the author and complexity histograms.

| Tab            | Content                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **TraceLens**  | Ranked **Worst offenders**, as components or containers, filtered by hotspots, heating, silos, bus factor, coupled, or refactor, and sorted by priority, refactor score, 30-day churn, fan-in, or hidden coupling. Click a row for a **refactor plan** slide-over showing the boundary, heuristics breakdown, incoming callers, clickable coupled files, ownership, and a **Copy refactor brief** action. |
| **AdviceLens** | Estate-wide recommendations at `/workspace?lens=advicelens`. See [AdviceLens](./advicelens.md).                                                                                                                                                                                                                                                                                                           |

### Precomputed index and shareable views

- **Fast estate loading:** CLI scans, bundled samples, and remote catalog publishes emit `tracelens-index.json` alongside blueprint YAML files so TraceLens loads scoped estates in a single request and falls back to batched YAML loading when no index exists.
- **Shareable URLs:** scope, filter, code-scope, and sort selections persist in query parameters such as `?lens=tracelens&scope=containers&filter=bus-factor&sort=fan-in`.
- **Diff risk summary:** both `archlens diff`—including `--format=markdown` for pull-request comments—and the Canvas **Diff** drawer surface TraceLens `HOT`, `BUS FACTOR`, and `COUPLED` signals on added or modified nodes.

### Heuristics and scoring

TraceLens defaults to **`PROD`**, which excludes `isTest` nodes, and deduplicates nodes by `entityRef` across diagrams, skipping `external: true` proxy nodes for entities owned elsewhere in the workspace.

**Refactor score** via `computeRefactorScore`:

```text
refactorScore = effectiveComplexity × churn × ownershipBoost × fanInBoost × recencyBoost × busFactorBoost
```

| Factor                | Formula / Rule                                                                         | Purpose                                                                  |
| --------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `effectiveComplexity` | `max(complexity, cognitiveComplexity, complexityPeak)`                                 | Surfaces deeply nested or peak-complex modules, not only flat switches   |
| `ownershipBoost`      | `1 + (1 - topAuthorPercent)`, 1x baseline for solo code, and up to 2x when distributed | Boosts multi-author coordination risk without zeroing solo-authored code |
| `fanInBoost`          | `1 + min(1, fanInCount × 0.15)`                                                        | Prioritizes hubs with many incoming callers                              |
| `recencyBoost`        | `1.5x` if 30-day annualized churn ≥ 2× baseline, `1.2x` if ≥ 1.2×, `0.75x` if 0        | Keeps active hotspots above stale legacy churn                           |
| `busFactorBoost`      | `1.25x` when `topAuthorPercent ≥ 0.8`, `effectiveComplexity ≥ 10`, `fanIn ≥ 2`         | Flags single-owner critical hubs                                         |

**Signal badges:**

- **`HOT`:** classified as `hotspot` due to high complexity × churn.
- **`SILO`:** classified as `knowledge-silo` due to concentrated authorship.
- **`BUS FACTOR`:** single-author concentration of 80% or more on a hub with complexity of 10 or more and at least 2 incoming callers.
- **`COUPLED`:** files in `coupledFiles` with `score >= 0.4` or `sharedCommits >= 2` that have no direct edge in `importedFiles`, indicating hidden temporal coupling.
- **`HEATING`:** filter for nodes whose 30-day churn rate is accelerating at 2× or more of the annualized baseline.

### On the Canvas

Select an enriched node, then open Explorer, then **TraceLens**, for read-only metrics, helper text, and a lookback value such as `90d`. When the ArchLens CLI runs with `--git`, it stores per-author commit counts on `forensics.authors` and rolls them up to containers.

Concern badges on nodes:

- `HOT` means a hotspot.
- `SILO` means a knowledge silo.

### Risk heatmap

The heatmap is off by default.

1. Open Explorer, then the **TraceLens** tab, then **Workspace display**, and toggle **Risk Heatmap**.
2. Nodes tint by `hotspotScore`. Redder means higher. The minimap uses the same scale.
3. The YAML stays unchanged. Heat is display-only.

While ChaosLens is active, from the bottom toolbar **Resilience** button, the TraceLens risk heatmap stays hidden so blast-radius heat can use the same visual channel. See [ChaosLens](./chaoslens.md).

### Coupling lens

Coupling focus is off by default. With a node selected that has coupled peers:

1. Open Explorer, then the **TraceLens** tab, then **Workspace display**, and toggle **Coupling lens**.
2. With a node selected, the Canvas shows only that node and its coupled peers. Diagram-wide coupling edges appear when you select nothing.
3. Schema dependency links stay hidden during focus. Amber dashed coupling edges remain.
4. Peers get a **COUPLED** highlight. Unmapped file paths appear as dashed ghost nodes.

In the TraceLens tab you can use coupled and import peer links to jump between nodes on the Canvas.

Peers resolve through `coupledFiles[].path` and `properties.filepath` on the current diagram. Workspace-wide `entityRef` matches cover peers on other diagrams.

## Config

An optional `forensics` section in `blueprint.config.json`, or the YAML equivalent, sets the thresholds `hotspotThreshold`, `complexityThreshold`, `minSharedCommits`, `couplingThreshold`, `minChurnForComplexity`, and `sinceDays`.

### Source code viewer

Click **View Code** on a node property card or a diagram node to open the in-browser source viewer.

- **Public repositories.** The viewer fetches source and highlights it from public git raw and API endpoints.
- **Private repositories.** The hosted app doesn't preview them. Canvas doesn't store GitHub tokens. Open the file on GitHub, or open the workspace folder locally so the app reads files from disk.
- **Local workspaces.** The ArchLens CLI and a local workspace folder read source files from disk, with no network credentials.

## Next

- [AdviceLens](./advicelens.md) for ranked recommendations from forensics and simulation, at `/workspace?lens=advicelens`
- [ArchLens Canvas](./canvas.md)
- [ChaosLens](./chaoslens.md)
- [ArchLens CLI](./cli.md)
