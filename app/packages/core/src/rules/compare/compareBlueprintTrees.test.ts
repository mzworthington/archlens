import { describe, it, expect } from 'vitest';
import { compareBlueprintTrees, summarizeDiffTraceLensRisk } from './compareBlueprintTrees';
import { blueprintTreeDiffHasChanges } from '../schema/schemaDiff';
import type { SystemSchema } from '../../models/schema';

function file(relativePath: string, schema: SystemSchema) {
  return { relativePath, schema };
}

describe('compareBlueprintTrees', () => {
  it('reports added and removed files', () => {
    const baseline = [
      file('context.yaml', {
        name: 'Context',
        version: '1',
        level: 'context',
        nodes: [{ entityRef: 'demo', type: 'software-system', name: 'Demo' }],
        dependencies: [],
      }),
    ];
    const current = [
      file('demo/containers.yaml', {
        name: 'Demo',
        version: '1',
        level: 'container',
        entityRef: 'demo',
        nodes: [{ entityRef: 'demo/api', type: 'rest-api', name: 'API' }],
        dependencies: [],
      }),
    ];

    const treeDiff = compareBlueprintTrees(baseline, current);
    expect(blueprintTreeDiffHasChanges(treeDiff)).toBe(true);
    expect(treeDiff.files.find(f => f.relativePath === 'context.yaml')?.status).toBe('removed');
    expect(treeDiff.files.find(f => f.relativePath === 'demo/containers.yaml')?.status).toBe(
      'added'
    );
  });

  it('reports unchanged files when schemas match', () => {
    const schema: SystemSchema = {
      name: 'Context',
      version: '1',
      level: 'context',
      nodes: [{ entityRef: 'demo', type: 'software-system', name: 'Demo' }],
      dependencies: [],
    };
    const treeDiff = compareBlueprintTrees(
      [file('context.yaml', schema)],
      [file('context.yaml', schema)]
    );
    expect(blueprintTreeDiffHasChanges(treeDiff)).toBe(false);
    expect(treeDiff.files[0]?.status).toBe('unchanged');
  });

  it('summarizes TraceLens risk for added and modified nodes in a tree diff', () => {
    const baseline = [
      file('components.yaml', {
        name: 'App',
        version: '1.0.0',
        level: 'component',
        nodes: [{ entityRef: 'app/c1', type: 'component', name: 'Caller 1' }],
        dependencies: [],
      }),
    ];
    const current = [
      file('components.yaml', {
        name: 'App',
        version: '1.0.0',
        level: 'component',
        nodes: [
          { entityRef: 'app/c1', type: 'component', name: 'Caller 1' },
          { entityRef: 'app/c2', type: 'component', name: 'Caller 2' },
          {
            entityRef: 'app/hub',
            type: 'component',
            name: 'Solo Hub',
            forensics: {
              hotspotScore: 0.7,
              complexity: 15,
              churn: 6,
              topAuthorPercent: 1,
              classifications: ['hotspot'],
              coupledFiles: [{ path: 'src/hidden.ts', score: 0.6, sharedCommits: 3 }],
            },
          },
        ],
        dependencies: [
          { from: 'app/c1', to: 'app/hub', type: 'direct-call' },
          { from: 'app/c2', to: 'app/hub', type: 'direct-call' },
        ],
      }),
    ];

    const treeDiff = compareBlueprintTrees(baseline, current);
    const risk = summarizeDiffTraceLensRisk(current, treeDiff);

    expect(risk.hotspotCount).toBe(1);
    expect(risk.busFactorCount).toBe(1);
    expect(risk.hiddenCouplingCount).toBe(1);
    expect(risk.changedRiskNodes[0]?.entityRef).toBe('app/hub');
  });
});
