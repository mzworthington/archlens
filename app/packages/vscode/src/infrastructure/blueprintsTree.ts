import path from 'node:path';
import type { C4Level } from '@archlens/core';
import * as vscode from 'vscode';
import {
  blueprintRelativeKey,
  safeBlueprintsFolder,
} from '../features/editorPreview/copyConstants';
import type { BlueprintFile } from '../features/editorPreview/ports';
import {
  buildSystemsTree,
  findScopedSystemNode,
  parentIndex,
  type SystemTreeNode,
  type SystemTreeScope,
} from '../features/editorPreview/systemsTree';
import { listStoredBlueprintPaths } from './extensionStorage';

async function findBlueprintUris(storageUri?: vscode.Uri): Promise<vscode.Uri[]> {
  if (!vscode.workspace.isTrusted) {
    return [];
  }
  const configured = vscode.workspace
    .getConfiguration('archlens')
    .get('blueprintsFolder', 'blueprints');
  const folder = safeBlueprintsFolder(configured);
  const workspaceUris = await vscode.workspace.findFiles(`${folder}/**/*.{yaml,yml}`);
  const storedUris = storageUri?.fsPath
    ? listStoredBlueprintPaths(storageUri.fsPath, folder).map(filePath => vscode.Uri.file(filePath))
    : [];
  const seen = new Set<string>();
  const combined: vscode.Uri[] = [];
  for (const uri of [...storedUris, ...workspaceUris]) {
    const key = blueprintRelativeKey(uri.fsPath, folder, storageUri?.fsPath);
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(uri);
  }
  return combined.sort((a, b) => a.fsPath.localeCompare(b.fsPath));
}

function traceLensDescription(node: SystemTreeNode): string | undefined {
  const count = node.hotspotCount ?? 0;
  if (count === 0) return undefined;
  return count === 1 ? '1 hotspot' : `${count} hotspots`;
}

function levelIcon(level: C4Level): string {
  switch (level) {
    case 'context':
      return 'layers';
    case 'container':
      return 'server';
    case 'component':
      return 'extensions';
    case 'code':
      return 'code';
  }
}

export class SystemsTreeProvider implements vscode.TreeDataProvider<SystemTreeNode> {
  private readonly onDidChangeEmitter = new vscode.EventEmitter<SystemTreeNode | undefined>();
  readonly onDidChangeTreeData = this.onDidChangeEmitter.event;
  private roots: SystemTreeNode[] | undefined;
  private parents = new Map<string, SystemTreeNode>();
  private loading: Promise<SystemTreeNode[]> | undefined;
  private generation = 0;

  constructor(private readonly storageUri?: vscode.Uri) {}

  refresh(): void {
    this.generation += 1;
    this.roots = undefined;
    this.parents = new Map();
    this.onDidChangeEmitter.fire(undefined);
  }

  getParent(element: SystemTreeNode): SystemTreeNode | undefined {
    return this.parents.get(element.id);
  }

  async nodeForScope(scope: SystemTreeScope): Promise<SystemTreeNode | undefined> {
    const roots = await this.ensureRoots();
    return findScopedSystemNode(roots, scope);
  }

  getTreeItem(node: SystemTreeNode): vscode.TreeItem {
    const uri = vscode.Uri.file(node.path);
    const relativePath = vscode.workspace.asRelativePath(uri, false) || path.basename(node.path);
    const collapsibleState =
      node.children.length > 0
        ? vscode.TreeItemCollapsibleState.Expanded
        : vscode.TreeItemCollapsibleState.None;
    const item = new vscode.TreeItem(node.name, collapsibleState);
    item.id = node.id;
    item.resourceUri = uri;
    item.description = traceLensDescription(node);
    item.iconPath = new vscode.ThemeIcon(levelIcon(node.level));
    item.tooltip = `${node.name} (${node.level}) — ${relativePath}`;
    item.command = {
      command: 'archlens.openArchitectureMap',
      title: 'Open architecture map',
      arguments: [uri],
    };
    return item;
  }

  async getChildren(element?: SystemTreeNode): Promise<SystemTreeNode[]> {
    if (element) {
      return [...element.children];
    }
    return this.ensureRoots();
  }

  private ensureRoots(): Promise<SystemTreeNode[]> {
    if (this.roots) return Promise.resolve(this.roots);
    const generation = this.generation;
    if (this.loading) return this.loading;
    const loading = this.readRoots().then(roots => {
      if (this.generation !== generation) {
        if (this.loading === loading) this.loading = undefined;
        return this.ensureRoots();
      }
      this.roots = roots;
      this.parents = new Map(parentIndex(roots));
      return roots;
    });
    this.loading = loading;
    return loading.finally(() => {
      if (this.loading === loading) this.loading = undefined;
    });
  }

  private async readRoots(): Promise<SystemTreeNode[]> {
    const uris = await findBlueprintUris(this.storageUri);
    if (uris.length === 0) {
      return [];
    }
    const decoder = new TextDecoder();
    const readResults = await Promise.all(
      uris.map(async uri => {
        try {
          const bytes = await vscode.workspace.fs.readFile(uri);
          return { path: uri.fsPath, content: decoder.decode(bytes) } satisfies BlueprintFile;
        } catch {
          return undefined;
        }
      })
    );
    const files = readResults.filter((file): file is BlueprintFile => file !== undefined);
    const workspaceName = vscode.workspace.workspaceFolders?.[0]?.name;
    return buildSystemsTree(files, workspaceName);
  }

  dispose(): void {
    this.onDidChangeEmitter.dispose();
  }
}

interface RevealableSystemsTree {
  reveal(
    element: SystemTreeNode,
    options?: { select?: boolean; focus?: boolean; expand?: boolean | number }
  ): Thenable<void>;
}

let revealToken = 0;

export async function revealScopedSystem(
  tree: RevealableSystemsTree,
  provider: Pick<SystemsTreeProvider, 'nodeForScope'>,
  scope: SystemTreeScope
): Promise<void> {
  const token = ++revealToken;
  const node = await provider.nodeForScope(scope);
  if (!node || token !== revealToken) return;
  try {
    await tree.reveal(node, { select: true, focus: false });
  } catch {
    // The systems view is hidden, or the row is not registered yet.
  }
}
