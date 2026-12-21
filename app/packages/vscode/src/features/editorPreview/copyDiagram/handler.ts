import { TRUST_COPY, readBlueprint, sameEditorPath } from '../copyConstants';
import { decideCopyMermaid } from '../navigation';
import type { EditorHost } from '../ports';

export async function copyDiagram(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }

  const visible = host.visibleSchema();
  const selectedPath = visible ? undefined : host.selectedPath();
  const selectedFile = selectedPath
    ? (await host.readSelectedFile()).find(file => sameEditorPath(file.path, selectedPath))
    : undefined;
  const selectedSchema = selectedFile ? readBlueprint(selectedFile)?.schema : undefined;
  const decision = decideCopyMermaid(visible ?? selectedSchema);
  switch (decision.kind) {
    case 'copy':
      await host.writeClipboard(decision.text);
      host.recordTelemetry?.('editor_export', { export_format: 'mermaid' });
      return;
    case 'empty':
      host.showMessage(decision.message);
      return;
    default: {
      const unexpected: never = decision;
      return unexpected;
    }
  }
}
