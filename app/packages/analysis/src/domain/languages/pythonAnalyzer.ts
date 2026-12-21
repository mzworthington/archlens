import type { SystemNode } from '@archlens/core';
import type { ParsedSourceFile } from '../types';
import {
  createDomainServiceNode,
  resolveNamespaceOrFolderContainer,
  type ContainerInfo,
  type LanguageAnalyzer,
} from './languageAnalyzer';

export class PythonAnalyzer implements LanguageAnalyzer {
  supports(fileExt: string): boolean {
    return fileExt === 'py';
  }

  createNode(sourceFile: ParsedSourceFile, cleanFileId: string, isTestFile: boolean): SystemNode {
    return createDomainServiceNode(sourceFile, cleanFileId, isTestFile, 'Python');
  }

  getContainerInfo(
    node: SystemNode,
    _systemName: string,
    _fileExt: string,
    normalizedPath: string
  ): ContainerInfo | null {
    return resolveNamespaceOrFolderContainer(node, normalizedPath, 'Python');
  }
}
