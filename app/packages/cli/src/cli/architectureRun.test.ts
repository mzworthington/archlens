import { describe, expect, it, vi, beforeEach } from 'vitest';
import { CancellationError } from '@archlens/analysis/cancellation';
import { parseArchlensArgv } from './parseArchlensArgv';
import { executeArchitectureRun, resolveArchitectureState } from './architectureRun';

const mockCollectFileMetrics = vi.fn();
const mockDispose = vi.fn();

vi.mock('../forensics/collectFileMetrics', () => ({
  collectFileMetrics: (...args: unknown[]) => mockCollectFileMetrics(...args),
}));

vi.mock('@archlens/analysis/tree-sitter-extract', async importOriginal => {
  const actual = await importOriginal<typeof import('@archlens/analysis/tree-sitter-extract')>();
  return {
    ...actual,
    TreeSitterScanCache: class {
      dispose = mockDispose;
    },
  };
});

describe('resolveArchitectureState', () => {
  it('defaults the scan output directory to .archlens/blueprints', async () => {
    const plan = parseArchlensArgv(['scan']);
    const state = await resolveArchitectureState(plan, { interactive: false });
    expect(state.outputDir).toBe('.archlens/blueprints');
  });
});

describe('executeArchitectureRun', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('passes AbortSignal into forensics, preserves CancellationError, and always disposes scanCache', async () => {
    const plan = parseArchlensArgv(['scan', '--headless']);
    const state = await resolveArchitectureState(plan, { interactive: false });
    state.plan.runGitForensics = true;

    const controller = new AbortController();
    mockCollectFileMetrics.mockImplementation(async (_git, _cwd, signal: AbortSignal) => {
      expect(signal).toBe(controller.signal);
      throw new CancellationError('cancelled in forensics');
    });

    await expect(
      executeArchitectureRun(state, {
        headlessUi: true,
        suppressExitOnCancel: true,
        cancellation: {
          signal: controller.signal,
          install: () => () => undefined,
        },
      })
    ).rejects.toBeInstanceOf(CancellationError);

    expect(mockCollectFileMetrics).toHaveBeenCalledTimes(1);
    expect(mockDispose).toHaveBeenCalledTimes(1);
  });
});
