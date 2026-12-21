import { describe, expect, it, vi } from 'vitest';
import type { SystemTreeNode } from '../features/editorPreview/systemsTree';

vi.mock('vscode', () => {
  class TreeItem {
    description?: string;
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
    TreeItemCollapsibleState: { None: 0, Expanded: 1 },
    ThemeIcon: class ThemeIcon {
      constructor(public id: string) {}
    },
    Uri: {
      file: (fsPath: string) => ({ fsPath }),
    },
    workspace: {
      asRelativePath: (uri: { fsPath: string }) => uri.fsPath,
    },
  };
});

const { SystemsTreeProvider, revealScopedSystem } = await import('./blueprintsTree');

function node(level: SystemTreeNode['level'], name: string): SystemTreeNode {
  return {
    id: name,
    name,
    level,
    entityRef: name,
    path: `/ws/blueprints/${name}.yaml`,
    children: [],
  };
}

describe('SystemsTreeProvider', () => {
  it('labels a blueprint by name without a C4 level suffix', () => {
    const provider = new SystemsTreeProvider();

    expect(provider.getTreeItem(node('context', 'Archlens')).description).toBeUndefined();
    expect(provider.getTreeItem(node('container', 'App Containers')).description).toBeUndefined();
    expect(
      provider.getTreeItem(node('component', 'Domain Components')).description
    ).toBeUndefined();
    expect(provider.getTreeItem(node('context', 'Archlens')).label).toBe('Archlens');
  });

  it('describes diagrams by hotspot count', () => {
    const provider = new SystemsTreeProvider();

    expect(
      provider.getTreeItem({ ...node('component', 'Writers Components'), hotspotCount: 3 })
        .description
    ).toBe('3 hotspots');
    expect(
      provider.getTreeItem({ ...node('component', 'Parsing Components'), hotspotCount: 1 })
        .description
    ).toBe('1 hotspot');
    expect(
      provider.getTreeItem({ ...node('component', 'Domain Components'), hotspotCount: 0 })
        .description
    ).toBeUndefined();
  });

  it('opens a diagram in the map', () => {
    const provider = new SystemsTreeProvider();

    expect(provider.getTreeItem(node('component', 'Writers Components')).command).toEqual({
      command: 'archlens.openSystemsMap',
      title: 'Open architecture map',
    });
  });

  it('reveals the in-scope diagram without taking focus from the canvas', async () => {
    const target = node('component', 'Canvas Components');
    const revealed: { id?: string; options?: { select?: boolean; focus?: boolean } }[] = [];

    await revealScopedSystem(
      {
        reveal: (element, options) => {
          revealed.push({ id: element.id, options });
          return Promise.resolve();
        },
      },
      { nodeForScope: async () => target } as unknown as InstanceType<typeof SystemsTreeProvider>,
      { path: target.path, entityRef: 'acme/app/canvas/statefragment' }
    );

    expect(revealed).toEqual([
      { id: 'Canvas Components', options: { select: true, focus: false } },
    ]);
  });
});
