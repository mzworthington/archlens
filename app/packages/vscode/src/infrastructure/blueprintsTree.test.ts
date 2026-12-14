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

const { SystemsTreeProvider } = await import('./blueprintsTree');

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
});
