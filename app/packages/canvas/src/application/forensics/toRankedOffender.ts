import type { NodeForensics, SystemNode } from '@archlens/core';
import {
  computeCompositeRiskScore,
  computeEffectiveRefactorScore,
  computeRefactorScore,
  describeChaosRiskContext,
  type ChaosRefactorContext,
} from '@archlens/core/forensics';
import { evaluateForensicsConcern, type LoadedSystemRef, type RankedOffender } from './concern';

function resolveChaosScores(
  forensics: NodeForensics,
  refactorScore: number,
  chaos: ChaosRefactorContext | undefined
) {
  const blastRadius = chaos?.blastRadius;
  const compositeRiskScore =
    blastRadius != null && blastRadius > 0
      ? computeCompositeRiskScore(forensics.hotspotScore ?? 0, blastRadius)
      : undefined;
  const effectiveRefactorScore =
    chaos && refactorScore > 0 ? computeEffectiveRefactorScore(refactorScore, chaos) : undefined;

  return {
    blastRadius,
    compositeRiskScore,
    effectiveRefactorScore,
    isResilienceSpof: chaos?.isSpof,
    onResilienceCriticalPath: chaos?.onCriticalPath,
    chaosRiskLabel: chaos ? describeChaosRiskContext(chaos) : undefined,
  };
}

export function toRankedOffender(
  node: SystemNode,
  system: LoadedSystemRef,
  chaosContext?: Map<string, ChaosRefactorContext>
): RankedOffender {
  const forensics = node.forensics!;
  const containerHint =
    typeof node.properties?.containerId === 'string' ? node.properties.containerId : undefined;
  const dependencyCount = system.schema.dependencies.filter(
    dependency => dependency.from === node.entityRef || dependency.to === node.entityRef
  ).length;
  const fanInCount = system.schema.dependencies.filter(
    dependency => dependency.to === node.entityRef
  ).length;
  const importedPaths = new Set((forensics.importedFiles ?? []).map(file => file.path));
  const hiddenCouplingCount = (forensics.coupledFiles ?? []).filter(
    coupled =>
      !importedPaths.has(coupled.path) && (coupled.score >= 0.4 || coupled.sharedCommits >= 2)
  ).length;
  const effectiveComplexity = Math.max(
    forensics.complexity ?? 0,
    forensics.cognitiveComplexity ?? 0,
    forensics.complexityPeak ?? 0
  );
  const isBusFactorRisk =
    (forensics.topAuthorPercent ?? 0) >= 0.8 && effectiveComplexity >= 10 && fanInCount >= 2;
  const refactorScore = computeRefactorScore(forensics, { fanInCount });
  const chaosScores = resolveChaosScores(
    forensics,
    refactorScore,
    chaosContext?.get(node.entityRef)
  );

  return {
    entityRef: node.entityRef,
    name: node.name,
    type: node.type,
    parentLabel: containerHint || system.schema.name || system.name,
    schemaPath: system.path,
    schemaLevel: system.schema.level,
    diagramEntityRef: system.schema.entityRef || system.schema.name || system.path,
    hotspotScore: forensics.hotspotScore ?? 0,
    refactorScore,
    complexity: forensics.complexity,
    cognitiveComplexity: forensics.cognitiveComplexity,
    complexityPeak: forensics.complexityPeak,
    churn: forensics.churn,
    churn30: forensics.churn30,
    churn365: forensics.churn365,
    lineChurn: forensics.lineChurn,
    topAuthorPercent: forensics.topAuthorPercent,
    authorCount: forensics.authorCount,
    hotspotCount: forensics.hotspotCount,
    knowledgeSiloCount: forensics.knowledgeSiloCount,
    classifications: forensics.classifications ?? [],
    concern: evaluateForensicsConcern(forensics),
    sinceDays: forensics.sinceDays,
    dependencyCount,
    fanInCount,
    hiddenCouplingCount,
    isBusFactorRisk,
    churnByWeek: forensics.churnByWeek,
    hotspotScoreByWeek: forensics.hotspotScoreByWeek,
    ...chaosScores,
  };
}
