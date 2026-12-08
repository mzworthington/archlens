import { describe, it, expect } from 'vitest';
import type { SystemSchema } from '../models/schema';
import { buildArchitectureRecommendations } from './architectureRecommendations';

describe('buildArchitectureRecommendations', () => {
  it('detects dependency cycles without requiring forensics', () => {
    const schema: SystemSchema = {
      name: 'Cycle System',
      version: '1.0.0',
      level: 'component',
      nodes: [
        { entityRef: 'a', name: 'Service A', type: 'component' },
        { entityRef: 'b', name: 'Service B', type: 'component' },
        { entityRef: 'c', name: 'Service C', type: 'component' },
      ],
      dependencies: [
        { from: 'a', to: 'b', type: 'direct-call' },
        { from: 'b', to: 'c', type: 'direct-call' },
        { from: 'c', to: 'a', type: 'direct-call' },
      ],
    };

    const recs = buildArchitectureRecommendations(schema);
    expect(recs).toHaveLength(1);
    expect(recs[0]).toMatchObject({
      kind: 'break-dependency-cycle',
      source: 'tracelens',
      title: 'Break circular dependency',
    });
    expect(recs[0]!.detail).toContain('3-node dependency cycle');
  });

  it('flags god hubs with high fan-in and fan-out, and volatile foundations with high churn', () => {
    const schema: SystemSchema = {
      name: 'Hub System',
      version: '1.0.0',
      level: 'component',
      nodes: [
        {
          entityRef: 'hub',
          name: 'CoreOrchestrator',
          type: 'component',
          forensics: { churn: 25, hotspotScore: 0.8, complexity: 12 },
        },
        { entityRef: 'in1', name: 'In1', type: 'component' },
        { entityRef: 'in2', name: 'In2', type: 'component' },
        { entityRef: 'in3', name: 'In3', type: 'component' },
        { entityRef: 'out1', name: 'Out1', type: 'component' },
        { entityRef: 'out2', name: 'Out2', type: 'component' },
        { entityRef: 'out3', name: 'Out3', type: 'component' },
      ],
      dependencies: [
        { from: 'in1', to: 'hub', type: 'direct-call' },
        { from: 'in2', to: 'hub', type: 'direct-call' },
        { from: 'in3', to: 'hub', type: 'direct-call' },
        { from: 'hub', to: 'out1', type: 'direct-call' },
        { from: 'hub', to: 'out2', type: 'direct-call' },
        { from: 'hub', to: 'out3', type: 'direct-call' },
      ],
    };

    const recs = buildArchitectureRecommendations(schema);
    expect(recs.map(r => r.kind)).toEqual(
      expect.arrayContaining(['decompose-hub', 'stabilize-volatile-foundation'])
    );
    expect(recs.some(r => r.kind === 'add-hotspot-tests')).toBe(false);
  });

  it('flags untested high-complexity hotspots only when test nodes exist in the diagram', () => {
    const schema: SystemSchema = {
      name: 'Tested System',
      version: '1.0.0',
      level: 'component',
      nodes: [
        {
          entityRef: 'tested',
          name: 'TestedService',
          type: 'component',
          forensics: { complexity: 18, churn: 5 },
        },
        {
          entityRef: 'untested',
          name: 'UntestedService',
          type: 'component',
          forensics: { complexity: 18, churn: 5 },
        },
        {
          entityRef: 'test-1',
          name: 'TestedServiceTests',
          type: 'component',
          isTest: true,
        },
      ],
      dependencies: [{ from: 'test-1', to: 'tested', type: 'direct-call' }],
    };

    const recs = buildArchitectureRecommendations(schema);
    expect(recs).toHaveLength(1);
    expect(recs[0]).toMatchObject({
      kind: 'add-hotspot-tests',
      targetEntityRef: 'untested',
    });
  });
});
