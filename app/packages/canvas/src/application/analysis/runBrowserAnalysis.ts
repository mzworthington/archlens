import { CodebaseAnalyzer } from '@archlens/analysis/analyzer';
import { IacAnalyzer } from '@archlens/analysis/iac';
import { DEFAULT_SCAN_GLOB } from '@archlens/analysis/options';
import type { AnalysisFileSystemPort, CodebaseParserPort } from '@archlens/analysis/ports';
import type { LoggerPort } from '@archlens/analysis/ports';
import type { FileMetrics } from '@archlens/analysis/forensics';
import type { SourceProvenance } from '@archlens/core';
import { slugifyWorkspaceName } from './slugifyWorkspaceName';
import type { BrowserGitHistoryStatus } from './browserGitStatus';

export const BROWSER_SCAN_CWD = '/scan';
const BROWSER_SCAN_OUTPUT_ROOT = `${BROWSER_SCAN_CWD}/blueprints`;
const BROWSER_SCAN_GLOB = DEFAULT_SCAN_GLOB;

/** Analysis filesystem that can hand back the YAML the writers produced. */
export type ScanFileSystemPort = AnalysisFileSystemPort & {
  collectWrittenYamlFiles: (outputRoot: string) => Array<{ name: string; content: string }>;
};

export type BrowserAnalysisResult = {
  yamlFiles: Array<{ name: string; content: string }>;
  contextName: string;
  gitStatus: BrowserGitHistoryStatus;
};

export type BrowserAnalysisDeps = {
  parser: CodebaseParserPort;
  fileSystem: ScanFileSystemPort;
  logger: LoggerPort;
};

type BrowserBlueprintConfig = {
  context?: unknown;
  ignore?: unknown;
  include?: unknown;
  rollupModules?: unknown;
  systems?: unknown;
  systemName?: unknown;
};

function readBrowserBlueprintConfig(fileSystem: ScanFileSystemPort): BrowserBlueprintConfig {
  try {
    const raw = fileSystem.readText(`${BROWSER_SCAN_CWD}/blueprint.config.json`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as BrowserBlueprintConfig)
      : {};
  } catch {
    return {};
  }
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/**
 * Runs the shared analyzer over pre-walked sources. Adapters are injected by the
 * caller (worker entry or store) so this stays free of browser infrastructure.
 * Mirrors the CLI: ForensicAnalyzer metrics (when git history is present), then
 * CodebaseAnalyzer, then IacAnalyzer for Terraform/Pulumi.
 */
export async function runBrowserAnalysis(args: {
  directoryName: string;
  deps: BrowserAnalysisDeps;
  signal?: AbortSignal;
  forensicsByPath?: ReadonlyMap<string, FileMetrics>;
  gitStatus?: BrowserGitHistoryStatus;
  source?: SourceProvenance;
}): Promise<BrowserAnalysisResult> {
  const config = readBrowserBlueprintConfig(args.deps.fileSystem);
  const contextName = slugifyWorkspaceName(
    typeof config.context === 'string' && config.context.trim().length > 0
      ? config.context
      : args.directoryName
  );
  const analyzer = new CodebaseAnalyzer({
    parser: args.deps.parser,
    fileSystem: args.deps.fileSystem,
    logger: args.deps.logger,
    analysisOptions: {
      ignore: stringArray(config.ignore),
      include: stringArray(config.include),
      rollupModules: typeof config.rollupModules === 'boolean' ? config.rollupModules : false,
      systems: stringArray(config.systems),
      ...(typeof config.systemName === 'string' && config.systemName.trim().length > 0
        ? { systemName: config.systemName.trim() }
        : {}),
    },
  });

  const discoveredSystems = await analyzer.runAnalysis(
    contextName,
    BROWSER_SCAN_OUTPUT_ROOT,
    BROWSER_SCAN_GLOB,
    args.signal,
    {
      ...(args.forensicsByPath && args.forensicsByPath.size > 0
        ? { forensicsByPath: args.forensicsByPath }
        : {}),
      ...(args.source ? { source: args.source } : {}),
    }
  );

  const iacAnalyzer = new IacAnalyzer({
    fileSystem: args.deps.fileSystem,
    logger: args.deps.logger,
    parser: args.deps.parser,
  });
  await iacAnalyzer.run(contextName, BROWSER_SCAN_OUTPUT_ROOT, {
    scanRoot: BROWSER_SCAN_CWD,
    signal: args.signal,
    discoveredSystems,
    ...(args.source ? { source: args.source } : {}),
  });

  return {
    contextName,
    yamlFiles: args.deps.fileSystem.collectWrittenYamlFiles(BROWSER_SCAN_OUTPUT_ROOT),
    gitStatus: args.gitStatus ?? 'missing',
  };
}
