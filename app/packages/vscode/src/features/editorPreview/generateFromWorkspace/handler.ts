import { TRUST_COPY, UNSAVED_BLUEPRINT_COPY } from '../copyConstants';
import type { EditorHost } from '../ports';
import { offerGenerateInterest, reviewWorkspaceScan } from './scan';

export async function generateFromWorkspace(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }
  if (!host.generateEnabled()) {
    await offerGenerateInterest(host);
    return;
  }
  await reviewWorkspaceScan(host, 'review');
}

export async function compareWithScan(host: EditorHost): Promise<void> {
  if (!host.isTrusted()) {
    host.showMessage(TRUST_COPY);
    return;
  }
  if (!host.generateEnabled()) {
    await offerGenerateInterest(host);
    return;
  }
  if (host.unsavedBlueprint()) {
    host.showMessage(UNSAVED_BLUEPRINT_COPY);
    return;
  }
  await reviewWorkspaceScan(host, 'message');
}
