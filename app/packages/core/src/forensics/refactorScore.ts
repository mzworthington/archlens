import type { NodeForensics } from '../models/schema';

export interface RefactorScoreOptions {
  /** Incoming dependency count (callers depending on this node). */
  fanInCount?: number;
}

function recencyMultiplier(
  forensics: Pick<NodeForensics, 'churn' | 'churn30' | 'churn365'>
): number {
  const { churn30, churn365, churn } = forensics;
  if (churn30 == null) return 1;
  const baseline = churn365 ?? churn ?? 0;
  if (churn30 === 0 && baseline > 0) return 0.75;
  if (baseline <= 0) return 1;
  const annualized = churn30 * (365 / 30);
  const ratio = annualized / baseline;
  if (ratio >= 2) return 1.5;
  if (ratio >= 1.2) return 1.2;
  return 1;
}

/**
 * Heuristic refactor priority: effective complexity × churn, weighted by
 * distributed ownership, incoming fan-in, recency, and bus-factor risk.
 * Returns 0 when complexity or churn is missing/zero.
 */
export function computeRefactorScore(
  forensics: Pick<
    NodeForensics,
    | 'complexity'
    | 'cognitiveComplexity'
    | 'complexityPeak'
    | 'churn'
    | 'churn30'
    | 'churn365'
    | 'topAuthorPercent'
  >,
  options?: RefactorScoreOptions
): number {
  const effectiveComplexity = Math.max(
    forensics.complexity ?? 0,
    forensics.cognitiveComplexity ?? 0,
    forensics.complexityPeak ?? 0
  );
  const churn = forensics.churn ?? 0;
  if (effectiveComplexity <= 0 || churn <= 0) return 0;

  const ownership = Math.min(1, Math.max(0, forensics.topAuthorPercent ?? 1));
  const ownershipMultiplier = 1 + (1 - ownership);
  const fanInCount = Math.max(0, options?.fanInCount ?? 0);
  const fanInMultiplier = 1 + Math.min(1, fanInCount * 0.15);
  const busFactorMultiplier =
    ownership >= 0.8 && effectiveComplexity >= 10 && fanInCount >= 2 ? 1.25 : 1;

  return (
    effectiveComplexity *
    churn *
    ownershipMultiplier *
    fanInMultiplier *
    recencyMultiplier(forensics) *
    busFactorMultiplier
  );
}
