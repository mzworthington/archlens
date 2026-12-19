import { analyzeWorkspace } from './analyzeWorkspace';
import {
  DEFAULT_SOURCE_GLOB,
  NO_ACTIVE_FILE_COPY,
  NO_CHANGES_COPY,
  NO_SOURCE_FILES_COPY,
  OUTSIDE_WORKSPACE_COPY,
  SCAN_FAILED_COPY,
  TRUST_COPY,
  UNSAVED_BLUEPRINT_COPY,
  WRITE_FAILED_COPY,
  isInsideEditorPath,
  sameEditorPath,
  trimTrailingSeparators,
} from './copyConstants';
import {
  chooseWorkspaceFolder,
  decideCopyMermaid,
  decideOpenMap,
  decideRevealNode,
  decideShowHotspots,
} from './navigation';
import { blueprintWritePlan } from './rollupSynthesis';
import {
  generateDecision,
  groupFilesByGitRepo,
  pathsForScan,
  reviewRows,
  systemsFromSourcePaths,
  systemsInBlueprints,
  workspaceRootForSelection,
} from './workspaceScan';
import { parseWorkspaceSources } from './parseWorkspaceSources';
import type { BlueprintFile, EditorHost } from './ports';
import { durationBucket, fileCountBucket, languageCounts } from '../editorTelemetry/domain';

export async function openArchitectureMap(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const selectedPath = host.selectedPath();
  const files = selectedPath ? await host.readSelectedFile() : await filesForChosenFolder(host);
  if (!files) return;

  const decision = decideOpenMap({
    files,
    selectedPath,
    blueprintsFolder: host.blueprintsFolder(),
  });

  switch (decision.kind) {
    case 'diagram':
      await host.showDiagram(decision.diagram);
      host.recordTelemetry?.('editor_map_open', { map_source: mapSource(host, files) });
      return;
    case 'empty':
      host.showEmptyMap();
      host.recordTelemetry?.('editor_map_open', { map_source: 'empty' });
      return;
    case 'not-blueprint':
      return;
    default: {
      const unexpected: never = decision;
      return unexpected;
    }
  }
}

export async function revealNodeInMap(host: EditorHost): Promise<void> {
  await revealFileInMap(host, 'command');
}

/** Move the open map to the node for the active editor without taking focus. */
export async function followActiveFile(host: EditorHost): Promise<void> {
  await revealFileInMap(host, 'follow');
}

async function revealFileInMap(host: EditorHost, mode: 'command' | 'follow'): Promise<void> {
  const quiet = mode === 'follow';
  if (quiet && !host.visibleMap()) return;
  if (!host.isTrusted()) {
    if (!quiet) host.showMessage(TRUST_COPY);
    return;
  }

  const targetPath = host.selectedPath() ?? host.hintPath();
  if (!targetPath) {
    if (!quiet) host.showMessage(NO_ACTIVE_FILE_COPY);
    return;
  }

  const folders = host.workspaceFolders();
  const choice = chooseWorkspaceFolder({
    folders: folders.map(folder => folder.path),
    hintPath: targetPath,
  });
  if (choice.kind !== 'folder') {
    if (!quiet) host.showMessage(OUTSIDE_WORKSPACE_COPY);
    return;
  }

  const workspaceRoot =
    folders.find(folder => sameEditorPath(folder.path, choice.path))?.path ?? choice.path;
  if (!isInsideEditorPath(targetPath, workspaceRoot)) {
    if (!quiet) host.showMessage(OUTSIDE_WORKSPACE_COPY);
    return;
  }
  const files = await host.listBlueprintFiles(workspaceRoot);
  const decision = decideRevealNode({ files, targetPath, workspaceRoot });

  switch (decision.kind) {
    case 'diagram':
      await host.showDiagram(decision.diagram, {
        focusEntityRef: decision.entityRef,
        ...(quiet ? { preserveFocus: true } : {}),
      });
      return;
    case 'not-found':
      if (!quiet) host.showMessage(decision.message);
      return;
    default: {
      const unexpected: never = decision;
      return unexpected;
    }
  }
}

export async function generateFromWorkspace(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }
  if (!host.generateEnabled()) {
    await offerGenerateInterest(host);
    return;
  }
  await reviewWorkspaceScan(host, 'review');
}

export async function compareWithScan(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }
  if (!host.generateEnabled()) {
    await offerGenerateInterest(host);
    return;
  }
  if (host.unsavedBlueprint()) {
    host.showMessage(UNSAVED_BLUEPRINT_COPY);
    return;
  }
  await reviewWorkspaceScan(host, 'message');
}

async function offerGenerateInterest(host: EditorHost): Promise<void> {
  const choice = await host.askGenerateInterest();
  const decision = generateDecision({ trusted: true, enabled: false, choice });
  switch (decision.kind) {
    case 'open-discussion':
      await host.openDiscussion(decision.url);
      return;
    case 'prompt':
    case 'closed':
    case 'untrusted':
      return;
    default: {
      const unexpected: never = decision;
      return unexpected;
    }
  }
}

async function reviewWorkspaceScan(host: EditorHost, empty: 'review' | 'message'): Promise<void> {
  const folders = host.workspaceFolders();
  const selectedFolder = host.selectedFolder();
  const picked = folders.length > 1 && !selectedFolder ? await host.pickFolder(folders) : undefined;
  if (folders.length > 1 && !selectedFolder && !picked) return;

  const workspaceRoot = workspaceRootForSelection({
    folders,
    ...(selectedFolder ? { selectedFolder } : {}),
    ...(picked ? { picked } : {}),
  });
  if (!workspaceRoot) return;

  const scope = await host.askScanScope('');
  if (scope === 'escape') return;

  const gitignoreText = await host.readGitignore(workspaceRoot);
  const files = await filesForScope(host, scope, workspaceRoot, selectedFolder, gitignoreText);
  if (!files) return;

  const blueprintsRoot = host.blueprintsRoot?.(workspaceRoot) ?? workspaceRoot;

  const scanRoot = scope === 'folder' ? (selectedFolder ?? workspaceRoot) : workspaceRoot;
  const outcome = await host.scanFolder(scanRoot);
  switch (outcome) {
    case 'cancelled':
    case 'failed':
      host.showMessage(SCAN_FAILED_COPY);
      host.recordTelemetry?.('editor_error', { failure_class: 'scan' });
      host.recordTelemetry?.('editor_generate', { scope, outcome: outcome });
      return;
    case 'ready':
      break;
    default: {
      const unexpected: never = outcome;
      return unexpected;
    }
  }

  if (files.length === 0) {
    host.showMessage(NO_SOURCE_FILES_COPY);
    host.recordTelemetry?.('editor_generate', {
      scope,
      outcome: 'empty',
      file_count_bucket: fileCountBucket(0),
    });
    return;
  }

  const groups = await groupFilesByGitRepo(workspaceRoot, files, directory =>
    host.hasGitHistory(directory)
  );
  if (groups.length === 0) {
    host.showMessage(NO_SOURCE_FILES_COPY);
    return;
  }
  const existing = await host.listBlueprintFiles(workspaceRoot);
  const scanned = groups.flatMap(group => systemsFromSourcePaths(group.root, group.files));
  const rows = reviewRows(systemsInBlueprints(existing), scanned);
  switch (empty) {
    case 'message':
      if (rows.length === 0) {
        host.showMessage(NO_CHANGES_COPY);
        return;
      }
      break;
    case 'review':
      break;
    default: {
      const unexpected: never = empty;
      return unexpected;
    }
  }
  if (empty === 'message' && (await host.showReview(rows)) !== 'write') return;

  const runWithProgress = <T>(title: string, task: () => Promise<T>): Promise<T> =>
    host.withProgress ? host.withProgress(title, task) : task();

  const startedAt = Date.now();
  const writeOutcome = await runWithProgress('Generating architecture blueprints…', async () => {
    const outputDir = `${trimTrailingSeparators(blueprintsRoot)}/${host.blueprintsFolder()}`;
    const analyzed: { path: string; content: string }[] = [];
    for (const group of groups) {
      const sources: { path: string; content: string }[] = [];
      for (const file of group.files) {
        const content = await host.readSource(file);
        if (content === null) continue;
        sources.push({ path: file, content });
      }
      if (sources.length === 0) continue;
      const parsed = await parseWorkspaceSources(group.root, sources);
      const contentByAbsolute = new Map(sources.map(source => [source.path, source.content]));
      const sourceTexts = new Map<string, string>();
      for (const file of parsed) {
        const content = contentByAbsolute.get(file.filePath);
        if (content !== undefined) sourceTexts.set(file.relativePath, content);
      }
      analyzed.push(
        ...(await analyzeWorkspace({
          root: group.root,
          outputDir,
          files: parsed,
          sourceTexts,
          forensics: host.forensicsSettings(),
        }))
      );
    }
    const plan = blueprintWritePlan({
      root: blueprintsRoot,
      blueprintsFolder: host.blueprintsFolder(),
      files: existing,
      scanned,
      sourceFiles: files,
      analyzed,
    });
    if ((await host.applyBlueprintWrite(plan.documents)) === 'failed') {
      return { ok: false as const };
    }
    await host.showDiagram(plan.diagram);
    return { ok: true as const };
  });

  if (!writeOutcome.ok) {
    host.showMessage(WRITE_FAILED_COPY);
    host.recordTelemetry?.('editor_error', { failure_class: 'write' });
    host.recordTelemetry?.('editor_generate', {
      scope,
      outcome: 'failed',
      duration_bucket: durationBucket(Date.now() - startedAt),
    });
    return;
  }
  const forensics = host.forensicsSettings();
  host.recordTelemetry?.('editor_generate', {
    scope,
    outcome: 'ok',
    language_counts: languageCounts(files),
    file_count_bucket: fileCountBucket(files.length),
    duration_bucket: durationBucket(Date.now() - startedAt),
  });
  host.recordTelemetry?.('editor_forensics', {
    forensics_enabled: forensics.enabled,
    outcome: forensics.enabled ? 'ok' : 'off',
  });
  host.recordTelemetry?.('editor_map_open', { map_source: 'generated' });
}

export async function copyDiagram(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const decision = decideCopyMermaid(host.visibleSchema());
  switch (decision.kind) {
    case 'copy':
      await host.writeClipboard(decision.text);
      host.recordTelemetry?.('editor_export', { export_format: 'mermaid' });
      return;
    case 'empty':
      host.showMessage(decision.message);
      return;
    default: {
      const unexpected: never = decision;
      return unexpected;
    }
  }
}

export async function showHotspots(host: EditorHost): Promise<void> {
  const visible = host.visibleMap();
  if (!visible) return;
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const hasGitHistory = visible.hotspotsOn
    ? true
    : visible.workspaceRoot
      ? await host.hasGitHistory(visible.workspaceRoot)
      : false;
  const decision = decideShowHotspots({
    trusted: true,
    hasGitHistory,
    showing: visible.hotspotsOn,
  });

  switch (decision.kind) {
    case 'show':
      host.setHotspots(true);
      return;
    case 'hide':
      host.setHotspots(false);
      return;
    case 'no-git':
    case 'untrusted':
      host.showMessage(decision.message);
      return;
    default: {
      const unexpected: never = decision;
      return unexpected;
    }
  }
}

async function filesForScope(
  host: EditorHost,
  scope: 'workspace' | 'folder' | 'custom',
  workspaceRoot: string,
  selectedFolder: string | undefined,
  gitignoreText: string
): Promise<readonly string[] | undefined> {
  switch (scope) {
    case 'workspace':
      return pathsForScan(
        workspaceRoot,
        await host.listSourceFiles(workspaceRoot, DEFAULT_SOURCE_GLOB),
        gitignoreText
      );
    case 'folder': {
      const root = selectedFolder ?? workspaceRoot;
      return pathsForScan(
        workspaceRoot,
        await host.listSourceFiles(root, DEFAULT_SOURCE_GLOB),
        gitignoreText
      );
    }
    case 'custom': {
      const glob = await host.askScanGlob();
      if (!glob) return undefined;
      return pathsForScan(
        workspaceRoot,
        await host.listSourceFiles(workspaceRoot, glob),
        gitignoreText
      );
    }
    default: {
      const unexpected: never = scope;
      return unexpected;
    }
  }
}

async function filesForChosenFolder(
  host: EditorHost
): Promise<readonly BlueprintFile[] | undefined> {
  const selectedFolder = host.selectedFolder();
  if (selectedFolder) return host.listBlueprintFiles(selectedFolder);

  const folders = host.workspaceFolders();
  const choice = chooseWorkspaceFolder({
    folders: folders.map(folder => folder.path),
    hintPath: host.hintPath(),
  });
  switch (choice.kind) {
    case 'none':
      return [];
    case 'folder': {
      const original =
        folders.find(folder => sameEditorPath(folder.path, choice.path))?.path ?? choice.path;
      return host.listBlueprintFiles(original);
    }
    case 'pick': {
      const picked = await host.pickFolder(folders);
      if (!picked) return undefined;
      return host.listBlueprintFiles(picked);
    }
    default: {
      const unexpected: never = choice;
      return unexpected;
    }
  }
}

function mapSource(
  host: EditorHost,
  files: readonly BlueprintFile[]
): 'empty' | 'workspace' | 'generated' {
  if (files.length === 0) return 'empty';
  const storageRoot = host.blueprintsRoot?.('') ?? '';
  if (
    storageRoot !== '' &&
    files.some(file =>
      file.path.replaceAll('\\', '/').startsWith(storageRoot.replaceAll('\\', '/'))
    )
  ) {
    return 'generated';
  }
  return 'workspace';
}
