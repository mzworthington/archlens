import {
  Project,
  SyntaxKind,
  ImportDeclaration,
  NewExpression,
  CallExpression,
  type SourceFile,
} from 'ts-morph';
import * as path from 'path';
import * as fs from 'fs';
import type { CodebaseParserPort } from '@archlens/analysis/ports';
import type { ParsedSourceFile } from '@archlens/analysis/types';
import type { AnalysisOptions } from '@archlens/analysis/options';
import { isTestSourcePath } from '@archlens/analysis/test-path';
import { createSourcePathFilter } from '../pathFilter/sourcePathFilter';
import { throwIfAborted } from '@archlens/analysis/cancellation';

function simpleTypeName(raw: string): string {
  const withoutGenerics = raw.split('<')[0]?.trim() ?? '';
  return withoutGenerics.slice(withoutGenerics.lastIndexOf('.') + 1);
}

function collectImplementedBaseTypes(sourceFile: SourceFile): string[] {
  const baseTypes: string[] = [];
  for (const cls of sourceFile.getClasses()) {
    for (const impl of cls.getImplements()) {
      const name = simpleTypeName(impl.getExpression().getText());
      if (name) baseTypes.push(name);
    }
  }
  return baseTypes;
}

export class TsMorphParserAdapter implements CodebaseParserPort {
  constructor(
    private options: Pick<AnalysisOptions, 'ignore' | 'include'> = { ignore: [], include: [] }
  ) {}

  async parseSourceFiles(globPattern: string, signal?: AbortSignal): Promise<ParsedSourceFile[]> {
    throwIfAborted(signal);

    const tsConfigPath = path.resolve(process.cwd(), 'tsconfig.json');
    const project = new Project(
      fs.existsSync(tsConfigPath)
        ? {
            tsConfigFilePath: tsConfigPath,
            skipAddingFilesFromTsConfig: true,
          }
        : {}
    );

    const pathFilter = createSourcePathFilter(process.cwd(), this.options);
    const resolvedPattern = path.resolve(process.cwd(), globPattern);
    project.addSourceFilesAtPaths([resolvedPattern]);

    const sourceFiles = project.getSourceFiles().filter(sf => {
      const relativePath = path.relative(process.cwd(), sf.getFilePath());
      return !pathFilter.shouldSkip(relativePath);
    });
    const result: ParsedSourceFile[] = [];

    for (const sourceFile of sourceFiles) {
      throwIfAborted(signal);

      const filePath = sourceFile.getFilePath();
      const relativePath = path.relative(process.cwd(), filePath);
      const baseName = path.basename(relativePath, path.extname(relativePath));
      const isTestFile = isTestSourcePath(relativePath);

      const imports = sourceFile.getImportDeclarations().map((imp: ImportDeclaration) => ({
        moduleSpecifier: imp.getModuleSpecifierValue(),
      }));

      const reExports = sourceFile
        .getExportDeclarations()
        .map(exp => exp.getModuleSpecifierValue())
        .filter((specifier): specifier is string => !!specifier)
        .map(moduleSpecifier => ({ moduleSpecifier }));

      const newExpressions = sourceFile
        .getDescendantsOfKind(SyntaxKind.NewExpression)
        .map((newExpr: NewExpression) => ({
          className: newExpr.getExpression().getText(),
        }));

      const callExpressions = sourceFile
        .getDescendantsOfKind(SyntaxKind.CallExpression)
        .map((callExpr: CallExpression) => callExpr.getExpression().getText());

      const declaredInterfaces = sourceFile
        .getInterfaces()
        .map(iface => iface.getName())
        .filter((name): name is string => Boolean(name));

      result.push({
        filePath,
        relativePath,
        baseName,
        isTestFile,
        imports,
        reExports,
        newExpressions,
        callExpressions,
        namespaces: [],
        declaredTypes: [...declaredInterfaces],
        declaredInterfaces,
        baseTypes: collectImplementedBaseTypes(sourceFile),
      });
    }

    return result;
  }
}
