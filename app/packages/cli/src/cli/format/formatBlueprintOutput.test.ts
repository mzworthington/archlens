import { describe, expect, it } from 'vitest';
import { formatValidationResult } from './formatValidationResult';
import { formatBlueprintTreeDiff } from './formatBlueprintTreeDiff';

describe('formatValidationResult', () => {
  it('renders json output', () => {
    const output = formatValidationResult(
      { isValid: false, issues: [], filesChecked: 1 },
      [{ path: 'bad.yaml', message: 'parse failed' }],
      'json'
    );
    expect(JSON.parse(output)).toMatchObject({
      isValid: false,
      issues: [{ type: 'schema-error', message: 'parse failed' }],
    });
  });

  it('renders human text for success', () => {
    const output = formatValidationResult(
      { isValid: true, issues: [], filesChecked: 2 },
      [],
      'text'
    );
    expect(output).toContain('2 blueprint file(s) passed validation');
  });
});

describe('formatBlueprintTreeDiff', () => {
  it('renders added nodes in text mode', () => {
    const output = formatBlueprintTreeDiff(
      {
        files: [
          {
            relativePath: 'application/context.yaml',
            status: 'modified',
            diff: {
              nodes: {
                added: [
                  {
                    entityRef: 'demo/api',
                    name: 'API',
                    type: 'rest-api',
                    properties: {},
                    filePath: 'application/context.yaml',
                  },
                ],
                modified: [],
                deleted: [],
              },
              dependencies: { added: [], deleted: [] },
            },
          },
        ],
      },
      'text'
    );
    expect(output).toContain('application/context.yaml');
    expect(output).toContain('demo/api');
  });

  it('renders PR-ready markdown with TraceLens risk table', () => {
    const output = formatBlueprintTreeDiff(
      {
        files: [
          {
            relativePath: 'components.yaml',
            status: 'modified',
            diff: {
              nodes: {
                added: [
                  {
                    entityRef: 'app/hub',
                    name: 'Hub',
                    type: 'component',
                    properties: {},
                    filePath: 'components.yaml',
                  },
                ],
                modified: [],
                deleted: [],
              },
              dependencies: { added: [], deleted: [] },
            },
          },
        ],
      },
      'markdown',
      {
        hotspotCount: 1,
        busFactorCount: 1,
        hiddenCouplingCount: 2,
        changedRiskNodes: [
          {
            entityRef: 'app/hub',
            name: 'Hub',
            refactorScore: 240,
            isHotspot: true,
            isBusFactorRisk: true,
            hiddenCouplingCount: 2,
          },
        ],
      }
    );

    expect(output).toContain('## ArchLens Blueprint Diff');
    expect(output).toContain(
      '### TraceLens risk in changed nodes (1 hotspot · 1 bus factor · 2 hidden coupling)'
    );
    expect(output).toContain('| Hub (`app/hub`) | 240 | HOT · BUS FACTOR · COUPLED(2) |');
  });
});
