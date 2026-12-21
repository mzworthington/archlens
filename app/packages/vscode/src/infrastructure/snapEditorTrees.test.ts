import { describe, expect, it, vi } from 'vitest';
import type { BlueprintFileNode } from '../features/editorPreview/filesTree';
import type { SystemTreeNode } from '../features/editorPreview/systemsTree';

vi.mock('vscode', () => ({
  EventEmitter: class EventEmitter {
    readonly event = () => ({ dispose: () => undefined });
    fire(): void {}
    dispose(): void {}
  },
  TreeItem: class TreeItem {
    constructor(
      public label: string,
      public collapsibleState: number
    ) {}
  },
  TreeItemCollapsibleState: { None: 0, Expanded: 1 },
  ThemeIcon: class ThemeIcon {
    constructor(public id: string) {}
  },
  Uri: { file: (fsPath: string) => ({ fsPath }) },
  workspace: {
    isTrusted: true,
    getConfiguration: () => ({ get: (_key: string, fallback: string) => fallback }),
    findFiles: async () => [],
    asRelativePath: (uri: { fsPath: string }) => uri.fsPath,
  },
}));

const { snapEditorTrees } = await import('./snapEditorTrees');

const canvasDiagram: SystemTreeNode = {
  id: 'Canvas Components',
  name: 'Canvas Components',
  level: 'component',
  entityRef: 'archlens/app/canvas',
  path: '/ws/blueprints/canvas-components.yaml',
  children: [],
};

const canvasFile: BlueprintFileNode = {
  kind: 'file',
  path: '/ws/blueprints/canvas-components.yaml',
  name: 'canvas-components.yaml',
};

describe('snapEditorTrees', () => {
  it('snaps Files to the in-scope diagram without taking focus from the canvas', async () => {
    const filesRevealed: { id?: string; options?: { select?: boolean; focus?: boolean } }[] = [];

    await snapEditorTrees({
      systemsView: { reveal: async () => undefined },
      systemsTree: { nodeForScope: async () => canvasDiagram },
      filesView: {
        reveal: (element, options) => {
          filesRevealed.push({ id: 'path' in element ? element.path : undefined, options });
          return Promise.resolve();
        },
      },
      filesTree: {
        nodeForScope: async scope => (scope.path === canvasDiagram.path ? canvasFile : undefined),
      },
      filesVisible: true,
      scope: {
        path: '/ws/blueprints/archlens-app.yaml',
        entityRef: 'archlens/app/canvas/statefragment',
      },
    });

    expect(filesRevealed).toEqual([
      {
        id: '/ws/blueprints/canvas-components.yaml',
        options: { select: true, focus: false },
      },
    ]);
  });

  it('does not reveal Files while snapping the open map', async () => {
    const filesRevealed: string[] = [];

    await snapEditorTrees({
      systemsView: { reveal: async () => undefined },
      systemsTree: { nodeForScope: async () => canvasDiagram },
      filesView: {
        reveal: element => {
          filesRevealed.push('path' in element ? element.path : '');
          return Promise.resolve();
        },
      },
      filesTree: {
        nodeForScope: async scope => (scope.path === canvasDiagram.path ? canvasFile : undefined),
      },
      scope: {
        path: '/ws/blueprints/archlens-app.yaml',
        entityRef: 'archlens/app/canvas/statefragment',
      },
    });

    expect(filesRevealed).toEqual([]);
  });
});
