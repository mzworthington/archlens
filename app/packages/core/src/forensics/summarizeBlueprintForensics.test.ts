import { describe, expect, it } from 'vitest';
import type { SystemSchema } from '../models/schema';
import { summarizeBlueprintForensics } from './summarizeBlueprintForensics';

function schema(nodes: SystemSchema['nodes']): SystemSchema {
  return {
    name: 'writers',
    version: '1',
    level: 'component',
    nodes,
    dependencies: [],
  };
}

describe('summarizeBlueprintForensics', () => {
  it('counts file nodes classified as hotspots and treats missing forensics as none', () => {
    const withHotspot = summarizeBlueprintForensics(
      schema([
        {
          entityRef: 'writers/base',
          type: 'code-module',
          name: 'baseWriter',
          forensics: { classifications: ['hotspot'], hotspotScore: 0.9 },
        },
        {
          entityRef: 'writers/container',
          type: 'code-module',
          name: 'containerLevelWriter',
          forensics: { classifications: [], hotspotScore: 0.1 },
        },
        {
          entityRef: 'writers/plain',
          type: 'code-module',
          name: 'plain',
        },
      ])
    );
    const withoutForensics = summarizeBlueprintForensics(
      schema([
        {
          entityRef: 'writers/plain',
          type: 'code-module',
          name: 'plain',
        },
      ])
    );

    expect(withHotspot).toEqual({ hotspotCount: 1 });
    expect(withoutForensics).toEqual({ hotspotCount: 0 });
  });

  it('sums rolled-up hotspot counts instead of counting the parent once', () => {
    const summary = summarizeBlueprintForensics(
      schema([
        {
          entityRef: 'app/writers',
          type: 'component',
          name: 'Writers Components',
          forensics: { classifications: ['hotspot'], hotspotCount: 3, fileCount: 8 },
        },
        {
          entityRef: 'app/parsing',
          type: 'component',
          name: 'Parsing Components',
          forensics: { classifications: [], hotspotCount: 0, fileCount: 4 },
        },
      ])
    );

    expect(summary.hotspotCount).toBe(3);
  });
});
