import path from 'node:path';
import type { C4Level } from '@archlens/core';
import * as vscode from 'vscode';
import {
  blueprintRelativeKey,
  safeBlueprintsFolder,
} from '../features/editorPreview/copyConstants';
import type { BlueprintFile } from '../features/editorPreview/ports';
import { buildSystemsTree, type SystemTreeNode } from '../features/editorPreview/systemsTree';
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

  constructor(private readonly storageUri?: vscode.Uri) {}

  refresh(): void {
    this.onDidChangeEmitter.fire(undefined);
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
