import { parseSchemaFromYaml, type SystemSchema } from '@archlens/core';

export interface TraceLensBlueprint {
  readonly name: string;
  readonly content: string;
}

export interface TraceLensSectionTarget {
  readonly yaml: string;
  readonly entityRef?: string;
}

function schemaFrom(yaml: string): SystemSchema | undefined {
  try {
    return parseSchemaFromYaml(yaml);
  } catch {
    return undefined;
  }
}

function owns(schema: SystemSchema | undefined, entityRef: string): boolean {
  return schema?.nodes.some(node => node.entityRef === entityRef) ?? false;
}

function yamlOwning(
  yaml: string,
  blueprints: readonly TraceLensBlueprint[],
  entityRef: string
): string {
  if (owns(schemaFrom(yaml), entityRef)) return yaml;
  const parent = blueprints.find(file => owns(schemaFrom(file.content), entityRef));
  return parent?.content ?? yaml;
}

export function traceLensSectionTarget(input: {
  yaml: string;
  blueprints: readonly TraceLensBlueprint[];
  entityRef?: string;
}): TraceLensSectionTarget {
  const selected = input.entityRef?.trim();
  if (selected) {
    return { yaml: yamlOwning(input.yaml, input.blueprints, selected), entityRef: selected };
  }
  const scope = schemaFrom(input.yaml)?.entityRef;
  if (!scope) return { yaml: input.yaml };
  return { yaml: yamlOwning(input.yaml, input.blueprints, scope), entityRef: scope };
}
