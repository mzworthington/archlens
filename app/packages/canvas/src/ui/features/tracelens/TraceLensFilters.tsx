import type {
  OffenderScope,
  OffenderSignalFilter,
  OffenderSortKey,
  OffenderTestFilter,
} from '../../../application/forensics/rankOffenders';
import type { buildTraceLensScopeOptions } from '../../../application/forensics/build/buildTraceLensScopeOptions';
import { ForensicsSearchbar } from '../forensics/ForensicsSearchbar';
import { TraceLensScopePicker } from '../forensics/TraceLensScopePicker';
import { TraceLensSegmented } from './TraceLensSegmented';

type ScopeOptions = ReturnType<typeof buildTraceLensScopeOptions>;

export function TraceLensFilters({
  scopeOptions,
  scopeEntityRef,
  onEntityScopeChange,
  hasScope,
  scope,
  onScopeChange,
  filter,
  onFilterChange,
  testFilter,
  onTestFilterChange,
  sortKey,
  onSortKeyChange,
  searchQuery,
  onSearchQueryChange,
  offenderCount,
}: {
  scopeOptions: ScopeOptions;
  scopeEntityRef: string | null;
  onEntityScopeChange: (entityRef: string | null) => void;
  hasScope: boolean;
  scope: OffenderScope;
  onScopeChange: (scope: OffenderScope) => void;
  filter: OffenderSignalFilter;
  onFilterChange: (filter: OffenderSignalFilter) => void;
  testFilter: OffenderTestFilter;
  onTestFilterChange: (testFilter: OffenderTestFilter) => void;
  sortKey: OffenderSortKey;
  onSortKeyChange: (sortKey: OffenderSortKey) => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  offenderCount: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 mb-6">
      <TraceLensScopePicker
        options={scopeOptions}
        value={scopeEntityRef}
        onChange={onEntityScopeChange}
        disabled={!hasScope || scopeOptions.length === 0}
      />
      <TraceLensSegmented
        value={scope}
        onChange={onScopeChange}
        options={[
          { id: 'components', label: 'Components' },
          { id: 'containers', label: 'Containers' },
        ]}
      />
      <TraceLensSegmented
        value={filter}
        onChange={onFilterChange}
        options={[
          { id: 'all', label: 'All' },
          { id: 'hotspots', label: 'Hotspots' },
          { id: 'heating', label: 'Heating' },
          { id: 'silos', label: 'Silos' },
          { id: 'bus-factor', label: 'Bus factor' },
          { id: 'coupled', label: 'Coupled' },
          { id: 'refactor', label: 'Refactor' },
        ]}
      />
      <TraceLensSegmented
        value={testFilter}
        onChange={onTestFilterChange}
        options={[
          { id: 'all', label: 'All code' },
          { id: 'prod', label: 'Prod' },
          { id: 'test', label: 'Tests' },
        ]}
      />
      <div className="w-full sm:w-auto sm:ml-auto flex flex-wrap items-center gap-3">
        <select
          aria-label="Sort offenders"
          value={sortKey}
          onChange={event => onSortKeyChange(event.target.value as OffenderSortKey)}
          className="rounded-lg border border-accent/15 bg-navy/80 px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:border-accent/40 focus:outline-none"
        >
          <option value="default">Sort: Priority</option>
          <option value="refactor">Sort: Refactor score</option>
          <option value="churn30">Sort: 30d churn</option>
          <option value="fan-in">Sort: Fan-in</option>
          <option value="coupled">Sort: Hidden coupling</option>
        </select>
        <ForensicsSearchbar value={searchQuery} onChange={onSearchQueryChange} />
        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 whitespace-nowrap">
          {offenderCount} ranked
        </span>
      </div>
    </div>
  );
}
