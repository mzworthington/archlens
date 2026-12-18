import { describe, it, expect } from 'vitest';
import { ModelExtractor } from './modelExtractor';
import type { ParsedSourceFile } from './types';

const parentRef = 'eshop';

function javaFile(
  partial: Partial<ParsedSourceFile> & Pick<ParsedSourceFile, 'relativePath' | 'baseName'>
): ParsedSourceFile {
  return {
    filePath: partial.relativePath,
    isTestFile: false,
    imports: [],
    newExpressions: [],
    callExpressions: [],
    ...partial,
  };
}

describe('javaDependencies', () => {
  it('emits implements file-level edges from a Java import of a declared interface', () => {
    const extractor = new ModelExtractor(parentRef);
    const { fileLevelDependencies, fileLevelNodesMap } = extractor.extractGraph(
      [
        javaFile({
          relativePath: 'src/main/java/com/acme/catalog/CatalogService.java',
          baseName: 'CatalogService',
          imports: [{ moduleSpecifier: 'com.acme.catalog.ICatalogService' }],
          namespaces: ['com.acme.catalog'],
          declaredTypes: ['CatalogService'],
          baseTypes: ['ICatalogService'],
          referencedTypes: ['ICatalogService'],
        }),
        javaFile({
          relativePath: 'src/main/java/com/acme/catalog/ICatalogService.java',
          baseName: 'ICatalogService',
          namespaces: ['com.acme.catalog'],
          declaredTypes: ['ICatalogService'],
          declaredInterfaces: ['ICatalogService'],
        }),
      ],
      []
    );

    expect(fileLevelDependencies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: 'eshop/main/catalog/catalog-service',
          to: 'eshop/main/catalog/i-catalog-service',
          type: 'implements',
          description: 'Implements interface',
        }),
      ])
    );
    expect(fileLevelNodesMap.get('eshop/main/catalog/i-catalog-service')?.type).toBe('interface');
  });

  it('resolves same-package Java type references without an import', () => {
    const extractor = new ModelExtractor(parentRef);
    const { fileLevelDependencies } = extractor.extractGraph(
      [
        javaFile({
          relativePath: 'src/main/java/com/acme/catalog/CatalogService.java',
          baseName: 'CatalogService',
          namespaces: ['com.acme.catalog'],
          declaredTypes: ['CatalogService'],
          baseTypes: ['ICatalogService'],
          referencedTypes: ['ICatalogService'],
        }),
        javaFile({
          relativePath: 'src/main/java/com/acme/catalog/ICatalogService.java',
          baseName: 'ICatalogService',
          namespaces: ['com.acme.catalog'],
          declaredTypes: ['ICatalogService'],
          declaredInterfaces: ['ICatalogService'],
        }),
      ],
      []
    );

    expect(fileLevelDependencies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: 'eshop/main/catalog/catalog-service',
          to: 'eshop/main/catalog/i-catalog-service',
          type: 'implements',
          description: 'Implements interface',
        }),
      ])
    );
  });

  it('uses ordinary dependency types for Java class-to-class imports', () => {
    const extractor = new ModelExtractor(parentRef);
    const { fileLevelDependencies, componentDependencies } = extractor.extractGraph(
      [
        javaFile({
          relativePath: 'src/main/java/com/acme/orders/OrderService.java',
          baseName: 'OrderService',
          imports: [{ moduleSpecifier: 'com.acme.catalog.CatalogItem' }],
          namespaces: ['com.acme.orders'],
          declaredTypes: ['OrderService'],
          referencedTypes: ['CatalogItem'],
        }),
        javaFile({
          relativePath: 'src/main/java/com/acme/catalog/CatalogItem.java',
          baseName: 'CatalogItem',
          namespaces: ['com.acme.catalog'],
          declaredTypes: ['CatalogItem'],
        }),
      ],
      []
    );

    expect(fileLevelDependencies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: 'eshop/main/orders/order-service',
          to: 'eshop/main/catalog/catalog-item',
          type: 'direct-call',
        }),
      ])
    );
    expect(componentDependencies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: 'eshop/main/orders',
          to: 'eshop/main/catalog',
          type: 'direct-call',
        }),
      ])
    );
  });
});
