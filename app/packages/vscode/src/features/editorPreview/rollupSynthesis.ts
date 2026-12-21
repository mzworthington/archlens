import {
  parseSchemaFromYaml,
  slugify,
  systemSchemaPublicUrl,
  type SystemSchema,
} from '@archlens/core';
import type { BlueprintFile, DiagramView } from './ports';
import {
  diagramFrom,
  isContextFile,
  isInsideEditorPath,
  joinEditorPath,
  readableBlueprint,
  renderBlueprint,
  safeBlueprintsFolder,
  trimTrailingSeparators,
  trimTrailingSlashes,
  workspaceSlug,
} from './copyConstants';
import type { BlueprintDocument, NamedSystem } from './workspaceScan';

function entityLandscape(entityRef: string | undefined): string {
  return entityRef?.split('/').find(part => part.length > 0) ?? '';
}

function scannedSystemFolders(
  folderPath: string,
  analyzed: readonly BlueprintDocument[]
): string[] {
  const folders: string[] = [];
  const seen = new Set<string>();
  for (const document of analyzed) {
    const name = nestedFolderName(folderPath, document.path);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    folders.push(joinEditorPath(folderPath, name));
  }
  return folders;
}

function nestedFolderName(folderPath: string, filePath: string): string | undefined {
  const folder = trimTrailingSlashes(folderPath.replaceAll('\\', '/'));
  const file = filePath.replaceAll('\\', '/');
  const prefix = `${folder}/`;
  if (!file.startsWith(prefix)) return undefined;
  const rest = file.slice(prefix.length);
  const slash = rest.indexOf('/');
  if (slash <= 0) return undefined;
  return rest.slice(0, slash);
}

/** Landscape this scan is writing. Scanned refs win over the storage-folder name. */
function scanLandscape(
  root: string,
  scanned: readonly NamedSystem[],
  analyzedRef: string | undefined
): string {
  const fromScan = scanned.map(system => entityLandscape(system.entityRef)).find(Boolean);
  if (fromScan && scanned.some(system => system.entityRef.includes('/'))) return fromScan;
  const fromAnalyzed = entityLandscape(analyzedRef);
  if (fromAnalyzed) return fromAnalyzed;
  return workspaceSlug(root);
}

function isForeignLandscape(
  entityRef: string | undefined,
  slug: string,
  landscapes: ReadonlySet<string>,
  multipleLandscapes: boolean
): boolean {
  if (!multipleLandscapes) return false;
  const landscape = entityLandscape(entityRef);
  return landscape.length > 0 && landscape !== slug && landscapes.has(landscape);
}

/** Files under the blueprints folder that make the review true. Other folders are left alone. */
export function blueprintWritePlan(input: {
  root: string;
  blueprintsFolder: string;
  files: readonly BlueprintFile[];
  scanned: readonly NamedSystem[];
  sourceFiles?: readonly string[];
  analyzed?: readonly BlueprintDocument[];
}): { documents: readonly BlueprintDocument[]; diagram: DiagramView } {
  const folderPath = joinEditorPath(input.root, safeBlueprintsFolder(input.blueprintsFolder));
  const parsed = input.files.flatMap(file => {
    if (!isInsideEditorPath(file.path, folderPath)) return [];
    try {
      return [
        {
          path: file.path,
          original: file.content,
          schema: parseSchemaFromYaml(readableBlueprint(file.content)),
        },
      ];
    } catch {
      return [];
    }
  });
  const documents: BlueprintDocument[] = [];
  let diagram: DiagramView | undefined;
  const rollupDocuments = input.analyzed ?? [];
  const rollupPaths = new Set(rollupDocuments.map(document => document.path));
  const scannedFolders = scannedSystemFolders(folderPath, rollupDocuments);
  const analyzedContextDoc = input.analyzed?.find(document => {
    if (!document.content) return false;
    try {
      return parseSchemaFromYaml(readableBlueprint(document.content)).level === 'context';
    } catch {
      return false;
    }
  });
  const analyzedContext = analyzedContextDoc?.content
    ? {
        path: analyzedContextDoc.path,
        schema: parseSchemaFromYaml(readableBlueprint(analyzedContextDoc.content)),
      }
    : undefined;
  const contexts = parsed.filter(file => file.schema.level === 'context');
  const landscapes = new Set(
    contexts.map(file => entityLandscape(file.schema.entityRef)).filter(id => id.length > 0)
  );
  const slug = scanLandscape(input.root, input.scanned, analyzedContext?.schema.entityRef);
  const multipleLandscapes = landscapes.size > 1;
  const matchedContext = contexts.find(file => entityLandscape(file.schema.entityRef) === slug);
  const targetPath = multipleLandscapes
    ? (matchedContext?.path ??
      analyzedContext?.path ??
      joinEditorPath(folderPath, slug, 'context.yaml'))
    : (contexts[0]?.path ??
      parsed.find(file => isContextFile(file.path))?.path ??
      joinEditorPath(folderPath, 'context.yaml'));

  for (const file of parsed) {
    if (isForeignLandscape(file.schema.entityRef, slug, landscapes, multipleLandscapes)) continue;
    if (input.sourceFiles && file.path !== targetPath) {
      if (
        !rollupPaths.has(file.path) &&
        scannedFolders.some(folder => isInsideEditorPath(file.path, folder))
      ) {
        documents.push({ path: file.path });
      }
      continue;
    }
    const next = editedSchema(file.schema, input.scanned, file.path === targetPath);
    if (next.nodes.length === 0) {
      documents.push({ path: file.path });
      continue;
    }
    if (file.path === targetPath) diagram = diagramFrom(file.path, next);
    if (sameShape(file.schema, next)) continue;
    documents.push({ path: file.path, content: renderBlueprint(next, file.original) });
  }

  if (!parsed.some(file => file.path === targetPath)) {
    if (analyzedContext) {
      diagram = diagramFrom(analyzedContext.path, analyzedContext.schema);
    } else {
      const next = editedSchema(freshSchema(input.root), input.scanned, true);
      diagram = diagramFrom(targetPath, next);
      documents.push({ path: targetPath, content: renderBlueprint(next, undefined) });
    }
  }

  for (const document of rollupDocuments) documents.push(document);

  return {
    documents,
    diagram: diagram ?? diagramFrom(targetPath, freshSchema(input.root)),
  };
}

function freshSchema(root: string): SystemSchema {
  const folder = trimTrailingSeparators(root).split(/[/\\]/).pop() || 'workspace';
  return {
    name: folder,
    entityRef: slugify(folder) || 'workspace',
    version: systemSchemaPublicUrl(),
    level: 'context',
    nodes: [],
    dependencies: [],
  };
}

function editedSchema(
  schema: SystemSchema,
  scanned: readonly NamedSystem[],
  acceptNew: boolean
): SystemSchema {
  const scannedLandscapes = new Set(
    scanned.map(system => entityLandscape(system.entityRef)).filter(id => id.length > 0)
  );
  const schemaLandscape = entityLandscape(schema.entityRef);
  const separateRepositories = scannedLandscapes.size > 1 && schemaLandscape.length > 0;
  const inThisRepository = (entityRef: string) =>
    !separateRepositories || entityLandscape(entityRef) === schemaLandscape;
  const byRef = new Map(
    scanned
      .filter(system => inThisRepository(system.entityRef))
      .map(system => [system.entityRef, system])
  );
  const nodes = schema.nodes.flatMap(node => {
    const next = byRef.get(node.entityRef);
    if (!next) return [];
    return [{ ...node, name: next.name }];
  });
  if (acceptNew) {
    const present = new Set(nodes.map(node => node.entityRef));
    for (const system of scanned) {
      if (!inThisRepository(system.entityRef)) continue;
      if (present.has(system.entityRef)) continue;
      nodes.push({
        entityRef: system.entityRef,
        type: 'software-system',
        name: system.name,
        ...(system.sourceFile ? { properties: { filepath: system.sourceFile } } : {}),
      });
    }
  }
  const present = new Set(nodes.map(node => node.entityRef));
  return {
    ...schema,
    nodes,
    dependencies: schema.dependencies.filter(
      dependency => present.has(dependency.from) && present.has(dependency.to)
    ),
  };
}

function sameShape(before: SystemSchema, after: SystemSchema): boolean {
  if (before.nodes.length !== after.nodes.length) return false;
  if (before.dependencies.length !== after.dependencies.length) return false;
  const nodesMatch = before.nodes.every(
    (node, index) =>
      node.entityRef === after.nodes[index]?.entityRef && node.name === after.nodes[index]?.name
  );
  const linksMatch = before.dependencies.every(
    (dependency, index) =>
      dependency.from === after.dependencies[index]?.from &&
      dependency.to === after.dependencies[index]?.to
  );
  return nodesMatch && linksMatch;
}
