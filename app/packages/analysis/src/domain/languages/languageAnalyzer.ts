import { type SystemNode, slugify } from '@archlens/core';
import type { ParsedSourceFile } from '../types';

export interface ContainerInfo {
  entityRef: string;
  name: string;
  type:
    | 'gateway-api'
    | 'background-worker'
    | 'container'
    | 'relational-database'
    | 'event-broker'
    | 'rest-api'
    | 'cache-store'
    | 'software-system';
  description: string;
  technology: string;
}

export interface LanguageAnalyzer {
  supports(fileExt: string): boolean;

  createNode(sourceFile: ParsedSourceFile, cleanFileId: string, isTestFile: boolean): SystemNode;

  getContainerInfo(
    node: SystemNode,
    systemName: string,
    fileExt: string,
    normalizedPath: string
  ): ContainerInfo | null;
}

export function createDomainServiceNode(
  sourceFile: ParsedSourceFile,
  cleanFileId: string,
  isTestFile: boolean,
  languageLabel: string,
  includeNamespaces = true
): SystemNode {
  return {
    entityRef: cleanFileId,
    type: 'code-module',
    name: `${sourceFile.baseName} Service`,
    isTest: isTestFile,
    properties: {
      filepath: sourceFile.relativePath,
      ...(includeNamespaces ? { namespaces: (sourceFile.namespaces || []).join(',') } : {}),
      technology: `${languageLabel} Domain Service`,
    },
  };
}

export function resolveNamespaceOrFolderContainer(
  node: SystemNode,
  normalizedPath: string,
  technology: string
): ContainerInfo | null {
  const namespacesStr = node.properties?.namespaces as string | undefined;
  const namespaces = namespacesStr ? namespacesStr.split(',').filter(Boolean) : [];
  let containerName = '';
  let containerId = '';

  if (namespaces.length > 0) {
    const parts = namespaces[0].split('.');
    const segment = parts.slice(0, Math.min(parts.length, 2)).join('.');
    if (segment && segment !== 'System' && segment !== 'Microsoft') {
      containerName = segment;
      containerId = slugify(segment);
    }
  }

  if (!containerId) {
    const parts = normalizedPath.split('/');
    const srcIndex = parts.indexOf('src');
    const folderName =
      srcIndex !== -1 && parts.length > srcIndex + 1
        ? parts[srcIndex + 1]
        : parts.length > 2
          ? parts[parts.length - 2]
          : '';

    if (folderName && folderName !== 'src') {
      containerName = folderName;
      containerId = slugify(folderName);
    }
  }

  if (!containerId) return null;

  const isApi =
    containerId.endsWith('api') ||
    containerId.includes('controller') ||
    containerId.includes('server');

  return {
    entityRef: containerId,
    name: containerName,
    type: isApi ? 'gateway-api' : 'container',
    description: isApi
      ? `REST API endpoints for ${containerName}`
      : `Core domain services for ${containerName}`,
    technology,
  };
}
