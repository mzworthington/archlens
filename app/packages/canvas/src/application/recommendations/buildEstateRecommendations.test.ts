import { describe, expect, it } from 'vitest';
import type { SystemSchema } from '@archlens/core';
import {
  buildEstateRecommendations,
  estateRankScore,
  filterEstateRecommendations,
  filterRankedEstateItems,
  rankEstateItems,
  sortRankedEstateItems,
} from './buildEstateRecommendations';

function stressSchema(): SystemSchema {
  return {
    name: 'Shop containers',
    version: '1.0.0',
    level: 'container',
    entityRef: 'shop',
    nodes: [
      { entityRef: 'shop/api', name: 'API', type: 'rest-api' },
      { entityRef: 'shop/orders', name: 'Orders', type: 'background-worker' },
      { entityRef: 'shop/payments', name: 'Payments', type: 'background-worker' },
      { entityRef: 'shop/inventory', name: 'Inventory', type: 'database' },
    ],
    dependencies: [
      { from: 'shop/api', to: 'shop/orders', type: 'direct-call' },
      { from: 'shop/api', to: 'shop/payments', type: 'direct-call' },
      { from: 'shop/orders', to: 'shop/inventory', type: 'direct-call' },
      { from: 'shop/payments', to: 'shop/inventory', type: 'direct-call' },
    ],
  };
}

describe('buildEstateRecommendations', () => {
  it('returns merged resilience and refactor recommendations for loaded diagrams', () => {
    const systems = [
      {
        path: 'shop-containers.yaml',
        name: 'Shop containers',
        schema: stressSchema(),
      },
    ];

    const report = buildEstateRecommendations(systems);
    expect(report.recommendations.some(r => r.source === 'chaoslens')).toBe(true);

    const withoutChaos = buildEstateRecommendations(systems, { includeChaosLens: false });
    expect(withoutChaos.recommendations.some(r => r.source === 'chaoslens')).toBe(false);
    expect(withoutChaos.summary.totalScenarios).toBe(0);
    expect(withoutChaos.diagrams).toEqual([]);

    expect(report.summary.diagramCount).toBe(1);
    expect(report.summary.totalScenarios).toBeGreaterThan(0);
    expect(report.recommendations.length).toBeGreaterThan(0);
    expect(report.recommendations[0]!.diagramName).toBe('Shop containers');
    expect(report.recommendations[0]!.priority).toBeGreaterThanOrEqual(
      report.recommendations[report.recommendations.length - 1]!.priority
    );
  });

  it('filters recommendations by source and search query', () => {
    const systems = [
      {
        path: 'shop-containers.yaml',
        name: 'Shop containers',
        schema: stressSchema(),
      },
    ];
    const report = buildEstateRecommendations(systems);
    expect(report.recommendations.some(r => r.source === 'chaoslens')).toBe(true);

    const withoutChaos = buildEstateRecommendations(systems, { includeChaosLens: false });
    expect(withoutChaos.recommendations.some(r => r.source === 'chaoslens')).toBe(false);
    expect(withoutChaos.summary.totalScenarios).toBe(0);
    expect(withoutChaos.diagrams).toEqual([]);

    const chaosOnly = filterEstateRecommendations(report.recommendations, {
      systems,
      source: 'chaoslens',
    });
    expect(chaosOnly.every(recommendation => recommendation.source === 'chaoslens')).toBe(true);

    const searched = filterEstateRecommendations(report.recommendations, {
      systems,
      query: 'circuit breaker',
    });
    expect(searched.length).toBeGreaterThan(0);
    expect(
      searched.some(
        recommendation =>
          recommendation.title.toLowerCase().includes('circuit breaker') ||
          recommendation.detail.toLowerCase().includes('circuit breaker')
      )
    ).toBe(true);
  });

  it('sorts estate items by descending recommendation priority', () => {
    const systems = [
      {
        path: 'shop-containers.yaml',
        name: 'Shop containers',
        schema: stressSchema(),
      },
    ];

    const { items } = rankEstateItems(systems);
    expect(items.length).toBeGreaterThan(1);
    expect(items[0]!.recommendation.priority).toBeGreaterThanOrEqual(
      items[items.length - 1]!.recommendation.priority
    );
  });

  it('returns an empty ranking when the estate has no diagrams', () => {
    const report = buildEstateRecommendations([]);
    expect(report.recommendations).toEqual([]);
    expect(report.summary.diagramCount).toBe(0);
    expect(report.summary.recommendationCount).toBe(0);

    const ranking = rankEstateItems([]);
    expect(ranking.items).toEqual([]);
    expect(ranking.report.recommendations).toEqual([]);
  });

  it('keeps rank order when recommendation wording is rewritten', () => {
    const systems = [
      {
        path: 'shop-containers.yaml',
        name: 'Shop containers',
        schema: stressSchema(),
      },
    ];

    const { items } = rankEstateItems(systems);
    const order = items.map(item => item.recommendation.id);
    const rewritten = items.map((item, index) => ({
      ...item,
      recommendation: {
        ...item.recommendation,
        title: `rewritten-title-${index}`,
        detail: `rewritten-detail-${index}`,
        narration: {
          provider: 'adviceLens' as const,
          detail: `rewritten-narration-${index}`,
          citations: [],
        },
      },
    }));

    rewritten.sort((left, right) => estateRankScore(right) - estateRankScore(left));
    expect(rewritten.map(item => item.recommendation.id)).toEqual(order);
    expect(estateRankScore(rewritten[0]!)).toBe(rewritten[0]!.recommendation.priority);
  });

  it('keeps the same relative order on forensics and resilience lists', () => {
    const systems = [
      {
        path: 'shop-containers.yaml',
        name: 'Shop containers',
        schema: stressSchema(),
      },
    ];

    const report = buildEstateRecommendations(systems);
    expect(report.recommendations.some(r => r.source === 'chaoslens')).toBe(true);

    const withoutChaos = buildEstateRecommendations(systems, { includeChaosLens: false });
    expect(withoutChaos.recommendations.some(r => r.source === 'chaoslens')).toBe(false);
    expect(withoutChaos.summary.totalScenarios).toBe(0);
    expect(withoutChaos.diagrams).toEqual([]);
    const { items } = rankEstateItems(systems);
    const resilienceOrder = report.recommendations.map(recommendation => recommendation.id);
    const rankedResilienceOrder = items
      .filter(item => !item.isFallback)
      .map(item => item.recommendation.id);

    expect(rankedResilienceOrder).toEqual(resilienceOrder);
  });

  it('excludes container-level recommendations from components scope and includes container offenders in containers scope', () => {
    const systems = [
      {
        path: 'shop-containers.yaml',
        name: 'Shop containers',
        schema: {
          ...stressSchema(),
          nodes: [
            {
              entityRef: 'shop/api',
              name: 'API',
              type: 'rest-api' as const,
              forensics: { loc: 500, sloc: 400, complexity: 12, churn: 20, knowledgeSiloCount: 1 },
            },
            ...stressSchema().nodes.slice(1),
          ],
        },
      },
    ];

    const { items } = rankEstateItems(systems);

    const componentScoped = filterRankedEstateItems(items, {
      scope: 'components',
      systems,
      filter: 'all',
      testFilter: 'all',
    });
    expect(componentScoped).toEqual([]);

    const containerScoped = filterRankedEstateItems(items, {
      scope: 'containers',
      systems,
      filter: 'all',
      testFilter: 'all',
    });
    expect(containerScoped.length).toBeGreaterThan(0);
    expect(containerScoped.some(item => item.offender?.entityRef === 'shop/api')).toBe(true);
  });

  it('sorts estate items by 30d churn, fan-in, and hidden coupling', () => {
    const systems = [
      {
        path: 'app-components.yaml',
        name: 'App',
        schema: {
          name: 'App',
          version: '1.0.0',
          level: 'component' as const,
          entityRef: 'app',
          nodes: [
            {
              entityRef: 'app/a',
              name: 'A',
              type: 'component' as const,
              forensics: { complexity: 5, churn: 10, churn30: 8, hotspotScore: 0.2 },
            },
            {
              entityRef: 'app/b',
              name: 'B',
              type: 'component' as const,
              forensics: {
                complexity: 5,
                churn: 10,
                churn30: 1,
                hotspotScore: 0.2,
                coupledFiles: [{ path: 'src/x.ts', score: 0.8, sharedCommits: 4 }],
              },
            },
          ],
          dependencies: [{ from: 'app/a', to: 'app/b', type: 'direct-call' as const }],
        },
      },
    ];

    const { items } = rankEstateItems(systems);
    expect(sortRankedEstateItems(items, 'churn30')[0]!.offender?.entityRef).toBe('app/a');
    expect(sortRankedEstateItems(items, 'fan-in')[0]!.offender?.entityRef).toBe('app/b');
    expect(sortRankedEstateItems(items, 'coupled')[0]!.offender?.entityRef).toBe('app/b');
  });
});
