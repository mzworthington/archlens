import { CancellationError } from '@archlens/analysis/cancellation';
import type { LoggerPort } from '@archlens/analysis/ports';
import {
  collectBrowserFileMetrics,
  type BrowserScanComplexity,
} from '../../application/analysis/collectBrowserFileMetrics';
import { createBrowserAnalysisDeps } from './createBrowserAnalysisDeps';
import type { LiteScanSourceFile } from '../../application/analysis/liteScanTypes';
import type { BrowserAnalysisCommand, BrowserAnalysisResponse } from './browserAnalysisProtocol';
import {
  runBrowserAnalysis,
  type BrowserAnalysisResult,
} from '../../application/analysis/runBrowserAnalysis';
import { loadBrowserGitHistory, type BrowserGitHistoryResult } from './isomorphicGitHistory';

/** Minimal slice of Worker used here, so tests can supply a fake. */
export type AnalysisWorkerLike = {
  postMessage: (message: BrowserAnalysisCommand) => void;
  terminate: () => void;
  onmessage: ((event: MessageEvent<BrowserAnalysisResponse>) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
};

export type AnalysisWorkerFactory = () => AnalysisWorkerLike;

const defaultWorkerFactory: AnalysisWorkerFactory = () =>
  new Worker(new URL('./browserAnalysis.worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as AnalysisWorkerLike;

function canUseWorker(): boolean {
  return import.meta.env.MODE !== 'test' && typeof Worker !== 'undefined';
}

export type RunBrowserAnalysisWorkerArgs = {
  sources: readonly LiteScanSourceFile[];
  directoryName: string;
  rootHandle?: FileSystemDirectoryHandle;
  logger?: LoggerPort;
  signal?: AbortSignal;
  complexity?: BrowserScanComplexity;
  /** @internal Test seam. */
  createWorker?: AnalysisWorkerFactory;
  /** Called with the live worker so a session can terminate it. */
  onWorker?: (worker: AnalysisWorkerLike) => void;
};

function forwardWorkerLog(
  logger: LoggerPort | undefined,
  data: Extract<BrowserAnalysisResponse, { type: 'log' }>
): void {
  if (!logger) return;
  switch (data.level) {
    case 'info':
      logger.info(data.message, data.context);
      return;
    case 'warn':
      logger.warn(data.message, data.context);
      return;
    case 'error':
      logger.error(data.message, data.context);
      return;
    default: {
      const _exhaustive: never = data.level;
      void _exhaustive;
    }
  }
}

async function executeBrowserAnalysis(args: {
  sources: readonly LiteScanSourceFile[];
  directoryName: string;
  rootHandle?: FileSystemDirectoryHandle;
  logger?: LoggerPort;
  signal?: AbortSignal;
  complexity?: BrowserScanComplexity;
}): Promise<BrowserAnalysisResult> {
  const git: BrowserGitHistoryResult = args.rootHandle
    ? await loadBrowserGitHistory(args.rootHandle, { signal: args.signal })
    : { status: 'missing', commits: [] };
  const forensicsByPath = await collectBrowserFileMetrics({
    sources: args.sources,
    commits: git.commits,
    signal: args.signal,
    complexity: args.complexity,
  });
  return runBrowserAnalysis({
    directoryName: args.directoryName,
    deps: createBrowserAnalysisDeps({ sources: args.sources, logger: args.logger }),
    signal: args.signal,
    forensicsByPath,
    gitStatus: git.status,
    source: git.source,
  });
}

export function runBrowserAnalysisWorker(
  args: RunBrowserAnalysisWorkerArgs
): Promise<BrowserAnalysisResult> {
  const createWorker = args.createWorker ?? defaultWorkerFactory;
  if (!args.createWorker && !canUseWorker()) {
    return executeBrowserAnalysis(args);
  }

  return new Promise((resolve, reject) => {
    const worker = createWorker();
    args.onWorker?.(worker);
    let settled = false;

    const finish = (settle: () => void) => {
      if (settled) return;
      settled = true;
      args.signal?.removeEventListener('abort', onAbort);
      worker.terminate();
      settle();
    };

    function onAbort() {
      worker.postMessage({ type: 'cancel' });
      finish(() => reject(new CancellationError('Scan cancelled.')));
    }

    if (args.signal?.aborted) {
      worker.terminate();
      reject(new CancellationError('Scan cancelled.'));
      return;
    }
    args.signal?.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = (event: MessageEvent<BrowserAnalysisResponse>) => {
      const data = event.data;
      if (data.type === 'log') {
        forwardWorkerLog(args.logger, data);
        return;
      }
      if (data.type === 'result') {
        finish(() =>
          resolve({
            yamlFiles: data.yamlFiles,
            contextName: data.contextName,
            gitStatus: data.gitStatus,
          })
        );
        return;
      }
      finish(() =>
        reject(data.cancelled ? new CancellationError(data.message) : new Error(data.message))
      );
    };

    worker.onerror = event => {
      finish(() => reject(new Error(event.message || 'Browser analysis worker failed.')));
    };

    worker.postMessage({
      type: 'scan',
      sources: args.sources,
      directoryName: args.directoryName,
      rootHandle: args.rootHandle,
      complexity: args.complexity,
    });
  });
}
