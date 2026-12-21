import {
  createEdgeAdder,
  pushNode,
  type InfraEdge,
  type InfraIR,
  type InfraNode,
} from '../infra/infraIr';
import { collectExpressionSources, extractAddressesFromExpression } from './expressions';
import { detectFormat, parseDocument } from './format';
import type { TerraformFormat } from './types';

function asBody(value: unknown): Record<string, unknown> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function hasExpansionMeta(body: Record<string, unknown>): boolean {
  return 'for_each' in body || 'count' in body;
}

function extractTypedBlocks(
  blocks: unknown,
  kind: 'resource' | 'data',
  addressPrefix: string,
  fileLabel: string,
  nodes: InfraNode[],
  seen: Map<string, string>
): void {
  if (typeof blocks !== 'object' || blocks === null) return;
  for (const [providerType, byName] of Object.entries(blocks as Record<string, unknown>)) {
    if (typeof byName !== 'object' || byName === null) continue;
    for (const [name, rawBody] of Object.entries(byName as Record<string, unknown>)) {
      const body = asBody(rawBody);
      pushNode(nodes, seen, fileLabel, {
        address: `${addressPrefix}${providerType}.${name}`,
        kind,
        providerType,
        name,
        hasExpansion: hasExpansionMeta(body),
        body,
      });
    }
  }
}

function extractFromDocument(
  doc: Record<string, unknown>,
  fileLabel: string,
  nodes: InfraNode[],
  seen: Map<string, string>
): void {
  extractTypedBlocks(doc.resource, 'resource', '', fileLabel, nodes, seen);
  extractTypedBlocks(doc.data, 'data', 'data.', fileLabel, nodes, seen);

  const modules = doc.module;
  if (typeof modules === 'object' && modules !== null) {
    for (const [name, rawBody] of Object.entries(modules as Record<string, unknown>)) {
      const body = asBody(rawBody);
      const source = typeof body.source === 'string' ? body.source : undefined;
      pushNode(nodes, seen, fileLabel, {
        address: `module.${name}`,
        kind: 'module',
        providerType: 'module',
        name,
        source,
        hasExpansion: hasExpansionMeta(body),
        body,
      });
    }
  }
}

function buildEdges(nodes: InfraNode[], warnings: string[]): InfraEdge[] {
  const { edges, addEdge } = createEdgeAdder(nodes, warnings);

  for (const node of nodes) {
    const sources: string[] = [];
    collectExpressionSources(node.body, sources);

    for (const expr of sources) {
      const refs = extractAddressesFromExpression(expr);
      if (
        refs.length === 0 &&
        /\b[a-zA-Z][a-zA-Z0-9_]*\.[a-zA-Z0-9_]+/.test(expr) &&
        !/\b(var|local|path|terraform|each|count|self)\./.test(expr)
      ) {
        warnings.push(`unresolved-ref:${expr}`);
        continue;
      }
      for (const ref of refs) {
        if (ref === node.address) continue;
        addEdge(node.address, ref, expr);
      }
    }
  }

  return edges;
}

export function documentToInfraIR(
  docs: Array<{ label: string; doc: Record<string, unknown> }>
): InfraIR {
  const nodes: InfraNode[] = [];
  const seen = new Map<string, string>();
  const warnings: string[] = [];

  for (const { label, doc } of docs) {
    extractFromDocument(doc, label, nodes, seen);
  }

  for (const node of nodes) {
    if (node.hasExpansion) {
      warnings.push(`for_each/count: emitting one representative node for ${node.address}`);
    }
  }

  const edges = buildEdges(nodes, warnings);
  return { nodes, edges, warnings };
}

export function parseSourcesToIr(
  files: Array<{ path: string; content: string; sourceFormat?: TerraformFormat | 'auto' }>
): { ir: InfraIR; format: TerraformFormat } {
  const docs: Array<{ label: string; doc: Record<string, unknown> }> = [];
  let format: TerraformFormat = 'hcl';

  for (const file of files) {
    const detected = detectFormat(file.content, file.sourceFormat ?? 'auto');
    format = detected;
    const doc = parseDocument(file.content, detected);
    docs.push({ label: file.path, doc });
  }

  return { ir: documentToInfraIR(docs), format };
}
