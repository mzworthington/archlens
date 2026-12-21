import * as vscode from 'vscode';
import {
  DEFAULT_BLUEPRINTS_FOLDER,
  safeBlueprintsFolder,
  sameEditorPath,
} from '../features/editorPreview/copyConstants';
import {
  buildBlueprintFileTree,
  type BlueprintFileNode,
  type BlueprintTreeNode,
} from '../features/editorPreview/filesTree';
import { findBlueprintUris } from './blueprintsTree';

export class FilesTreeProvider implements vscode.TreeDataProvider<BlueprintTreeNode> {
  private readonly onDidChangeEmitter = new vscode.EventEmitter<BlueprintTreeNode | undefined>();
  readonly onDidChangeTreeData = this.onDidChangeEmitter.event;
  private roots: BlueprintTreeNode[] | undefined;
  private loading: Promise<BlueprintTreeNode[]> | undefined;
  private generation = 0;

  constructor(private readonly storageUri?: vscode.Uri) {}

  refresh(): void {
    this.generation += 1;
    this.roots = undefined;
    this.onDidChangeEmitter.fire(undefined);
  }

  getParent(element: BlueprintTreeNode): BlueprintTreeNode | undefined {
    return findParent(this.roots ?? [], element);
  }

  async nodeForScope(scope: { readonly path?: string }): Promise<BlueprintFileNode | undefined> {
    if (!scope.path) return undefined;
    return findFile(await this.ensureTree(), scope.path);
  }

  getTreeItem(element: BlueprintTreeNode): vscode.TreeItem {
    switch (element.kind) {
      case 'folder': {
        const item = new vscode.TreeItem(element.name, vscode.TreeItemCollapsibleState.Collapsed);
        item.id = element.path;
        item.resourceUri = vscode.Uri.file(element.path);
        item.iconPath = vscode.ThemeIcon.Folder;
        item.contextValue = 'archlens.files.folder';
        return item;
      }
      case 'file': {
        const uri = vscode.Uri.file(element.path);
        const item = new vscode.TreeItem(element.name, vscode.TreeItemCollapsibleState.None);
        item.id = element.path;
        item.resourceUri = uri;
        item.iconPath = vscode.ThemeIcon.File;
        item.contextValue = 'archlens.files.file';
        item.command = {
          command: 'archlens.openFilesMap',
          title: 'Open architecture map',
        };
        return item;
      }
      default: {
        const exhaustive: never = element;
        return exhaustive;
      }
    }
  }

  async getChildren(element?: BlueprintTreeNode): Promise<BlueprintTreeNode[]> {
    if (!element) return this.ensureTree();
    switch (element.kind) {
      case 'folder':
        return [...element.children];
      case 'file':
        return [];
      default: {
        const exhaustive: never = element;
        return exhaustive;
      }
    }
  }

  private ensureTree(): Promise<BlueprintTreeNode[]> {
    if (this.roots) return Promise.resolve(this.roots);
    const generation = this.generation;
    if (this.loading) return this.loading;
    const loading = this.readTree().then(roots => {
      if (this.generation !== generation) {
        if (this.loading === loading) this.loading = undefined;
        return this.ensureTree();
      }
      this.roots = roots;
      return roots;
    });
    this.loading = loading;
    return loading.finally(() => {
      if (this.loading === loading) this.loading = undefined;
    });
  }

  private async readTree(): Promise<BlueprintTreeNode[]> {
    const uris = await findBlueprintUris(this.storageUri);
    const configured = vscode.workspace
      .getConfiguration('archlens')
      .get('blueprintsFolder', DEFAULT_BLUEPRINTS_FOLDER);
    return buildBlueprintFileTree(
      uris.map(uri => ({ path: uri.fsPath })),
      safeBlueprintsFolder(configured)
    );
  }

  dispose(): void {
    this.onDidChangeEmitter.dispose();
  }
}

function findFile(
  nodes: readonly BlueprintTreeNode[],
  filePath: string
): BlueprintFileNode | undefined {
  for (const node of nodes) {
    switch (node.kind) {
      case 'file':
        if (sameEditorPath(node.path, filePath)) return node;
        break;
      case 'folder': {
        const found = findFile(node.children, filePath);
        if (found) return found;
        break;
      }
      default: {
        const exhaustive: never = node;
        return exhaustive;
      }
    }
  }
  return undefined;
}

function findParent(
  nodes: readonly BlueprintTreeNode[],
  element: BlueprintTreeNode,
  parent?: BlueprintTreeNode
): BlueprintTreeNode | undefined {
  for (const node of nodes) {
    if (node === element || node.path === element.path) return parent;
    if (node.kind === 'folder') {
      const found = findParent(node.children, element, node);
      if (found) return found;
    }
  }
  return undefined;
}

interface RevealableFilesTree {
  reveal(
    element: BlueprintFileNode,
    options?: { select?: boolean; focus?: boolean; expand?: boolean | number }
  ): Thenable<void>;
}

let revealToken = 0;

export async function revealScopedFile(
  tree: RevealableFilesTree,
  provider: Pick<FilesTreeProvider, 'nodeForScope'>,
  scope: { readonly path?: string }
): Promise<void> {
  const token = ++revealToken;
  const node = await provider.nodeForScope(scope);
  if (!node || token !== revealToken) return;
  try {
    await tree.reveal(node, { select: true, focus: false });
  } catch {
    // The files view is hidden, or the row is not registered yet.
  }
}
