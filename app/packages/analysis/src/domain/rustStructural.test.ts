import { describe, it, expect } from 'vitest';
import { ModelExtractor } from './modelExtractor';
import type { ParsedSourceFile } from './types';

const parentRef = 'ticker';

function rustFile(
  relativePath: string,
  overrides: Partial<ParsedSourceFile> = {}
): ParsedSourceFile {
  const baseName = overrides.baseName ?? relativePath.split('/').pop()!.replace(/\.rs$/i, '');
  return {
    filePath: relativePath,
    relativePath,
    baseName,
    isTestFile: false,
    imports: [],
    newExpressions: [],
    callExpressions: [],
    ...overrides,
  };
}

describe('rustStructural', () => {
  it('emits file-level implements edges from impl Trait for Type to the trait file', () => {
    const extractor = new ModelExtractor(parentRef);
    const { fileLevelDependencies } = extractor.extractGraph([
      rustFile('crates/ticker-worker/src/catalog.rs', {
        declaredTypes: ['Catalog'],
        declaredInterfaces: ['Catalog'],
      }),
      rustFile('crates/ticker-worker/src/basket.rs', {
        imports: [{ moduleSpecifier: './catalog' }],
        declaredTypes: ['Basket'],
        baseTypes: ['Catalog'],
      }),
    ]);

    expect(fileLevelDependencies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: 'ticker/ticker-worker/basket/basket',
          to: 'ticker/ticker-worker/catalog/catalog',
          type: 'implements',
          description: 'Implements interface',
        }),
      ])
    );
  });

  it('resolves crate:: trait uses to the declaring file via rust module paths', () => {
    const extractor = new ModelExtractor(parentRef);
    const { fileLevelDependencies } = extractor.extractGraph([
      rustFile('crates/ticker-worker/src/catalog.rs', {
        declaredTypes: ['Catalog'],
        declaredInterfaces: ['Catalog'],
      }),
      rustFile('crates/ticker-worker/src/basket.rs', {
        imports: [{ moduleSpecifier: 'crate::catalog::Catalog' }],
        declaredTypes: ['Basket'],
        baseTypes: ['Catalog'],
      }),
    ]);

    expect(fileLevelDependencies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: 'ticker/ticker-worker/basket/basket',
          to: 'ticker/ticker-worker/catalog/catalog',
          type: 'implements',
          description: 'Implements interface',
        }),
      ])
    );
  });
});
