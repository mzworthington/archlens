import { describe, it, expect } from 'vitest';
import {
  buildCSharpNamespaceIndex,
  extractCsprojContainerDependencies,
  isFrameworkNamespace,
} from './csharpDependencies';
import { ModelExtractor } from './modelExtractor';
import type { ParsedSourceFile } from './types';
import type { SystemNode } from '@archlens/core';
import { EntityRef } from '@archlens/core';

const parentRef = 'eshop';

function makeContainerMap(ids: string[]): Map<string, SystemNode> {
  const map = new Map<string, SystemNode>();
  for (const id of ids) {
    map.set(id, {
      entityRef: EntityRef.child(parentRef, id),
      type: 'container',
      name: id,
    });
  }
  return map;
}

describe('csharpDependencies', () => {
  describe('isFrameworkNamespace', () => {
    it('filters BCL and common vendor namespaces', () => {
      expect(isFrameworkNamespace('System')).toBe(true);
      expect(isFrameworkNamespace('System.Threading.Tasks')).toBe(true);
      expect(isFrameworkNamespace('Microsoft.AspNetCore.Http')).toBe(true);
      expect(isFrameworkNamespace('eShop.Ordering.Domain')).toBe(false);
    });
  });

  describe('buildCSharpNamespaceIndex', () => {
    it('maps declared namespaces to container and component ids', () => {
      const files: ParsedSourceFile[] = [
        {
          filePath: 'src/Ordering.Domain/Aggregates/Order.cs',
          relativePath: 'src/Ordering.Domain/Aggregates/Order.cs',
          baseName: 'Order',
          isTestFile: false,
          imports: [],
          newExpressions: [],
          callExpressions: [],
          namespaces: ['eShop.Ordering.Domain.Aggregates'],
        },
      ];

      const index = buildCSharpNamespaceIndex(files, {});
      expect(index.get('eShop.Ordering.Domain.Aggregates')).toEqual({
        containerId: 'ordering-domain',
        componentId: 'aggregates',
      });
      expect(index.get('eShop.Ordering.Domain')).toEqual({
        containerId: 'ordering-domain',
        componentId: 'aggregates',
      });
    });
  });

  describe('extractCsprojContainerDependencies', () => {
    it('creates inter-container edges from ProjectReference entries', () => {
      const containerNodesMap = makeContainerMap([
        'ordering-api',
        'ordering-domain',
        'ordering-infrastructure',
      ]);

      const deps = extractCsprojContainerDependencies(
        parentRef,
        [
          {
            relativePath: 'src/Ordering.API/Ordering.API.csproj',
            content: `
<Project>
  <ItemGroup>
    <ProjectReference Include="..\\Ordering.Domain\\Ordering.Domain.csproj" />
    <ProjectReference Include="..\\Ordering.Infrastructure\\Ordering.Infrastructure.csproj" />
  </ItemGroup>
</Project>`,
          },
        ],
        containerNodesMap,
        {}
      );

      expect(deps).toHaveLength(2);
      expect(deps).toContainEqual({
        from: EntityRef.child(parentRef, 'ordering-api'),
        to: EntityRef.child(parentRef, 'ordering-domain'),
        type: 'inter-container',
        description: 'Project reference',
      });
      expect(deps).toContainEqual({
        from: EntityRef.child(parentRef, 'ordering-api'),
        to: EntityRef.child(parentRef, 'ordering-infrastructure'),
        type: 'inter-container',
        description: 'Project reference',
      });
    });
  });

  describe('extractCSharpDependencies', () => {
    it('links layers via cross-namespace usings within a project', () => {
      const extractor = new ModelExtractor(parentRef);
      const { componentDependencies, containerDependencies } = extractor.extractGraph(
        [
          {
            filePath: 'src/Ordering.API/Application/Commands/CreateOrderCommand.cs',
            relativePath: 'src/Ordering.API/Application/Commands/CreateOrderCommand.cs',
            baseName: 'CreateOrderCommand',
            isTestFile: false,
            imports: [{ moduleSpecifier: 'eShop.Ordering.Domain.Aggregates' }],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.Ordering.API.Application.Commands'],
          },
          {
            filePath: 'src/Ordering.API/Apis/OrdersApi.cs',
            relativePath: 'src/Ordering.API/Apis/OrdersApi.cs',
            baseName: 'OrdersApi',
            isTestFile: false,
            imports: [{ moduleSpecifier: 'Microsoft.AspNetCore.Http' }],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.Ordering.API.Apis'],
          },
          {
            filePath: 'src/Ordering.Domain/Aggregates/Order.cs',
            relativePath: 'src/Ordering.Domain/Aggregates/Order.cs',
            baseName: 'Order',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.Ordering.Domain.Aggregates'],
          },
        ],
        []
      );

      expect(componentDependencies).toHaveLength(1);
      expect(componentDependencies[0].from).toBe(
        EntityRef.child(EntityRef.child(parentRef, 'ordering-api'), 'application')
      );
      expect(componentDependencies[0].to).toBe(
        EntityRef.child(EntityRef.child(parentRef, 'ordering-domain'), 'aggregates')
      );

      expect(containerDependencies).toHaveLength(1);
      expect(containerDependencies[0]).toMatchObject({
        from: EntityRef.child(parentRef, 'ordering-api'),
        to: EntityRef.child(parentRef, 'ordering-domain'),
        type: 'inter-container',
      });
    });

    it('ignores framework usings', () => {
      const extractor = new ModelExtractor(parentRef);
      const { componentDependencies, containerDependencies } = extractor.extractGraph(
        [
          {
            filePath: 'src/Ordering.API/Apis/OrdersApi.cs',
            relativePath: 'src/Ordering.API/Apis/OrdersApi.cs',
            baseName: 'OrdersApi',
            isTestFile: false,
            imports: [{ moduleSpecifier: 'Microsoft.AspNetCore.Http' }],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.Ordering.API.Apis'],
          },
        ],
        []
      );

      expect(componentDependencies).toEqual([]);
      expect(containerDependencies).toEqual([]);
    });

    it('emits fileLevelDependencies only to referenced types in multi-file namespaces', () => {
      const extractor = new ModelExtractor(parentRef);
      const { fileLevelDependencies } = extractor.extractGraph(
        [
          {
            filePath: 'src/ClientApp/ViewModels/CartViewModel.cs',
            relativePath: 'src/ClientApp/ViewModels/CartViewModel.cs',
            baseName: 'CartViewModel',
            isTestFile: false,
            imports: [{ moduleSpecifier: 'eShop.ClientApp.Converters' }],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.ClientApp.ViewModels'],
            declaredTypes: ['CartViewModel'],
            referencedTypes: ['HasCountConverter'],
          },
          {
            filePath: 'src/ClientApp/Converters/HasCountConverter.cs',
            relativePath: 'src/ClientApp/Converters/HasCountConverter.cs',
            baseName: 'HasCountConverter',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.ClientApp.Converters'],
            declaredTypes: ['HasCountConverter'],
          },
          {
            filePath: 'src/ClientApp/Converters/DoubleConverter.cs',
            relativePath: 'src/ClientApp/Converters/DoubleConverter.cs',
            baseName: 'DoubleConverter',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.ClientApp.Converters'],
            declaredTypes: ['DoubleConverter'],
          },
        ],
        []
      );

      expect(fileLevelDependencies).toEqual([
        expect.objectContaining({
          from: 'eshop/clientapp/viewmodels/cart-view-model',
          to: 'eshop/clientapp/converters/has-count-converter',
        }),
      ]);
    });

    it('resolves same-namespace and GlobalUsings.cs file dependencies without explicit usings', () => {
      const extractor = new ModelExtractor(parentRef);
      const { fileLevelDependencies, componentDependencies } = extractor.extractGraph(
        [
          {
            filePath: 'src/ClientApp/GlobalUsings.cs',
            relativePath: 'src/ClientApp/GlobalUsings.cs',
            baseName: 'GlobalUsings',
            isTestFile: false,
            imports: [{ moduleSpecifier: 'eShop.ClientApp.Converters' }],
            newExpressions: [],
            callExpressions: [],
            namespaces: [],
          },
          {
            filePath: 'src/ClientApp/Services/CatalogService.cs',
            relativePath: 'src/ClientApp/Services/CatalogService.cs',
            baseName: 'CatalogService',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.ClientApp.Services'],
            declaredTypes: ['CatalogService'],
            referencedTypes: ['ICatalogService', 'HasCountConverter'],
          },
          {
            filePath: 'src/ClientApp/Services/ICatalogService.cs',
            relativePath: 'src/ClientApp/Services/ICatalogService.cs',
            baseName: 'ICatalogService',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.ClientApp.Services'],
            declaredTypes: ['ICatalogService'],
          },
          {
            filePath: 'src/ClientApp/Converters/HasCountConverter.cs',
            relativePath: 'src/ClientApp/Converters/HasCountConverter.cs',
            baseName: 'HasCountConverter',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.ClientApp.Converters'],
            declaredTypes: ['HasCountConverter'],
          },
        ],
        []
      );

      expect(fileLevelDependencies).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            from: 'eshop/clientapp/services/catalog-service',
            to: 'eshop/clientapp/services/i-catalog-service',
          }),
          expect.objectContaining({
            from: 'eshop/clientapp/services/catalog-service',
            to: 'eshop/clientapp/converters/has-count-converter',
          }),
        ])
      );
      expect(componentDependencies).toContainEqual(
        expect.objectContaining({
          from: 'eshop/clientapp/services',
          to: 'eshop/clientapp/converters',
        })
      );
    });

    it('emits implements edges when a class base type is a declared interface', () => {
      const extractor = new ModelExtractor(parentRef);
      const { fileLevelDependencies, componentDependencies } = extractor.extractGraph(
        [
          {
            filePath: 'src/Basket.API/Repositories/RedisBasketRepository.cs',
            relativePath: 'src/Basket.API/Repositories/RedisBasketRepository.cs',
            baseName: 'RedisBasketRepository',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.Basket.API.Repositories'],
            declaredTypes: ['RedisBasketRepository'],
            baseTypes: ['IBasketRepository'],
            referencedTypes: ['IBasketRepository', 'CustomerBasket'],
          },
          {
            filePath: 'src/Basket.API/Repositories/IBasketRepository.cs',
            relativePath: 'src/Basket.API/Repositories/IBasketRepository.cs',
            baseName: 'IBasketRepository',
            isTestFile: false,
            imports: [{ moduleSpecifier: 'eShop.Basket.API.Model' }],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.Basket.API.Repositories'],
            declaredTypes: ['IBasketRepository'],
            declaredInterfaces: ['IBasketRepository'],
            referencedTypes: ['CustomerBasket'],
          },
          {
            filePath: 'src/Basket.API/Model/CustomerBasket.cs',
            relativePath: 'src/Basket.API/Model/CustomerBasket.cs',
            baseName: 'CustomerBasket',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.Basket.API.Model'],
            declaredTypes: ['CustomerBasket'],
          },
        ],
        []
      );

      expect(fileLevelDependencies).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            from: 'eshop/basket-api/repositories/redis-basket-repository',
            to: 'eshop/basket-api/repositories/i-basket-repository',
            type: 'implements',
            description: 'Implements interface',
          }),
          expect.objectContaining({
            from: 'eshop/basket-api/repositories/i-basket-repository',
            to: 'eshop/basket-api/model/customer-basket',
            type: 'direct-call',
          }),
        ])
      );
      expect(componentDependencies).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            from: 'eshop/basket-api/repositories',
            to: 'eshop/basket-api/repositories',
            type: 'implements',
          }),
        ])
      );
      expect(componentDependencies).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            from: 'eshop/basket-api/repositories',
            to: 'eshop/basket-api/model',
            type: 'direct-call',
          }),
        ])
      );
    });

    it('links Microsoft.* usings when a scanned file declares the referenced type', () => {
      const extractor = new ModelExtractor(parentRef);
      const { fileLevelDependencies } = extractor.extractGraph(
        [
          {
            filePath: 'src/EventBus/Extensions/EventBusBuilderExtensions.cs',
            relativePath: 'src/EventBus/Extensions/EventBusBuilderExtensions.cs',
            baseName: 'EventBusBuilderExtensions',
            isTestFile: false,
            imports: [{ moduleSpecifier: 'Microsoft.Extensions.Hosting' }],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['Microsoft.Extensions.DependencyInjection'],
            declaredTypes: ['EventBusBuilderExtensions'],
            referencedTypes: ['IEventBusBuilder'],
          },
          {
            filePath: 'src/EventBus/Abstractions/IEventBusBuilder.cs',
            relativePath: 'src/EventBus/Abstractions/IEventBusBuilder.cs',
            baseName: 'IEventBusBuilder',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['Microsoft.Extensions.Hosting'],
            declaredTypes: ['IEventBusBuilder'],
            declaredInterfaces: ['IEventBusBuilder'],
          },
        ],
        []
      );

      expect(fileLevelDependencies).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            from: 'eshop/eventbus/extensions/event-bus-builder-extensions',
            to: 'eshop/eventbus/abstractions/i-event-bus-builder',
          }),
        ])
      );
    });

    it('links Microsoft.* GlobalUsings when a scanned file declares the referenced type', () => {
      const extractor = new ModelExtractor(parentRef);
      const { fileLevelDependencies } = extractor.extractGraph(
        [
          {
            filePath: 'src/EventBus/GlobalUsings.cs',
            relativePath: 'src/EventBus/GlobalUsings.cs',
            baseName: 'GlobalUsings',
            isTestFile: false,
            imports: [{ moduleSpecifier: 'Microsoft.Extensions.Hosting' }],
            newExpressions: [],
            callExpressions: [],
            namespaces: [],
          },
          {
            filePath: 'src/EventBus/Extensions/EventBusBuilderExtensions.cs',
            relativePath: 'src/EventBus/Extensions/EventBusBuilderExtensions.cs',
            baseName: 'EventBusBuilderExtensions',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['Microsoft.Extensions.DependencyInjection'],
            declaredTypes: ['EventBusBuilderExtensions'],
            referencedTypes: ['IEventBusBuilder'],
          },
          {
            filePath: 'src/EventBus/Abstractions/IEventBusBuilder.cs',
            relativePath: 'src/EventBus/Abstractions/IEventBusBuilder.cs',
            baseName: 'IEventBusBuilder',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['Microsoft.Extensions.Hosting'],
            declaredTypes: ['IEventBusBuilder'],
            declaredInterfaces: ['IEventBusBuilder'],
          },
        ],
        []
      );

      expect(fileLevelDependencies).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            from: 'eshop/eventbus/extensions/event-bus-builder-extensions',
            to: 'eshop/eventbus/abstractions/i-event-bus-builder',
          }),
        ])
      );
    });

    it('emits direct-call when a file uses a declared interface it does not implement', () => {
      const extractor = new ModelExtractor(parentRef);
      const { fileLevelDependencies } = extractor.extractGraph(
        [
          {
            filePath: 'src/Basket.API/Grpc/BasketService.cs',
            relativePath: 'src/Basket.API/Grpc/BasketService.cs',
            baseName: 'BasketService',
            isTestFile: false,
            imports: [{ moduleSpecifier: 'eShop.Basket.API.Repositories' }],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.Basket.API.Grpc'],
            declaredTypes: ['BasketService'],
            referencedTypes: ['IBasketRepository'],
          },
          {
            filePath: 'src/Basket.API/Repositories/IBasketRepository.cs',
            relativePath: 'src/Basket.API/Repositories/IBasketRepository.cs',
            baseName: 'IBasketRepository',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.Basket.API.Repositories'],
            declaredTypes: ['IBasketRepository'],
            declaredInterfaces: ['IBasketRepository'],
          },
          {
            filePath: 'src/Basket.API/Repositories/RedisBasketRepository.cs',
            relativePath: 'src/Basket.API/Repositories/RedisBasketRepository.cs',
            baseName: 'RedisBasketRepository',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.Basket.API.Repositories'],
            declaredTypes: ['RedisBasketRepository'],
            baseTypes: ['IBasketRepository'],
            referencedTypes: ['IBasketRepository'],
          },
        ],
        []
      );

      expect(fileLevelDependencies).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            from: 'eshop/basket-api/grpc/basket-service',
            to: 'eshop/basket-api/repositories/i-basket-repository',
            type: 'direct-call',
            description: 'Calls module / service',
          }),
          expect.objectContaining({
            from: 'eshop/basket-api/repositories/redis-basket-repository',
            to: 'eshop/basket-api/repositories/i-basket-repository',
            type: 'implements',
            description: 'Implements interface',
          }),
        ])
      );
      expect(fileLevelDependencies).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            from: 'eshop/basket-api/grpc/basket-service',
            to: 'eshop/basket-api/repositories/i-basket-repository',
            type: 'read-write',
          }),
        ])
      );
    });

    it('links callers to extension method files when called via receiver.ExtensionMethod()', () => {
      const extractor = new ModelExtractor(parentRef);
      const { fileLevelDependencies, componentDependencies } = extractor.extractGraph(
        [
          {
            filePath: 'src/ClientApp/MauiProgram.cs',
            relativePath: 'src/ClientApp/MauiProgram.cs',
            baseName: 'MauiProgram',
            isTestFile: false,
            imports: [{ moduleSpecifier: 'eShop.ClientApp.Extensions' }],
            newExpressions: [],
            callExpressions: ['builder.AddAppServices'],
            namespaces: ['eShop.ClientApp'],
            declaredTypes: ['MauiProgram'],
          },
          {
            filePath: 'src/ClientApp/Extensions/MauiAppBuilderExtensions.cs',
            relativePath: 'src/ClientApp/Extensions/MauiAppBuilderExtensions.cs',
            baseName: 'MauiAppBuilderExtensions',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.ClientApp.Extensions'],
            declaredTypes: ['MauiAppBuilderExtensions'],
            declaredExtensionMethods: ['AddAppServices'],
          },
          {
            filePath: 'src/ClientApp/Extensions/StringExtensions.cs',
            relativePath: 'src/ClientApp/Extensions/StringExtensions.cs',
            baseName: 'StringExtensions',
            isTestFile: false,
            imports: [],
            newExpressions: [],
            callExpressions: [],
            namespaces: ['eShop.ClientApp.Extensions'],
            declaredTypes: ['StringExtensions'],
            declaredExtensionMethods: ['Truncate'],
          },
        ],
        []
      );

      expect(fileLevelDependencies).toEqual([
        expect.objectContaining({
          from: 'eshop/clientapp/mauiprogram/maui-program',
          to: 'eshop/clientapp/extensions/maui-app-builder-extensions',
        }),
      ]);
      expect(componentDependencies).toContainEqual(
        expect.objectContaining({
          from: 'eshop/clientapp/mauiprogram',
          to: 'eshop/clientapp/extensions',
        })
      );
    });
  });
});
