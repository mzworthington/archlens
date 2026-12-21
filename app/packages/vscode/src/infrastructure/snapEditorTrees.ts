import type { BlueprintFileNode } from '../features/editorPreview/filesTree';
import type { SystemTreeNode, SystemTreeScope } from '../features/editorPreview/systemsTree';
import { revealScopedSystem } from './blueprintsTree';
import { revealScopedFile } from './filesTree';

export async function snapEditorTrees(input: {
  readonly systemsView: {
    reveal(
      element: SystemTreeNode,
      options?: { select?: boolean; focus?: boolean; expand?: boolean | number }
    ): Thenable<void>;
  };
  readonly systemsTree: {
    nodeForScope(scope: SystemTreeScope): Promise<SystemTreeNode | undefined>;
  };
  readonly filesView: {
    reveal(
      element: BlueprintFileNode,
      options?: { select?: boolean; focus?: boolean; expand?: boolean | number }
    ): Thenable<void>;
  };
  readonly filesTree: {
    nodeForScope(scope: { readonly path?: string }): Promise<BlueprintFileNode | undefined>;
  };
  readonly filesVisible?: boolean;
  readonly scope: SystemTreeScope;
}): Promise<void> {
  const diagram = await input.systemsTree.nodeForScope(input.scope);
  await revealScopedSystem(input.systemsView, input.systemsTree, input.scope);
  if (!input.filesVisible) return;
  await revealScopedFile(input.filesView, input.filesTree, {
    path: diagram?.path ?? input.scope.path,
  });
}
