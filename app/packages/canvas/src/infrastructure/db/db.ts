import Dexie, { type Table } from 'dexie';
import type { C4Level, DependencyType, SourceProvenance, SystemSchema } from '@archlens/core';
import { getNodePosition, withNodePosition } from '@archlens/core';
import type { SchemaDiff, WorkingCopyNode, WorkingCopyDependency } from '../../core';

export type { SchemaDiff };
export type DbNode = WorkingCopyNode;
export type DbDependency = WorkingCopyDependency;
export type DbSchemaMeta = {
  filePath: string;
  source?: SourceProvenance;
};

class BlueprintDatabase extends Dexie {
  originalNodes!: Table<DbNode, [string, string]>;
  workingNodes!: Table<DbNode, [string, string]>;
  originalDependencies!: Table<DbDependency, string>;
  workingDependencies!: Table<DbDependency, string>;
  originalMeta!: Table<DbSchemaMeta, string>;
  workingMeta!: Table<DbSchemaMeta, string>;

  constructor() {
    super('BlueprintDatabase');
    this.version(1).stores({
      originalNodes: 'entityRef, filePath, systemId, type, name',
      workingNodes: 'entityRef, filePath, systemId, type, name',
      originalDependencies: 'id, filePath, fromRef, toRef',
      workingDependencies: 'id, filePath, fromRef, toRef',
    });
    this.version(2).stores({
      originalNodes: 'entityRef, filePath, systemId, type, name',
      workingNodes: 'entityRef, filePath, systemId, type, name',
      originalDependencies: 'id, filePath, fromRef, toRef',
      workingDependencies: 'id, filePath, fromRef, toRef',
      originalMeta: 'filePath',
      workingMeta: 'filePath',
    });
    this.version(3).stores({
      originalNodes: null,
      workingNodes: null,
    });
    this.version(4).stores({
      originalNodes: '[filePath+entityRef], entityRef, filePath, systemId, type, name',
      workingNodes: '[filePath+entityRef], entityRef, filePath, systemId, type, name',
      originalDependencies: 'id, filePath, fromRef, toRef',
      workingDependencies: 'id, filePath, fromRef, toRef',
      originalMeta: 'filePath',
      workingMeta: 'filePath',
    });
  }
}

export const db = new BlueprintDatabase();

const C4_LEVELS: ReadonlySet<string> = new Set(['context', 'container', 'component', 'code']);
const DEPENDENCY_TYPES: ReadonlySet<string> = new Set([
  'direct-call',
  'publish-subscribe',
  'read-write',
  'inter-container',
  'provisions',
  'implements',
]);

function parseC4Level(value: string | undefined): C4Level {
  if (value && C4_LEVELS.has(value)) {
    return value as C4Level;
  }
  return 'container';
}

function parseDependencyType(value: string): DependencyType {
  if (DEPENDENCY_TYPES.has(value)) {
    return value as DependencyType;
  }
  return 'direct-call';
}

function systemNodeFromDb(n: DbNode): SystemSchema['nodes'][number] {
  const node: SystemSchema['nodes'][number] = {
    entityRef: n.entityRef,
    type: n.type as SystemSchema['nodes'][number]['type'],
    name: n.name,
    properties: n.properties,
    external: n.external,
    isTest: n.isTest,
    ...(n.parentEntityRef !== undefined ? { parentEntityRef: n.parentEntityRef } : {}),
    ...(n.forensics !== undefined ? { forensics: n.forensics } : {}),
    ...(n.resilience !== undefined ? { resilience: n.resilience } : {}),
  };
  if (n.x != null && n.y != null) {
    return withNodePosition(node, { x: n.x, y: n.y });
  }
  return node;
}

function toDbNode(
  node: SystemSchema['nodes'][number],
  filePath: string,
  systemId: string,
  nodeRefMap: Record<string, string>
): DbNode {
  const key = node.entityRef || '';
  const entityRef =
    node.entityRef && node.entityRef.includes('/')
      ? node.entityRef
      : nodeRefMap[key] || `${systemId}/${key}`;
  const refParts = entityRef.split('/');
  const containerId = refParts.length > 2 ? refParts[1] : undefined;
  const localId = refParts[refParts.length - 1];
  const position = getNodePosition(node);
  const rawParent = node.parentEntityRef;
  const parentEntityRef = rawParent
    ? rawParent.includes('/')
      ? rawParent
      : nodeRefMap[rawParent] || `${systemId}/${rawParent}`
    : undefined;

  return {
    entityRef,
    id: localId,
    systemId,
    containerId,
    type: node.type,
    name: node.name,
    properties: node.properties || {},
    x: position?.x,
    y: position?.y,
    external: node.external,
    isTest: node.isTest,
    parentEntityRef,
    forensics: node.forensics,
    resilience: node.resilience,
    filePath,
  };
}

function toDbDependency(
  dep: SystemSchema['dependencies'][number],
  filePath: string,
  systemId: string,
  nodeRefMap: Record<string, string>
): DbDependency {
  const fromRef =
    nodeRefMap[dep.from] || (dep.from.includes('/') ? dep.from : `${systemId}/${dep.from}`);
  const toRef = nodeRefMap[dep.to] || (dep.to.includes('/') ? dep.to : `${systemId}/${dep.to}`);
  const type = dep.type || 'direct-call';
  return {
    id: `${fromRef}->${toRef}:${type}`,
    fromRef,
    toRef,
    type,
    description: dep.description,
    filePath,
  };
}

/**
 * Saves a parsed baseline schema to the original tables.
 */
export async function saveBaselineSchema(
  filePath: string,
  schema: SystemSchema,
  systemId: string,
  nodeRefMap: Record<string, string>
) {
  await db.transaction(
    'rw',
    [db.originalNodes, db.originalDependencies, db.originalMeta],
    async () => {
      await db.originalNodes.where('filePath').equals(filePath).delete();
      await db.originalDependencies.where('filePath').equals(filePath).delete();
      await db.originalMeta.put({ filePath, source: schema.source });

      const dbNodes: DbNode[] = schema.nodes.map(node =>
        toDbNode(node, filePath, systemId, nodeRefMap)
      );

      if (dbNodes.length > 0) {
        await db.originalNodes.bulkPut(dbNodes);
      }

      const dbDeps: DbDependency[] = (schema.dependencies || []).map(dep =>
        toDbDependency(dep, filePath, systemId, nodeRefMap)
      );

      if (dbDeps.length > 0) {
        await db.originalDependencies.bulkPut(dbDeps);
      }
    }
  );
}

/**
 * Saves the active working state schema to the working tables.
 */
export async function saveWorkingSchema(
  filePath: string,
  schema: SystemSchema,
  systemId: string,
  nodeRefMap: Record<string, string>
) {
  await db.transaction(
    'rw',
    [db.workingNodes, db.workingDependencies, db.workingMeta],
    async () => {
      await db.workingNodes.where('filePath').equals(filePath).delete();
      await db.workingDependencies.where('filePath').equals(filePath).delete();
      await db.workingMeta.put({ filePath, source: schema.source });

      const dbNodes: DbNode[] = schema.nodes.map(node =>
        toDbNode(node, filePath, systemId, nodeRefMap)
      );

      if (dbNodes.length > 0) {
        await db.workingNodes.bulkPut(dbNodes);
      }

      const dbDeps: DbDependency[] = (schema.dependencies || []).map(dep =>
        toDbDependency(dep, filePath, systemId, nodeRefMap)
      );

      if (dbDeps.length > 0) {
        await db.workingDependencies.bulkPut(dbDeps);
      }
    }
  );
}

/**
 * Compares original and working states for a file, returning structural changes.
 */
export async function computeSchemaDiff(filePath: string): Promise<SchemaDiff> {
  const [originalNodes, workingNodes, originalDeps, workingDeps, originalMeta, workingMeta] =
    await Promise.all([
      db.originalNodes.where('filePath').equals(filePath).toArray(),
      db.workingNodes.where('filePath').equals(filePath).toArray(),
      db.originalDependencies.where('filePath').equals(filePath).toArray(),
      db.workingDependencies.where('filePath').equals(filePath).toArray(),
      db.originalMeta.get(filePath),
      db.workingMeta.get(filePath),
    ]);

  const originalNodeMap = new Map(originalNodes.map(n => [n.entityRef, n]));
  const workingNodeMap = new Map(workingNodes.map(n => [n.entityRef, n]));
  const originalDepMap = new Map(originalDeps.map(d => [d.id, d]));
  const workingDepMap = new Map(workingDeps.map(d => [d.id, d]));

  const sourceChanged =
    JSON.stringify(originalMeta?.source ?? null) !== JSON.stringify(workingMeta?.source ?? null);

  const diff: SchemaDiff = {
    nodes: { added: [], modified: [], deleted: [] },
    dependencies: { added: [], deleted: [] },
    ...(sourceChanged ? { sourceChanged: true } : {}),
  };

  for (const [entityRef, current] of workingNodeMap.entries()) {
    const original = originalNodeMap.get(entityRef);
    if (!original) {
      diff.nodes.added.push(current);
    } else {
      const nameChanged = current.name !== original.name;
      const typeChanged = current.type !== original.type;
      const propertiesChanged =
        JSON.stringify(current.properties) !== JSON.stringify(original.properties);
      const positionChanged = current.x !== original.x || current.y !== original.y;
      const externalChanged = current.external !== original.external;
      const isTestChanged = current.isTest !== original.isTest;
      const parentChanged = current.parentEntityRef !== original.parentEntityRef;
      const resilienceChanged =
        JSON.stringify(current.resilience) !== JSON.stringify(original.resilience);

      if (
        nameChanged ||
        typeChanged ||
        propertiesChanged ||
        positionChanged ||
        externalChanged ||
        isTestChanged ||
        parentChanged ||
        resilienceChanged
      ) {
        diff.nodes.modified.push({ original, current });
      }
    }
  }

  for (const [entityRef, original] of originalNodeMap.entries()) {
    if (!workingNodeMap.has(entityRef)) {
      diff.nodes.deleted.push(original);
    }
  }

  for (const [depId, current] of workingDepMap.entries()) {
    const original = originalDepMap.get(depId);
    if (!original) {
      diff.dependencies.added.push(current);
    } else if ((current.description ?? '') !== (original.description ?? '')) {
      diff.dependencies.deleted.push(original);
      diff.dependencies.added.push(current);
    }
  }

  for (const [depId, original] of originalDepMap.entries()) {
    if (!workingDepMap.has(depId)) {
      diff.dependencies.deleted.push(original);
    }
  }

  return diff;
}

/**
 * Reverts draft changes in working tables back to baseline (original) records.
 * Returns the baseline SystemSchema.
 */
export async function revertWorkingSchema(
  filePath: string,
  systemName?: string,
  systemVersion?: string,
  systemLevel?: string,
  systemEntityRef?: string
): Promise<SystemSchema> {
  const originalNodes = await db.originalNodes.where('filePath').equals(filePath).toArray();
  const originalDeps = await db.originalDependencies.where('filePath').equals(filePath).toArray();
  const originalMeta = await db.originalMeta.get(filePath);

  const originalSchema: SystemSchema = {
    name: systemName || 'Restored Schema',
    version: systemVersion || '1.0.0',
    level: parseC4Level(systemLevel),
    entityRef: systemEntityRef,
    nodes: originalNodes.map(systemNodeFromDb),
    dependencies: originalDeps.map(d => ({
      from: d.fromRef,
      to: d.toRef,
      type: parseDependencyType(d.type),
      description: d.description,
    })),
    ...(originalMeta?.source !== undefined ? { source: originalMeta.source } : {}),
  };

  await db.transaction(
    'rw',
    [db.workingNodes, db.workingDependencies, db.workingMeta],
    async () => {
      await db.workingNodes.where('filePath').equals(filePath).delete();
      await db.workingDependencies.where('filePath').equals(filePath).delete();
      if (originalMeta) {
        await db.workingMeta.put(originalMeta);
      } else {
        await db.workingMeta.delete(filePath);
      }
      if (originalNodes.length > 0) {
        await db.workingNodes.bulkPut(originalNodes);
      }
      if (originalDeps.length > 0) {
        await db.workingDependencies.bulkPut(originalDeps);
      }
    }
  );

  return originalSchema;
}

/**
 * True when this path has working nodes, baseline nodes, or a working-copy
 * record. Empty create-zooms persist only the meta row.
 */
export async function pathHasStoredData(filePath: string): Promise<boolean> {
  const [workingCount, originalCount, workingMeta] = await Promise.all([
    db.workingNodes.where('filePath').equals(filePath).count(),
    db.originalNodes.where('filePath').equals(filePath).count(),
    db.workingMeta.get(filePath),
  ]);
  return workingCount > 0 || originalCount > 0 || workingMeta != null;
}

export async function loadWorkingSchema(
  filePath: string,
  systemName?: string,
  systemVersion?: string,
  systemLevel?: string,
  systemEntityRef?: string
): Promise<SystemSchema | null> {
  const workingNodes = await db.workingNodes.where('filePath').equals(filePath).toArray();
  const workingMeta = await db.workingMeta.get(filePath);
  if (workingNodes.length === 0 && !workingMeta) {
    return null;
  }
  const workingDeps = await db.workingDependencies.where('filePath').equals(filePath).toArray();

  return {
    name: systemName || 'Working Schema',
    version: systemVersion || '1.0.0',
    level: parseC4Level(systemLevel),
    entityRef: systemEntityRef,
    nodes: workingNodes.map(systemNodeFromDb),
    dependencies: workingDeps.map(d => ({
      from: d.fromRef,
      to: d.toRef,
      type: parseDependencyType(d.type),
      description: d.description,
    })),
    ...(workingMeta?.source !== undefined ? { source: workingMeta.source } : {}),
  };
}
