import { describe, it, expect, vi } from 'vitest';
import git from 'isomorphic-git';
import { parseSchemaFromYaml } from '@archlens/core';
import { isCancellationError } from '@archlens/analysis/cancellation';
import { runBrowserAnalysisWorker, type AnalysisWorkerLike } from './runBrowserAnalysisWorker';
import type { BrowserAnalysisCommand, BrowserAnalysisResponse } from './browserAnalysisProtocol';

function createFakeWorker() {
  const posted: BrowserAnalysisCommand[] = [];
  const worker: AnalysisWorkerLike & { terminated: boolean } = {
    terminated: false,
    posted,
    postMessage: (message: BrowserAnalysisCommand) => {
      posted.push(message);
    },
    terminate: () => {
      worker.terminated = true;
    },
    onmessage: null,
    onerror: null,
  } as AnalysisWorkerLike & { terminated: boolean; posted: BrowserAnalysisCommand[] };

  const emit = (data: BrowserAnalysisResponse) => {
    worker.onmessage?.({ data } as MessageEvent<BrowserAnalysisResponse>);
  };

  return { worker, posted, emit };
}

const sources = [{ relativePath: 'src/a.ts', content: 'export const a = 1;\n' }];

function dir(name: string, entries: Array<[string, FileSystemHandle]>): FileSystemDirectoryHandle {
  const handle = {
    kind: 'directory' as const,
    name,
    async getDirectoryHandle(child: string) {
      const found = entries.find(([n, h]) => n === child && h.kind === 'directory');
      if (!found) throw new Error('not found');
      return found[1] as FileSystemDirectoryHandle;
    },
    async getFileHandle() {
      throw new Error('not found');
    },
  };
  return handle as unknown as FileSystemDirectoryHandle;
}

describe('runBrowserAnalysisWorker', () => {
  it('resolves with the worker result and terminates the worker', async () => {
    const { worker, posted, emit } = createFakeWorker();

    const promise = runBrowserAnalysisWorker({
      sources,
      directoryName: 'demo-repo',
      createWorker: () => worker,
    });

    expect(posted[0]).toMatchObject({ type: 'scan', directoryName: 'demo-repo' });
    emit({
      type: 'result',
      contextName: 'demo-repo',
      yamlFiles: [{ name: 'demo-repo/context.yaml', content: 'level: context\n' }],
      gitStatus: 'missing',
    });

    await expect(promise).resolves.toEqual({
      contextName: 'demo-repo',
      yamlFiles: [{ name: 'demo-repo/context.yaml', content: 'level: context\n' }],
      gitStatus: 'missing',
    });
    expect(worker.terminated).toBe(true);
  });

  it('asks the worker to score complexity from the syntax tree', async () => {
    const { worker, posted, emit } = createFakeWorker();

    const promise = runBrowserAnalysisWorker({
      sources,
      directoryName: 'demo-repo',
      complexity: 'syntax-tree',
      createWorker: () => worker,
    });

    expect(posted[0]).toMatchObject({ type: 'scan', complexity: 'syntax-tree' });
    emit({
      type: 'result',
      contextName: 'demo-repo',
      yamlFiles: [],
      gitStatus: 'missing',
    });
    await promise;
  });

  it('forwards worker log records to the caller logger', async () => {
    const { worker, emit } = createFakeWorker();
    const info = vi.fn();
    const warn = vi.fn();
    const error = vi.fn();

    const promise = runBrowserAnalysisWorker({
      sources,
      directoryName: 'demo-repo',
      logger: { info, warn, error },
      createWorker: () => worker,
    });

    emit({ type: 'log', level: 'info', message: 'started' });
    emit({ type: 'log', level: 'warn', message: 'partial parse', context: { failed: 2 } });
    emit({ type: 'log', level: 'error', message: 'boom', context: { code: 1 } });
    emit({ type: 'result', contextName: 'demo-repo', yamlFiles: [], gitStatus: 'missing' });
    await promise;

    expect(info).toHaveBeenCalledWith('started', undefined);
    expect(warn).toHaveBeenCalledWith('partial parse', { failed: 2 });
    expect(error).toHaveBeenCalledWith('boom', { code: 1 });
  });

  it('cancels the worker when the scan is aborted', async () => {
    const { worker, posted } = createFakeWorker();
    const controller = new AbortController();

    const promise = runBrowserAnalysisWorker({
      sources,
      directoryName: 'demo-repo',
      signal: controller.signal,
      createWorker: () => worker,
    });

    controller.abort();

    await expect(promise).rejects.toSatisfy(isCancellationError);
    expect(posted.some(message => message.type === 'cancel')).toBe(true);
    expect(worker.terminated).toBe(true);
  });

  it('rejects when the worker reports a failure', async () => {
    const { worker, emit } = createFakeWorker();

    const promise = runBrowserAnalysisWorker({
      sources,
      directoryName: 'demo-repo',
      createWorker: () => worker,
    });

    emit({ type: 'error', message: 'boom', cancelled: false });

    await expect(promise).rejects.toHaveProperty('message', 'boom');
    expect(worker.terminated).toBe(true);
  });

  it('stamps git origin onto YAML when the scan root has a checkout', async () => {
    const log = vi.spyOn(git, 'log').mockResolvedValue([]);
    const remotes = vi
      .spyOn(git, 'listRemotes')
      .mockResolvedValue([
        { remote: 'origin', url: 'https://github.com/mzworthington/RoMini.git' },
      ]);
    const branch = vi.spyOn(git, 'currentBranch').mockResolvedValue('main');
    const head = vi.spyOn(git, 'resolveRef').mockResolvedValue('abc123');
    try {
      const result = await runBrowserAnalysisWorker({
        sources,
        directoryName: 'romini',
        rootHandle: dir('romini', [['.git', dir('.git', [])]]),
      });
      const schemas = result.yamlFiles.map(file => parseSchemaFromYaml(file.content));
      expect(
        schemas.some(
          schema => schema.source?.remoteUrl === 'https://github.com/mzworthington/RoMini'
        )
      ).toBe(true);
    } finally {
      log.mockRestore();
      remotes.mockRestore();
      branch.mockRestore();
      head.mockRestore();
    }
  });
});
