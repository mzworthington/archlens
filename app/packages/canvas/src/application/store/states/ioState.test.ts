import { describe, it, expect, beforeEach, vi } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import * as zipSourceWalker from '../../../infrastructure/analysis/zipSourceWalker';
import git, { type ReadCommitResult } from 'isomorphic-git';
import type { WorkspaceCatalogEntry } from '@archlens/core';
import { useBlueprintStore } from '../store';
import type { WorkspacePort } from '../../../core';
import { db } from '../../../infrastructure/db/db';
import { dexieWorkingCopyAdapter } from '../../../infrastructure/db/dexieWorkingCopyAdapter';
import { SAMPLES_CONTEXT_PATH } from '../samplesWorkspace';
import * as sampleWorkspaceLoader from '../../../infrastructure/fileSystem/sampleWorkspaceLoader';
import * as bundledSampleWorkspace from '../../../infrastructure/fileSystem/bundledSampleWorkspace';
import { resetWorkspaceOpenSessionForTests } from '../workspaceOpenSession';
import { readBlankCanvasSession } from './ioState/blankCanvasSession';

const HOT_SOURCE = `
          export function run(x: number) {
            if (x > 1) {
              for (const n of [1, 2, 3]) {
                if (n) return n;
              }
            }
            while (x) {
              if (x < 0) break;
              x -= 1;
            }
            return x;
          }
        `;

function stubGitHotspotDirectory() {
  const log = vi
    .spyOn(git, 'log')
    .mockResolvedValue([
      mockGitLogCommit({ oid: '1', parent: ['0'], email: 'a@ex.com', path: 'src/hot.ts' }),
      mockGitLogCommit({ oid: '2', parent: ['1'], email: 'b@ex.com', path: 'src/hot.ts' }),
      mockGitLogCommit({ oid: '3', parent: ['2'], email: 'c@ex.com', path: 'src/hot.ts' }),
    ]);

  const makeFileHandle = (name: string, content: string) => ({
    kind: 'file',
    name,
    getFile: async () => new File([content], name),
  });
  const srcHandle = {
    kind: 'directory',
    name: 'src',
    async *[Symbol.asyncIterator]() {
      yield ['hot.ts', makeFileHandle('hot.ts', HOT_SOURCE)];
      yield ['cold.ts', makeFileHandle('cold.ts', 'export const n = 1;\n')];
    },
  };
  const gitDir = {
    kind: 'directory',
    name: '.git',
    async *[Symbol.asyncIterator]() {},
  };
  const rootHandle = {
    kind: 'directory',
    name: 'git-repo',
    async *[Symbol.asyncIterator]() {
      yield ['src', srcHandle];
    },
    async getDirectoryHandle(name: string) {
      if (name === '.git') return gitDir;
      throw new Error('not found');
    },
    async getFileHandle() {
      throw new Error('not found');
    },
  };

  Object.defineProperty(window, 'showDirectoryPicker', {
    configurable: true,
    value: vi.fn(async () => rootHandle),
  });

  return log;
}

function hotspotClassifiedNodes() {
  return useBlueprintStore
    .getState()
    .loadedSystems.flatMap(system =>
      system.schema.nodes.filter(node => node.forensics?.classifications?.includes('hotspot'))
    );
}

function mockGitLogCommit(args: {
  oid: string;
  parent: string[];
  email: string;
  path: string;
}): ReadCommitResult {
  const timestamp = Math.floor(Date.now() / 1000);
  return {
    oid: args.oid,
    payload: '',
    commit: {
      message: 'scan',
      tree: '0'.repeat(40),
      parent: args.parent,
      changes: [['n', 'o', args.path]],
      author: {
        name: 'dev',
        email: args.email,
        timestamp,
        timezoneOffset: 0,
      },
      committer: {
        name: 'dev',
        email: args.email,
        timestamp,
        timezoneOffset: 0,
      },
    },
  };
}

describe('ioState Actions & State Management', () => {
  const v3Version = 'https://archlens.dev/schemas/v4/blueprint.schema.json';

  const mockFiles: Record<string, string> = {
    'blueprint.yaml': `
version: ${v3Version}
level: context
metadata:
  entityRef: root
  name: Root Context
nodes:
  - entityRef: root/web-app
    type: web-app
    name: Web App
dependencies: []
`,
    'web/container.yaml': `
version: ${v3Version}
level: container
metadata:
  entityRef: root/web-app
  name: Web Containers
nodes:
  - entityRef: root/web-app/controller
    type: component
    name: API Controller
dependencies: []
`,
  };

  const mockWorkspacePort: WorkspacePort = {
    selectDirectory: async () => true,
    readFile: async (path: string) => {
      if (mockFiles[path]) return mockFiles[path];
      throw new Error(`File not found: ${path}`);
    },
    writeFile: async (path: string, content: string) => {
      mockFiles[path] = content;
      return true;
    },
    getDirectoryName: () => 'MockWorkspace',
    hasPermission: async () => true,
    readDirectoryFiles: async () => {
      return Object.entries(mockFiles)
        .filter(([path]) => path.endsWith('.yaml') || path.endsWith('.yml'))
        .map(([path, content]) => ({ name: path, content }));
    },
  };

  beforeEach(async () => {
    resetWorkspaceOpenSessionForTests();
    delete mockFiles['another-system.yaml'];
    await db.originalNodes.clear();
    await db.workingNodes.clear();
    await db.originalDependencies.clear();
    await db.workingDependencies.clear();
    useBlueprintStore.setState({
      workspacePort: mockWorkspacePort,
      folderWorkspacePort: mockWorkspacePort,
      workingCopyPort: dexieWorkingCopyAdapter,
      currentFilePath: 'blueprint.yaml',
      isWorkspaceOpen: false,
      isSampleWorkspace: false,
      workspaceName: '',
      lastError: null,
      notification: null,
    });
  });

  it('should open workspace, read blueprint.yaml and mark workspace as open', async () => {
    const store = useBlueprintStore.getState();
    const success = await store.openWorkspaceDirectory();

    expect(success).toBe(true);
    const updatedState = useBlueprintStore.getState();
    expect(updatedState.isWorkspaceOpen).toBe(true);
    expect(updatedState.isSampleWorkspace).toBe(false);
    expect(updatedState.workspaceName).toBe('MockWorkspace');
    expect(updatedState.currentFilePath).toBe('blueprint.yaml');
    expect(updatedState.schema.name).toBe('Root Context');
    expect(updatedState.schema.level).toBe('context');
    expect(updatedState.nodes).toHaveLength(1);
    expect(updatedState.schemaVersionWarning).toBeNull();
    expect(useBlueprintStore.getState().notification).toBeNull();
  });

  it('runs browser repo scan from a mocked source directory and opens generated blueprints', async () => {
    const makeFileHandle = (name: string, content: string) => ({
      kind: 'file',
      name,
      getFile: async () => new File([content], name),
    });
    const srcHandle = {
      kind: 'directory',
      name: 'src',
      async *[Symbol.asyncIterator]() {
        yield ['index.ts', makeFileHandle('index.ts', "import { service } from './service';\n")];
        yield ['service.ts', makeFileHandle('service.ts', 'export const service = 1;\n')];
      },
    };
    const rootHandle = {
      kind: 'directory',
      name: 'demo-repo',
      async *[Symbol.asyncIterator]() {
        yield ['package.json', makeFileHandle('package.json', '{"name":"demo-repo"}')];
        yield ['src', srcHandle];
      },
    };

    Object.defineProperty(window, 'showDirectoryPicker', {
      configurable: true,
      value: vi.fn(async () => rootHandle),
    });

    const opened = await useBlueprintStore.getState().openBrowserLiteScan();

    const state = useBlueprintStore.getState();
    expect(opened, state.lastError ?? 'openBrowserLiteScan returned false').toBe(true);
    expect(state.isWorkspaceOpen).toBe(true);
    expect(state.isSampleWorkspace).toBe(false);
    expect(state.isBrowserLiteWorkspace).toBe(true);
    expect(state.browserLiteBannerOpen).toBe(true);
    expect(state.workspaceName).toBe('demo-repo');
    expect(state.schema.level).toBe('context');
    expect(state.workspaceCatalog.some(entry => entry.path.endsWith('context.yaml'))).toBe(true);
    expect(state.notification?.title).toBe('Browser scan ready');
    expect(state.notification?.message).toMatch(/no git history/i);
    expect(state.notification?.actions?.map(a => a.label)).toEqual([
      'Copy install command',
      'Copy scan command',
    ]);
    expect(state.isMemoryScanWorkspace).toBe(true);
    expect(state.isScanMapPersistOpen).toBe(true);
    expect(state.workspacePort).not.toBe(state.folderWorkspacePort);
    expect(state.liteScanProgress).toBeNull();
  });

  it('attaches TraceLens git hotspots when the picked folder has git history', async () => {
    const log = stubGitHotspotDirectory();

    try {
      const opened = await useBlueprintStore.getState().openBrowserLiteScan();
      const state = useBlueprintStore.getState();
      expect(opened, state.lastError ?? 'openBrowserLiteScan returned false').toBe(true);
      expect(state.browserScanGit).toBe('included');
      expect(state.notification?.message).toMatch(/TraceLens git hotspots are included/i);
      expect(hotspotClassifiedNodes().length).toBeGreaterThan(0);
    } finally {
      log.mockRestore();
    }
  });

  it('attaches TraceLens git hotspots when an in-tab CLI scan finishes', async () => {
    const log = stubGitHotspotDirectory();

    try {
      const opened = await useBlueprintStore.getState().openInTabCliScan();
      const state = useBlueprintStore.getState();
      expect(opened, state.lastError ?? 'openInTabCliScan returned false').toBe(true);
      expect(state.browserScanGit).toBe('included');
      expect(state.notification?.title).toBe('In-tab scan ready');
      expect(hotspotClassifiedNodes().length).toBeGreaterThan(0);
    } finally {
      log.mockRestore();
    }
  });

  it('cancels an in-flight browser lite scan without opening a workspace', async () => {
    let releaseWalk: () => void = () => undefined;
    const gate = new Promise<void>(resolve => {
      releaseWalk = resolve;
    });
    const hangingDir = {
      kind: 'directory',
      name: 'slow-repo',
      async *[Symbol.asyncIterator]() {
        await gate;
        yield [
          'a.ts',
          {
            kind: 'file',
            name: 'a.ts',
            getFile: async () => new File(['export const a = 1;'], 'a.ts'),
          },
        ];
      },
    };

    Object.defineProperty(window, 'showDirectoryPicker', {
      configurable: true,
      value: vi.fn(async () => hangingDir),
    });

    const pending = useBlueprintStore.getState().openBrowserLiteScan();
    await vi.waitFor(() => {
      expect(useBlueprintStore.getState().isLoading).toBeTruthy();
    });

    useBlueprintStore.getState().cancelBrowserLiteScan();
    releaseWalk();

    expect(await pending).toBe(false);
    expect(useBlueprintStore.getState().isWorkspaceOpen).toBe(false);
    expect(useBlueprintStore.getState().liteScanProgress).toBeNull();
    expect(useBlueprintStore.getState().isLoading).toBe(false);
  });

  it('recovers when ZIP pick is cancelled after folder pick is unavailable', async () => {
    const original = Object.getOwnPropertyDescriptor(window, 'showDirectoryPicker');
    Object.defineProperty(window, 'showDirectoryPicker', {
      configurable: true,
      value: undefined,
    });
    const pickZip = vi.spyOn(zipSourceWalker, 'pickZipArchive').mockResolvedValue({
      status: 'cancelled',
    });

    const opened = await useBlueprintStore.getState().openBrowserLiteScan();
    const state = useBlueprintStore.getState();

    expect(opened).toBe(false);
    expect(state.isWorkspaceOpen).toBe(false);
    expect(state.notification?.title).toBe('Scan cancelled');
    expect(state.notification?.message).toMatch(/Upload a ZIP/i);

    pickZip.mockRestore();
    if (original) {
      Object.defineProperty(window, 'showDirectoryPicker', original);
    } else {
      Reflect.deleteProperty(window, 'showDirectoryPicker');
    }
  });

  it('runs browser repo scan from a ZIP and opens generated blueprints', async () => {
    const zipped = zipSync({
      'demo-repo/package.json': strToU8('{"name":"demo-repo"}'),
      'demo-repo/src/index.ts': strToU8("import { service } from './service';\n"),
      'demo-repo/src/service.ts': strToU8('export const service = 1;\n'),
    });
    const zipFile = new File([zipped], 'demo-repo.zip', { type: 'application/zip' });

    const opened = await useBlueprintStore.getState().openBrowserLiteScan({ zipFile });
    const state = useBlueprintStore.getState();

    expect(opened, state.lastError ?? 'openBrowserLiteScan returned false').toBe(true);
    expect(state.isWorkspaceOpen).toBe(true);
    expect(state.isBrowserLiteWorkspace).toBe(true);
    expect(state.workspaceName).toBe('demo-repo');
    expect(state.browserScanGit).toBe('missing');
    expect(state.notification?.title).toBe('Browser scan ready');
    expect(state.notification?.message).toMatch(/no git history/i);
    expect(state.isMemoryScanWorkspace).toBe(true);
  });

  it('recovers when the ZIP is invalid without hanging the chooser', async () => {
    const opened = await useBlueprintStore.getState().openBrowserLiteScan({
      zipFile: new File([new Uint8Array([1, 2, 3, 4])], 'nope.zip'),
    });
    const state = useBlueprintStore.getState();

    expect(opened).toBe(false);
    expect(state.isWorkspaceOpen).toBe(false);
    expect(state.isLoading).toBe(false);
    expect(state.liteScanProgress).toBeNull();
    expect(state.notification?.title).toBe('Browser scan failed');
    expect(state.notification?.message).toMatch(/not a valid ZIP/i);
    expect(state.lastError).toMatch(/not a valid ZIP/i);
  });

  it('should catalog all systems on open and lazy-load when selecting another', async () => {
    mockFiles['another-system.yaml'] = `
version: ${v3Version}
level: container
metadata:
  name: Another System
nodes: []
dependencies: []
`;
    const store = useBlueprintStore.getState();
    const success = await store.openWorkspaceDirectory();
    expect(success).toBe(true);

    const state = useBlueprintStore.getState();
    expect(state.loadedSystems).toHaveLength(1);
    expect(state.loadedSystems[0].path).toBe('blueprint.yaml');
    expect(state.workspaceCatalog).toHaveLength(3);
    expect(state.workspaceCatalog.map(e => e.path).sort()).toEqual([
      'another-system.yaml',
      'blueprint.yaml',
      'web/container.yaml',
    ]);
    expect(state.currentFilePath).toBe('blueprint.yaml');

    await store.selectSystem('another-system.yaml');
    const state2 = useBlueprintStore.getState();
    expect(state2.currentFilePath).toBe('another-system.yaml');
    expect(state2.schema.name).toBe('Another System');
    expect(state2.loadedSystems.map(s => s.path)).toEqual(
      expect.arrayContaining(['blueprint.yaml', 'another-system.yaml'])
    );
  });

  describe('saveSchema error handling', () => {
    it('should return false if saveSchema port operation fails', async () => {
      const store = useBlueprintStore.getState();
      const spySave = vi.spyOn(store.fileSystemPort, 'saveSchema');
      spySave.mockResolvedValue(null);

      const success = await store.saveSchema();
      expect(success).toBe(false);
      spySave.mockRestore();
    });

    it('should return false and log error if saveSchema throws', async () => {
      const store = useBlueprintStore.getState();
      const spySave = vi.spyOn(store.fileSystemPort, 'saveSchema');
      spySave.mockRejectedValue(new Error('Write permission denied'));

      const success = await store.saveSchema();
      expect(success).toBe(false);
      spySave.mockRestore();
    });

    it('reloads the written YAML when no folder workspace is open', async () => {
      useBlueprintStore.setState({ isWorkspaceOpen: false });
      const store = useBlueprintStore.getState();
      const spySave = vi.spyOn(store.fileSystemPort, 'saveSchema');
      spySave.mockResolvedValue({
        fileName: 'checkout.yaml',
        content: `version: ${v3Version}
level: container
metadata:
  name: Checkout
nodes: []`,
      });

      const success = await store.saveSchema();
      expect(success).toBe(true);
      expect(useBlueprintStore.getState().schema.name).toBe('Checkout');
      expect(useBlueprintStore.getState().currentFilePath).toBe('checkout.yaml');
      expect(readBlankCanvasSession()).toEqual(
        expect.objectContaining({
          filePath: 'checkout.yaml',
          name: 'Checkout',
          placement: 'file',
        })
      );
      spySave.mockRestore();
    });

    it('writes a named blank canvas into a picked folder', async () => {
      useBlueprintStore.setState({
        isWorkspaceOpen: false,
        yamlCode: `version: ${v3Version}
level: container
metadata:
  name: Checkout
nodes: []`,
        schema: {
          name: 'Checkout',
          version: v3Version,
          level: 'container',
          nodes: [],
          dependencies: [],
        },
      });
      const store = useBlueprintStore.getState();
      const writeFile = vi.spyOn(store.workspacePort, 'writeFile').mockResolvedValue(true);
      const getDirectoryName = vi
        .spyOn(store.workspacePort, 'getDirectoryName')
        .mockReturnValue('blueprints');
      const readDirectoryFiles = vi
        .spyOn(store.workspacePort, 'readDirectoryFiles')
        .mockResolvedValue([
          {
            name: 'checkout.yaml',
            content: `version: ${v3Version}
level: container
metadata:
  name: Checkout
nodes: []`,
          },
        ]);
      const selectDirectory = vi
        .spyOn(store.workspacePort, 'selectDirectory')
        .mockResolvedValue(true);

      const success = await store.saveBlankCanvasToFolder();
      expect(success).toBe(true);
      expect(writeFile).toHaveBeenCalled();
      expect(readBlankCanvasSession()?.placement).toBe('folder');
      selectDirectory.mockRestore();
      writeFile.mockRestore();
      getDirectoryName.mockRestore();
      readDirectoryFiles.mockRestore();
    });
  });

  describe('loadSchema error handling', () => {
    it('should load content and return true on successful parsing', async () => {
      const store = useBlueprintStore.getState();
      const spyLoad = vi.spyOn(store.fileSystemPort, 'loadSchema');
      spyLoad.mockResolvedValue(`version: ${v3Version}
level: context
metadata:
  name: Test Load
nodes: []`);

      const success = await store.loadSchema();
      expect(success).toBe(true);
      expect(useBlueprintStore.getState().schema.name).toBe('Test Load');
      spyLoad.mockRestore();
    });

    it('should return false if loadSchema is cancelled by user', async () => {
      const store = useBlueprintStore.getState();
      const spyLoad = vi.spyOn(store.fileSystemPort, 'loadSchema');
      spyLoad.mockResolvedValue(null);

      const success = await store.loadSchema();
      expect(success).toBe(false);
      spyLoad.mockRestore();
    });

    it('should return false if loadSchema throws', async () => {
      const store = useBlueprintStore.getState();
      const spyLoad = vi.spyOn(store.fileSystemPort, 'loadSchema');
      spyLoad.mockRejectedValue(new Error('File corrupted'));

      const success = await store.loadSchema();
      expect(success).toBe(false);
      spyLoad.mockRestore();
    });
  });

  describe('saveActiveDiagram logic', () => {
    it('should delegate to saveSchema when workspace is not open', async () => {
      const store = useBlueprintStore.getState();
      const originalSaveSchema = store.saveSchema;
      useBlueprintStore.setState({ isWorkspaceOpen: false, isSampleWorkspace: false });

      const mockSaveSchema = vi.fn().mockResolvedValue(true);
      useBlueprintStore.setState({ saveSchema: mockSaveSchema });

      const success = await store.saveActiveDiagram();
      expect(success).toBe(true);
      expect(mockSaveSchema).toHaveBeenCalled();

      useBlueprintStore.setState({ saveSchema: originalSaveSchema });
    });

    it('should delegate to saveSchema for bundled sample workspaces', async () => {
      const store = useBlueprintStore.getState();
      const originalSaveSchema = store.saveSchema;
      useBlueprintStore.setState({ isWorkspaceOpen: true, isSampleWorkspace: true });

      const mockSaveSchema = vi.fn().mockResolvedValue(true);
      useBlueprintStore.setState({ saveSchema: mockSaveSchema });

      const success = await store.saveActiveDiagram();
      expect(success).toBe(true);
      expect(mockSaveSchema).toHaveBeenCalled();

      useBlueprintStore.setState({ saveSchema: originalSaveSchema });
    });

    it('finishes the pending-change check before a workspace save resolves', async () => {
      const store = useBlueprintStore.getState();
      await store.openWorkspaceDirectory();

      const spyWrite = vi.spyOn(store.workspacePort, 'writeFile');
      spyWrite.mockResolvedValue(true);

      let pendingSettled = false;
      useBlueprintStore.setState({
        checkPendingChanges: async () => {
          await new Promise(resolve => setTimeout(resolve, 20));
          pendingSettled = true;
        },
      });

      const success = await useBlueprintStore.getState().saveActiveDiagram();
      expect(success).toBe(true);
      expect(pendingSettled).toBe(true);
      spyWrite.mockRestore();
    });

    it('should write to file successfully when workspace is open', async () => {
      const store = useBlueprintStore.getState();
      await store.openWorkspaceDirectory();

      const spyWrite = vi.spyOn(store.workspacePort, 'writeFile');
      spyWrite.mockResolvedValue(true);

      const success = await store.saveActiveDiagram();
      expect(success).toBe(true);
      spyWrite.mockRestore();
    });

    it('should return false if writeFile fails or throws when workspace is open', async () => {
      const store = useBlueprintStore.getState();
      await store.openWorkspaceDirectory();

      const spyWrite = vi.spyOn(store.workspacePort, 'writeFile');
      spyWrite.mockRejectedValue(new Error('Read-only filesystem'));

      const success = await store.saveActiveDiagram();
      expect(success).toBe(false);
      spyWrite.mockRestore();
    });
  });

  describe('browser scan map persist', () => {
    it('writes scan YAML into a picked folder and then allows disk commit', async () => {
      const folderWrites: Array<{ path: string; content: string }> = [];
      const folderPort: WorkspacePort = {
        ...mockWorkspacePort,
        selectDirectory: async () => true,
        getDirectoryName: () => 'blueprints',
        writeFile: async (path, content) => {
          folderWrites.push({ path, content });
          return true;
        },
      };
      useBlueprintStore.setState({
        isMemoryScanWorkspace: true,
        isScanMapPersistOpen: true,
        isBrowserLiteWorkspace: true,
        isWorkspaceOpen: true,
        folderWorkspacePort: folderPort,
        workspacePort: {
          ...mockWorkspacePort,
          writeFile: async () => false,
          readDirectoryFiles: async () => [
            { name: 'demo/context.yaml', content: 'level: context\n' },
          ],
        },
      });

      const saved = await useBlueprintStore.getState().persistBrowserScanMapToFolder();
      const state = useBlueprintStore.getState();

      expect(saved).toBe(true);
      expect(folderWrites).toEqual([{ path: 'demo/context.yaml', content: 'level: context\n' }]);
      expect(state.workspacePort).toBe(folderPort);
      expect(state.isMemoryScanWorkspace).toBe(false);
      expect(state.isScanMapPersistOpen).toBe(false);
      expect(state.isBrowserLiteWorkspace).toBe(true);

      const committed = await useBlueprintStore.getState().saveActiveDiagram();
      expect(committed).toBe(true);
      expect(folderWrites.length).toBeGreaterThan(1);
    });

    it('ignores a second persist while a folder save is already in flight', async () => {
      let releasePicker: () => void = () => undefined;
      const pickerGate = new Promise<void>(resolve => {
        releasePicker = resolve;
      });
      const selectDirectory = vi.fn(async () => {
        await pickerGate;
        return true;
      });
      const writeFile = vi.fn(async () => true);
      useBlueprintStore.setState({
        isMemoryScanWorkspace: true,
        isScanMapPersistOpen: true,
        isBrowserLiteWorkspace: true,
        folderWorkspacePort: {
          ...mockWorkspacePort,
          getDirectoryName: () => 'blueprints',
          selectDirectory,
          writeFile,
        },
        workspacePort: {
          ...mockWorkspacePort,
          readDirectoryFiles: async () => [
            { name: 'demo/context.yaml', content: 'level: context\n' },
          ],
        },
      });

      const first = useBlueprintStore.getState().persistBrowserScanMapToFolder();
      await vi.waitFor(() => {
        expect(selectDirectory).toHaveBeenCalledTimes(1);
      });
      const second = await useBlueprintStore.getState().persistBrowserScanMapToFolder();
      expect(second).toBe(false);
      expect(selectDirectory).toHaveBeenCalledTimes(1);

      releasePicker();
      expect(await first).toBe(true);
      expect(selectDirectory).toHaveBeenCalledTimes(1);
    });

    it('leaves the map in memory when save is declined', async () => {
      const writeFile = vi.fn(async () => true);
      const memoryPort: WorkspacePort = {
        ...mockWorkspacePort,
        writeFile: async () => false,
        readDirectoryFiles: async () => [{ name: 'demo/context.yaml', content: 'x' }],
      };
      useBlueprintStore.setState({
        isMemoryScanWorkspace: true,
        isScanMapPersistOpen: true,
        isBrowserLiteWorkspace: true,
        workspacePort: memoryPort,
        folderWorkspacePort: { ...mockWorkspacePort, writeFile },
      });

      useBlueprintStore.getState().dismissScanMapPersist();
      const state = useBlueprintStore.getState();

      expect(state.isScanMapPersistOpen).toBe(false);
      expect(state.isMemoryScanWorkspace).toBe(true);
      expect(state.workspacePort).toBe(memoryPort);
      expect(writeFile).not.toHaveBeenCalled();
    });

    it('opens the persist prompt instead of writing when Save runs on a memory scan', async () => {
      useBlueprintStore.setState({
        isWorkspaceOpen: true,
        isSampleWorkspace: false,
        isMemoryScanWorkspace: true,
        isScanMapPersistOpen: false,
      });

      const success = await useBlueprintStore.getState().saveActiveDiagram();
      expect(success).toBe(false);
      expect(useBlueprintStore.getState().isScanMapPersistOpen).toBe(true);
    });

    it('downloads YAML without attaching a folder workspace', async () => {
      const saveSchema = vi.fn(async (content: string, fileName: string) => ({
        fileName,
        content,
      }));
      const memoryPort: WorkspacePort = {
        ...mockWorkspacePort,
        writeFile: async () => false,
        readDirectoryFiles: async () => [
          { name: 'demo/context.yaml', content: 'level: context\n' },
        ],
      };
      useBlueprintStore.setState({
        isMemoryScanWorkspace: true,
        isScanMapPersistOpen: true,
        workspacePort: memoryPort,
        fileSystemPort: { ...useBlueprintStore.getState().fileSystemPort, saveSchema },
      });

      const saved = await useBlueprintStore.getState().persistBrowserScanMapDownload();
      expect(saved).toBe(true);
      expect(saveSchema).toHaveBeenCalledWith('level: context\n', 'demo__context.yaml');
      expect(useBlueprintStore.getState().isMemoryScanWorkspace).toBe(true);
      expect(useBlueprintStore.getState().workspacePort).toBe(memoryPort);
    });
  });

  describe('openWorkspaceDirectory edge cases', () => {
    it('should fail if no files are returned from workspace', async () => {
      const store = useBlueprintStore.getState();
      const spyRead = vi.spyOn(store.workspacePort, 'readDirectoryFiles');
      spyRead.mockResolvedValue([]);

      const success = await store.openWorkspaceDirectory();
      expect(success).toBe(false);
      expect(useBlueprintStore.getState().lastError).toContain('No blueprint .yaml or .yml');
      spyRead.mockRestore();
    });

    it('should log/skip invalid schemas and continue if at least one schema is valid', async () => {
      const store = useBlueprintStore.getState();
      const spyRead = vi.spyOn(store.workspacePort, 'readDirectoryFiles');
      spyRead.mockResolvedValue([
        { name: 'notes.yaml', content: 'invalid: :yaml' },
        { name: 'broken-schema.yaml', content: 'name: Broken\nlevel: invalid' },
        {
          name: 'valid.yaml',
          content: `version: ${v3Version}
level: context
metadata:
  entityRef: valid
  name: Valid Schema
nodes: []`,
        },
      ]);

      const success = await store.openWorkspaceDirectory();
      expect(success).toBe(true);
      expect(useBlueprintStore.getState().schema.name).toBe('Valid Schema');
      spyRead.mockRestore();
    });

    it('should fail if all schema files fail to parse', async () => {
      const store = useBlueprintStore.getState();
      const spyRead = vi.spyOn(store.workspacePort, 'readDirectoryFiles');
      spyRead.mockResolvedValue([{ name: 'broken.yaml', content: 'invalid: :yaml' }]);

      const success = await store.openWorkspaceDirectory();
      expect(success).toBe(false);
      expect(useBlueprintStore.getState().lastError).toContain('No valid blueprint schemas found');
      spyRead.mockRestore();
    });

    it('discards IndexedDB drafts whose topology no longer matches disk YAML', async () => {
      const { saveWorkingSchema, loadWorkingSchema } =
        await import('../../../infrastructure/db/db');

      await saveWorkingSchema(
        'blueprint.yaml',
        {
          name: 'Root Context',
          version: '1.0.0',
          level: 'context',
          entityRef: 'root',
          nodes: [
            { entityRef: 'root/web-app', type: 'web-app', name: 'Web App' },
            { entityRef: 'root/orphan', type: 'microservice', name: 'Stale Orphan' },
          ],
          dependencies: [
            {
              from: 'root/orphan',
              to: 'root/web-app',
              type: 'direct-call',
              description: 'Part of product system',
            },
          ],
        },
        'root',
        {}
      );

      const store = useBlueprintStore.getState();
      const setNotification = vi.fn();
      useBlueprintStore.setState({ setNotification });

      const success = await store.openWorkspaceDirectory();
      expect(success).toBe(true);

      const state = useBlueprintStore.getState();
      expect(state.schema.nodes.map(n => n.entityRef)).toEqual(['root/web-app']);
      expect(state.schema.dependencies).toEqual([]);
      expect(setNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Loaded files from disk',
        })
      );

      const working = await loadWorkingSchema(
        'blueprint.yaml',
        'Root Context',
        '1.0.0',
        'context',
        'root'
      );
      expect(working?.nodes).toHaveLength(1);
      expect(working?.dependencies).toEqual([]);
    });
  });

  describe('openBundledSample', () => {
    it('opens from prebuilt catalog and only reads the entry YAML', async () => {
      const catalog: WorkspaceCatalogEntry[] = [
        {
          path: SAMPLES_CONTEXT_PATH,
          name: 'ArchLens',
          level: 'context',
          entityRef: 'archlens',
          nodeEntityRefs: ['archlens/cloudflare'],
        },
        {
          path: 'golden-journey/containers.yaml',
          name: 'Golden Journey Estate',
          level: 'container',
          entityRef: 'samples/golden-journey',
          nodeEntityRefs: ['samples/golden-journey/web'],
          parentEntityRef: 'samples',
        },
      ];
      const readFile = vi.fn(async (path: string) => {
        if (path !== SAMPLES_CONTEXT_PATH) {
          throw new Error(`unexpected read: ${path}`);
        }
        return `
version: ${v3Version}
level: context
metadata:
  entityRef: archlens
  name: ArchLens
nodes:
  - entityRef: archlens/cloudflare
    type: software-system
    name: Cloudflare Hosting
dependencies: []
`;
      });
      const samplePort = {
        ...mockWorkspacePort,
        getDirectoryName: () => 'blueprints',
        readFile,
        readDirectoryFiles: vi.fn(async () => {
          throw new Error('readDirectoryFiles should not be used for bundled sample open');
        }),
      };

      const loadSession = vi
        .spyOn(sampleWorkspaceLoader, 'loadSampleWorkspaceSession')
        .mockImplementation(async () => {
          expect(useBlueprintStore.getState().isLoading).toBe('Loading sandbox...');
          return { catalog, workspacePort: samplePort, usesRemoteCatalog: false };
        });
      const schedulePreload = vi
        .spyOn(bundledSampleWorkspace, 'scheduleBundledBlueprintPreload')
        .mockImplementation(() => undefined);

      useBlueprintStore.setState({
        sampleWorkspacePort: samplePort,
        workspacePort: samplePort,
        isLoading: false,
      });

      const success = await useBlueprintStore.getState().openBundledSample();
      expect(success).toBe(true);

      const state = useBlueprintStore.getState();
      expect(state.isSampleWorkspace).toBe(true);
      expect(state.workspaceCatalog).toEqual(catalog);
      expect(state.loadedSystems).toHaveLength(1);
      expect(state.currentFilePath).toBe(SAMPLES_CONTEXT_PATH);
      expect(state.schema.name).toBe('ArchLens');
      expect(state.isLoading).toBe(false);
      expect(readFile).toHaveBeenCalledTimes(1);
      expect(samplePort.readDirectoryFiles).not.toHaveBeenCalled();
      expect(loadSession).toHaveBeenCalledTimes(1);
      expect(schedulePreload).toHaveBeenCalledTimes(1);
      expect(schedulePreload).toHaveBeenCalledWith(catalog);

      loadSession.mockRestore();
      schedulePreload.mockRestore();
    });

    it('does not overwrite a folder workspace when sample load finishes after folder open', async () => {
      let releaseSampleSession: (value: unknown) => void = () => undefined;
      const sampleSessionGate = new Promise(resolve => {
        releaseSampleSession = resolve;
      });

      const catalog: WorkspaceCatalogEntry[] = [
        {
          path: SAMPLES_CONTEXT_PATH,
          name: 'Samples',
          level: 'context',
          entityRef: 'samples',
          nodeEntityRefs: [],
        },
      ];
      const samplePort = {
        ...mockWorkspacePort,
        getDirectoryName: () => 'samples',
        readFile: vi.fn(
          async () => `
version: ${v3Version}
level: context
metadata:
  entityRef: samples
  name: Samples
nodes: []
dependencies: []
`
        ),
      };

      const loadSession = vi
        .spyOn(sampleWorkspaceLoader, 'loadSampleWorkspaceSession')
        .mockImplementation(async () => {
          await sampleSessionGate;
          return { catalog, workspacePort: samplePort, usesRemoteCatalog: false };
        });
      const schedulePreload = vi
        .spyOn(bundledSampleWorkspace, 'scheduleBundledBlueprintPreload')
        .mockImplementation(() => undefined);

      useBlueprintStore.setState({
        sampleWorkspacePort: samplePort,
        folderWorkspacePort: mockWorkspacePort,
        workspacePort: mockWorkspacePort,
      });

      const samplePromise = useBlueprintStore.getState().openBundledSample();
      const folderOpened = await useBlueprintStore.getState().openWorkspaceDirectory();
      expect(folderOpened).toBe(true);
      expect(useBlueprintStore.getState().isSampleWorkspace).toBe(false);
      expect(useBlueprintStore.getState().workspaceName).toBe('MockWorkspace');

      releaseSampleSession(undefined);
      const sampleOpened = await samplePromise;
      expect(sampleOpened).toBe(false);
      expect(useBlueprintStore.getState().isSampleWorkspace).toBe(false);
      expect(useBlueprintStore.getState().workspaceName).toBe('MockWorkspace');
      expect(schedulePreload).not.toHaveBeenCalled();

      loadSession.mockRestore();
      schedulePreload.mockRestore();
    });

    it('keeps sample mode when the folder picker is cancelled', async () => {
      useBlueprintStore.setState({
        isWorkspaceOpen: true,
        isSampleWorkspace: true,
        workspaceName: 'samples',
        folderWorkspacePort: {
          ...mockWorkspacePort,
          selectDirectory: async () => false,
        },
      });

      const opened = await useBlueprintStore.getState().openWorkspaceDirectory();
      expect(opened).toBe(false);
      expect(useBlueprintStore.getState().isSampleWorkspace).toBe(true);
      expect(useBlueprintStore.getState().workspaceName).toBe('samples');
    });

    it('does not apply sample ports when finalize loses to a newer folder open', async () => {
      let releaseSampleSession: (value: unknown) => void = () => undefined;
      const sampleSessionGate = new Promise(resolve => {
        releaseSampleSession = resolve;
      });

      const catalog: WorkspaceCatalogEntry[] = [
        {
          path: SAMPLES_CONTEXT_PATH,
          name: 'Samples',
          level: 'context',
          entityRef: 'samples',
          nodeEntityRefs: [],
        },
      ];
      const samplePort = {
        ...mockWorkspacePort,
        getDirectoryName: () => 'samples-should-not-win',
        readFile: vi.fn(
          async () => `
version: ${v3Version}
level: context
metadata:
  entityRef: samples
  name: Samples
nodes: []
dependencies: []
`
        ),
      };

      const loadSession = vi
        .spyOn(sampleWorkspaceLoader, 'loadSampleWorkspaceSession')
        .mockImplementation(async () => {
          await sampleSessionGate;
          return { catalog, workspacePort: samplePort, usesRemoteCatalog: false };
        });

      useBlueprintStore.setState({
        sampleWorkspacePort: mockWorkspacePort,
        folderWorkspacePort: mockWorkspacePort,
        workspacePort: mockWorkspacePort,
      });

      const samplePromise = useBlueprintStore.getState().openBundledSample();
      await useBlueprintStore.getState().openWorkspaceDirectory();
      releaseSampleSession(undefined);
      await samplePromise;

      const state = useBlueprintStore.getState();
      expect(state.isSampleWorkspace).toBe(false);
      expect(state.workspaceName).toBe('MockWorkspace');
      expect(state.workspacePort.getDirectoryName()).toBe('MockWorkspace');

      loadSession.mockRestore();
    });

    it('refreshes onto the revision loaded by the new remote session', async () => {
      const catalog: WorkspaceCatalogEntry[] = [
        {
          path: SAMPLES_CONTEXT_PATH,
          name: 'Samples',
          level: 'context',
          entityRef: 'samples',
          nodeEntityRefs: [],
        },
      ];
      const refreshedYaml = `
version: ${v3Version}
level: context
metadata:
  entityRef: samples
  name: E2E Refreshed Probe
nodes: []
dependencies: []
`;
      let staleRevision: string | null = 'e2e-rev1';
      const stalePort = {
        ...mockWorkspacePort,
        getDirectoryName: () => 'samples',
        getLoadedIdentity: () =>
          staleRevision
            ? {
                revision: staleRevision,
                snapshotPrefix: `snapshots/${staleRevision}/`,
                publishedAt: '2026-08-01T00:00:00.000Z',
              }
            : null,
        invalidateCache: () => {
          staleRevision = null;
        },
        loadCatalog: async () => catalog,
      };
      const refreshedPort = {
        ...mockWorkspacePort,
        getDirectoryName: () => 'samples',
        readFile: vi.fn(async () => refreshedYaml),
        getLoadedIdentity: () => ({
          revision: 'e2e-rev2',
          snapshotPrefix: 'snapshots/e2e-rev2/',
          publishedAt: '2026-08-10T12:00:00.000Z',
        }),
        invalidateCache: vi.fn(),
        loadCatalog: async () => catalog,
      };

      const loadSession = vi
        .spyOn(sampleWorkspaceLoader, 'loadSampleWorkspaceSession')
        .mockResolvedValue({
          catalog,
          workspacePort: refreshedPort,
          usesRemoteCatalog: true,
        });

      useBlueprintStore.setState({
        workspacePort: stalePort,
        sampleWorkspacePort: stalePort,
        usesRemoteCatalog: true,
        remoteCatalogRevision: 'e2e-rev1',
        hasPendingChanges: false,
        currentFilePath: SAMPLES_CONTEXT_PATH,
        isSampleWorkspace: true,
        isWorkspaceOpen: true,
      });

      const result = await useBlueprintStore.getState().refreshRemoteCatalog(false);

      expect(result).toBe('refreshed');
      expect(useBlueprintStore.getState().remoteCatalogRevision).toBe('e2e-rev2');
      expect(useBlueprintStore.getState().schema.name).toBe('E2E Refreshed Probe');
      expect(useBlueprintStore.getState().notification).toBeNull();
      loadSession.mockRestore();
    });
  });
});
