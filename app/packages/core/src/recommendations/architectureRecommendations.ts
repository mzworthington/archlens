import type { EntityRef, SystemNode, SystemSchema } from '../models/schema';
import { isHumanActorNode } from '../taxonomy/nodeOwnership';
import { compareByPriorityDesc } from './compareByPriority';
import type { Recommendation, RecommendationEvidence } from './types';

const HUB_MIN_FAN_IN = 3;
const HUB_MIN_FAN_OUT = 3;
const VOLATILE_MIN_FAN_IN = 3;
const VOLATILE_HOTSPOT_THRESHOLD = 0.4;
const VOLATILE_CHURN_THRESHOLD = 10;
const UNTESTED_HOTSPOT_THRESHOLD = 0.4;
const UNTESTED_COMPLEXITY_THRESHOLD = 10;

function isEligibleArchitectureNode(node: SystemNode): boolean {
  return !node.external && !node.isTest && node.type !== 'group' && !isHumanActorNode(node);
}

function findDependencyCycles(
  nodeIds: readonly EntityRef[],
  outgoing: ReadonlyMap<EntityRef, ReadonlySet<EntityRef>>
): EntityRef[][] {
  let index = 0;
  const indices = new Map<EntityRef, number>();
  const lowlink = new Map<EntityRef, number>();
  const onStack = new Set<EntityRef>();
  const stack: EntityRef[] = [];
  const cycles: EntityRef[][] = [];

  const strongConnect = (v: EntityRef) => {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    for (const w of outgoing.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const scc: EntityRef[] = [];
      while (stack.length > 0) {
        const w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
        if (w === v) break;
      }
      if (scc.length >= 2) {
        cycles.push(scc.sort((a, b) => a.localeCompare(b)));
      }
    }
  };

  for (const id of nodeIds) {
    if (!indices.has(id)) {
      strongConnect(id);
    }
  }

  return cycles;
}

function buildEvidence(node: SystemNode): RecommendationEvidence {
  const f = node.forensics;
  if (!f) return {};
  return {
    forensics: {
      ...(f.hotspotScore !== undefined ? { hotspotScore: f.hotspotScore } : {}),
      ...(f.complexity !== undefined ? { complexity: f.complexity } : {}),
      ...(f.churn !== undefined ? { churn: f.churn } : {}),
      ...(f.authorCount !== undefined ? { authorCount: f.authorCount } : {}),
      ...(f.topAuthorPercent !== undefined ? { topAuthorPercent: f.topAuthorPercent } : {}),
    },
  };
}

/**
 * Derive structural and forensics-backed architectural recommendations from a schema:
 * dependency cycles, god hubs, volatile foundations, and untested hotspots.
 */
export function buildArchitectureRecommendations(schema: SystemSchema): Recommendation[] {
  const recommendations: Recommendation[] = [];
  const nodeById = new Map<EntityRef, SystemNode>();
  const eligibleIds: EntityRef[] = [];
  let hasTestNodes = false;

  for (const node of schema.nodes) {
    nodeById.set(node.entityRef, node);
    if (node.isTest) hasTestNodes = true;
    if (isEligibleArchitectureNode(node)) {
      eligibleIds.push(node.entityRef);
    }
  }

  const incoming = new Map<EntityRef, Set<EntityRef>>();
  const outgoing = new Map<EntityRef, Set<EntityRef>>();
  const testCallers = new Map<EntityRef, Set<EntityRef>>();

  for (const dep of schema.dependencies) {
    if (dep.from === dep.to) continue;
    const fromNode = nodeById.get(dep.from);
    const toNode = nodeById.get(dep.to);
    if (!fromNode || !toNode) continue;

    if (fromNode.isTest) {
      const testers = testCallers.get(dep.to) ?? new Set<EntityRef>();
      testers.add(dep.from);
      testCallers.set(dep.to, testers);
      continue;
    }
    if (toNode.isTest) continue;

    const outSet = outgoing.get(dep.from) ?? new Set<EntityRef>();
    outSet.add(dep.to);
    outgoing.set(dep.from, outSet);

    const inSet = incoming.get(dep.to) ?? new Set<EntityRef>();
    inSet.add(dep.from);
    incoming.set(dep.to, inSet);
  }

  const cycles = findDependencyCycles(
    eligibleIds.slice().sort((a, b) => a.localeCompare(b)),
    outgoing
  );
  for (const cycle of cycles) {
    const rankedMembers = [...cycle].sort((a, b) => {
      const degA = (incoming.get(a)?.size ?? 0) + (outgoing.get(a)?.size ?? 0);
      const degB = (incoming.get(b)?.size ?? 0) + (outgoing.get(b)?.size ?? 0);
      return degB - degA || a.localeCompare(b);
    });
    const anchorRef = rankedMembers[0]!;
    const anchorNode = nodeById.get(anchorRef)!;
    const memberNames = rankedMembers.slice(0, 4).map(id => nodeById.get(id)?.name ?? id);
    const extraCount = rankedMembers.length > 4 ? ` (+${rankedMembers.length - 4} more)` : '';

    recommendations.push({
      id: `break-dependency-cycle:${cycle.join(',')}`,
      kind: 'break-dependency-cycle',
      source: 'tracelens',
      targetEntityRef: anchorRef,
      targetName: anchorNode.name,
      title: 'Break circular dependency',
      detail: `${anchorNode.name} participates in a ${cycle.length}-node dependency cycle (${memberNames.join(' ↔ ')}${extraCount}) - invert a dependency or extract a shared interface.`,
      priority: Math.min(92, 84 + Math.min(8, cycle.length)),
      evidence: buildEvidence(anchorNode),
      actions: [
        {
          kind: 'inspect-cycle',
          label: `Inspect cycle on ${anchorNode.name}`,
          targetEntityRef: anchorRef,
        },
      ],
    });
  }

  for (const entityRef of eligibleIds) {
    const node = nodeById.get(entityRef)!;
    const fanIn = incoming.get(entityRef)?.size ?? 0;
    const fanOut = outgoing.get(entityRef)?.size ?? 0;
    const forensics = node.forensics;
    const hotspotScore = forensics?.hotspotScore ?? 0;
    const churn = forensics?.churn ?? 0;
    const complexity = forensics?.complexity ?? 0;
    const evidence = buildEvidence(node);

    if (fanIn >= HUB_MIN_FAN_IN && fanOut >= HUB_MIN_FAN_OUT) {
      recommendations.push({
        id: `decompose-hub:${entityRef}`,
        kind: 'decompose-hub',
        source: 'tracelens',
        targetEntityRef: entityRef,
        targetName: node.name,
        title: 'Decompose high-coupling hub',
        detail: `${node.name} has ${fanIn} upstream callers and ${fanOut} downstream dependencies - split responsibilities so unrelated flows do not bottleneck here.`,
        priority: Math.min(88, 72 + Math.min(16, fanIn + fanOut)),
        evidence,
        actions: [
          {
            kind: 'review-refactor-plan',
            label: `Review split candidates for ${node.name}`,
            targetEntityRef: entityRef,
          },
        ],
      });
    }

    if (
      fanIn >= VOLATILE_MIN_FAN_IN &&
      (hotspotScore >= VOLATILE_HOTSPOT_THRESHOLD || churn >= VOLATILE_CHURN_THRESHOLD)
    ) {
      recommendations.push({
        id: `stabilize-volatile-foundation:${entityRef}`,
        kind: 'stabilize-volatile-foundation',
        source: 'tracelens',
        targetEntityRef: entityRef,
        targetName: node.name,
        title: 'Stabilize volatile foundation',
        detail: `${node.name} has ${fanIn} upstream callers while changing frequently (${churn} commits) - place a stable interface or contract in front of it.`,
        priority: Math.min(90, 78 + Math.min(12, fanIn * 2)),
        evidence,
        actions: [
          {
            kind: 'review-refactor-plan',
            label: `Review contract boundary for ${node.name}`,
            targetEntityRef: entityRef,
          },
        ],
      });
    }

    if (
      hasTestNodes &&
      (complexity >= UNTESTED_COMPLEXITY_THRESHOLD || hotspotScore >= UNTESTED_HOTSPOT_THRESHOLD) &&
      (testCallers.get(entityRef)?.size ?? 0) === 0
    ) {
      recommendations.push({
        id: `add-hotspot-tests:${entityRef}`,
        kind: 'add-hotspot-tests',
        source: 'tracelens',
        targetEntityRef: entityRef,
        targetName: node.name,
        title: 'Add tests for high-risk hotspot',
        detail: `${node.name} has elevated complexity/churn (cc ${complexity}, ${churn} commits) with no linked test coverage in this diagram.`,
        priority: 72,
        evidence,
        actions: [
          {
            kind: 'view-source',
            label: `Inspect ${node.name}`,
            targetEntityRef: entityRef,
          },
        ],
      });
    }
  }

  return recommendations.sort(compareByPriorityDesc);
}
