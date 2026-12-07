import {
  annotateAndSortCoupledFiles,
  buildOwnershipBreakdown,
  buildRefactorBoundary,
  buildRefactorSuggestions,
  type RefactorBoundaryNodeInput,
} from '@archlens/core/forensics';
import type { NodeSafeguards, SimulationResult } from '@archlens/core/resilience';
import type { EntityRef } from '@archlens/core';
import type { CoupledFileForensics } from '@archlens/core';
import type { OwnershipBreakdown, RefactorBoundary, RefactorSuggestion } from '@archlens/core/forensics';
import type { Recommendation } from '@archlens/core/recommendations';
import {
  buildDiagramRecommendations,
  recommendationsForEntity,
} from '../../recommendations/buildDiagramRecommendations';
import type { RankedOffender, LoadedSystemRef } from '../rankOffenders';

export interface BuildRefactorPlanOptions {
  simulation?: SimulationResult | null;
  sessionSafeguards?: Partial<Record<EntityRef, NodeSafeguards>>;
}

export interface RefactorCallerRef {
  entityRef: string;
  name: string;
}

export function collectCallerRefs(
  offenderEntityRef: string,
  systems: readonly LoadedSystemRef[]
): RefactorCallerRef[] {
  const nodeNameByRef = new Map<string, string>();
  for (const system of systems) {
    for (const node of system.schema.nodes) {
      if (!nodeNameByRef.has(node.entityRef)) {
        nodeNameByRef.set(node.entityRef, node.name);
      }
    }
  }

  const callers = new Map<string, RefactorCallerRef>();
  for (const system of systems) {
    for (const dep of system.schema.dependencies) {
      if (dep.to !== offenderEntityRef || dep.from === offenderEntityRef) continue;
      if (!callers.has(dep.from)) {
        callers.set(dep.from, {
          entityRef: dep.from,
          name: nodeNameByRef.get(dep.from) ?? dep.from,
        });
      }
    }
  }

  return [...callers.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function formatRefactorBriefMarkdown(input: {
  offender: RankedOffender;
  boundary: RefactorBoundary;
  ownership?: OwnershipBreakdown;
  suggestions?: readonly RefactorSuggestion[];
  coupledFiles?: ReadonlyArray<CoupledFileForensics & { isHidden?: boolean }>;
  callers?: readonly RefactorCallerRef[];
  recommendations?: readonly Recommendation[];
}): string {
  const {
    offender,
    boundary,
    ownership,
    suggestions = [],
    coupledFiles = [],
    callers = [],
    recommendations = [],
  } = input;

  const lines: string[] = [
    `# Refactor brief: ${offender.name}`,
    `Scope: ${offender.parentLabel} (${offender.entityRef})`,
    '',
    '## Heuristics',
    `- Refactor score: ${Math.round(offender.refactorScore)}`,
    `- Complexity: cc ${offender.complexity ?? 0}${offender.cognitiveComplexity != null ? ` · cog ${offender.cognitiveComplexity}` : ''}${offender.complexityPeak != null ? ` · peak ${offender.complexityPeak}` : ''}`,
    `- Churn: ${offender.churn ?? 0}${offender.churn30 != null ? ` (30d: ${offender.churn30})` : ''}`,
    `- Fan-in / deps: ${offender.fanInCount ?? 0} in · ${offender.dependencyCount} total`,
    `- Ownership: ${offender.topAuthorPercent != null ? `${Math.round(offender.topAuthorPercent * 100)}% top author` : 'unknown'}${offender.isBusFactorRisk ? ' (BUS FACTOR)' : ''}`,
  ];

  if (boundary.rationale.length > 0) {
    lines.push('', '## Why refactor', ...boundary.rationale.map(r => `- ${r}`));
  }

  if (callers.length > 0) {
    lines.push(
      '',
      '## Callers',
      ...callers.slice(0, 10).map(c => `- ${c.name} (\`${c.entityRef}\`)`)
    );
  }

  if (boundary.members.length > 0) {
    lines.push(
      '',
      '## Boundary members',
      ...boundary.members.map(
        m => `- ${m.name}${m.filepath ? ` — \`${m.filepath}\`` : ''} (score ${Math.round(m.refactorScore)})`
      )
    );
  }

  if (coupledFiles.length > 0) {
    lines.push(
      '',
      '## Coupled files',
      ...coupledFiles.slice(0, 8).map(
        c => `- \`${c.path}\` (${c.score.toFixed(2)} · ${c.sharedCommits} shared${c.isHidden ? ' · HIDDEN' : ''})`
      )
    );
  }

  const actionTitles = [
    ...recommendations.map(r => r.title),
    ...suggestions.map(s => s.title),
  ];
  if (actionTitles.length > 0) {
    lines.push('', '## Suggested actions', ...new Set(actionTitles).values());
  }

  if (ownership?.authors.length) {
    lines.push(
      '',
      '## Ownership',
      ...ownership.authors.slice(0, 5).map(a => `- ${a.email}: ${Math.round(a.percent * 100)}%`)
    );
  }

  return lines.join('\n');
}

export function collectRefactorBoundaryNodes(
  systems: readonly LoadedSystemRef[]
): RefactorBoundaryNodeInput[] {
  const nodes: RefactorBoundaryNodeInput[] = [];

  for (const system of systems) {
    for (const node of system.schema.nodes) {
      const containerId =
        typeof node.properties?.containerId === 'string' ? node.properties.containerId : undefined;
      const filepath =
        typeof node.properties?.filepath === 'string' ? node.properties.filepath : undefined;
      nodes.push({
        entityRef: node.entityRef,
        name: node.name,
        type: node.type,
        containerId,
        filepath,
        forensics: node.forensics,
      });
    }
  }

  return nodes;
}

export function buildRefactorPlanForOffender(
  offender: RankedOffender,
  systems: readonly LoadedSystemRef[],
  options: BuildRefactorPlanOptions = {}
) {
  const boundary = buildRefactorBoundary(offender.entityRef, collectRefactorBoundaryNodes(systems));
  const seedNode = systems
    .flatMap(s => s.schema.nodes)
    .find(n => n.entityRef === offender.entityRef);
  const ownerSystem = systems.find(system =>
    system.schema.nodes.some(node => node.entityRef === offender.entityRef)
  );
  const ownership = buildOwnershipBreakdown(seedNode?.forensics);
  const suggestions = boundary
    ? buildRefactorSuggestions(boundary, {
        ownership,
        seedForensics: seedNode?.forensics,
      })
    : [];
  const importedPaths = new Set((seedNode?.forensics?.importedFiles ?? []).map(file => file.path));
  const coupledFiles = annotateAndSortCoupledFiles(
    seedNode?.forensics?.coupledFiles ?? [],
    importedPaths
  );

  const recommendations = ownerSystem
    ? recommendationsForEntity(
        buildDiagramRecommendations({
          schema: ownerSystem.schema,
          simulation: options.simulation,
          sessionSafeguards: options.sessionSafeguards,
          boundary,
          ownership,
        }),
        offender.entityRef,
        boundary?.memberEntityRefs
      )
    : [];

  const callers = collectCallerRefs(offender.entityRef, systems);

  return { boundary, ownership, suggestions, coupledFiles, callers, recommendations };
}
