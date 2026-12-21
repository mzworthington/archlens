import { EventEmitter } from 'node:events';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { watchAndRerun, resolveWatchOptions } from './watchAndRerun';
import { parseArchlensArgv } from '../parseArchlensArgv';
import type { ResolvedArchitectureState } from '../architectureRun';
import { DEFAULT_ANALYSIS_OPTIONS } from '@archlens/analysis/options';

class FakeWatcher extends EventEmitter {
  close = vi.fn(async () => undefined);
}

function frozenState(outputDir = 'blueprints'): ResolvedArchitectureState {
  return {
    plan: parseArchlensArgv(['--headless', '--output=' + outputDir]),
    parserType: 'tree-sitter',
    globPattern: '**/*.ts',
    outputDir,
    contextName: 'blueprint',
    systemName: undefined,
    rollupModules: false,
    cliIgnores: [],
    cliSystems: undefined,
    fileConfig: { ...DEFAULT_ANALYSIS_OPTIONS, configPath: undefined },
  };
}

describe('resolveWatchOptions', () => {
  it('reads output dir and debounce from plan', () => {
    const plan = parseArchlensArgv([
      '--headless',
      '--watch',
      '--watch-debounce=250',
      '--output=diagrams',
    ]);
    const options = resolveWatchOptions(plan);
    expect(options.outputDir).toBe('diagrams');
    expect(options.debounceMs).toBe(250);
    expect(options.scanRoot).toBe(process.cwd());
  });

  it('defaults the watch output directory to .archlens/blueprints', () => {
    const plan = parseArchlensArgv(['--headless', '--watch']);
    expect(resolveWatchOptions(plan).outputDir).toBe('.archlens/blueprints');
  });
});

describe('watchAndRerun', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs once then reruns on watcher events with frozen state', async () => {
    const watcher = new FakeWatcher();
    const logs: string[] = [];
    const resolveState = vi.fn(async () => frozenState());
    const executeRun = vi.fn(async () => undefined);

    const plan = parseArchlensArgv(['--headless', '--watch', '--output=blueprints']);

    const runPromise = watchAndRerun(
      plan,
      { scanRoot: '/repo', outputDir: 'blueprints', debounceMs: 100 },
      {
        watch: () => watcher as unknown as import('chokidar').FSWatcher,
        log: message => logs.push(message),
        resolveState,
        executeRun,
      }
    );

    await vi.waitFor(() => expect(executeRun).toHaveBeenCalledTimes(1));
    expect(resolveState).toHaveBeenCalledTimes(1);

    const frozen = resolveState.mock.results[0]!.value;
    await frozen;

    watcher.emit('all', 'change', '/repo/src/foo.ts');
    await vi.advanceTimersByTimeAsync(100);
    await vi.waitFor(() => expect(executeRun).toHaveBeenCalledTimes(2));

    const secondCallState = executeRun.mock.calls[1]![0];
    expect(secondCallState.outputDir).toBe('blueprints');
    expect(executeRun.mock.calls[1]![1]).toMatchObject({
      headlessUi: true,
      watchMode: true,
      suppressExitOnCancel: true,
    });

    expect(logs.some(line => line.includes('Watching for changes'))).toBe(true);
    expect(logs.some(line => line.includes('Change detected'))).toBe(true);

    void runPromise;
  });

  it('passes output dir into watch ignore patterns via frozen state', async () => {
    const watcher = new FakeWatcher();
    const watch = vi.fn(() => watcher as unknown as import('chokidar').FSWatcher);
    const state = frozenState('custom-out');

    void watchAndRerun(
      parseArchlensArgv(['--headless', '--watch', '--output=custom-out']),
      { scanRoot: '/repo', outputDir: 'custom-out', debounceMs: 500 },
      {
        watch,
        log: () => undefined,
        resolveState: async () => state,
        executeRun: async () => undefined,
      }
    );

    await vi.waitFor(() => expect(watch).toHaveBeenCalled());
    const ignored = watch.mock.calls[0]![1] as string[];
    expect(ignored).toContain('custom-out/**');
  });

  it('awaits aborted in-flight executeRun before starting the next run and removes SIGINT listener on stop', async () => {
    const watcher = new FakeWatcher();
    const state = frozenState();
    const order: string[] = [];
    let releaseSecondRun: (() => void) | null = null;
    let callCount = 0;

    const executeRun = vi.fn(async (_s, opts) => {
      callCount += 1;
      const myCall = callCount;
      order.push(`start-${myCall}`);
      if (myCall === 2) {
        await new Promise<void>(resolve => {
          opts.cancellation?.signal.addEventListener('abort', () => {
            order.push(`aborted-${myCall}`);
          });
          releaseSecondRun = () => {
            order.push(`end-${myCall}`);
            resolve();
          };
        });
      } else {
        order.push(`end-${myCall}`);
      }
    });

    const onExit = vi.fn((() => undefined) as unknown as (code: number) => never);
    const sigintCountBefore = process.listenerCount('SIGINT');

    void watchAndRerun(
      parseArchlensArgv(['--headless', '--watch', '--output=blueprints']),
      { scanRoot: '/repo', outputDir: 'blueprints', debounceMs: 50 },
      {
        watch: () => watcher as unknown as import('chokidar').FSWatcher,
        log: () => undefined,
        onExit,
        resolveState: async () => state,
        executeRun,
      }
    );

    await vi.waitFor(() => expect(executeRun).toHaveBeenCalledTimes(1));
    expect(process.listenerCount('SIGINT')).toBe(sigintCountBefore + 1);

    // Start run 2 (stays in-flight)
    watcher.emit('all', 'change', '/repo/src/a.ts');
    await vi.advanceTimersByTimeAsync(50);
    await vi.waitFor(() => expect(executeRun).toHaveBeenCalledTimes(2));

    // Trigger run 3 while run 2 is still in-flight
    watcher.emit('all', 'change', '/repo/src/b.ts');
    await vi.advanceTimersByTimeAsync(50);

    // Run 3 must NOT start until run 2 resolves
    expect(order).toEqual(['start-1', 'end-1', 'start-2', 'aborted-2']);
    expect(executeRun).toHaveBeenCalledTimes(2);

    releaseSecondRun!();
    await vi.waitFor(() => expect(executeRun).toHaveBeenCalledTimes(3));
    expect(order).toEqual([
      'start-1',
      'end-1',
      'start-2',
      'aborted-2',
      'end-2',
      'start-3',
      'end-3',
    ]);

    // Emit SIGINT to stop and verify listener is removed
    const listeners = process.listeners('SIGINT');
    const latestListener = listeners[listeners.length - 1]!;
    latestListener('SIGINT');
    await vi.waitFor(() => expect(onExit).toHaveBeenCalledWith(0));
    expect(process.listenerCount('SIGINT')).toBe(sigintCountBefore);
  });

  it('serializes rerun queuing when two debounced triggers wait on the same in-flight run', async () => {
    const watcher = new FakeWatcher();
    const state = frozenState();
    let activeRuns = 0;
    let maxConcurrentRuns = 0;
    const resolvers: Array<() => void> = [];
    let callCount = 0;

    const executeRun = vi.fn(async () => {
      callCount += 1;
      const myCall = callCount;
      activeRuns += 1;
      maxConcurrentRuns = Math.max(maxConcurrentRuns, activeRuns);
      if (myCall >= 2) {
        await new Promise<void>(resolve => {
          resolvers.push(resolve);
        });
      }
      activeRuns -= 1;
    });

    void watchAndRerun(
      parseArchlensArgv(['--headless', '--watch', '--output=blueprints']),
      { scanRoot: '/repo', outputDir: 'blueprints', debounceMs: 50 },
      {
        watch: () => watcher as unknown as import('chokidar').FSWatcher,
        log: () => undefined,
        resolveState: async () => state,
        executeRun,
      }
    );

    await vi.waitFor(() => expect(executeRun).toHaveBeenCalledTimes(1));

    // Trigger run 2
    watcher.emit('all', 'change', '/repo/src/a.ts');
    await vi.advanceTimersByTimeAsync(50);
    await vi.waitFor(() => expect(executeRun).toHaveBeenCalledTimes(2));

    // Trigger 3 while run 2 is in-flight
    watcher.emit('all', 'change', '/repo/src/b.ts');
    await vi.advanceTimersByTimeAsync(50);

    // Trigger 4 while run 2 is still in-flight
    watcher.emit('all', 'change', '/repo/src/c.ts');
    await vi.advanceTimersByTimeAsync(50);

    // Finish run 2: only ONE of trigger 3 or 4 may start, never both concurrently
    resolvers.shift()!();
    await vi.waitFor(() => expect(executeRun).toHaveBeenCalledTimes(3));
    expect(maxConcurrentRuns).toBe(1);
    expect(executeRun).toHaveBeenCalledTimes(3);

    // Finish run 3 -> run 4 starts
    resolvers.shift()!();
    await vi.waitFor(() => expect(executeRun).toHaveBeenCalledTimes(4));
    expect(maxConcurrentRuns).toBe(1);

    resolvers.shift()!();
  });
});
