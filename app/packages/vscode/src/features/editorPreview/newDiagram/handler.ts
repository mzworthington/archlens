import {
  getSchemaEntityRef,
  parseSchemaFromYaml,
  serializeSchemaToYaml,
  slugify,
  systemSchemaPublicUrl,
} from '@archlens/core';
import {
  TRUST_COPY,
  WRITE_FAILED_COPY,
  diagramFrom,
  isInsideBlueprintsDir,
  isInsideEditorPath,
  readBlueprint,
  trimTrailingSeparators,
} from '../copyConstants';
import { workspaceRootForSelection } from '../workspaceScan';
import type { EditorHost } from '../ports';
import { childBlueprintPath, childDiagramLevel, parentHasNode } from './childBlueprintPath';

export async function newDiagram(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const selectedPath = host.listPath();
  if (selectedPath && isInsideBlueprintsDir(selectedPath, host.blueprintsFolder())) {
    await createChild(host);
    return;
  }

  const name = (await host.askDiagramName())?.trim();
  if (!name) return;

  const folders = host.workspaceFolders();
  const selectedFolder = host.selectedFolder();
  const picked = folders.length > 1 && !selectedFolder ? await host.pickFolder(folders) : undefined;
  if (folders.length > 1 && !selectedFolder && !picked) return;

  const workspaceRoot = workspaceRootForSelection({
    folders,
    ...(selectedFolder ? { selectedFolder } : {}),
    ...(picked ? { picked } : {}),
  });
  if (!workspaceRoot) return;

  const entityRef = slugify(name) || 'diagram';
  const path = `${trimTrailingSeparators(workspaceRoot)}/${host.blueprintsFolder()}/${entityRef}/context.yaml`;
  const yaml = serializeSchemaToYaml({
    name,
    version: systemSchemaPublicUrl(),
    level: 'context',
    entityRef,
    nodes: [],
    dependencies: [],
  });
  if ((await host.applyBlueprintWrite([{ path, content: yaml }])) === 'failed') {
    host.showMessage(WRITE_FAILED_COPY);
    return;
  }
  await host.showDiagram(diagramFrom(path, parseSchemaFromYaml(yaml)));
}

export async function createChild(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const selectedPath = host.selectedPath();
  if (!selectedPath) return;
  if (!isInsideBlueprintsDir(selectedPath, host.blueprintsFolder())) return;

  const name = (await host.askDiagramName())?.trim();
  if (!name) return;

  const selected = (await host.readSelectedFile())[0];
  const parent = selected ? readBlueprint(selected) : undefined;
  if (!parent) return;

  const folders = host.workspaceFolders();
  const workspaceRoot =
    folders.find(folder => isInsideEditorPath(selectedPath, folder.path))?.path ?? folders[0]?.path;
  if (!workspaceRoot) return;

  const listed = await host.listBlueprintFiles(workspaceRoot);
  const entityRef = getSchemaEntityRef(parent.schema);
  const nestedChild = parent.schema.level === 'component' || parent.schema.level === 'code';
  const childSlug = slugify(name) || 'diagram';
  const childEntityRef = nestedChild ? `${entityRef}/${childSlug}` : entityRef;
  const childLevel = childDiagramLevel(parent.schema.level);
  const listedPaths = listed.map(file => file.path);
  const childPath = childBlueprintPath(
    selectedPath,
    parent.schema.level,
    entityRef,
    childSlug,
    listedPaths
  );
  const childSchema = {
    entityRef: childEntityRef,
    name,
    version: parent.schema.version,
    level: childLevel,
    nodes: [],
    dependencies: [],
  };

  const parentYaml = parentHasNode(parent.schema, childEntityRef)
    ? undefined
    : serializeSchemaToYaml({
        ...parent.schema,
        nodes: [
          ...parent.schema.nodes,
          {
            entityRef: childEntityRef,
            type:
              parent.schema.level === 'context'
                ? 'software-system'
                : parent.schema.level === 'container'
                  ? 'container'
                  : 'component',
            name,
          },
        ],
      });

  const writes = [
    ...(parentYaml ? [{ path: selectedPath, content: parentYaml }] : []),
    { path: childPath, content: serializeSchemaToYaml(childSchema) },
  ];
  if ((await host.applyBlueprintWrite(writes)) === 'failed') {
    host.showMessage(WRITE_FAILED_COPY);
    return;
  }
  const childYaml = serializeSchemaToYaml(childSchema);
  await host.showDiagram(diagramFrom(childPath, parseSchemaFromYaml(childYaml)));
}
