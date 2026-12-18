import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { TreeSitterParserAdapter } from './treeSitterParser';
import * as fs from 'fs';
import * as path from 'path';

describe('TreeSitterParserAdapter', () => {
  const tempDir = path.resolve(new URL('.', import.meta.url).pathname, 'test_tmp');
  const relativePattern = path.relative(process.cwd(), tempDir).replace(/\\/g, '/');
  let parser: TreeSitterParserAdapter;

  beforeAll(() => {
    parser = new TreeSitterParserAdapter();
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
  });

  afterAll(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('should parse imports, instantiations and calls from TypeScript files', async () => {
    const tsContent = `
      import { useState } from 'react';
      import { Graph } from '@archlens/core';
      const db = new PrismaClient();
      fetch('https://api.com');
      axios.get('/users');
    `;
    const tsFile = path.join(tempDir, 'sample.ts');
    fs.writeFileSync(tsFile, tsContent, 'utf8');

    const results = await parser.parseSourceFiles(`${relativePattern}/**/*.ts`);
    expect(results).toHaveLength(1);

    const file = results[0];
    expect(file.baseName).toBe('sample');
    expect(file.isTestFile).toBe(false);

    const importSpecs = file.imports.map(i => i.moduleSpecifier);
    expect(importSpecs).toContain('react');
    expect(importSpecs).toContain('@archlens/core');

    const classNames = file.newExpressions.map(n => n.className);
    expect(classNames).toContain('PrismaClient');

    expect(file.callExpressions).toContain('fetch');
    expect(file.callExpressions).toContain('axios.get');
  });

  it('should parse imports, instantiations and calls from Python files', async () => {
    const pyContent = `
import os
from datetime import datetime
client = MongoClient()
fetch("https://api.com")
`;
    const pyFile = path.join(tempDir, 'sample.py');
    fs.writeFileSync(pyFile, pyContent, 'utf8');

    const results = await parser.parseSourceFiles(`${relativePattern}/**/*.py`);
    expect(results).toHaveLength(1);

    const file = results[0];
    expect(file.baseName).toBe('sample');

    const importSpecs = file.imports.map(i => i.moduleSpecifier);
    expect(importSpecs).toContain('os');
    expect(importSpecs).toContain('datetime');

    const classNames = file.newExpressions.map(n => n.className);
    expect(classNames).toContain('MongoClient');

    expect(file.callExpressions).toContain('fetch');
  });

  it('should parse imports, instantiations and calls from C# files', async () => {
    const csContent = `
using System;
using System.Threading.Tasks;
using TestProject.Services;

namespace TestProject.Controllers
{
    public class UserController
    {
        public UserController()
        {
            var db = new PrismaClient();
            fetch("https://api.com");
        }
    }
}
`;
    const csFile = path.join(tempDir, 'sample.cs');
    fs.writeFileSync(csFile, csContent, 'utf8');

    const results = await parser.parseSourceFiles(`${relativePattern}/**/*.cs`);
    expect(results).toHaveLength(1);

    const file = results[0];
    expect(file.baseName).toBe('sample');

    const importSpecs = file.imports.map(i => i.moduleSpecifier);
    expect(importSpecs).toContain('System');
    expect(importSpecs).toContain('System.Threading.Tasks');
    expect(importSpecs).toContain('TestProject.Services');

    const classNames = file.newExpressions.map(n => n.className);
    expect(classNames).toContain('PrismaClient');

    expect(file.callExpressions).toContain('fetch');
    expect(file.namespaces).toContain('TestProject.Controllers');
  });

  it('should parse imports, package and calls from Java files', async () => {
    const javaContent = `
package com.acme.orders;

import com.acme.catalog.CatalogClient;
import javax.persistence.EntityManager;

public class OrderService {
    private final CatalogClient client;

    public OrderService() {
        this.client = new CatalogClient();
    }

    public void place() {
        client.getItem(1);
    }
}
`;
    const javaFile = path.join(tempDir, 'OrderService.java');
    fs.writeFileSync(javaFile, javaContent, 'utf8');

    const results = await parser.parseSourceFiles(`${relativePattern}/**/*.java`);
    expect(results).toHaveLength(1);

    const file = results[0];
    expect(file.baseName).toBe('OrderService');

    const importSpecs = file.imports.map(i => i.moduleSpecifier);
    expect(importSpecs).toContain('com.acme.catalog.CatalogClient');
    expect(importSpecs).toContain('javax.persistence.EntityManager');

    const classNames = file.newExpressions.map(n => n.className);
    expect(classNames).toContain('CatalogClient');

    expect(file.namespaces).toContain('com.acme.orders');
  });

  it('should parse Kotlin files with the kotlin grammar, not Java node types', async () => {
    const ktContent = `
package com.acme.orders

import com.acme.repo.OrderRepository

interface CatalogService {
    fun list(): List<String>
}

class OrderService : CatalogService
`;
    const ktFile = path.join(tempDir, 'OrderService.kt');
    fs.writeFileSync(ktFile, ktContent, 'utf8');

    const results = await parser.parseSourceFiles(`${relativePattern}/**/*.kt`);
    expect(results).toHaveLength(1);

    const file = results[0];
    expect(file.baseName).toBe('OrderService');
    expect(file.namespaces).toContain('com.acme.orders');
    expect(file.imports.map(i => i.moduleSpecifier)).toContain('com.acme.repo.OrderRepository');
    expect(file.declaredInterfaces).toContain('CatalogService');
    expect(file.baseTypes).toContain('CatalogService');
  });

  it('should parse imports, package clause and calls from Go files', async () => {
    const goContent = `
package orders

import (
	"net/http"
	"database/sql"
)

type OrderHandler struct {
	db *sql.DB
}

func NewOrderHandler(db *sql.DB) *OrderHandler {
	return &OrderHandler{db: db}
}

func (h *OrderHandler) Handle(w http.ResponseWriter, r *http.Request) {
	rows, _ := h.db.Query("SELECT 1")
	_ = rows
}
`;
    const goFile = path.join(tempDir, 'orders.go');
    fs.writeFileSync(goFile, goContent, 'utf8');

    const results = await parser.parseSourceFiles(`${relativePattern}/**/*.go`);
    expect(results).toHaveLength(1);

    const file = results[0];
    expect(file.baseName).toBe('orders');

    const importSpecs = file.imports.map(i => i.moduleSpecifier);
    expect(importSpecs).toContain('net/http');
    expect(importSpecs).toContain('database/sql');

    expect(file.namespaces).toContain('orders');
  });

  it('records C# object creation and base types, not parameter or field type annotations', async () => {
    const csContent = `
using Microsoft.EntityFrameworkCore;

namespace Catalog.API
{
    public class CatalogContext : DbContext
    {
        private readonly string _name;

        public CatalogContext(DbContextOptions options)
        {
            _name = "catalog";
            var client = new PrismaClient();
        }
    }
}
`;
    const csFile = path.join(tempDir, 'catalog_context.cs');
    fs.writeFileSync(csFile, csContent, 'utf8');

    const results = await parser.parseSourceFiles(`${relativePattern}/**/*.cs`);
    const file = results.find(r => r.baseName === 'catalog_context');
    expect(file).toBeDefined();

    const classNames = file!.newExpressions.map(n => n.className);
    expect(classNames).toContain('PrismaClient');
    expect(classNames).toContain('DbContext');
    expect(classNames).not.toContain('DbContextOptions');
    expect(classNames).not.toContain('string');
  });
});
