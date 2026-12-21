import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const torqueBlueprintGlob = '**/blueprints/**.yaml';
const torqueSchemaUrl =
  'https://raw.githubusercontent.com/QualiTorque/torque-vs-code-extensions/master/client/schemas/blueprint-spec2-schema.json';
const nestedBlueprintUri = pathToFileURL(
  path.join(repoRoot, '.archlens/blueprints/archlens/context.yaml')
).href;

interface SchemaAssociation {
  readonly uri: string;
  readonly fileMatch: readonly string[];
}

interface WorkspaceSettings {
  readonly 'yaml.schemas'?: Record<string, readonly string[]>;
  readonly 'cloudcode.yaml.schemas'?: Record<string, readonly string[]>;
}

describe('workspace blueprint YAML schema', () => {
  it('keeps nested blueprints on the ArchLens schema when Cloud Code loads SchemaStore', () => {
    const settings = JSON.parse(
      readFileSync(path.join(repoRoot, '.vscode/settings.json'), 'utf8')
    ) as WorkspaceSettings;

    const selected = cloudCodeSchemaFor(nestedBlueprintUri, settings);
    expect(selected).toBe('./schemas/blueprint.schema.json');
    expect(selected).not.toBe(torqueSchemaUrl);
  });
});

function cloudCodeSchemaFor(uri: string, settings: WorkspaceSettings): string | undefined {
  const workspaceSchemas = associationsFrom(settings['cloudcode.yaml.schemas'] ?? {});
  const schemaStore: SchemaAssociation[] = [
    { uri: torqueSchemaUrl, fileMatch: [torqueBlueprintGlob] },
  ];
  const registered = unionByFileMatch([...workspaceSchemas, ...schemaStore]);

  for (let index = registered.length - 1; index >= 0; index -= 1) {
    const association = registered[index];
    if (association && association.fileMatch.some(pattern => cloudCodeGlobMatches(pattern, uri))) {
      return association.uri;
    }
  }
  return undefined;
}

function associationsFrom(schemas: Record<string, readonly string[]>): SchemaAssociation[] {
  return Object.entries(schemas).flatMap(([uri, fileMatch]) =>
    fileMatch.map(pattern => ({ uri, fileMatch: [pattern] }))
  );
}

function unionByFileMatch(schemas: readonly SchemaAssociation[]): SchemaAssociation[] {
  const seen = new Set<string>();
  const unique: SchemaAssociation[] = [];
  for (const schema of schemas) {
    const key = schema.fileMatch[0];
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(schema);
  }
  return unique;
}

function cloudCodeGlobMatches(pattern: string, uri: string): boolean {
  const escaped = pattern.replace(/[-\\{}+?|^$.[\]()#\s]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`${escaped}$`).test(uri);
}
