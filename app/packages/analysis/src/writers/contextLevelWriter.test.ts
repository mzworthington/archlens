import { describe, it, expect, beforeEach } from 'vitest';
import {
  ContextLevelWriter,
  contextDisplayName,
  PERSON_EDGE_DESCRIPTION,
  resolveContextSeedRelativePath,
} from './contextLevelWriter';
import { MockFileSystem, MockLogger } from '../test/fakes';
import {
  CONTEXT_OWNERSHIP_AUTHOR,
  CONTEXT_OWNERSHIP_PROPERTY,
  parseSchemaFromYaml,
  serializeSchemaToYaml,
  systemSchemaPublicUrl,
} from '@archlens/core';

describe('contextDisplayName', () => {
  it('title-cases slugified context roots', () => {
    expect(contextDisplayName('blueprint')).toBe('Blueprint');
    expect(contextDisplayName('My Context Name')).toBe('My Context Name');
  });
});

describe('ContextLevelWriter', () => {
  let fileSystem: MockFileSystem;
  let logger: MockLogger;
  let writer: ContextLevelWriter;

  beforeEach(() => {
    fileSystem = new MockFileSystem();
    logger = new MockLogger();
    writer = new ContextLevelWriter(fileSystem, logger);
  });

  it('should write context schema with correct entityRef', async () => {
    await writer.write('/workspace/blueprints', 'my-context', 'my-system');

    const yamlContent = fileSystem.writtenFiles.get(
      '/workspace/blueprints/my-context/context.yaml'
    )!;
    expect(yamlContent).toContain('entityRef: my-context');
    expect(yamlContent).toContain('name: My Context');
    expect(yamlContent).toContain('entityRef: my-context/my-system');
    expect(yamlContent).toContain('type: software-system');
    expect(yamlContent).toContain('entityRef: my-context/user');
    expect(yamlContent).toContain('type: person');
    expect(yamlContent).toContain(PERSON_EDGE_DESCRIPTION);
    expect(yamlContent).toContain('from: my-context/user');
    expect(yamlContent).toContain('to: my-context/my-system');
  });

  it('should use an explicit display name when provided', async () => {
    await writer.write('/workspace/blueprints', 'backstage', 'packages', 'Packages');

    const yamlContent = fileSystem.writtenFiles.get(
      '/workspace/blueprints/backstage/context.yaml'
    )!;
    expect(yamlContent).toContain('name: Packages System');
    expect(yamlContent).toContain('entityRef: backstage/packages');
  });

  it('should slugify context name in entityRef', async () => {
    await writer.write('/workspace/blueprints', 'My Context Name', 'my-system');

    const yamlContent = fileSystem.writtenFiles.get(
      '/workspace/blueprints/my-context-name/context.yaml'
    )!;
    expect(yamlContent).toContain('entityRef: my-context-name');
    expect(yamlContent).toContain('name: My Context Name');
  });

  it('writes the context diagram under the --context slug', async () => {
    await writer.writeSystems('/workspace/blueprints', 'backstage', [
      {
        entityRef: 'backstage',
        displayName: 'Backstage',
        rootPath: '',
        productId: 'backstage',
        isProductHub: true,
      },
      {
        entityRef: 'packages',
        displayName: 'Packages',
        rootPath: 'packages',
        productId: 'backstage',
      },
    ]);

    const schema = parseSchemaFromYaml(
      fileSystem.writtenFiles.get('/workspace/blueprints/backstage/context.yaml')!
    );
    expect(schema.entityRef).toBe('backstage');
    expect(schema.name).toBe('Backstage');
  });

  it('uses curated display names for peer contexts like E-Shop', async () => {
    await writer.writeSystems('/workspace/blueprints', 'eshop', [
      {
        entityRef: 'eshop',
        displayName: 'EShop',
        rootPath: '',
        productId: 'eshop',
        isProductHub: true,
      },
    ]);

    const schema = parseSchemaFromYaml(
      fileSystem.writtenFiles.get('/workspace/blueprints/eshop/context.yaml')!
    );
    expect(schema.name).toBe('E-Shop');
    expect(schema.nodes.some(n => n.entityRef === 'eshop/system')).toBe(true);
    expect(schema.nodes.some(n => n.entityRef === 'eshop' && n.type !== 'person')).toBe(false);
  });

  it('sticks a declared landscape system anchor onto eshop/system without duplicates', async () => {
    const seedPath = '/workspace/blueprints/eshop/context.yaml';
    fileSystem.existingFiles.add('/workspace/blueprints');
    fileSystem.existingFiles.add('/workspace/blueprints/eshop');
    fileSystem.existingFiles.add(seedPath);
    fileSystem.textFiles.set(
      seedPath,
      serializeSchemaToYaml({
        entityRef: 'eshop',
        name: 'E-Shop',
        version: systemSchemaPublicUrl(),
        level: 'context',
        nodes: [
          {
            entityRef: 'eshop',
            type: 'software-system',
            name: 'Eshop',
            properties: { [CONTEXT_OWNERSHIP_PROPERTY]: CONTEXT_OWNERSHIP_AUTHOR },
          },
          {
            entityRef: 'eshop/shopper',
            type: 'person',
            name: 'Shopper',
            properties: { role: 'product-persona' },
          },
        ],
        dependencies: [
          {
            from: 'eshop/shopper',
            to: 'eshop',
            type: 'direct-call',
            description: 'Browse catalog',
          },
        ],
      })
    );

    await writer.writeSystems('/workspace/blueprints', 'eshop', [
      {
        entityRef: 'eshop',
        displayName: 'EShop',
        rootPath: '',
        productId: 'eshop',
        isProductHub: true,
      },
    ]);

    const schema = parseSchemaFromYaml(fileSystem.writtenFiles.get(seedPath)!);
    expect(schema.nodes.filter(n => n.type === 'software-system').map(n => n.entityRef)).toEqual([
      'eshop/system',
    ]);
    expect(schema.nodes.find(n => n.entityRef === 'eshop/system')?.name).toBe('Eshop');
    expect(schema.dependencies).toContainEqual({
      from: 'eshop/shopper',
      to: 'eshop/system',
      type: 'direct-call',
      description: 'Browse catalog',
    });
  });

  it('keeps multi-system product hubs on the context entityRef', async () => {
    await writer.writeSystems('/workspace/blueprints', 'backstage', [
      {
        entityRef: 'backstage',
        displayName: 'Backstage',
        rootPath: '',
        productId: 'backstage',
        isProductHub: true,
      },
      {
        entityRef: 'packages',
        displayName: 'Packages',
        rootPath: 'packages',
        productId: 'backstage',
      },
    ]);

    const schema = parseSchemaFromYaml(
      fileSystem.writtenFiles.get('/workspace/blueprints/backstage/context.yaml')!
    );
    expect(schema.nodes.some(n => n.entityRef === 'backstage' && n.type === 'group')).toBe(true);
    expect(schema.nodes.some(n => n.entityRef === 'backstage/packages')).toBe(true);
  });

  it('collapses a self-nested product hub into the context hub', async () => {
    const seedPath = '/workspace/blueprints/archlens/context.yaml';
    fileSystem.existingFiles.add(seedPath);
    fileSystem.writtenFiles.set(
      seedPath,
      serializeSchemaToYaml({
        entityRef: 'archlens',
        name: 'Archlens',
        version: systemSchemaPublicUrl(),
        level: 'context',
        nodes: [
          {
            entityRef: 'archlens/archlens',
            type: 'group',
            name: 'ArchLens System',
            properties: { rootPath: '', productId: 'archlens' },
          },
          {
            entityRef: 'archlens',
            type: 'group',
            name: 'ArchLens System',
            properties: { rootPath: '', productId: 'archlens' },
          },
          {
            entityRef: 'archlens/app',
            type: 'software-system',
            name: 'App System',
            parentEntityRef: 'archlens',
            properties: { rootPath: 'app', productId: 'archlens' },
          },
          {
            entityRef: 'archlens/cloudflare',
            type: 'software-system',
            name: 'Cloudflare System',
            parentEntityRef: 'archlens',
            properties: { rootPath: 'infra/cloudflare', productId: 'archlens' },
          },
          {
            entityRef: 'archlens/vendor-cloudflare',
            type: 'software-system',
            name: 'Cloudflare',
            external: true,
            properties: { classification: 'third-party', vendorSlug: 'cloudflare' },
          },
          {
            entityRef: 'archlens/user',
            type: 'person',
            name: 'User',
            properties: { role: 'context-actor' },
          },
        ],
        dependencies: [
          {
            from: 'archlens/archlens',
            to: 'archlens/vendor-cloudflare',
            type: 'direct-call',
            description: 'Depends on Cloudflare',
          },
          {
            from: 'archlens',
            to: 'archlens/vendor-cloudflare',
            type: 'direct-call',
            description: 'Depends on Cloudflare',
          },
          {
            from: 'archlens/user',
            to: 'archlens/archlens',
            type: 'direct-call',
            description: PERSON_EDGE_DESCRIPTION,
          },
          {
            from: 'archlens/user',
            to: 'archlens',
            type: 'direct-call',
            description: PERSON_EDGE_DESCRIPTION,
          },
        ],
      })
    );

    await writer.writeSystems(
      '/workspace/blueprints',
      'archlens',
      [
        {
          entityRef: 'archlens',
          displayName: 'ArchLens',
          rootPath: '',
          productId: 'archlens',
          isProductHub: true,
        },
        {
          entityRef: 'app',
          displayName: 'App',
          rootPath: 'app',
          productId: 'archlens',
        },
        {
          entityRef: 'cloudflare',
          displayName: 'cloudflare',
          rootPath: 'infra/cloudflare',
          productId: 'archlens',
        },
      ],
      {
        proposedThirdParties: [
          {
            entityRef: 'archlens/vendor-cloudflare',
            type: 'software-system',
            name: 'Cloudflare',
            external: true,
            properties: { classification: 'third-party', vendorSlug: 'cloudflare' },
          },
        ],
        proposedDependencies: [
          {
            from: 'archlens',
            to: 'archlens/vendor-cloudflare',
            type: 'direct-call',
            description: 'Depends on Cloudflare',
          },
        ],
      }
    );

    const schema = parseSchemaFromYaml(fileSystem.writtenFiles.get(seedPath)!);
    expect(schema.nodes.filter(n => n.type === 'group').map(n => n.entityRef)).toEqual([
      'archlens',
    ]);
    expect(schema.nodes.find(n => n.entityRef === 'archlens/app')?.parentEntityRef).toBe(
      'archlens'
    );
    expect(schema.nodes.find(n => n.entityRef === 'archlens/cloudflare')?.parentEntityRef).toBe(
      'archlens'
    );
    expect(
      schema.dependencies.filter(d => d.description === 'Depends on Cloudflare').map(d => d.from)
    ).toEqual(['archlens']);
    expect(schema.dependencies.filter(d => d.from === 'archlens/user').map(d => d.to)).toEqual([
      'archlens',
    ]);
  });

  it('should merge a second software-system into an existing context diagram', async () => {
    await writer.write('/workspace/blueprints', 'blueprint', 'blueprint');
    await writer.write('/workspace/blueprints', 'backstage', 'backstage');

    const blueprintYaml = fileSystem.writtenFiles.get(
      '/workspace/blueprints/blueprint/context.yaml'
    )!;
    expect(blueprintYaml).toContain('entityRef: blueprint');

    const backstageYaml = fileSystem.writtenFiles.get(
      '/workspace/blueprints/backstage/context.yaml'
    )!;
    expect(backstageYaml).toContain('entityRef: backstage');
  });

  it('emits a group frame when systems nest under a shared folder parent', async () => {
    await writer.writeSystems('/workspace/blueprints', 'infrastructure', [
      {
        entityRef: 'aws',
        displayName: 'Aws',
        rootPath: 'aws',
        productId: 'terraform-examples',
      },
      {
        entityRef: 'aws-lambda-api',
        displayName: 'aws-lambda-api',
        rootPath: 'aws/aws_lambda_api',
        productId: 'terraform-examples',
        parentEntityRef: 'aws',
      },
      {
        entityRef: 'aws-domain-redirect',
        displayName: 'aws-domain-redirect',
        rootPath: 'aws/aws_domain_redirect',
        productId: 'terraform-examples',
        parentEntityRef: 'aws',
      },
    ]);

    const schema = parseSchemaFromYaml(
      fileSystem.writtenFiles.get('/workspace/blueprints/infrastructure/context.yaml')!
    );
    expect(schema.nodes.find(n => n.entityRef === 'infrastructure/aws')?.type).toBe('group');
    expect(
      schema.nodes.find(n => n.entityRef === 'infrastructure/aws-lambda-api')?.parentEntityRef
    ).toBe('infrastructure/aws');
  });

  it('folds IaC folder groups into an existing product hub', async () => {
    await writer.write(
      '/workspace/blueprints',
      'infrastructure',
      'terraform-examples',
      'Terraform Examples'
    );

    await writer.writeSystems('/workspace/blueprints', 'infrastructure', [
      {
        entityRef: 'aws',
        displayName: 'Aws',
        rootPath: 'aws',
        productId: 'terraform-examples',
      },
      {
        entityRef: 'aws-lambda-api',
        displayName: 'aws-lambda-api',
        rootPath: 'aws/aws_lambda_api',
        productId: 'terraform-examples',
        parentEntityRef: 'aws',
      },
      {
        entityRef: 'aws-domain-redirect',
        displayName: 'aws-domain-redirect',
        rootPath: 'aws/aws_domain_redirect',
        productId: 'terraform-examples',
        parentEntityRef: 'aws',
      },
    ]);

    const schema = parseSchemaFromYaml(
      fileSystem.writtenFiles.get('/workspace/blueprints/infrastructure/context.yaml')!
    );
    expect(schema.nodes.find(n => n.entityRef === 'infrastructure/aws')).toBeUndefined();
    expect(schema.nodes.find(n => n.entityRef === 'infrastructure/terraform-examples')?.type).toBe(
      'group'
    );
    expect(
      schema.nodes.find(n => n.entityRef === 'infrastructure/aws-lambda-api')?.parentEntityRef
    ).toBe('infrastructure/terraform-examples');
    expect(
      schema.nodes.find(n => n.entityRef === 'infrastructure/aws-domain-redirect')?.parentEntityRef
    ).toBe('infrastructure/terraform-examples');

    const personEdges = schema.dependencies.filter(d => d.from === 'infrastructure/user');
    expect(personEdges.map(d => d.to)).toEqual(['infrastructure/terraform-examples']);
  });

  it('nests subsystems under the product group and leaves other products disconnected', async () => {
    await writer.writeSystems('/workspace/blueprints', 'blueprint', [
      {
        entityRef: 'blueprint',
        displayName: 'Blueprint',
        rootPath: '',
        productId: 'blueprint',
        isProductHub: true,
      },
    ]);

    await writer.writeSystems('/workspace/blueprints', 'backstage', [
      {
        entityRef: 'backstage',
        displayName: 'Backstage',
        rootPath: '',
        productId: 'backstage',
        isProductHub: true,
      },
      {
        entityRef: 'packages',
        displayName: 'Packages',
        rootPath: 'packages',
        productId: 'backstage',
      },
      {
        entityRef: 'plugins',
        displayName: 'Plugins',
        rootPath: 'plugins',
        productId: 'backstage',
      },
      {
        entityRef: 'microsite',
        displayName: 'Microsite',
        rootPath: 'microsite',
        productId: 'backstage',
      },
    ]);

    const blueprintYaml = fileSystem.writtenFiles.get(
      '/workspace/blueprints/blueprint/context.yaml'
    )!;
    expect(blueprintYaml).toContain('entityRef: blueprint');

    const backstageYaml = fileSystem.writtenFiles.get(
      '/workspace/blueprints/backstage/context.yaml'
    )!;
    expect(backstageYaml).toContain('type: group');
    expect(backstageYaml).toContain('entityRef: backstage');
    expect(backstageYaml).toContain('parentEntityRef: backstage');
    expect(backstageYaml).toContain('entityRef: backstage/packages');
    expect(backstageYaml).not.toContain('Part of product system');

    const blueprintSchema = parseSchemaFromYaml(blueprintYaml);
    const backstageSchema = parseSchemaFromYaml(backstageYaml);
    expect(blueprintSchema.nodes.find(n => n.entityRef === 'blueprint/user')?.type).toBe('person');
    expect(backstageSchema.nodes.find(n => n.entityRef === 'backstage/user')?.type).toBe('person');

    const blueprintPersonEdges = blueprintSchema.dependencies.filter(
      d => d.from === 'blueprint/user'
    );
    const backstagePersonEdges = backstageSchema.dependencies.filter(
      d => d.from === 'backstage/user'
    );
    expect(blueprintPersonEdges.map(d => d.to)).toEqual(['blueprint/system']);
    expect(backstagePersonEdges.map(d => d.to).sort()).toEqual(['backstage']);
    expect(blueprintPersonEdges.every(d => d.description === PERSON_EDGE_DESCRIPTION)).toBe(true);
    expect(backstagePersonEdges.every(d => d.description === PERSON_EDGE_DESCRIPTION)).toBe(true);
    expect(backstagePersonEdges.some(d => d.to === 'backstage/packages')).toBe(false);

    const packages = backstageSchema.nodes.find(n => n.entityRef === 'backstage/packages');
    expect(packages?.parentEntityRef).toBe('backstage');
  });

  it('should upsert rather than duplicate when rewriting the same system', async () => {
    await writer.write('/workspace/blueprints', 'backstage', 'backstage');
    await writer.write('/workspace/blueprints', 'backstage', 'backstage');

    const yamlContent = fileSystem.writtenFiles.get(
      '/workspace/blueprints/backstage/context.yaml'
    )!;
    const schema = parseSchemaFromYaml(yamlContent);
    const backstageHubs = schema.nodes.filter(n => n.entityRef === 'backstage/system');
    expect(backstageHubs).toHaveLength(1);
  });

  it('should log successful write', async () => {
    await writer.write('/workspace/blueprints', 'test-context', 'test-system');
    expect(logger.logs.some(log => log.includes('Saved Context schema'))).toBe(true);
  });

  it('does not inherit a peer application context when creating infrastructure', async () => {
    const applicationPath = '/workspace/blueprints/application/context.yaml';
    fileSystem.existingFiles.add(applicationPath);
    fileSystem.writtenFiles.set(
      applicationPath,
      serializeSchemaToYaml({
        entityRef: 'application',
        name: 'Application',
        version: '1.0.0',
        level: 'context',
        nodes: [
          {
            entityRef: 'application/gpio-build-monitor',
            type: 'software-system',
            name: 'Gpio Build Monitor System',
          },
        ],
        dependencies: [],
      })
    );

    await writer.writeSystems('/workspace/blueprints', 'infrastructure', [
      {
        entityRef: 'terraform-examples',
        displayName: 'Terraform Examples',
        rootPath: '',
        productId: 'terraform-examples',
        isProductHub: true,
      },
    ]);

    const schema = parseSchemaFromYaml(
      fileSystem.writtenFiles.get('/workspace/blueprints/infrastructure/context.yaml')!
    );
    expect(schema.name).toBe('Infrastructure Examples');
    expect(schema.nodes.some(n => n.entityRef === 'application/gpio-build-monitor')).toBe(false);
    expect(schema.nodes.some(n => n.entityRef === 'infrastructure/terraform-examples')).toBe(true);
  });

  it('prefers an existing root context.yaml seed when the context folder is omitted', async () => {
    const rootPath = '/workspace/blueprints/context.yaml';
    fileSystem.existingFiles.add(rootPath);
    fileSystem.writtenFiles.set(
      rootPath,
      serializeSchemaToYaml({
        entityRef: 'ctx',
        name: 'Legacy',
        version: systemSchemaPublicUrl(),
        level: 'context',
        nodes: [{ entityRef: 'ctx/app', type: 'software-system', name: 'App' }],
        dependencies: [],
      })
    );

    await writer.writeSystems('/workspace/blueprints', 'ctx', [
      {
        entityRef: 'new-system',
        displayName: 'new-system',
        rootPath: 'new-system',
        productId: 'new-system',
      },
    ]);

    expect(fileSystem.deletedFiles.has(rootPath)).toBe(false);
    expect(fileSystem.writtenFiles.has('/workspace/blueprints/ctx/context.yaml')).toBe(false);
    const schema = parseSchemaFromYaml(fileSystem.writtenFiles.get(rootPath)!);
    expect(schema.nodes.some(n => n.entityRef === 'ctx/app')).toBe(true);
    expect(schema.nodes.some(n => n.entityRef === 'ctx/new-system')).toBe(true);
  });

  it('hydrates a declared context with personas and does not inject a fallback user', async () => {
    const declaredPath = '/workspace/blueprints/acme/context.yaml';
    fileSystem.existingFiles.add(declaredPath);
    fileSystem.writtenFiles.set(
      declaredPath,
      serializeSchemaToYaml({
        entityRef: 'acme',
        name: 'Acme',
        version: systemSchemaPublicUrl(),
        level: 'context',
        nodes: [
          {
            entityRef: 'acme/checkout',
            type: 'software-system',
            name: 'Checkout',
          },
          {
            entityRef: 'acme/buyer',
            type: 'person',
            name: 'Buyer',
            properties: { role: 'product-persona' },
          },
          {
            entityRef: 'acme/payment-gateway',
            type: 'gateway-api',
            name: 'Payment Gateway',
            external: true,
            properties: { classification: 'third-party' },
          },
        ],
        dependencies: [
          {
            from: 'acme/buyer',
            to: 'acme/checkout',
            type: 'direct-call',
            description: 'Complete purchase',
          },
        ],
      })
    );

    await writer.writeSystems('/workspace/blueprints', 'acme', [
      {
        entityRef: 'checkout',
        displayName: 'Checkout',
        rootPath: 'apps/checkout',
        productId: 'checkout',
      },
    ]);

    const schema = parseSchemaFromYaml(fileSystem.writtenFiles.get(declaredPath)!);
    const checkout = schema.nodes.find(n => n.entityRef === 'acme/checkout');
    expect(checkout?.name).toBe('Checkout');
    expect(checkout?.properties?.rootPath).toBe('apps/checkout');
    expect(checkout?.properties?.[CONTEXT_OWNERSHIP_PROPERTY]).toBe(CONTEXT_OWNERSHIP_AUTHOR);
    expect(schema.nodes.some(n => n.entityRef === 'acme/buyer')).toBe(true);
    expect(schema.nodes.some(n => n.entityRef === 'acme/payment-gateway')).toBe(true);
    expect(schema.nodes.some(n => n.entityRef === 'acme/user')).toBe(false);
    expect(schema.dependencies).toContainEqual({
      from: 'acme/buyer',
      to: 'acme/checkout',
      type: 'direct-call',
      description: 'Complete purchase',
    });
  });

  it('falls back to a fresh context when the declared seed is unreadable', async () => {
    const declaredPath = '/workspace/blueprints/broken/context.yaml';
    fileSystem.existingFiles.add(declaredPath);
    fileSystem.writtenFiles.set(declaredPath, 'not: valid: yaml: [');

    await writer.writeSystems('/workspace/blueprints', 'broken', [
      {
        entityRef: 'api',
        displayName: 'api',
        rootPath: 'apps/api',
        productId: 'api',
      },
    ]);

    expect(logger.logs.some(log => log.includes('Failed to parse existing context'))).toBe(true);
    const schema = parseSchemaFromYaml(fileSystem.writtenFiles.get(declaredPath)!);
    expect(schema.nodes.some(n => n.entityRef === 'broken/api')).toBe(true);
    expect(schema.nodes.some(n => n.entityRef === 'broken/user')).toBe(true);
  });

  it('groups a real subsystem with rootPath and IaC sibling under the landscape group instead of promoting the subsystem', async () => {
    const fileSystem = new MockFileSystem();
    const logger = new MockLogger();
    const writer = new ContextLevelWriter(fileSystem, logger);

    await writer.writeSystems('/workspace/blueprints', 'steerco', [
      {
        entityRef: 'app',
        displayName: 'App',
        rootPath: 'app',
        productId: 'app',
      },
      {
        entityRef: 'cloudflare',
        displayName: 'Cloudflare',
        rootPath: 'infra',
        productId: 'app',
      },
    ]);

    const schema = parseSchemaFromYaml(
      fileSystem.writtenFiles.get('/workspace/blueprints/steerco/context.yaml')!
    );
    expect(schema.nodes.find(n => n.entityRef === 'steerco')?.type).toBe('group');
    expect(schema.nodes.find(n => n.entityRef === 'steerco/app')).toMatchObject({
      type: 'software-system',
      parentEntityRef: 'steerco',
    });
    expect(schema.nodes.find(n => n.entityRef === 'steerco/cloudflare')).toMatchObject({
      type: 'software-system',
      parentEntityRef: 'steerco',
    });
  });

  it('nests a pre-existing code-scan subsystem under the landscape group when a second IaC pass writes cloudflare', async () => {
    const fileSystem = new MockFileSystem();
    const logger = new MockLogger();
    const writer = new ContextLevelWriter(fileSystem, logger);

    // Pass 1: CodebaseAnalyzer writes steerco/app
    await writer.writeSystems('/workspace/blueprints', 'steerco', [
      {
        entityRef: 'app',
        displayName: 'App',
        rootPath: 'app',
        productId: 'app',
      },
    ]);

    // Pass 2: IacAnalyzer writes steerco/cloudflare
    await writer.writeSystems('/workspace/blueprints', 'steerco', [
      {
        entityRef: 'cloudflare',
        displayName: 'Cloudflare',
        rootPath: 'infra/cloudflare',
        productId: 'app',
      },
    ]);

    const schema = parseSchemaFromYaml(
      fileSystem.writtenFiles.get('/workspace/blueprints/steerco/context.yaml')!
    );
    expect(schema.nodes.find(n => n.entityRef === 'steerco')?.type).toBe('group');
    expect(schema.nodes.find(n => n.entityRef === 'steerco/app')).toMatchObject({
      type: 'software-system',
      parentEntityRef: 'steerco',
    });
    expect(schema.nodes.find(n => n.entityRef === 'steerco/cloudflare')).toMatchObject({
      type: 'software-system',
      parentEntityRef: 'steerco',
    });
  });
});

describe('resolveContextSeedRelativePath', () => {
  it('prefers root context.yaml when nested path is absent', () => {
    expect(resolveContextSeedRelativePath('acme', { nestedExists: false, rootExists: true })).toBe(
      'context.yaml'
    );
  });

  it('uses nested context path when present or when creating fresh', () => {
    expect(resolveContextSeedRelativePath('acme', { nestedExists: true, rootExists: true })).toBe(
      'acme/context.yaml'
    );
    expect(resolveContextSeedRelativePath('acme', { nestedExists: false, rootExists: false })).toBe(
      'acme/context.yaml'
    );
  });
});
