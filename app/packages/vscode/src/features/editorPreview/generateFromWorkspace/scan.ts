import { analyzeWorkspace } from '../analyzeWorkspace';
import {
  DEFAULT_SOURCE_GLOB,
  NO_CHANGES_COPY,
  NO_SOURCE_FILES_COPY,
  NO_WORKSPACE_COPY,
  SCAN_FAILED_COPY,
  WRITE_FAILED_COPY,
  trimTrailingSeparators,
} from '../copyConstants';
import { blueprintWritePlan } from '../rollupSynthesis';
import {
  generateDecision,
  groupFilesByGitRepo,
  pathsForScan,
  reviewRows,
  systemsFromSourcePaths,
  systemsInBlueprints,
  workspaceRootForSelection,
} from '../workspaceScan';
import { parseWorkspaceSources } from '../parseWorkspaceSources';
import type { EditorHost, ForensicsHostSettings } from '../ports';
import { durationBucket, fileCountBucket, languageCounts } from '../../editorTelemetry/domain';

export async function offerGenerateInterest(host: EditorHost): Promise<void> {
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

export async function reviewWorkspaceScan(
  host: EditorHost,
  empty: 'review' | 'message'
): Promise<void> {
  const folders = host.workspaceFolders();
  const selectedFolder = host.selectedFolder();
  const picked = folders.length > 1 && !selectedFolder ? await host.pickFolder(folders) : undefined;
  if (folders.length > 1 && !selectedFolder && !picked) return;

  const workspaceRoot = workspaceRootForSelection({
    folders,
    ...(selectedFolder ? { selectedFolder } : {}),
    ...(picked ? { picked } : {}),
  });
  if (!workspaceRoot) {
    host.showMessage(NO_WORKSPACE_COPY);
    return;
  }

  const scope = await host.askScanScope('');
  if (scope === 'escape') return;

  const gitignoreText = await host.readGitignore(workspaceRoot);
  const files = await filesForScope(host, scope, workspaceRoot, selectedFolder, gitignoreText);
  if (!files) return;

  const blueprintsRoot = host.blueprintsRoot?.(workspaceRoot) ?? workspaceRoot;

  if (files.length === 0) {
    host.showMessage(NO_SOURCE_FILES_COPY);
    host.recordTelemetry?.('editor_generate', {
      scope,
      outcome: 'empty',
      file_count_bucket: fileCountBucket(0),
    });
    return;
  }

  const forensics = await resolveGenerateForensics(host);
  if (!forensics) return;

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

  const runWithProgress = <T>(
    title: string,
    task: (token: { readonly isCancellationRequested: boolean }) => Promise<T>
  ): Promise<T> =>
    host.withProgress ? host.withProgress(title, task) : task({ isCancellationRequested: false });

  const startedAt = Date.now();
  const writeOutcome = await runWithProgress('Generating architecture blueprints…', async token => {
    const outputDir = `${trimTrailingSeparators(blueprintsRoot)}/${host.blueprintsFolder()}`;
    const analyzed: { path: string; content: string }[] = [];
    for (const group of groups) {
      if (token.isCancellationRequested) return { ok: false as const, cancelled: true as const };
      const sources: { path: string; content: string }[] = [];
      for (const file of group.files) {
        if (token.isCancellationRequested) {
          return { ok: false as const, cancelled: true as const };
        }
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
          forensics,
        }))
      );
    }
    if (token.isCancellationRequested) return { ok: false as const, cancelled: true as const };
    const plan = blueprintWritePlan({
      root: blueprintsRoot,
      blueprintsFolder: host.blueprintsFolder(),
      files: existing,
      scanned,
      sourceFiles: files,
      analyzed,
    });
    if ((await host.applyBlueprintWrite(plan.documents)) === 'failed') {
      return { ok: false as const, cancelled: false as const };
    }
    await host.showDiagram(plan.diagram);
    return { ok: true as const };
  });

  if (!writeOutcome.ok) {
    if (writeOutcome.cancelled) {
      host.showMessage(SCAN_FAILED_COPY);
      host.recordTelemetry?.('editor_error', { failure_class: 'scan' });
      host.recordTelemetry?.('editor_generate', { scope, outcome: 'cancelled' });
      return;
    }
    host.showMessage(WRITE_FAILED_COPY);
    host.recordTelemetry?.('editor_error', { failure_class: 'write' });
    host.recordTelemetry?.('editor_generate', {
      scope,
      outcome: 'failed',
      duration_bucket: durationBucket(Date.now() - startedAt),
    });
    return;
  }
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

async function resolveGenerateForensics(
  host: EditorHost
): Promise<ForensicsHostSettings | undefined> {
  const settings = host.forensicsSettings();
  if (!settings.enabled) return settings;
  if (!host.askForensicsLookback) return settings;
  const sinceDays = await host.askForensicsLookback(settings.sinceDays);
  if (sinceDays === undefined) return undefined;
  return { enabled: true, sinceDays };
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
