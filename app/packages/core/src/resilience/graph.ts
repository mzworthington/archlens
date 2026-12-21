import type {
  DependencyType,
  EntityRef,
  SystemDependency,
  SystemNode,
  SystemSchema,
} from '../models/schema';
import {
  isAsyncStreamDependency,
  isAvailabilityPropagatingDependency,
} from '../taxonomy/dependencySemantics';
import { resolveNodeResilience } from './nodeResilience';

type GraphKernelNode = Pick<SystemNode, 'entityRef' | 'type' | 'parentEntityRef'>;
type GraphKernelEdge = Pick<SystemDependency, 'from' | 'to' | 'type'>;

export type GraphKernel = {
  nodes: readonly GraphKernelNode[];
  dependencies: readonly GraphKernelEdge[];
};

function isGroup(schema: GraphKernel, ref: EntityRef): boolean {
  const node = schema.nodes.find(n => n.entityRef === ref);
  return node?.type === 'group';
}

function childrenOfGroup(parentId: EntityRef, schema: GraphKernel): EntityRef[] {
  return schema.nodes.filter(n => n.parentEntityRef === parentId).map(n => n.entityRef);
}

/** Expand a dependency endpoint - group nodes fan out to their children. */
export function expandEndpoints(ref: EntityRef, schema: GraphKernel): EntityRef[] {
  if (!isGroup(schema, ref)) return [ref];
  const children = childrenOfGroup(ref, schema);
  return children.length > 0 ? children : [ref];
}

export interface BuildDependentsOptions {
  filterAvailability?: boolean;
  requireKnownNodes?: boolean;
}

/**
 * Map dependency target → callers (upstream), expanding group boundaries on edges.
 * Skips non-runtime edges (e.g. `provisions`) by default so IaC declarations are not blast-radius callers.
 */
export function buildDependents(
  schema: GraphKernel,
  options: BuildDependentsOptions = {}
): Map<EntityRef, EntityRef[]> {
  const { filterAvailability = true, requireKnownNodes = true } = options;
  const nodeIds = requireKnownNodes ? new Set(schema.nodes.map(n => n.entityRef)) : null;
  const dependents = new Map<EntityRef, EntityRef[]>();

  for (const dep of schema.dependencies) {
    if (filterAvailability && !isAvailabilityPropagatingDependency(dep.type)) continue;
    const sources = expandEndpoints(dep.from, schema);
    const targets = expandEndpoints(dep.to, schema);

    for (const target of targets) {
      if (nodeIds && !nodeIds.has(target)) continue;
      for (const source of sources) {
        if (nodeIds && !nodeIds.has(source)) continue;
        const list = dependents.get(target);
        if (list) list.push(source);
        else dependents.set(target, [source]);
      }
    }
  }

  return dependents;
}

/** When faulting a group, apply the fault to each child service (matches Go engine). */
export function resolveFaultTargets(nodeId: EntityRef, schema: GraphKernel): EntityRef[] {
  return expandEndpoints(nodeId, schema);
}

/** True when the schema has group nodes used in dependency expansion. */
export function schemaHasGroupNodes(schema: GraphKernel): boolean {
  return schema.nodes.some(n => n.type === 'group');
}

function collectAsyncEndpoints(
  schema: GraphKernel,
  endpointId: EntityRef,
  matchSide: 'from' | 'to',
  depType: DependencyType
): EntityRef[] {
  if (!isAsyncStreamDependency(depType)) return [];

  const nodeIds = new Set(schema.nodes.map(n => n.entityRef));
  const collected = new Set<EntityRef>();

  for (const dep of schema.dependencies) {
    if (dep.type !== depType) continue;
    const matchEndpoints = expandEndpoints(matchSide === 'to' ? dep.to : dep.from, schema);
    if (!matchEndpoints.includes(endpointId)) continue;

    const otherEndpoints = expandEndpoints(matchSide === 'to' ? dep.from : dep.to, schema);
    for (const other of otherEndpoints) {
      if (nodeIds.has(other)) collected.add(other);
    }
  }

  return [...collected];
}

/**
 * All `from` endpoints on edges of the given type targeting `brokerId` (group-expanded).
 */
export function pubSubPeersOnBroker(
  schema: GraphKernel,
  brokerId: EntityRef,
  depType: DependencyType = 'publish-subscribe'
): EntityRef[] {
  return collectAsyncEndpoints(schema, brokerId, 'to', depType);
}

/** Brokers targeted by publish-subscribe edges where `publisherId` is the `from` endpoint. */
export function pubSubBrokersForPublisher(
  schema: GraphKernel,
  publisherId: EntityRef,
  depType: DependencyType = 'publish-subscribe'
): EntityRef[] {
  return collectAsyncEndpoints(schema, publisherId, 'from', depType);
}

/** Brokers that `nodeId` attaches to as `to` on publish-subscribe edges (faulted broker role). */
export function pubSubBrokersAttachedToNode(
  schema: GraphKernel,
  nodeId: EntityRef,
  depType: DependencyType = 'publish-subscribe'
): EntityRef[] {
  if (!isAsyncStreamDependency(depType)) return [];
  if (!schema.nodes.some(n => n.entityRef === nodeId)) return [];

  const attached = schema.dependencies.some(
    dep => dep.type === depType && expandEndpoints(dep.to, schema).includes(nodeId)
  );
  return attached ? [nodeId] : [];
}

/**
 * Detect single points of failure: dependencies with multiple callers and no circuit breaker.
 */
export interface SpofCallSite {
  dependencyEntityRef: EntityRef;
  callerEntityRefs: EntityRef[];
}

export function detectSpofCallSites(schema: SystemSchema): SpofCallSite[] {
  const dependents = buildDependents(schema);
  const sites: SpofCallSite[] = [];

  for (const [dependency, callers] of dependents) {
    if (callers.length < 2) continue;

    const node = schema.nodes.find(n => n.entityRef === dependency);
    const hasCircuitBreaker = Boolean(resolveNodeResilience(node).circuitBreaker);

    if (!hasCircuitBreaker) {
      sites.push({ dependencyEntityRef: dependency, callerEntityRefs: [...callers] });
    }
  }

  return sites;
}

export function detectSpofs(schema: SystemSchema): EntityRef[] {
  return detectSpofCallSites(schema).map(site => site.dependencyEntityRef);
}
