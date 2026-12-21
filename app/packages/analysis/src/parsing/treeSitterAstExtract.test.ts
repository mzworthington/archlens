import path from 'node:path';
import { describe, it, expect, beforeAll } from 'vitest';
import Parser from 'web-tree-sitter';
import { wasmFileName } from '@archlens/core';
import { resolveTreeSitterWasmSourceDirs } from '@archlens/core/tree-sitter-wasm';
import { extractParsedSourceFileFromTree } from './treeSitterAstExtract';

const { runtimeDir, wasmsOutDir } = resolveTreeSitterWasmSourceDirs(import.meta.url);
const languages = new Map<string, Parser.Language>();

async function parse(relativePath: string, source: string, langKey: string) {
  let language = languages.get(langKey);
  if (!language) {
    language = await Parser.Language.load(path.join(wasmsOutDir, wasmFileName(langKey)));
    languages.set(langKey, language);
  }
  const parser = new Parser();
  parser.setLanguage(language);
  return extractParsedSourceFileFromTree({
    filePath: `/repo/${relativePath}`,
    relativePath,
    tree: parser.parse(source),
  });
}

describe('extractParsedSourceFileFromTree', () => {
  beforeAll(async () => {
    await Parser.init({
      locateFile: (scriptName: string) => path.join(runtimeDir, scriptName),
    });
  });

  it('extracts TypeScript imports, re-exports, constructors and calls', async () => {
    const parsed = await parse(
      'src/domain/orderService.ts',
      `import { Repo } from './repo';
import type { Order } from '../types';
export { helper } from './helper';

export class OrderService {
  private repo = new Repo();
  run() {
    return this.repo.load();
  }
}
`,
      'typescript'
    );

    expect(parsed.imports.map(i => i.moduleSpecifier)).toEqual(['./repo', '../types']);
    expect(parsed.reExports.map(r => r.moduleSpecifier)).toEqual(['./helper']);
    expect(parsed.newExpressions.map(n => n.className)).toContain('Repo');
    expect(parsed.callExpressions).toContain('this.repo.load');
    expect(parsed.baseName).toBe('orderService');
    expect(parsed.isTestFile).toBe(false);
  });

  it('records TypeScript interface declarations separately from classes', async () => {
    const parsed = await parse(
      'src/catalog/ICatalogService.ts',
      `export interface ICatalogService {
  getCatalog(): Promise<string[]>;
}
`,
      'typescript'
    );

    expect(parsed.declaredTypes).toContain('ICatalogService');
    expect(parsed.declaredInterfaces).toContain('ICatalogService');
  });

  it('records TypeScript class implements_clause type names as simple base types', async () => {
    const parsed = await parse(
      'src/catalog/CatalogService.ts',
      `export class CatalogService implements ICatalogService, ILogger {
}
`,
      'typescript'
    );

    expect(parsed.baseTypes).toEqual(expect.arrayContaining(['ICatalogService', 'ILogger']));
    expect(parsed.declaredInterfaces ?? []).not.toContain('ICatalogService');
  });

  it('flags test files from their path', async () => {
    const parsed = await parse(
      'src/domain/orderService.test.ts',
      `import { OrderService } from './orderService';\n`,
      'typescript'
    );

    expect(parsed.isTestFile).toBe(true);
  });

  it('extracts Python imports and capitalised constructor-like calls', async () => {
    const parsed = await parse(
      'app/service.py',
      `import os.path
from app.repo import Repo

def build():
    return Repo()
`,
      'python'
    );

    expect(parsed.imports.map(i => i.moduleSpecifier)).toContain('os.path');
    expect(parsed.imports.map(i => i.moduleSpecifier)).toContain('app.repo');
    expect(parsed.imports.find(i => i.moduleSpecifier === 'app.repo')?.importedNames).toEqual([
      'Repo',
    ]);
    expect(parsed.newExpressions.map(n => n.className)).toContain('Repo');
  });

  it('records Python class names on declaredTypes and simple superclass names on baseTypes', async () => {
    const parsed = await parse(
      'app/catalog_service.py',
      `class CatalogService(CatalogPort):
    pass
`,
      'python'
    );

    expect(parsed.declaredTypes).toContain('CatalogService');
    expect(parsed.baseTypes).toContain('CatalogPort');
    expect(parsed.declaredInterfaces ?? []).not.toContain('CatalogService');
  });

  it('records Python ABC, ABCMeta, and Protocol subclasses as declared interfaces', async () => {
    const parsed = await parse(
      'app/catalog_port.py',
      `from abc import ABC, ABCMeta
from typing import Protocol

class CatalogPort(ABC):
    pass

class PaymentPort(Protocol):
    pass

class MetaPort(ABCMeta):
    pass
`,
      'python'
    );

    expect(parsed.declaredTypes).toEqual(
      expect.arrayContaining(['CatalogPort', 'PaymentPort', 'MetaPort'])
    );
    expect(parsed.declaredInterfaces).toEqual(
      expect.arrayContaining(['CatalogPort', 'PaymentPort', 'MetaPort'])
    );
    expect(parsed.baseTypes).toEqual(expect.arrayContaining(['ABC', 'Protocol', 'ABCMeta']));
  });

  it('records a Python class with metaclass ABCMeta as a declared interface', async () => {
    const parsed = await parse(
      'app/legacy_port.py',
      `from abc import ABCMeta

class LegacyPort(metaclass=ABCMeta):
    pass
`,
      'python'
    );

    expect(parsed.declaredTypes).toContain('LegacyPort');
    expect(parsed.declaredInterfaces).toContain('LegacyPort');
    expect(parsed.baseTypes).toContain('ABCMeta');
  });

  it('extracts Go package clause, imports and exported constructors', async () => {
    const parsed = await parse(
      'internal/server/server.go',
      `package server

import (
	"net/http"
)

func New() *http.ServeMux {
	return http.NewServeMux()
}
`,
      'go'
    );

    expect(parsed.namespaces).toContain('server');
    expect(parsed.imports.map(i => i.moduleSpecifier)).toContain('net/http');
    expect(parsed.newExpressions.map(n => n.className)).toContain('http.NewServeMux');
  });

  it('records Go interface type_spec names on declaredTypes and declaredInterfaces', async () => {
    const parsed = await parse(
      'internal/catalog/CatalogService.go',
      `package catalog

type CatalogService interface {
	Get(id string) string
}
`,
      'go'
    );

    expect(parsed.declaredTypes).toContain('CatalogService');
    expect(parsed.declaredInterfaces).toContain('CatalogService');
  });

  it('records other Go type_spec names on declaredTypes only', async () => {
    const parsed = await parse(
      'internal/orders/Order.go',
      `package orders

type Order struct {
	ID int
}

type Quantity int
`,
      'go'
    );

    expect(parsed.declaredTypes).toEqual(expect.arrayContaining(['Order', 'Quantity']));
    expect(parsed.declaredInterfaces ?? []).not.toContain('Order');
    expect(parsed.declaredInterfaces ?? []).not.toContain('Quantity');
  });

  it('extracts Java package, imports and object creation', async () => {
    const parsed = await parse(
      'src/main/java/com/acme/OrderService.java',
      `package com.acme.orders;

import com.acme.repo.OrderRepository;

public class OrderService {
  private final OrderRepository repo = new OrderRepository();
}
`,
      'java'
    );

    expect(parsed.namespaces).toContain('com.acme.orders');
    expect(parsed.imports.map(i => i.moduleSpecifier)).toContain('com.acme.repo.OrderRepository');
    expect(parsed.newExpressions.map(n => n.className)).toContain('OrderRepository');
  });

  it('records Java interface declarations separately from classes', async () => {
    const parsed = await parse(
      'src/main/java/com/acme/catalog/ICatalogService.java',
      `package com.acme.catalog;

public interface ICatalogService {
    List<CatalogItem> getCatalog();
}
`,
      'java'
    );

    expect(parsed.declaredTypes).toContain('ICatalogService');
    expect(parsed.declaredInterfaces).toContain('ICatalogService');
  });

  it('does not record Java class declarations as interfaces', async () => {
    const parsed = await parse(
      'src/main/java/com/acme/catalog/CatalogService.java',
      `package com.acme.catalog;

public class CatalogService implements ICatalogService {
}
`,
      'java'
    );

    expect(parsed.declaredTypes).toContain('CatalogService');
    expect(parsed.declaredInterfaces ?? []).not.toContain('CatalogService');
  });

  it('records Java class implements and extends types as simple base types', async () => {
    const parsed = await parse(
      'src/main/java/com/acme/catalog/CatalogService.java',
      `package com.acme.catalog;

public class CatalogService extends BaseService implements ICatalogService, ICloseable<Item> {
}
`,
      'java'
    );

    expect(parsed.baseTypes).toEqual(
      expect.arrayContaining(['BaseService', 'ICatalogService', 'ICloseable'])
    );
    expect(parsed.referencedTypes).toEqual(
      expect.arrayContaining(['BaseService', 'ICatalogService', 'ICloseable'])
    );
    expect(parsed.declaredInterfaces ?? []).not.toContain('ICatalogService');
  });

  it('records Java interface extends types as simple base types', async () => {
    const parsed = await parse(
      'src/main/java/com/acme/catalog/ICatalogService.java',
      `package com.acme.catalog;

public interface ICatalogService extends IReadService<Item>, ICloseable {
}
`,
      'java'
    );

    expect(parsed.baseTypes).toEqual(expect.arrayContaining(['IReadService', 'ICloseable']));
    expect(parsed.referencedTypes).toEqual(expect.arrayContaining(['IReadService', 'ICloseable']));
    expect(parsed.declaredInterfaces).toContain('ICatalogService');
  });

  it('extracts Kotlin package, imports, interface declarations and supertypes', async () => {
    const parsed = await parse(
      'src/main/kotlin/com/acme/orders/OrderService.kt',
      `package com.acme.orders

import com.acme.repo.OrderRepository

interface CatalogService {
    fun list(): List<String>
}

class OrderService : CatalogService, OrderRepository by repo {
    override fun list() = emptyList<String>()
}
`,
      'kotlin'
    );

    expect(parsed.namespaces).toContain('com.acme.orders');
    expect(parsed.imports.map(i => i.moduleSpecifier)).toContain('com.acme.repo.OrderRepository');
    expect(parsed.declaredTypes).toContain('CatalogService');
    expect(parsed.declaredInterfaces).toContain('CatalogService');
    expect(parsed.declaredTypes).toContain('OrderService');
    expect(parsed.declaredInterfaces).not.toContain('OrderService');
    expect(parsed.baseTypes).toEqual(expect.arrayContaining(['CatalogService', 'OrderRepository']));
  });

  it('extracts C# namespace, usings and base types', async () => {
    const parsed = await parse(
      'src/Orders/OrderService.cs',
      `using Acme.Repositories;

namespace Acme.Orders
{
    public class OrderService : ServiceBase
    {
        private readonly OrderRepository _repo = new OrderRepository();
    }
}
`,
      'c_sharp'
    );

    expect(parsed.namespaces).toContain('Acme.Orders');
    expect(parsed.imports.map(i => i.moduleSpecifier)).toContain('Acme.Repositories');
    expect(parsed.newExpressions.map(n => n.className)).toContain('OrderRepository');
    expect(parsed.newExpressions.map(n => n.className)).toContain('ServiceBase');
    expect(parsed.declaredTypes).toContain('OrderService');
    expect(parsed.referencedTypes).toContain('OrderRepository');
    expect(parsed.referencedTypes).toContain('ServiceBase');
  });

  it('extracts C# declared types and parameter/generic/static type references', async () => {
    const parsed = await parse(
      'src/ClientApp/ViewModels/CartViewModel.cs',
      `namespace eShop.ClientApp.ViewModels;

public class CartViewModel
{
    public CartViewModel(IOrderService orderService, ILogger<CartViewModel> logger) { }
    public HasCountConverter CountConverter { get; } = new();
    public int Count() => ConverterHelper.CountItems();
}
`,
      'c_sharp'
    );

    expect(parsed.namespaces).toContain('eShop.ClientApp.ViewModels');
    expect(parsed.declaredTypes).toContain('CartViewModel');
    expect(parsed.referencedTypes).toEqual(
      expect.arrayContaining(['IOrderService', 'ILogger', 'HasCountConverter', 'ConverterHelper'])
    );
  });

  it('extracts C# 12 primary constructor parameter types even when tree-sitter emits ERROR', async () => {
    const parsed = await parse(
      'src/Ordering.API/Services/BasketService.cs',
      `namespace eShop.Ordering.API.Services;

public class BasketService(IBasketRepository repository, ILogger<BasketService> logger)
{
}
`,
      'c_sharp'
    );

    expect(parsed.referencedTypes).toEqual(
      expect.arrayContaining(['IBasketRepository', 'ILogger'])
    );
  });

  it('records C# interface declarations separately from classes', async () => {
    const parsed = await parse(
      'src/ClientApp/Services/Catalog/ICatalogService.cs',
      `namespace eShop.ClientApp.Services.Catalog;

public interface ICatalogService
{
    Task<IEnumerable<CatalogItem>> GetCatalogAsync();
}
`,
      'c_sharp'
    );

    expect(parsed.declaredTypes).toContain('ICatalogService');
    expect(parsed.declaredInterfaces).toContain('ICatalogService');
  });

  it('does not record C# class declarations as interfaces', async () => {
    const parsed = await parse(
      'src/ClientApp/Services/Catalog/CatalogService.cs',
      `namespace eShop.ClientApp.Services.Catalog;

public class CatalogService : ICatalogService
{
}
`,
      'c_sharp'
    );

    expect(parsed.declaredTypes).toContain('CatalogService');
    expect(parsed.declaredInterfaces ?? []).not.toContain('CatalogService');
  });

  it('records C# class base types separately from other referenced types', async () => {
    const parsed = await parse(
      'src/Basket.API/Repositories/RedisBasketRepository.cs',
      `namespace eShop.Basket.API.Repositories;

public class RedisBasketRepository : IBasketRepository
{
    public CustomerBasket GetBasket(string id) => new();
}
`,
      'c_sharp'
    );

    expect(parsed.baseTypes).toContain('IBasketRepository');
    expect(parsed.declaredInterfaces ?? []).not.toContain('IBasketRepository');
  });

  it('extracts C# extension method names from this-parameter methods', async () => {
    const parsed = await parse(
      'src/ClientApp/Extensions/MauiAppBuilderExtensions.cs',
      `namespace eShop.ClientApp.Extensions;

public static class MauiAppBuilderExtensions
{
    public static MauiAppBuilder AddAppServices(this MauiAppBuilder builder) => builder;
}
`,
      'c_sharp'
    );

    expect(parsed.declaredTypes).toContain('MauiAppBuilderExtensions');
    expect(parsed.declaredExtensionMethods).toContain('AddAppServices');
  });

  it('records C# type-parameter constraints as referenced types, not base types', async () => {
    const parsed = await parse(
      'src/EventBus/EventBusBuilderExtensions.cs',
      `namespace Microsoft.Extensions.DependencyInjection;

public static class EventBusBuilderExtensions
{
    public static IEventBusBuilder AddSubscription<T, TH>(this IEventBusBuilder eventBus)
        where T : IntegrationEvent
        where TH : class, IIntegrationEventHandler<T>
        => eventBus;
}
`,
      'c_sharp'
    );

    expect(parsed.referencedTypes).toEqual(
      expect.arrayContaining(['IntegrationEvent', 'IIntegrationEventHandler'])
    );
    expect(parsed.baseTypes ?? []).not.toEqual(
      expect.arrayContaining(['IntegrationEvent', 'IIntegrationEventHandler'])
    );
  });

  it('extracts Rust use declarations, pub use re-exports, mod items, structs, and calls', async () => {
    const parsed = await parse(
      'crates/ticker-worker/src/lib.rs',
      `mod auth;
use ticker_protocol::TickerPayload;
pub use auth::authorize_bearer;

pub fn build() -> TickerPayload {
    let sample = AnalyticsSample { status: "ok" };
    authorize_bearer(None, "secret");
    TickerPayload::inactive()
}
`,
      'rust'
    );

    expect(parsed.imports.map(i => i.moduleSpecifier)).toEqual([
      './auth',
      'ticker_protocol::TickerPayload',
    ]);
    expect(parsed.reExports.map(r => r.moduleSpecifier)).toEqual(['auth::authorize_bearer']);
    expect(parsed.newExpressions.map(n => n.className)).toContain('AnalyticsSample');
    expect(parsed.callExpressions).toContain('authorize_bearer');
    expect(parsed.callExpressions).toContain('TickerPayload::inactive');
  });

  it('records Rust trait declarations as declared types and interfaces', async () => {
    const parsed = await parse(
      'crates/ticker-worker/src/catalog.rs',
      `pub trait Catalog {
    fn get(&self) -> String;
}
`,
      'rust'
    );

    expect(parsed.declaredTypes).toContain('Catalog');
    expect(parsed.declaredInterfaces).toContain('Catalog');
  });

  it('records the trait simple name on baseTypes for impl Trait for Type', async () => {
    const parsed = await parse(
      'crates/ticker-worker/src/basket.rs',
      `pub struct Basket;

impl Catalog for Basket {
    fn get(&self) -> u32 {
        1
    }
}
`,
      'rust'
    );

    expect(parsed.baseTypes).toContain('Catalog');
    expect(parsed.declaredInterfaces ?? []).not.toContain('Catalog');
  });

  it('walks deeply nested ASTs iteratively without overflowing the call stack', () => {
    const depth = 25_000;
    const leafCall = {
      type: 'call_expression',
      text: 'deepCall()',
      childCount: 0,
      child: () => null,
      childForFieldName: (field: string) =>
        field === 'function'
          ? {
              type: 'identifier',
              text: 'deepCall',
              childCount: 0,
              child: () => null,
              childForFieldName: () => null,
            }
          : null,
    };

    let current: Record<string, unknown> = leafCall;
    for (let i = 0; i < depth; i++) {
      const child = current;
      current = {
        type: 'parenthesized_expression',
        text: '',
        childCount: 1,
        child: (idx: number) => (idx === 0 ? child : null),
        childForFieldName: () => null,
      };
    }

    const fakeTree = { rootNode: current } as unknown as Parser.Tree;
    const parsed = extractParsedSourceFileFromTree({
      filePath: '/repo/src/deep.ts',
      relativePath: 'src/deep.ts',
      tree: fakeTree,
    });

    expect(parsed.callExpressions).toContain('deepCall');
  });
});
