import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { BlueprintFileNode } from '../features/editorPreview/filesTree';

vi.mock('vscode', () => {
  class TreeItem {
    description?: string;
    command?: { command: string; title: string; arguments?: unknown[] };
    constructor(
      public label: string,
      public collapsibleState: number
    ) {}
  }

  class EventEmitter {
    readonly event = () => ({ dispose: () => undefined });
    fire(): void {}
    dispose(): void {}
  }

  return {
    EventEmitter,
    TreeItem,
    TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
    ThemeIcon: class ThemeIcon {
      constructor(public id: string) {}
    },
    Uri: {
      file: (fsPath: string) => ({ fsPath }),
    },
    FileType: { File: 1, Directory: 2 },
    workspace: {
      isTrusted: true,
      workspaceFolders: [{ uri: { fsPath: '/ws' } }],
      getConfiguration: () => ({
        get: (_key: string, fallback: string) => fallback,
      }),
      findFiles: vi.fn(async () => [
        { fsPath: '/ws/.archlens/blueprints/superamazingtest.yaml' },
        { fsPath: '/ws/.archlens/blueprints/archlens/app/adapters-components.yaml' },
      ]),
      fs: {
        readDirectory: vi.fn(async (uri: { fsPath: string }) => {
          if (uri.fsPath === '/ws/.archlens/blueprints') {
            return [
              ['superamazingtest.yaml', 1],
              ['archlens', 2],
            ];
          }
          if (uri.fsPath === '/ws/.archlens/blueprints/archlens') {
            return [['app', 2]];
          }
          if (uri.fsPath === '/ws/.archlens/blueprints/archlens/app') {
            return [['adapters-components.yaml', 1]];
          }
          throw new Error(`missing ${uri.fsPath}`);
        }),
      },
      asRelativePath: (uri: { fsPath: string }) => uri.fsPath,
    },
  };
});

const { FilesTreeProvider, revealScopedFile } = await import('./filesTree');

function file(name: string): BlueprintFileNode {
  return {
    kind: 'file',
    path: `/ws/.archlens/blueprints/${name}`,
    name,
  };
}

describe('FilesTreeProvider', () => {
  afterEach(() => {
    vi.mocked(vscode.workspace.fs.readDirectory).mockImplementation(async uri => {
      if (uri.fsPath === '/ws/.archlens/blueprints') {
        return [
          ['superamazingtest.yaml', vscode.FileType.File],
          ['archlens', vscode.FileType.Directory],
        ];
      }
      if (uri.fsPath === '/ws/.archlens/blueprints/archlens') {
        return [['app', vscode.FileType.Directory]];
      }
      if (uri.fsPath === '/ws/.archlens/blueprints/archlens/app') {
        return [['adapters-components.yaml', vscode.FileType.File]];
      }
      throw new Error(`missing ${uri.fsPath}`);
    });
  });

  it('opens the architecture map', () => {
    const provider = new FilesTreeProvider();

    expect(provider.getTreeItem(file('checkout.yaml')).command).toEqual({
      command: 'archlens.openFilesMap',
      title: 'Open architecture map',
    });
  });

  it('lists workspace blueprint YAML while workspace search is still running', async () => {
    vi.mocked(vscode.workspace.findFiles).mockImplementationOnce(
      () =>
        new Promise(resolve => {
          setTimeout(
            () =>
              resolve([
                vscode.Uri.file('/ws/.archlens/blueprints/superamazingtest.yaml'),
                vscode.Uri.file('/ws/.archlens/blueprints/archlens/app/adapters-components.yaml'),
              ]),
            1500
          );
        })
    );
    const provider = new FilesTreeProvider();
    const started = Date.now();

    const children = await provider.getChildren();

    expect(Date.now() - started).toBeLessThan(400);
    expect(children).toEqual([
      {
        kind: 'folder',
        path: '/ws/.archlens/blueprints/archlens',
        name: 'archlens',
        children: [
          {
            kind: 'folder',
            path: '/ws/.archlens/blueprints/archlens/app',
            name: 'app',
            children: [
              {
                kind: 'file',
                path: '/ws/.archlens/blueprints/archlens/app/adapters-components.yaml',
                name: 'adapters-components.yaml',
              },
            ],
          },
        ],
      },
      {
        kind: 'file',
        path: '/ws/.archlens/blueprints/superamazingtest.yaml',
        name: 'superamazingtest.yaml',
      },
    ]);
  });

  it('lists workspace blueprint YAML as the blueprints folder tree', async () => {
    const provider = new FilesTreeProvider();

    await expect(provider.getChildren()).resolves.toEqual([
      {
        kind: 'folder',
        path: '/ws/.archlens/blueprints/archlens',
        name: 'archlens',
        children: [
          {
            kind: 'folder',
            path: '/ws/.archlens/blueprints/archlens/app',
            name: 'app',
            children: [
              {
                kind: 'file',
                path: '/ws/.archlens/blueprints/archlens/app/adapters-components.yaml',
                name: 'adapters-components.yaml',
              },
            ],
          },
        ],
      },
      {
        kind: 'file',
        path: '/ws/.archlens/blueprints/superamazingtest.yaml',
        name: 'superamazingtest.yaml',
      },
    ]);
  });

  it('keeps the system folder in Files when every YAML sits inside it', async () => {
    vi.mocked(vscode.workspace.fs.readDirectory).mockImplementation(async uri => {
      if (uri.fsPath === '/ws/.archlens/blueprints')
        return [['archlens', vscode.FileType.Directory]];
      if (uri.fsPath === '/ws/.archlens/blueprints/archlens') {
        return [['context.yaml', vscode.FileType.File]];
      }
      throw new Error(`missing ${uri.fsPath}`);
    });
    const provider = new FilesTreeProvider();

    await expect(provider.getChildren()).resolves.toEqual([
      {
        kind: 'folder',
        path: '/ws/.archlens/blueprints/archlens',
        name: 'archlens',
        children: [
          {
            kind: 'file',
            path: '/ws/.archlens/blueprints/archlens/context.yaml',
            name: 'context.yaml',
          },
        ],
      },
    ]);
  });

  it('expands a Files folder to the YAML inside it', async () => {
    const provider = new FilesTreeProvider();
    const [folder] = await provider.getChildren();

    expect(folder).toMatchObject({ kind: 'folder', name: 'archlens' });
    if (!folder || folder.kind !== 'folder') {
      throw new Error('expected the archlens folder');
    }

    await expect(provider.getChildren(folder)).resolves.toEqual(folder.children);
    expect(provider.getTreeItem(folder).collapsibleState).toBe(
      vscode.TreeItemCollapsibleState.Collapsed
    );
    expect(provider.getTreeItem(folder).command).toBeUndefined();
  });

  it('lists only workspace blueprint YAML files', async () => {
    const storageRoot = mkdtempSync(path.join(tmpdir(), 'archlens-files-'));
    mkdirSync(path.join(storageRoot, 'blueprints'));
    const storedPath = path.join(storageRoot, 'blueprints', 'generated.yaml');
    writeFileSync(storedPath, 'level: context\nnodes: []\n');
    const provider = new FilesTreeProvider(vscode.Uri.file(storageRoot));

    const children = await provider.getChildren();

    expect(children).toEqual([
      {
        kind: 'folder',
        path: '/ws/.archlens/blueprints/archlens',
        name: 'archlens',
        children: [
          {
            kind: 'folder',
            path: '/ws/.archlens/blueprints/archlens/app',
            name: 'app',
            children: [
              {
                kind: 'file',
                path: '/ws/.archlens/blueprints/archlens/app/adapters-components.yaml',
                name: 'adapters-components.yaml',
              },
            ],
          },
        ],
      },
      {
        kind: 'file',
        path: '/ws/.archlens/blueprints/superamazingtest.yaml',
        name: 'superamazingtest.yaml',
      },
    ]);
    expect(children).not.toContainEqual(expect.objectContaining({ path: storedPath }));
  });

  it('parents a nested Files row so the view can reveal it', async () => {
    const provider = new FilesTreeProvider();
    await provider.getChildren();
    const file = await provider.nodeForScope({
      path: '/ws/.archlens/blueprints/archlens/app/adapters-components.yaml',
    });

    expect(file).toMatchObject({
      kind: 'file',
      name: 'adapters-components.yaml',
    });
    if (!file) throw new Error('expected the nested blueprint file');
    expect(provider.getParent(file)).toMatchObject({
      kind: 'folder',
      path: '/ws/.archlens/blueprints/archlens/app',
    });
  });

  it('reveals the in-scope blueprint file without taking focus from the canvas', async () => {
    const provider = new FilesTreeProvider();
    const revealed: { id?: string; options?: { select?: boolean; focus?: boolean } }[] = [];

    await revealScopedFile(
      {
        reveal: (element, options) => {
          revealed.push({ id: element.path, options });
          return Promise.resolve();
        },
      },
      provider,
      { path: '/ws/.archlens/blueprints/superamazingtest.yaml' }
    );

    expect(revealed).toEqual([
      {
        id: '/ws/.archlens/blueprints/superamazingtest.yaml',
        options: { select: true, focus: false },
      },
    ]);
  });

  it('deduplicates concurrent getChildren calls while loading', async () => {
    vi.mocked(vscode.workspace.fs.readDirectory).mockClear();
    const provider = new FilesTreeProvider();

    const [first, second] = await Promise.all([provider.getChildren(), provider.getChildren()]);

    expect(first).toEqual(second);
    expect(vi.mocked(vscode.workspace.fs.readDirectory)).toHaveBeenCalledTimes(3);
  });
});
