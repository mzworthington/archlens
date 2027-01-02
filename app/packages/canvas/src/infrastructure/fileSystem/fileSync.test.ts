import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BrowserFileSystemAdapter, BrowserWorkspaceAdapter } from './fileSync';

describe('fileSync Adapters', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn().mockReturnValue('blob:mock-url'),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('BrowserFileSystemAdapter (FileSystemPort)', () => {
    describe('saveSchema', () => {
      it('uses showSaveFilePicker if available in window', async () => {
        const mockWritable = {
          write: vi.fn().mockResolvedValue(undefined),
          close: vi.fn().mockResolvedValue(undefined),
        };
        const mockFileHandle = {
          name: 'test.yaml',
          createWritable: vi.fn().mockResolvedValue(mockWritable),
          getFile: vi.fn().mockResolvedValue({
            text: vi.fn().mockResolvedValue('yaml-content-from-disk'),
          }),
        };
        const mockShowSaveFilePicker = vi.fn().mockResolvedValue(mockFileHandle);

        vi.stubGlobal('showSaveFilePicker', mockShowSaveFilePicker);

        const saved = await BrowserFileSystemAdapter.saveSchema('yaml-content', 'test.yaml');

        expect(saved).toEqual({ fileName: 'test.yaml', content: 'yaml-content-from-disk' });
        expect(mockShowSaveFilePicker).toHaveBeenCalledWith({
          suggestedName: 'test.yaml',
          types: [
            {
              description: 'YAML Schema Files',
              accept: { 'text/yaml': ['.yaml', '.yml'] },
            },
          ],
        });
        expect(mockFileHandle.createWritable).toHaveBeenCalled();
        expect(mockWritable.write).toHaveBeenCalledWith('yaml-content');
        expect(mockWritable.close).toHaveBeenCalled();
      });

      it('falls back to browser anchor tag download if showSaveFilePicker is not supported', async () => {
        vi.stubGlobal('showSaveFilePicker', undefined);

        const mockClick = vi.fn();
        const originalCreateElement = document.createElement.bind(document);
        vi.spyOn(document, 'createElement').mockImplementation(tagName => {
          const el = originalCreateElement(tagName);
          if (tagName === 'a') {
            el.click = mockClick;
          }
          return el;
        });

        const saved = await BrowserFileSystemAdapter.saveSchema('yaml-content', 'test.yaml');

        expect(saved).toEqual({ fileName: 'test.yaml', content: 'yaml-content' });
        expect(mockClick).toHaveBeenCalled();
      });
    });

    describe('loadSchema', () => {
      it('uses showOpenFilePicker if available in window', async () => {
        const mockFileObj = {
          text: vi.fn().mockResolvedValue('parsed-content'),
        };
        const mockFileHandle = {
          getFile: vi.fn().mockResolvedValue(mockFileObj),
        };
        const mockShowOpenFilePicker = vi.fn().mockResolvedValue([mockFileHandle]);

        vi.stubGlobal('showOpenFilePicker', mockShowOpenFilePicker);

        const content = await BrowserFileSystemAdapter.loadSchema();

        expect(content).toBe('parsed-content');
        expect(mockShowOpenFilePicker).toHaveBeenCalledWith({
          types: [
            {
              description: 'YAML Schema Files',
              accept: { 'text/yaml': ['.yaml', '.yml'] },
            },
          ],
        });
        expect(mockFileHandle.getFile).toHaveBeenCalled();
        expect(mockFileObj.text).toHaveBeenCalled();
      });

      it('falls back to file input click if showOpenFilePicker is not supported and awaits change/cancel', async () => {
        vi.stubGlobal('showOpenFilePicker', undefined);

        const originalCreateElement = document.createElement.bind(document);
        let capturedInput: HTMLInputElement | null = null;
        const mockClick = vi.fn(() => {
          if (!capturedInput) return;
          Object.defineProperty(capturedInput, 'files', {
            value: [{ text: vi.fn().mockResolvedValue('fallback-yaml') }],
            configurable: true,
          });
          capturedInput.dispatchEvent(new Event('change'));
        });
        vi.spyOn(document, 'createElement').mockImplementation(tagName => {
          const el = originalCreateElement(tagName);
          if (tagName === 'input') {
            capturedInput = el as HTMLInputElement;
            el.click = mockClick;
          }
          return el;
        });

        const content = await BrowserFileSystemAdapter.loadSchema();
        expect(mockClick).toHaveBeenCalled();
        expect(content).toBe('fallback-yaml');
      });

      it('returns null when the fallback file input is cancelled', async () => {
        vi.stubGlobal('showOpenFilePicker', undefined);

        const originalCreateElement = document.createElement.bind(document);
        let capturedInput: HTMLInputElement | null = null;
        const mockClick = vi.fn(() => {
          capturedInput?.dispatchEvent(new Event('cancel'));
        });
        vi.spyOn(document, 'createElement').mockImplementation(tagName => {
          const el = originalCreateElement(tagName);
          if (tagName === 'input') {
            capturedInput = el as HTMLInputElement;
            el.click = mockClick;
          }
          return el;
        });

        const content = await BrowserFileSystemAdapter.loadSchema();
        expect(mockClick).toHaveBeenCalled();
        expect(content).toBeNull();
      });
    });
  });

  describe('BrowserWorkspaceAdapter (WorkspacePort)', () => {
    type MockFileHandle = {
      kind: 'file';
      name: string;
      getFile?: ReturnType<typeof vi.fn>;
    };
    type MockDirectoryHandle = {
      kind?: 'directory';
      name: string;
      values: () => AsyncIterable<MockFileHandle | MockDirectoryHandle>;
      getDirectoryHandle: ReturnType<typeof vi.fn>;
      getFileHandle: ReturnType<typeof vi.fn>;
      queryPermission: ReturnType<typeof vi.fn>;
      requestPermission: ReturnType<typeof vi.fn>;
    };

    async function* iterateHandles(entries: Array<MockFileHandle | MockDirectoryHandle>) {
      for (const entry of entries) {
        yield entry;
      }
    }

    let mockFileHandle: MockFileHandle;
    let mockSubFileHandle: MockFileHandle;
    let mockDirectoryHandle: MockDirectoryHandle;

    beforeEach(() => {
      mockFileHandle = {
        kind: 'file',
        name: 'system.yaml',
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue('file1 content'),
        }),
      };
      mockSubFileHandle = {
        kind: 'file',
        name: 'non-yaml-doc.txt',
      };
      mockDirectoryHandle = {
        name: 'SelectedWorkspaceFolder',
        values: () => iterateHandles([mockFileHandle, mockSubFileHandle]),
        getDirectoryHandle: vi.fn(),
        getFileHandle: vi.fn(),
        queryPermission: vi.fn().mockResolvedValue('granted'),
        requestPermission: vi.fn().mockResolvedValue('granted'),
      };

      vi.stubGlobal('showDirectoryPicker', vi.fn().mockResolvedValue(mockDirectoryHandle));
    });

    it('selectDirectory prompts showDirectoryPicker and saves active handle', async () => {
      const ok = await BrowserWorkspaceAdapter.selectDirectory();
      expect(ok).toBe(true);
      expect(BrowserWorkspaceAdapter.getDirectoryName()).toBe('SelectedWorkspaceFolder');
    });

    it('hasPermission queries and requests browser file handle permissions', async () => {
      await BrowserWorkspaceAdapter.selectDirectory();

      const hasPerm = await BrowserWorkspaceAdapter.hasPermission();
      expect(hasPerm).toBe(true);
      expect(mockDirectoryHandle.queryPermission).toHaveBeenCalled();
    });

    it('readDirectoryFiles reads top-level .yaml and .yml files from active handle', async () => {
      await BrowserWorkspaceAdapter.selectDirectory();

      const files = await BrowserWorkspaceAdapter.readDirectoryFiles();

      expect(files).toHaveLength(1);
      expect(files[0]).toEqual({
        name: 'system.yaml',
        content: 'file1 content',
      });
    });

    it('readDirectoryFiles traverses child directories recursively and reads all yaml files', async () => {
      const mockNestedFile: MockFileHandle = {
        kind: 'file',
        name: 'nested-config.yaml',
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue('nested config content'),
        }),
      };
      const mockNestedDir: MockDirectoryHandle = {
        kind: 'directory',
        name: 'subfolder',
        values: () => iterateHandles([mockNestedFile]),
        getDirectoryHandle: vi.fn(),
        getFileHandle: vi.fn(),
        queryPermission: vi.fn().mockResolvedValue('granted'),
        requestPermission: vi.fn().mockResolvedValue('granted'),
      };

      const originalValues = mockDirectoryHandle.values;
      mockDirectoryHandle.values = () => iterateHandles([mockFileHandle, mockNestedDir]);

      await BrowserWorkspaceAdapter.selectDirectory();
      const files = await BrowserWorkspaceAdapter.readDirectoryFiles();

      expect(files).toHaveLength(2);
      expect(files).toContainEqual({
        name: 'system.yaml',
        content: 'file1 content',
      });
      expect(files).toContainEqual({
        name: 'subfolder/nested-config.yaml',
        content: 'nested config content',
      });

      mockDirectoryHandle.values = originalValues;
    });

    it('readDirectoryFiles loads .archlens/blueprints when a repo root is opened', async () => {
      const nestedYaml: MockFileHandle = {
        kind: 'file',
        name: 'context.yaml',
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue('nested default'),
        }),
      };
      const blueprintsDir: MockDirectoryHandle = {
        kind: 'directory',
        name: 'blueprints',
        values: () => iterateHandles([nestedYaml]),
        getDirectoryHandle: vi.fn(),
        getFileHandle: vi.fn(),
        queryPermission: vi.fn().mockResolvedValue('granted'),
        requestPermission: vi.fn().mockResolvedValue('granted'),
      };
      const archlensDir: MockDirectoryHandle = {
        kind: 'directory',
        name: '.archlens',
        values: () => iterateHandles([blueprintsDir]),
        getDirectoryHandle: vi.fn(),
        getFileHandle: vi.fn(),
        queryPermission: vi.fn().mockResolvedValue('granted'),
        requestPermission: vi.fn().mockResolvedValue('granted'),
      };

      const originalValues = mockDirectoryHandle.values;
      mockDirectoryHandle.name = 'repo';
      mockDirectoryHandle.values = () => iterateHandles([archlensDir]);

      await BrowserWorkspaceAdapter.selectDirectory();
      const files = await BrowserWorkspaceAdapter.readDirectoryFiles();

      expect(files).toEqual([
        { name: '.archlens/blueprints/context.yaml', content: 'nested default' },
      ]);

      mockDirectoryHandle.values = originalValues;
      mockDirectoryHandle.name = 'SelectedWorkspaceFolder';
    });

    it('readDirectoryFiles ignores leftover top-level blueprints when a repo root is opened', async () => {
      const nestedYaml: MockFileHandle = {
        kind: 'file',
        name: 'context.yaml',
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue('nested default'),
        }),
      };
      const leftoverYaml: MockFileHandle = {
        kind: 'file',
        name: 'legacy.yaml',
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue('leftover'),
        }),
      };
      const defaultBlueprintsDir: MockDirectoryHandle = {
        kind: 'directory',
        name: 'blueprints',
        values: () => iterateHandles([nestedYaml]),
        getDirectoryHandle: vi.fn(),
        getFileHandle: vi.fn(),
        queryPermission: vi.fn().mockResolvedValue('granted'),
        requestPermission: vi.fn().mockResolvedValue('granted'),
      };
      const leftoverBlueprintsDir: MockDirectoryHandle = {
        kind: 'directory',
        name: 'blueprints',
        values: () => iterateHandles([leftoverYaml]),
        getDirectoryHandle: vi.fn(),
        getFileHandle: vi.fn(),
        queryPermission: vi.fn().mockResolvedValue('granted'),
        requestPermission: vi.fn().mockResolvedValue('granted'),
      };
      const archlensDir: MockDirectoryHandle = {
        kind: 'directory',
        name: '.archlens',
        values: () => iterateHandles([defaultBlueprintsDir]),
        getDirectoryHandle: vi.fn(),
        getFileHandle: vi.fn(),
        queryPermission: vi.fn().mockResolvedValue('granted'),
        requestPermission: vi.fn().mockResolvedValue('granted'),
      };

      const originalValues = mockDirectoryHandle.values;
      mockDirectoryHandle.name = 'repo';
      mockDirectoryHandle.values = () => iterateHandles([archlensDir, leftoverBlueprintsDir]);

      await BrowserWorkspaceAdapter.selectDirectory();
      const files = await BrowserWorkspaceAdapter.readDirectoryFiles();

      expect(files).toEqual([
        { name: '.archlens/blueprints/context.yaml', content: 'nested default' },
      ]);

      mockDirectoryHandle.values = originalValues;
      mockDirectoryHandle.name = 'SelectedWorkspaceFolder';
    });

    it('readDirectoryFiles still loads an explicitly opened leftover blueprints folder', async () => {
      const leftoverYaml: MockFileHandle = {
        kind: 'file',
        name: 'legacy.yaml',
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue('leftover'),
        }),
      };

      const originalValues = mockDirectoryHandle.values;
      mockDirectoryHandle.name = 'blueprints';
      mockDirectoryHandle.values = () => iterateHandles([leftoverYaml]);

      await BrowserWorkspaceAdapter.selectDirectory();
      const files = await BrowserWorkspaceAdapter.readDirectoryFiles();

      expect(files).toEqual([{ name: 'legacy.yaml', content: 'leftover' }]);

      mockDirectoryHandle.values = originalValues;
      mockDirectoryHandle.name = 'SelectedWorkspaceFolder';
    });

    it('readDirectoryFiles ignores leftover top-level blueprints on a repo root without .archlens', async () => {
      const leftoverYaml: MockFileHandle = {
        kind: 'file',
        name: 'legacy.yaml',
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue('leftover'),
        }),
      };
      const leftoverBlueprintsDir: MockDirectoryHandle = {
        kind: 'directory',
        name: 'blueprints',
        values: () => iterateHandles([leftoverYaml]),
        getDirectoryHandle: vi.fn(),
        getFileHandle: vi.fn(),
        queryPermission: vi.fn().mockResolvedValue('granted'),
        requestPermission: vi.fn().mockResolvedValue('granted'),
      };

      const originalValues = mockDirectoryHandle.values;
      mockDirectoryHandle.name = 'repo';
      mockDirectoryHandle.values = () => iterateHandles([leftoverBlueprintsDir]);

      await BrowserWorkspaceAdapter.selectDirectory();
      const files = await BrowserWorkspaceAdapter.readDirectoryFiles();

      expect(files).toEqual([]);

      mockDirectoryHandle.values = originalValues;
      mockDirectoryHandle.name = 'SelectedWorkspaceFolder';
    });

    it('readFile splits path and traverses directory handle recursively to return content', async () => {
      await BrowserWorkspaceAdapter.selectDirectory();

      const mockSubFile = {
        getFile: vi.fn().mockResolvedValue({
          text: vi.fn().mockResolvedValue('leaf node details'),
        }),
      };
      const mockNestedDir = {
        getDirectoryHandle: vi.fn().mockReturnThis(),
        getFileHandle: vi.fn().mockResolvedValue(mockSubFile),
      };
      mockDirectoryHandle.getDirectoryHandle.mockResolvedValue(mockNestedDir);

      const content = await BrowserWorkspaceAdapter.readFile('sub-dir/nested/my-diagram.yaml');

      expect(content).toBe('leaf node details');
      expect(mockDirectoryHandle.getDirectoryHandle).toHaveBeenCalledWith('sub-dir', {
        create: false,
      });
      expect(mockNestedDir.getDirectoryHandle).toHaveBeenCalledWith('nested', { create: false });
      expect(mockNestedDir.getFileHandle).toHaveBeenCalledWith('my-diagram.yaml', {
        create: false,
      });
    });

    it('writeFile creates directory structure and file handles to write content', async () => {
      await BrowserWorkspaceAdapter.selectDirectory();

      const mockWritable = {
        write: vi.fn().mockResolvedValue(undefined),
        close: vi.fn().mockResolvedValue(undefined),
      };
      const mockSubFile = {
        createWritable: vi.fn().mockResolvedValue(mockWritable),
      };
      const mockNestedDir = {
        getDirectoryHandle: vi.fn().mockReturnThis(),
        getFileHandle: vi.fn().mockResolvedValue(mockSubFile),
      };
      mockDirectoryHandle.getDirectoryHandle.mockResolvedValue(mockNestedDir);

      const ok = await BrowserWorkspaceAdapter.writeFile('services/auth/details.yaml', 'new data');

      expect(ok).toBe(true);
      expect(mockDirectoryHandle.getDirectoryHandle).toHaveBeenCalledWith('services', {
        create: true,
      });
      expect(mockNestedDir.getDirectoryHandle).toHaveBeenCalledWith('auth', { create: true });
      expect(mockNestedDir.getFileHandle).toHaveBeenCalledWith('details.yaml', { create: true });
      expect(mockWritable.write).toHaveBeenCalledWith('new data');
      expect(mockWritable.close).toHaveBeenCalled();
    });

    it('rejects parent-segment workspace paths instead of skipping them', async () => {
      await BrowserWorkspaceAdapter.selectDirectory();

      await expect(BrowserWorkspaceAdapter.readFile('../secret.yaml')).rejects.toThrow(
        /stay inside the workspace/
      );
      await expect(BrowserWorkspaceAdapter.writeFile('../secret.yaml', 'x')).resolves.toBe(false);
    });
  });
});
