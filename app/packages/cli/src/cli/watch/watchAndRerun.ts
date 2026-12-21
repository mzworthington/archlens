import chokidar, { type FSWatcher } from 'chokidar';
import pc from 'picocolors';
import { DEFAULT_BLUEPRINTS_DIR } from '@archlens/core';
import { buildWatchIgnorePatterns, createDebouncer, type WatchModeOptions } from './watchMode';
import type { ArchlensCliPlan } from '../help/flagCatalog';
import { isCancellationError } from '@archlens/analysis/cancellation';

export interface WatchRunCancellation {
  signal: AbortSignal;
  install: () => () => void;
}

export interface WatchExecuteRunOptions {
  headlessUi: boolean;
  watchMode?: boolean;
  cancellation?: WatchRunCancellation;
  suppressExitOnCancel?: boolean;
}

export interface WatchAndRerunDeps<TState extends { outputDir: string } = { outputDir: string }> {
  watch?: (scanRoot: string, ignored: string[]) => FSWatcher;
  log?: (message: string) => void;
  onExit?: (code: number) => never;
  resolveState?: (plan: ArchlensCliPlan, opts: { interactive: boolean }) => Promise<TState>;
  executeRun?: (state: TState, options: WatchExecuteRunOptions) => Promise<void>;
}

export async function watchAndRerun<TState extends { outputDir: string } = { outputDir: string }>(
  plan: ArchlensCliPlan,
  options: WatchModeOptions,
  deps: WatchAndRerunDeps<TState> = {}
): Promise<never> {
  const log = deps.log ?? console.log;
  const exit = deps.onExit ?? ((code: number) => process.exit(code));
  const watch =
    deps.watch ??
    ((scanRoot, ignored) => chokidar.watch(scanRoot, { ignored, ignoreInitial: true }));
  const resolveState = deps.resolveState;
  const executeRun = deps.executeRun;
  if (!resolveState || !executeRun) {
    throw new Error('watchAndRerun requires resolveState and executeRun callbacks');
  }

  const interactiveFirstRun = !plan.isHeadless;
  const state = await resolveState(plan, { interactive: interactiveFirstRun });
  await executeRun(state, {
    headlessUi: plan.isHeadless || !interactiveFirstRun,
    watchMode: false,
  });

  const ignored = buildWatchIgnorePatterns(options.scanRoot, state.outputDir);
  const watcher = watch(options.scanRoot, ignored);

  let stopping = false;
  let inFlightPromise: Promise<void> | null = null;
  let abortInFlight: AbortController | undefined;

  const onSigint = () => {
    if (stopping) {
      exit(130);
    }
    log(pc.yellow('\nStopping watch mode.'));
    stop(0);
  };

  const stop = (code = 0) => {
    if (stopping) return;
    stopping = true;
    process.off('SIGINT', onSigint);
    debouncer.cancel();
    abortInFlight?.abort();
    void watcher.close().finally(() => exit(code));
  };

  const debouncer = createDebouncer(async () => {
    if (stopping) return;

    while (inFlightPromise) {
      abortInFlight?.abort();
      await inFlightPromise;
    }
    if (stopping) return;

    log(pc.cyan('Change detected → re-running analysis…'));

    const controller = new AbortController();
    abortInFlight = controller;
    const cancellation = {
      signal: controller.signal,
      install: () => () => undefined,
    };

    const runPromise = (async () => {
      try {
        await executeRun(state, {
          headlessUi: true,
          watchMode: true,
          cancellation,
          suppressExitOnCancel: true,
        });
        if (!stopping) {
          log(pc.dim('Watching for changes… (Ctrl+C to stop)'));
        }
      } catch (error) {
        if (!isCancellationError(error)) {
          log(
            pc.red(`Watch rerun failed: ${error instanceof Error ? error.message : String(error)}`)
          );
        }
      } finally {
        if (inFlightPromise === runPromise) {
          inFlightPromise = null;
        }
      }
    })();

    inFlightPromise = runPromise;
    await runPromise;
  }, options.debounceMs);

  process.on('SIGINT', onSigint);
  watcher.on('all', () => debouncer.schedule());
  watcher.on('error', error => {
    log(pc.red(`Watch error: ${error instanceof Error ? error.message : String(error)}`));
  });

  log(pc.dim('Watching for changes… (Ctrl+C to stop)'));

  await new Promise<void>(() => {});

  throw new Error('unreachable');
}

export function resolveWatchOptions(plan: ArchlensCliPlan): WatchModeOptions {
  const outputDir =
    plan.architecture.outputDir || process.env.ARCHLENS_OUTPUT_DIR || DEFAULT_BLUEPRINTS_DIR;
  return {
    scanRoot: process.cwd(),
    outputDir,
    debounceMs: plan.watchDebounceMs,
  };
}
