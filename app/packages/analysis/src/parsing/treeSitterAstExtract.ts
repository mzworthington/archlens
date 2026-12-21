import type Parser from 'web-tree-sitter';
import { isTestSourcePath } from '../domain/testPath';
import type { ParsedSourceFile } from '../domain/types';
import { resolveLanguageVisitor, type AstExtractionCollectors } from './languageNodeVisitors';

function extensionOf(path: string): string {
  const idx = path.lastIndexOf('.');
  return idx >= 0 ? path.slice(idx).toLowerCase() : '';
}

function baseNameOf(relativePath: string): string {
  const file = relativePath.split('/').pop() ?? relativePath;
  const idx = file.lastIndexOf('.');
  return idx >= 0 ? file.slice(0, idx) : file;
}

export type ExtractParsedSourceFileInput = {
  filePath: string;
  relativePath: string;
  tree: Parser.Tree;
};

/** Convert a tree-sitter AST into the language-neutral ParsedSourceFile contract. */
export function extractParsedSourceFileFromTree({
  filePath,
  relativePath,
  tree,
}: ExtractParsedSourceFileInput): ParsedSourceFile {
  const visitor = resolveLanguageVisitor(extensionOf(relativePath));
  const collectors: AstExtractionCollectors = {
    imports: [],
    reExports: [],
    newExpressions: [],
    callExpressions: [],
    namespaces: [],
    declaredTypes: [],
    declaredInterfaces: [],
    baseTypes: [],
    referencedTypes: [],
    declaredExtensionMethods: [],
  };

  if (visitor) {
    const stack: Parser.SyntaxNode[] = [tree.rootNode];
    while (stack.length > 0) {
      const node = stack.pop()!;
      visitor(node, collectors);
      for (let i = node.childCount - 1; i >= 0; i--) {
        const child = node.child(i);
        if (child) stack.push(child);
      }
    }
  }

  return {
    filePath,
    relativePath,
    baseName: baseNameOf(relativePath),
    isTestFile: isTestSourcePath(relativePath),
    ...collectors,
  };
}

export {
  collectCyclomaticAstNodes,
  collectFunctionComplexitySlices,
  extractRelativeImportsFromTree,
  TreeSitterScanCache,
  type CachedTreeParse,
} from './treeSitterForensics';
