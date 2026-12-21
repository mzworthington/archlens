export function listSelectionResource(
  resource: unknown,
  selected: unknown,
  viewSelections: readonly unknown[]
): unknown {
  if (resource) return resource;
  if (Array.isArray(selected) && selected[0]) return selected[0];
  return viewSelections.find(item => item !== undefined);
}
