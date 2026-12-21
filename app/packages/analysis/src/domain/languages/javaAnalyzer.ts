import { type SystemNode, slugify } from '@archlens/core';
import type { ParsedSourceFile } from '../types';
import {
  createDomainServiceNode,
  type ContainerInfo,
  type LanguageAnalyzer,
} from './languageAnalyzer';

function javaContainerInfo(segment: string): ContainerInfo {
  const lower = segment.toLowerCase();
  const isApi =
    lower.includes('controller') ||
    lower.includes('rest') ||
    lower.includes('api') ||
    lower.includes('web');
  return {
    entityRef: slugify(segment),
    name: segment,
    type: isApi ? 'rest-api' : 'background-worker',
    description: isApi ? `REST controllers for ${segment}` : `Java/Kotlin package: ${segment}`,
    technology: 'Java / JVM',
  };
}

export class JavaAnalyzer implements LanguageAnalyzer {
  supports(fileExt: string): boolean {
    return fileExt === 'java' || fileExt === 'kt' || fileExt === 'kts';
  }

  createNode(sourceFile: ParsedSourceFile, cleanFileId: string, isTestFile: boolean): SystemNode {
    const ext = sourceFile.relativePath.split('.').pop()?.toLowerCase() ?? 'java';
    const lang = ext === 'java' ? 'Java' : 'Kotlin';
    return createDomainServiceNode(sourceFile, cleanFileId, isTestFile, lang);
  }

  getContainerInfo(
    node: SystemNode,
    _systemName: string,
    _fileExt: string,
    normalizedPath: string
  ): ContainerInfo | null {
    const namespacesStr = node.properties?.namespaces as string | undefined;
    const namespaces = namespacesStr ? namespacesStr.split(',').filter(Boolean) : [];

    if (namespaces.length > 0) {
      const meaningful = namespaces[0].split('.').slice(2);
      if (meaningful.length > 0) {
        return javaContainerInfo(meaningful[0]);
      }
    }

    const parts = normalizedPath.split('/');
    const javaIdx = parts.lastIndexOf('java');
    const dirParts = javaIdx !== -1 ? parts.slice(javaIdx + 1, -1) : parts.slice(0, -1);
    const meaningful = dirParts.slice(2);
    const segment = meaningful[0] ?? dirParts[dirParts.length - 1];

    return segment ? javaContainerInfo(segment) : null;
  }
}
