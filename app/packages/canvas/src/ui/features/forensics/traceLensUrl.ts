import {
  buildWorkspacePath,
  isWorkspacePath,
  workspaceEntityRefFromPath,
} from '../../../application/navigation/workspaceUrl';
import type {
  OffenderScope,
  OffenderSignalFilter,
  OffenderSortKey,
  OffenderTestFilter,
} from '../../../application/forensics/concern';

export type TraceLensUrlState = {
  /** Entity ref in the workspace path - scopes ranked results to this subtree. */
  entityRef?: string;
  /** When set, opens the refactor plan slide-over for this offender. */
  planEntityRef?: string;
  showSource: boolean;
  scope?: OffenderScope;
  filter?: OffenderSignalFilter;
  testFilter?: OffenderTestFilter;
  sortKey?: OffenderSortKey;
};

export type TraceLensUrlOptions = {
  planEntityRef?: string | null;
  showSource?: boolean;
  scope?: OffenderScope;
  filter?: OffenderSignalFilter;
  testFilter?: OffenderTestFilter;
  sortKey?: OffenderSortKey;
};

const VALID_SCOPES = new Set<OffenderScope>(['components', 'containers']);
const VALID_FILTERS = new Set<OffenderSignalFilter>([
  'all',
  'hotspots',
  'heating',
  'silos',
  'bus-factor',
  'coupled',
  'refactor',
]);
const VALID_TEST_FILTERS = new Set<OffenderTestFilter>(['all', 'prod', 'test']);
const VALID_SORT_KEYS = new Set<OffenderSortKey>([
  'default',
  'refactor',
  'churn30',
  'fan-in',
  'coupled',
]);

export function isTraceLensUrl(pathname: string, search = ''): boolean {
  if (!isWorkspacePath(pathname)) return false;
  const query = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(query);
  return params.get('lens') === 'tracelens' && params.get('view') !== 'recommendations';
}

function buildTraceLensPath(scopeEntityRef?: string | null): string {
  return buildWorkspacePath(scopeEntityRef);
}

export function buildTraceLensUrl(
  scopeEntityRef?: string | null,
  options: TraceLensUrlOptions | boolean = {}
): string {
  const opts: TraceLensUrlOptions =
    typeof options === 'boolean' ? { showSource: options } : options;
  const path = buildTraceLensPath(scopeEntityRef);
  const params = new URLSearchParams();
  params.set('lens', 'tracelens');
  if (opts.planEntityRef) params.set('plan', opts.planEntityRef);
  if (opts.showSource) params.set('source', '1');
  if (opts.scope === 'containers') params.set('scope', opts.scope);
  if (opts.filter && opts.filter !== 'all') params.set('filter', opts.filter);
  if (opts.testFilter && opts.testFilter !== 'prod') params.set('code', opts.testFilter);
  if (opts.sortKey && opts.sortKey !== 'default') params.set('sort', opts.sortKey);
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

export function parseTraceLensUrl(pathname: string, search = ''): TraceLensUrlState {
  const query = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(query);
  const showSource = params.get('source') === '1';
  const planEntityRef = params.get('plan') ?? undefined;
  const entityRef = workspaceEntityRefFromPath(pathname);

  const rawScope = params.get('scope') as OffenderScope | null;
  const rawFilter = params.get('filter') as OffenderSignalFilter | null;
  const rawTestFilter = params.get('code') as OffenderTestFilter | null;
  const rawSortKey = params.get('sort') as OffenderSortKey | null;

  return {
    entityRef,
    planEntityRef,
    showSource,
    ...(rawScope && VALID_SCOPES.has(rawScope) ? { scope: rawScope } : {}),
    ...(rawFilter && VALID_FILTERS.has(rawFilter) ? { filter: rawFilter } : {}),
    ...(rawTestFilter && VALID_TEST_FILTERS.has(rawTestFilter)
      ? { testFilter: rawTestFilter }
      : {}),
    ...(rawSortKey && VALID_SORT_KEYS.has(rawSortKey) ? { sortKey: rawSortKey } : {}),
  };
}

export function currentTraceLensUrl(pathname: string, search = ''): string {
  if (!search) return pathname;
  return `${pathname}?${search.startsWith('?') ? search.slice(1) : search}`;
}
