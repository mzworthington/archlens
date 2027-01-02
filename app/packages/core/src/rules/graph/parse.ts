import * as yaml from 'js-yaml';
import { z } from 'zod';
import type { SystemSchema } from '../../models/schema';
import { formatZodError, parseWireDocument } from './schema';

/** Refuse documents larger than 1 MiB before YAML/JSON parse. */
export const MAX_BLUEPRINT_DOCUMENT_BYTES = 1_048_576;

function assertBlueprintDocumentSize(content: string, kind: 'YAML' | 'JSON'): void {
  const bytes = new TextEncoder().encode(content).byteLength;
  if (bytes > MAX_BLUEPRINT_DOCUMENT_BYTES) {
    throw new Error(`${kind} document exceeds ${MAX_BLUEPRINT_DOCUMENT_BYTES} bytes`);
  }
}

export function parseSchemaFromYaml(yamlContent: string): SystemSchema {
  assertBlueprintDocumentSize(yamlContent, 'YAML');
  let parsed: unknown;
  try {
    parsed = yaml.load(yamlContent);
  } catch (yamlErr: unknown) {
    const message = yamlErr instanceof Error ? yamlErr.message : String(yamlErr);
    throw new Error(`Invalid schema YAML. YAML Parsing Error: ${message}`);
  }

  try {
    return parseWireDocument(parsed);
  } catch (zodErr) {
    if (zodErr instanceof z.ZodError) {
      throw new Error(`Invalid schema YAML. Schema Validation Error: ${formatZodError(zodErr)}`);
    }
    throw zodErr;
  }
}

export function parseSchemaFromJson(jsonContent: string): SystemSchema {
  assertBlueprintDocumentSize(jsonContent, 'JSON');
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonContent);
  } catch (jsonErr: unknown) {
    const message = jsonErr instanceof Error ? jsonErr.message : String(jsonErr);
    throw new Error(`Invalid schema JSON. JSON Parsing Error: ${message}`);
  }

  try {
    return parseWireDocument(parsed);
  } catch (zodErr) {
    if (zodErr instanceof z.ZodError) {
      throw new Error(`Invalid schema JSON. Schema Validation Error: ${formatZodError(zodErr)}`);
    }
    throw zodErr;
  }
}
