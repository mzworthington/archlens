import {
  buildWorkspaceCatalog,
  normalizeWorkspaceFilepath,
  resolveChildDiagramEntry,
  resolveEntityHome,
  resolveRepoRelativeFilePath,
  serializeSchemaToMermaid,
  type NodeForensics,
  type SystemSchema,
} from '@archlens/core';
import type { BlueprintFile, DiagramCrumb, DiagramView } from './ports';
import {
  DEFAULT_BLUEPRINTS_FOLDER,
  isContextFile,
  isInsideEditorPath,
  NO_GIT_HOTSPOTS_COPY,
  NO_LOWER_COPY,
  NO_NODE_FOR_FILE_COPY,
  normalizeEditorPath,
  NOTHING_TO_COPY,
  isInsideBlueprintsDir,
  projectFile,
  readBlueprint,
  safeBlueprintsFolder,
  sameEditorPath,
  TRUST_COPY,
} from './copyConstants';

export type OpenMapDecision =
  | { readonly kind: 'diagram'; readonly diagram: DiagramView }
  | { readonly kind: 'empty' }
  | { readonly kind: 'not-blueprint' };

export type FolderChoice =
  | { readonly kind: 'folder'; readonly path: string }
  | { readonly kind: 'pick'; readonly paths: readonly string[] }
  | { readonly kind: 'none' };

/** One workspace folder, or a pick. Roots are never merged into one estate. */
export function chooseWorkspaceFolder(input: {
  folders: readonly string[];
  hintPath?: string;
}): FolderChoice {
  const folders = input.folders
    .map(normalizeEditorPath)
    .filter(folder => folder.length > 0)
    .sort((left, right) => left.localeCompare(right));
  if (input.hintPath) {
    const closest = folders
      .filter(folder => isInsideEditorPath(input.hintPath ?? '', folder))
      .sort((left, right) => right.length - left.length)[0];
    if (closest) return { kind: 'folder', path: closest };
  }
  if (folders.length === 1) {
    const only = folders[0];
    if (only) return { kind: 'folder', path: only };
  }
  if (folders.length === 0) return { kind: 'none' };
  return { kind: 'pick', paths: folders };
}

export function decideOpenMap(input: {
  files: readonly BlueprintFile[];
  selectedPath?: string;
  blueprintsFolder?: string;
}): OpenMapDecision {
  if (input.selectedPath) {
    const selected = input.files.find(file => sameEditorPath(file.path, input.selectedPath ?? ''));
    if (!selected) return { kind: 'not-blueprint' };
    const diagram = projectFile(selected);
    return diagram ? { kind: 'diagram', diagram } : { kind: 'not-blueprint' };
  }

  const folderName = safeBlueprintsFolder(input.blueprintsFolder ?? DEFAULT_BLUEPRINTS_FOLDER);
  const diagrams = input.files
    .filter(file => isInsideBlueprintsDir(file.path, folderName))
    .flatMap(file => {
      const diagram = projectFile(file);
      return diagram ? [diagram] : [];
    })
    .sort((left, right) => left.sourcePath.localeCompare(right.sourcePath));

  const context =
    diagrams.find(diagram => diagram.level === 'context') ??
    diagrams.find(diagram => isContextFile(diagram.sourcePath)) ??
    diagrams[0];
  return context ? { kind: 'diagram', diagram: context } : { kind: 'empty' };
}

export type RevealNodeDecision =
  | { readonly kind: 'diagram'; readonly diagram: DiagramView; readonly entityRef: string }
  | { readonly kind: 'not-found'; readonly message: string };

const LEVEL_PRIORITY: Record<DiagramView['level'], number> = {
  code: 0,
  component: 1,
  container: 2,
  context: 3,
};

function relativeToRoot(root: string, target: string): string {
  const normalizedRoot = normalizeEditorPath(root);
  const normalizedTarget = normalizeEditorPath(target);
  if (normalizedTarget === normalizedRoot) return '';
  const prefix = normalizedRoot.endsWith('/') ? normalizedRoot : `${normalizedRoot}/`;
  return normalizedTarget.startsWith(prefix)
    ? normalizedTarget.slice(prefix.length)
    : normalizedTarget;
}

/** Find the blueprint diagram and node whose filepath matches the given workspace file. */
export function decideRevealNode(input: {
  files: readonly BlueprintFile[];
  targetPath: string;
  workspaceRoot: string;
}): RevealNodeDecision {
  const normalizedTarget = normalizeEditorPath(input.targetPath);
  const relativeTarget = normalizeWorkspaceFilepath(
    relativeToRoot(input.workspaceRoot, input.targetPath)
  );
  if (!relativeTarget) {
    return { kind: 'not-found', message: NO_NODE_FOR_FILE_COPY };
  }

  const matches: {
    diagram: DiagramView;
    entityRef: string;
    external: boolean;
    levelRank: number;
  }[] = [];

  for (const file of input.files) {
    const blueprint = readBlueprint(file);
    if (!blueprint) continue;
    const scanRoot = blueprint.schema.source?.scanRoot;
    for (const node of blueprint.schema.nodes) {
      const rawFilepath = node.properties?.filepath;
      if (typeof rawFilepath !== 'string' || rawFilepath.trim().length === 0) continue;

      const normalizedNodePath = normalizeWorkspaceFilepath(rawFilepath);
      const repoRelativePath =
        blueprint.schema.source && scanRoot
          ? normalizeWorkspaceFilepath(
              resolveRepoRelativeFilePath(blueprint.schema.source, rawFilepath)
            )
          : normalizedNodePath;

      const matched =
        normalizedNodePath === relativeTarget ||
        repoRelativePath === relativeTarget ||
        normalizeEditorPath(rawFilepath) === normalizedTarget;

      if (!matched) continue;
      matches.push({
        diagram: blueprint.diagram,
        entityRef: node.entityRef,
        external: Boolean(node.external),
        levelRank: LEVEL_PRIORITY[blueprint.diagram.level] ?? 99,
      });
    }
  }

  matches.sort(
    (left, right) =>
      Number(left.external) - Number(right.external) ||
      left.levelRank - right.levelRank ||
      left.diagram.sourcePath.localeCompare(right.diagram.sourcePath) ||
      left.entityRef.localeCompare(right.entityRef)
  );

  const best = matches[0];
  return best
    ? { kind: 'diagram', diagram: best.diagram, entityRef: best.entityRef }
    : { kind: 'not-found', message: NO_NODE_FOR_FILE_COPY };
}

export type DrillDecision =
  | { readonly kind: 'child'; readonly diagram: DiagramView; readonly schema: SystemSchema }
  | { readonly kind: 'none'; readonly message: string };

/** Enter drills into the diagram the canvas catalog uses for Zoom. */
export function decideDrill(input: {
  files: readonly BlueprintFile[];
  focusedEntityRef?: string;
  currentPath: string;
}): DrillDecision {
  if (!input.focusedEntityRef) return { kind: 'none', message: NO_LOWER_COPY };
  const parsed = input.files.flatMap(file => {
    const blueprint = readBlueprint(file);
    return blueprint ? [{ file, blueprint }] : [];
  });
  const catalog = buildWorkspaceCatalog(
    parsed.map(entry => ({ path: entry.file.path, schema: entry.blueprint.schema }))
  );
  const child = resolveChildDiagramEntry(catalog, input.focusedEntityRef);
  const home = resolveEntityHome(catalog, input.focusedEntityRef);
  const target =
    child && !sameEditorPath(child.path, input.currentPath)
      ? child
      : home && !sameEditorPath(home.path, input.currentPath)
        ? home
        : undefined;
  if (!target) return { kind: 'none', message: NO_LOWER_COPY };
  const match = parsed.find(entry => sameEditorPath(entry.file.path, target.path));
  return match
    ? { kind: 'child', diagram: match.blueprint.diagram, schema: match.blueprint.schema }
    : { kind: 'none', message: NO_LOWER_COPY };
}

export type BackDecision =
  | {
      readonly kind: 'parent';
      readonly diagram: DiagramView;
      readonly schema: SystemSchema;
      readonly breadcrumb: readonly DiagramCrumb[];
    }
  | { readonly kind: 'stay' };

/** Alt+Left, or a parent in the breadcrumb, returns that diagram. */
export function decideBack(input: {
  breadcrumb: readonly DiagramCrumb[];
  files: readonly BlueprintFile[];
  sourcePath?: string;
}): BackDecision {
  const index = input.sourcePath
    ? input.breadcrumb.findIndex(crumb => sameEditorPath(crumb.sourcePath, input.sourcePath ?? ''))
    : input.breadcrumb.length - 2;
  if (index < 0 || index >= input.breadcrumb.length - 1) return { kind: 'stay' };
  const crumb = input.breadcrumb[index];
  if (!crumb) return { kind: 'stay' };
  const file = input.files.find(candidate => sameEditorPath(candidate.path, crumb.sourcePath));
  const blueprint = file ? readBlueprint(file) : undefined;
  if (!blueprint) return { kind: 'stay' };
  return {
    kind: 'parent',
    diagram: blueprint.diagram,
    schema: blueprint.schema,
    breadcrumb: input.breadcrumb.slice(0, index + 1),
  };
}

export type CopyDecision =
  | { readonly kind: 'copy'; readonly text: string }
  | { readonly kind: 'empty'; readonly message: string };

export type ShowHotspotsDecision =
  | { readonly kind: 'untrusted'; readonly message: string }
  | { readonly kind: 'no-git'; readonly message: string }
  | { readonly kind: 'show' }
  | { readonly kind: 'hide' };

/** Hotspot marks come from the blueprint. A folder with no git history stays unmarked. */
export function decideShowHotspots(input: {
  trusted: boolean;
  hasGitHistory: boolean;
  showing: boolean;
}): ShowHotspotsDecision {
  if (!input.trusted) return { kind: 'untrusted', message: TRUST_COPY };
  if (input.showing) return { kind: 'hide' };
  if (!input.hasGitHistory) return { kind: 'no-git', message: NO_GIT_HOTSPOTS_COPY };
  return { kind: 'show' };
}

/** Overlay recorded hotspot signals. Turning them off leaves the systems as they were. */
export function presentHotspots(
  diagram: DiagramView,
  nodes: readonly { entityRef: string; forensics?: NodeForensics }[],
  on: boolean
): DiagramView {
  const counts = on ? hotspotCounts(nodes) : new Map<string, number>();
  return {
    ...diagram,
    systems: diagram.systems.map(system => {
      const count = counts.get(system.entityRef);
      const { hotspotCount: _hotspotCount, ...rest } = system;
      return count === undefined ? rest : { ...rest, hotspotCount: count };
    }),
  };
}

/** Mermaid is a picture of the systems on screen. It does not change the YAML. */
export function decideCopyMermaid(schema: SystemSchema | undefined): CopyDecision {
  if (!schema || schema.nodes.length === 0) {
    return { kind: 'empty', message: NOTHING_TO_COPY };
  }
  return { kind: 'copy', text: serializeSchemaToMermaid(schema) };
}

function hotspotCounts(
  nodes: readonly { entityRef: string; forensics?: NodeForensics }[]
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const node of nodes) {
    const count = recordedChangeCount(node.forensics);
    if (count === undefined) continue;
    counts.set(node.entityRef, count);
  }
  return counts;
}

function recordedChangeCount(forensics: NodeForensics | undefined): number | undefined {
  if (!forensics) return undefined;
  const classified = forensics.classifications?.includes('hotspot') === true;
  const rolledUp = (forensics.hotspotCount ?? 0) > 0;
  if (!classified && !rolledUp) return undefined;
  const weeks = forensics.churnByWeek;
  const latest = weeks && weeks.length > 0 ? weeks[weeks.length - 1] : undefined;
  if (latest !== undefined) return latest;
  if (forensics.churn !== undefined) return forensics.churn;
  if (forensics.hotspotCount !== undefined) return forensics.hotspotCount;
  return 0;
}
