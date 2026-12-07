import { describe, expect, it } from 'vitest';
import { computeRefactorScore } from './refactorScore';

describe('computeRefactorScore', () => {
  it('weights complexity and churn with a distributed-ownership boost without zeroing solo code', () => {
    expect(computeRefactorScore({ complexity: 20, churn: 10, topAuthorPercent: 0.5 })).toBe(300);
    expect(computeRefactorScore({ complexity: 20, churn: 10, topAuthorPercent: 1 })).toBe(200);
    expect(computeRefactorScore({ complexity: 0, churn: 10, topAuthorPercent: 0 })).toBe(0);
    expect(computeRefactorScore({ complexity: 10, churn: 0, topAuthorPercent: 0 })).toBe(0);
  });

  it('uses baseline 1x weight when ownership is missing', () => {
    expect(computeRefactorScore({ complexity: 5, churn: 4 })).toBe(20);
  });

  it('boosts score for cognitive complexity, recency, fan-in, and bus-factor risk', () => {
    const base = computeRefactorScore({ complexity: 12, churn: 10, topAuthorPercent: 0.9 });
    const withCognitive = computeRefactorScore({
      complexity: 12,
      cognitiveComplexity: 30,
      churn: 10,
      topAuthorPercent: 0.9,
    });
    const withFanInAndBusFactor = computeRefactorScore(
      { complexity: 12, churn: 10, topAuthorPercent: 0.9 },
      { fanInCount: 4 }
    );
    const withRecency = computeRefactorScore({
      complexity: 12,
      churn: 10,
      churn30: 5,
      churn365: 10,
      topAuthorPercent: 0.9,
    });
    const stale = computeRefactorScore({
      complexity: 12,
      churn: 10,
      churn30: 0,
      churn365: 10,
      topAuthorPercent: 0.9,
    });

    expect(withCognitive).toBeGreaterThan(base);
    expect(withFanInAndBusFactor).toBeGreaterThan(base);
    expect(withRecency).toBeGreaterThan(base);
    expect(stale).toBeLessThan(base);
  });
});
