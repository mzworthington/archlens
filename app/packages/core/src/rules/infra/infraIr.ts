/** Provider-agnostic intermediate representation for IaC → SystemSchema mapping. */

export type InfraKind = 'resource' | 'data' | 'module';

export interface InfraNode {
  /** Terraform-style address, e.g. `aws_lambda_function.api` or `module.vpc`. */
  address: string;
  kind: InfraKind;
  /** Resource/data type (`aws_lambda_function`) or `module`. */
  providerType: string;
  /** Local name token (`api`, `vpc`). */
  name: string;
  /** Module source string when kind is module. */
  source?: string;
  /** Repo-relative path of the declaring source file, when known. */
  sourceFile?: string;
  /** True when body contains count or for_each. */
  hasExpansion: boolean;
  /** Raw attribute bag (literals + expression markers). */
  body: Record<string, unknown>;
}

/** Normalize an IaC parse label to a repo-relative filepath, omitting synthetic labels. */
function normalizeIacSourceFilePath(label: string): string | undefined {
  if (!label || label === '<input>') return undefined;
  return label.replace(/\\/g, '/').replace(/^\.\//, '');
}

/** Append an InfraNode with duplicate-address checking and normalized sourceFile. */
export function pushNode(
  nodes: InfraNode[],
  seen: Map<string, string>,
  fileLabel: string,
  node: InfraNode
): void {
  const prior = seen.get(node.address);
  if (prior) {
    throw new Error(
      `duplicate-address: ${node.address} declared in both ${prior} and ${fileLabel}`
    );
  }
  seen.set(node.address, fileLabel);
  nodes.push({
    ...node,
    sourceFile: normalizeIacSourceFilePath(fileLabel),
  });
}

export interface InfraEdge {
  from: string;
  to: string;
  /** Original expression or depends_on entry that produced the edge. */
  via: string;
}

export interface InfraIR {
  nodes: InfraNode[];
  edges: InfraEdge[];
  warnings: string[];
}

/** Create a deduplicating edge collector bound to a set of declared node addresses. */
export function createEdgeAdder(
  nodes: InfraNode[],
  warnings?: string[]
): { edges: InfraEdge[]; addEdge: (from: string, to: string, via: string) => void } {
  const addressSet = new Set(nodes.map(n => n.address));
  const edges: InfraEdge[] = [];
  const edgeKeys = new Set<string>();

  const addEdge = (from: string, to: string, via: string): void => {
    if (from === to) return;
    if (!addressSet.has(to)) {
      warnings?.push(`unresolved-ref:${via}`);
      return;
    }
    const key = `${from}->${to}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ from, to, via });
  };

  return { edges, addEdge };
}
