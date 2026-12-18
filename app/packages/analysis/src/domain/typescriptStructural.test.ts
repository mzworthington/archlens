import { describe, it, expect } from 'vitest';
import type { ParsedSourceFile } from './types';
import { ModelExtractor } from './modelExtractor';

function tsFile(relativePath: string, overrides: Partial<ParsedSourceFile> = {}): ParsedSourceFile {
  const baseName = relativePath
    .split('/')
    .pop()!
    .replace(/\.(ts|tsx|js|jsx)$/, '');
  return {
    filePath: relativePath,
    relativePath,
    baseName,
    isTestFile: false,
    imports: [],
    reExports: [],
    newExpressions: [],
    callExpressions: [],
    ...overrides,
  };
}

describe('typescriptStructural', () => {
  it('emits implements file-level edges when a class base type is an imported interface', () => {
    const extractor = new ModelExtractor('blueprint/app', {
      workspacePackageRoots: ['packages'],
    });

    const { fileLevelDependencies } = extractor.extractGraph([
      tsFile('app/packages/catalog/src/services/ICatalogService.ts', {
        declaredTypes: ['ICatalogService'],
        declaredInterfaces: ['ICatalogService'],
      }),
      tsFile('app/packages/catalog/src/services/CatalogService.ts', {
        imports: [{ moduleSpecifier: './ICatalogService' }],
        declaredTypes: ['CatalogService'],
        baseTypes: ['ICatalogService'],
      }),
    ]);

    expect(fileLevelDependencies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: 'blueprint/app/catalog/services/catalog-service',
          to: 'blueprint/app/catalog/services/i-catalog-service',
          type: 'implements',
          description: 'Implements interface',
        }),
      ])
    );
  });

  it('keeps existing TypeScript import edges alongside implements edges', () => {
    const extractor = new ModelExtractor('blueprint/app', {
      workspacePackageRoots: ['packages'],
    });

    const { fileLevelDependencies } = extractor.extractGraph([
      tsFile('app/packages/catalog/src/services/ICatalogService.ts', {
        declaredTypes: ['ICatalogService'],
        declaredInterfaces: ['ICatalogService'],
      }),
      tsFile('app/packages/catalog/src/services/CatalogService.ts', {
        imports: [{ moduleSpecifier: './ICatalogService' }],
        declaredTypes: ['CatalogService'],
        baseTypes: ['ICatalogService'],
      }),
    ]);

    expect(fileLevelDependencies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: 'blueprint/app/catalog/services/catalog-service',
          to: 'blueprint/app/catalog/services/i-catalog-service',
          type: 'direct-call',
        }),
        expect.objectContaining({
          from: 'blueprint/app/catalog/services/catalog-service',
          to: 'blueprint/app/catalog/services/i-catalog-service',
          type: 'implements',
          description: 'Implements interface',
        }),
      ])
    );
  });

  it('does not emit implements edges when the interface file is not imported', () => {
    const extractor = new ModelExtractor('blueprint/app', {
      workspacePackageRoots: ['packages'],
    });

    const { fileLevelDependencies } = extractor.extractGraph([
      tsFile('app/packages/catalog/src/services/ICatalogService.ts', {
        declaredTypes: ['ICatalogService'],
        declaredInterfaces: ['ICatalogService'],
      }),
      tsFile('app/packages/catalog/src/services/CatalogService.ts', {
        declaredTypes: ['CatalogService'],
        baseTypes: ['ICatalogService'],
      }),
    ]);

    expect(fileLevelDependencies).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'implements',
        }),
      ])
    );
  });

  it('does not emit a file-level self-loop when a class implements an interface in the same file', () => {
    const extractor = new ModelExtractor('blueprint/app', {
      workspacePackageRoots: ['packages'],
    });

    const { fileLevelDependencies } = extractor.extractGraph([
      tsFile('app/packages/catalog/src/services/CatalogService.ts', {
        declaredTypes: ['CatalogService', 'ICatalogService'],
        declaredInterfaces: ['ICatalogService'],
        baseTypes: ['ICatalogService'],
      }),
    ]);

    expect(fileLevelDependencies).toEqual([]);
  });

  it('emits implements file-level edges for JavaScript sources using the same contract', () => {
    const extractor = new ModelExtractor('blueprint/app', {
      workspacePackageRoots: ['packages'],
    });

    const { fileLevelDependencies } = extractor.extractGraph([
      tsFile('app/packages/catalog/src/services/ICatalogService.js', {
        declaredTypes: ['ICatalogService'],
        declaredInterfaces: ['ICatalogService'],
      }),
      tsFile('app/packages/catalog/src/services/CatalogService.js', {
        imports: [{ moduleSpecifier: './ICatalogService' }],
        declaredTypes: ['CatalogService'],
        baseTypes: ['ICatalogService'],
      }),
    ]);

    expect(fileLevelDependencies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: 'blueprint/app/catalog/services/catalog-service',
          to: 'blueprint/app/catalog/services/i-catalog-service',
          type: 'implements',
          description: 'Implements interface',
        }),
      ])
    );
  });
});
