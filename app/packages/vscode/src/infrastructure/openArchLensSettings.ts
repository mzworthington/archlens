export function openArchLensSettings(
  executeCommand: (command: string, query: string) => PromiseLike<unknown>
): PromiseLike<unknown> {
  return executeCommand(
    'workbench.action.openSettings',
    '@ext:mzworthington.archlens-ide-companion'
  );
}
