import type { SystemSchema } from '../../models/schema';
import { computeRefactorScore } from '../../forensics/refactorScore';
import { isHiddenTemporalCoupling } from '../../forensics/temporalCoupling';
import { compareSystemSchemas } from './compareSystemSchemas';
import type { BlueprintTreeDiff } from '../schema/schemaDiff';
import { schemaDiffHasChanges } from '../schema/schemaDiff';

export type LoadedBlueprintFile = {
  relativePath: string;
  schema: SystemSchema;
};

/**
 * Structural diff of two blueprint trees matched by relative file path.
 */
export function compareBlueprintTrees(
  baseline: LoadedBlueprintFile[],
  current: LoadedBlueprintFile[]
): BlueprintTreeDiff {
  const baselineByPath = new Map(baseline.map(file => [file.relativePath, file]));
  const currentByPath = new Map(current.map(file => [file.relativePath, file]));
  const allPaths = [...new Set([...baselineByPath.keys(), ...currentByPath.keys()])].sort((a, b) =>
    a.localeCompare(b)
  );

  const files = allPaths.map(relativePath => {
    const baselineFile = baselineByPath.get(relativePath);
    const currentFile = currentByPath.get(relativePath);

    if (baselineFile && !currentFile) {
      const diff = compareSystemSchemas(baselineFile.schema, emptySchema(), relativePath, '');
      return { relativePath, status: 'removed' as const, diff };
    }

    if (!baselineFile && currentFile) {
      const diff = compareSystemSchemas(emptySchema(), currentFile.schema, '', relativePath);
      return { relativePath, status: 'added' as const, diff };
    }

    const diff = compareSystemSchemas(
      baselineFile!.schema,
      currentFile!.schema,
      relativePath,
      relativePath
    );

    if (!schemaDiffHasChanges(diff)) {
      return { relativePath, status: 'unchanged' as const };
    }

    return { relativePath, status: 'modified' as const, diff };
  });

  return { files };
}

function emptySchema(): SystemSchema {
  return {
    name: '',
    version: '',
    level: 'component',
    nodes: [],
    dependencies: [],
  };
}

export interface DiffTraceLensRiskNode {
  entityRef: string;
  name: string;
  refactorScore: number;
  isHotspot: boolean;
  isBusFactorRisk: boolean;
  hiddenCouplingCount: number;
}

export interface DiffTraceLensRiskSummary {
  changedRiskNodes: DiffTraceLensRiskNode[];
  hotspotCount: number;
  busFactorCount: number;
  hiddenCouplingCount: number;
}

export function summarizeDiffTraceLensRisk(
  currentFiles: readonly LoadedBlueprintFile[],
  treeDiff: BlueprintTreeDiff
): DiffTraceLensRiskSummary {
  const changedRefs = new Set<string>();
  for (const file of treeDiff.files) {
    if (file.status === 'unchanged' || !file.diff) continue;
    for (const node of file.diff.nodes.added) changedRefs.add(node.entityRef);
    for (const mod of file.diff.nodes.modified) changedRefs.add(mod.current.entityRef);
  }

  const byRef = new Map<string, DiffTraceLensRiskNode>();
  for (const file of currentFiles) {
    for (const node of file.schema.nodes) {
      if (node.external || !changedRefs.has(node.entityRef) || !node.forensics) continue;
      if (byRef.has(node.entityRef)) continue;

      const fanInCount = file.schema.dependencies.filter(dep => dep.to === node.entityRef).length;
      const importedPaths = new Set((node.forensics.importedFiles ?? []).map(f => f.path));
      const hiddenCouplingCount = (node.forensics.coupledFiles ?? []).filter(c =>
        isHiddenTemporalCoupling(c, importedPaths)
      ).length;
      const effectiveComplexity = Math.max(
        node.forensics.complexity ?? 0,
        node.forensics.cognitiveComplexity ?? 0,
        node.forensics.complexityPeak ?? 0
      );
      const isHotspot =
        (node.forensics.classifications ?? []).includes('hotspot') ||
        (node.forensics.hotspotScore ?? 0) >= 0.5;
      const isBusFactorRisk =
        (node.forensics.topAuthorPercent ?? 0) >= 0.8 &&
        effectiveComplexity >= 10 &&
        fanInCount >= 2;
      const refactorScore = computeRefactorScore(node.forensics, { fanInCount });

      if (isHotspot || isBusFactorRisk || hiddenCouplingCount > 0 || refactorScore > 0) {
        byRef.set(node.entityRef, {
          entityRef: node.entityRef,
          name: node.name,
          refactorScore,
          isHotspot,
          isBusFactorRisk,
          hiddenCouplingCount,
        });
      }
    }
  }

  const changedRiskNodes = [...byRef.values()].sort((a, b) => b.refactorScore - a.refactorScore);
  return {
    changedRiskNodes,
    hotspotCount: changedRiskNodes.filter(n => n.isHotspot).length,
    busFactorCount: changedRiskNodes.filter(n => n.isBusFactorRisk).length,
    hiddenCouplingCount: changedRiskNodes.reduce((sum, n) => sum + n.hiddenCouplingCount, 0),
  };
}
