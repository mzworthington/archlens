import type { NodeForensics, SystemNode, SystemSchema } from '../models/schema';
import { parseSchemaFromYaml } from '../rules/graph';
import { resolveWorkspaceEntityRefs } from './entityRef';
import { posixNormalize } from './posixPath';

export const TRACELENS_INDEX_PATH = 'tracelens-index.json';
export const TRACELENS_INDEX_VERSION = 1;

export type TraceLensIndexDiagram = {
  path: string;
  name: string;
  schema: SystemSchema;
};

export type TraceLensIndex = {
  version: typeof TRACELENS_INDEX_VERSION;
  diagrams: TraceLensIndexDiagram[];
};

function compactForensics(forensics: NodeForensics | undefined): NodeForensics | undefined {
  if (!forensics) return undefined;
  const { authors: _authors, ...rest } = forensics;
  return rest;
}

function compactNode(node: SystemNode): SystemNode {
  const properties: Record<string, string | number | boolean> = {};
  if (typeof node.properties?.containerId === 'string') {
    properties.containerId = node.properties.containerId;
  }
  if (typeof node.properties?.filepath === 'string') {
    properties.filepath = node.properties.filepath;
  }

  return {
    entityRef: node.entityRef,
    type: node.type,
    name: node.name,
    ...(node.external ? { external: true } : {}),
    ...(node.isTest ? { isTest: true } : {}),
    ...(node.parentEntityRef ? { parentEntityRef: node.parentEntityRef } : {}),
    ...(Object.keys(properties).length > 0 ? { properties } : {}),
    ...(node.forensics ? { forensics: compactForensics(node.forensics) } : {}),
    ...(node.resilience ? { resilience: node.resilience } : {}),
  };
}

function compactSchema(schema: SystemSchema): SystemSchema {
  return {
    ...(schema.entityRef ? { entityRef: schema.entityRef } : {}),
    name: schema.name,
    version: schema.version,
    level: schema.level,
    nodes: schema.nodes.map(compactNode),
    dependencies: schema.dependencies.map(dep => ({
      from: dep.from,
      to: dep.to,
      type: dep.type,
    })),
  };
}

export function buildTraceLensIndexFromSchemas(
  files: ReadonlyArray<{ path: string; name?: string; schema: SystemSchema }>,
  workspaceName?: string | null
): TraceLensIndex {
  const normalized = files.map(file => ({
    path: posixNormalize(file.path.replace(/\\/g, '/')),
    name: file.name,
    schema: file.schema,
  }));

  const resolved = resolveWorkspaceEntityRefs(
    normalized.map(file => ({ path: file.path, schema: file.schema })),
    workspaceName
  );

  const diagrams: TraceLensIndexDiagram[] = normalized
    .map(file => {
      const schema = resolved.schemas[file.path] ?? file.schema;
      const name =
        file.name ||
        schema.name ||
        file.path
          .split('/')
          .pop()!
          .replace(/\.ya?ml$/, '');
      return {
        path: file.path,
        name,
        schema: compactSchema(schema),
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path));

  return {
    version: TRACELENS_INDEX_VERSION,
    diagrams,
  };
}

export function buildTraceLensIndexFromYamlFiles(
  files: ReadonlyArray<{ path: string; content: string }>,
  workspaceName?: string | null
): TraceLensIndex {
  const parsed: Array<{ path: string; schema: SystemSchema }> = [];
  for (const file of files) {
    try {
      parsed.push({
        path: file.path,
        schema: parseSchemaFromYaml(file.content),
      });
    } catch {
      // Invalid YAML files are skipped; catalog builder reports them.
    }
  }
  return buildTraceLensIndexFromSchemas(parsed, workspaceName);
}

export function serializeTraceLensIndex(index: TraceLensIndex): string {
  return `${JSON.stringify(index)}\n`;
}

export function parseTraceLensIndexJson(data: unknown): TraceLensIndex | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  if (record.version !== TRACELENS_INDEX_VERSION || !Array.isArray(record.diagrams)) {
    return null;
  }

  const diagrams: TraceLensIndexDiagram[] = [];
  for (const entry of record.diagrams) {
    if (!entry || typeof entry !== 'object') return null;
    const item = entry as Record<string, unknown>;
    if (
      typeof item.path !== 'string' ||
      typeof item.name !== 'string' ||
      !item.schema ||
      typeof item.schema !== 'object'
    ) {
      return null;
    }
    const schema = item.schema as SystemSchema;
    if (!Array.isArray(schema.nodes) || !Array.isArray(schema.dependencies) || !schema.level) {
      return null;
    }
    diagrams.push({
      path: item.path,
      name: item.name,
      schema,
    });
  }

  return {
    version: TRACELENS_INDEX_VERSION,
    diagrams,
  };
}
