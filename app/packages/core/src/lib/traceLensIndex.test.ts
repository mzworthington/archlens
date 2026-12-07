import { describe, expect, it } from 'vitest';
import { systemSchemaPublicUrl } from '../models/schemaVersion';
import { serializeSchemaToYaml } from '../rules/graph';
import {
  buildTraceLensIndexFromYamlFiles,
  parseTraceLensIndexJson,
  serializeTraceLensIndex,
  TRACELENS_INDEX_VERSION,
} from './traceLensIndex';

describe('traceLensIndex', () => {
  it('builds a compact index from YAML files while preserving forensics and dependencies', () => {
    const yamlContent = serializeSchemaToYaml({
      version: systemSchemaPublicUrl(),
      level: 'component',
      entityRef: 'app',
      name: 'App Components',
      nodes: [
        {
          entityRef: 'app/core',
          type: 'component',
          name: 'Core',
          description: 'Heavy description to strip',
          position: { x: 100, y: 200 },
          properties: { filepath: 'src/core.ts', containerId: 'app' },
          forensics: {
            complexity: 18,
            churn: 9,
            topAuthorPercent: 1,
            authors: [{ email: 'dev@example.com', commits: 9 }],
            classifications: ['hotspot'],
          },
        },
        {
          entityRef: 'app/caller',
          type: 'component',
          name: 'Caller',
        },
      ],
      dependencies: [
        {
          from: 'app/caller',
          to: 'app/core',
          type: 'direct-call',
          description: 'Should be stripped',
        },
      ],
    });

    const index = buildTraceLensIndexFromYamlFiles(
      [{ path: 'app/components.yaml', content: yamlContent }],
      'app'
    );

    expect(index.version).toBe(TRACELENS_INDEX_VERSION);
    expect(index.diagrams).toHaveLength(1);

    const coreNode = index.diagrams[0]!.schema.nodes[0]!;
    expect(coreNode.description).toBeUndefined();
    expect(coreNode.position).toBeUndefined();
    expect(coreNode.forensics?.authors).toBeUndefined();
    expect(coreNode.forensics?.complexity).toBe(18);
    expect(coreNode.properties).toEqual({ filepath: 'src/core.ts', containerId: 'app' });

    const roundTrip = parseTraceLensIndexJson(JSON.parse(serializeTraceLensIndex(index)));
    expect(roundTrip).toEqual(index);
  });

  it('returns null for invalid index payloads', () => {
    expect(parseTraceLensIndexJson(null)).toBeNull();
    expect(parseTraceLensIndexJson({ version: 99, diagrams: [] })).toBeNull();
    expect(parseTraceLensIndexJson({ version: 1, diagrams: [{ path: 123 }] })).toBeNull();
  });
});
