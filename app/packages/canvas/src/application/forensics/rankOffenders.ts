import type { C4Level, SystemNode } from '@archlens/core';
import { EntityRef } from '@archlens/core';
import type { ChaosRefactorContext } from '@archlens/core/forensics';
import type {
  LoadedSystemRef,
  OffenderScope,
  OffenderSignalFilter,
  OffenderSortKey,
  OffenderTestFilter,
  RankedOffender,
} from './concern';
import { compareOffenders } from './compareOffenders';
import {
  hasUsefulForensics,
  matchesOffenderScope,
  matchesOffenderSignalFilter,
  matchesOffenderTestFilter,
} from './offenderFilters';
import { toRankedOffender } from './toRankedOffender';

export type {
  LoadedSystemRef,
  OffenderScope,
  OffenderSignalFilter,
  OffenderSortKey,
  OffenderTestFilter,
  RankedOffender,
};

const LEVEL_PRIORITY: Record<C4Level, number> = {
  code: 4,
  component: 3,
  container: 2,
  context: 1,
};

function preferOffender(existing: RankedOffender, candidate: RankedOffender): RankedOffender {
  const existingLevel = LEVEL_PRIORITY[existing.schemaLevel] ?? 0;
  const candidateLevel = LEVEL_PRIORITY[candidate.schemaLevel] ?? 0;
  if (candidateLevel !== existingLevel) {
    return candidateLevel > existingLevel ? candidate : existing;
  }
  if (candidate.refactorScore !== existing.refactorScore) {
    return candidate.refactorScore > existing.refactorScore ? candidate : existing;
  }
  if (candidate.hotspotScore !== existing.hotspotScore) {
    return candidate.hotspotScore > existing.hotspotScore ? candidate : existing;
  }
  return candidate.dependencyCount > existing.dependencyCount ? candidate : existing;
}

/**
 * Collect and rank nodes with forensics across loaded blueprint systems,
 * deduplicated by `entityRef` (ignoring external-in-context proxies for owned nodes).
 */
export function rankForensicsOffenders(
  systems: readonly LoadedSystemRef[],
  scope: OffenderScope,
  filter: OffenderSignalFilter = 'all',
  chaosContext?: Map<string, ChaosRefactorContext>,
  testFilter: OffenderTestFilter = 'all'
): RankedOffender[] {
  const nonExternalEntityRefs = new Set<string>();
  for (const system of systems) {
    for (const node of system.schema.nodes) {
      if (node.external !== true && node.entityRef) {
        nonExternalEntityRefs.add(node.entityRef);
      }
    }
  }

  const byEntityRef = new Map<string, RankedOffender>();

  for (const system of systems) {
    if (!matchesOffenderScope(system.schema.level, scope)) continue;
    for (const node of system.schema.nodes) {
      if (node.external === true && nonExternalEntityRefs.has(node.entityRef)) continue;
      if (!hasUsefulForensics(node)) continue;
      if (!matchesOffenderTestFilter(node, testFilter)) continue;
      const offender = toRankedOffender(node, system, chaosContext);
      const existing = byEntityRef.get(offender.entityRef);
      byEntityRef.set(offender.entityRef, existing ? preferOffender(existing, offender) : offender);
    }
  }

  return [...byEntityRef.values()]
    .filter(offender => matchesOffenderSignalFilter(offender, filter))
    .sort((a, b) => compareOffenders(a, b, filter));
}

function findSystemNode(
  systems: readonly LoadedSystemRef[],
  entityRef: string
): { node: SystemNode; schemaLevel: C4Level } | undefined {
  for (const system of systems) {
    const node = system.schema.nodes.find(candidate => candidate.entityRef === entityRef);
    if (node) return { node, schemaLevel: system.schema.level };
  }
  return undefined;
}

/**
 * True when an entity (optionally on a given diagram) belongs to the subtree
 * rooted at scopeEntityRef - shared by offender ranking and complexity summary.
 */
export function entityRefMatchesEntityScope(
  entityRef: string,
  scopeEntityRef: string,
  systems: readonly LoadedSystemRef[],
  diagramEntityRef?: string
): boolean {
  if (entityRef === scopeEntityRef) return true;
  if (entityRef.startsWith(`${scopeEntityRef}/`)) return true;

  const scope = findSystemNode(systems, scopeEntityRef);
  if (scope && (scope.schemaLevel === 'container' || scope.schemaLevel === 'context')) {
    const containerId = EntityRef.leaf(scopeEntityRef);
    const node = findSystemNode(systems, entityRef)?.node;
    if (node?.properties?.containerId === containerId) return true;
  }

  if (
    diagramEntityRef &&
    (diagramEntityRef === scopeEntityRef || diagramEntityRef.startsWith(`${scopeEntityRef}/`))
  ) {
    return true;
  }

  return false;
}

/** True when an offender row belongs to the entity subtree rooted at scopeEntityRef. */
export function offenderMatchesEntityScope(
  offender: RankedOffender,
  scopeEntityRef: string,
  systems: readonly LoadedSystemRef[]
): boolean {
  return entityRefMatchesEntityScope(
    offender.entityRef,
    scopeEntityRef,
    systems,
    offender.diagramEntityRef
  );
}

/** Resolve a ranked offender row by entity ref (ignores scope/filter). */
export function findForensicsOffenderByEntityRef(
  systems: LoadedSystemRef[],
  entityRef: string,
  chaosContext?: Map<string, ChaosRefactorContext>
): RankedOffender | undefined {
  for (const system of systems) {
    for (const node of system.schema.nodes) {
      if (node.entityRef === entityRef && hasUsefulForensics(node)) {
        return toRankedOffender(node, system, chaosContext);
      }
    }
  }
  return undefined;
}

/** Lookback window shown in the forensics chrome (max across ranked rows). */
export function resolveLookbackDays(offenders: RankedOffender[]): number | undefined {
  let max: number | undefined;
  for (const offender of offenders) {
    if (offender.sinceDays == null) continue;
    max = max == null ? offender.sinceDays : Math.max(max, offender.sinceDays);
  }
  return max;
}

/** True when any loaded schema node carries a forensics block. */
export function loadedSystemsHaveForensics(systems: LoadedSystemRef[]): boolean {
  for (const system of systems) {
    for (const node of system.schema.nodes) {
      if (node.forensics) return true;
    }
  }
  return false;
}
