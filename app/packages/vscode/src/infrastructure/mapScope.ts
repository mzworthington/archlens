export interface MapScope {
  readonly path: string;
  readonly entityRef?: string;
}

type MapScopeListener = (scope: MapScope) => void;

let latest: MapScope | undefined;
let listener: MapScopeListener | undefined;

export function publishMapScope(scope: MapScope): void {
  latest = scope;
  listener?.(scope);
}

export function currentMapScope(): MapScope | undefined {
  return latest;
}

export function subscribeMapScope(next: MapScopeListener): () => void {
  listener = next;
  if (latest) next(latest);
  return () => {
    if (listener === next) listener = undefined;
  };
}

export function resetMapScope(): void {
  latest = undefined;
}
