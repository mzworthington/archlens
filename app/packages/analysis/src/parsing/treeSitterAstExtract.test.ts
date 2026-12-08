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
});
