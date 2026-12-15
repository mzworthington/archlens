import { describe, expect, it } from 'vitest';
import { traceLensSectionTarget } from './traceLensSection';

const component = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: component
metadata:
  entityRef: app/domain
  name: Domain Components
nodes:
  - entityRef: app/domain/analyzer
    type: code-module
    name: Analyzer
    forensics:
      hotspotScore: 0.2
dependencies: []
`;

const container = `
version: https://archlens.dev/schemas/v4/blueprint.schema.json
level: container
metadata:
  entityRef: app
  name: App Containers
nodes:
  - entityRef: app/domain
    type: component
    name: Domain Components
    forensics:
      hotspotScore: 0.8
      hotspotCount: 1
      churnByWeek:
        - 1
        - 4
dependencies: []
`;

describe('trace lens section', () => {
  it('shows the in-scope component from the diagram that owns that node', () => {
    const target = traceLensSectionTarget({
      yaml: component,
      blueprints: [
        { name: 'app.yaml', content: container },
        { name: 'domain.yaml', content: component },
      ],
    });

    expect(target.entityRef).toBe('app/domain');
    expect(target.yaml).toBe(container);
  });

  it('follows the node selected on the open diagram', () => {
    const target = traceLensSectionTarget({
      yaml: component,
      blueprints: [
        { name: 'app.yaml', content: container },
        { name: 'domain.yaml', content: component },
      ],
      entityRef: 'app/domain/analyzer',
    });

    expect(target.entityRef).toBe('app/domain/analyzer');
    expect(target.yaml).toBe(component);
  });
});
