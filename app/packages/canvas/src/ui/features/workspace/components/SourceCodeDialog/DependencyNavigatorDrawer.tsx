import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpLeft, FileCode2, Search, X } from 'lucide-react';
import type { FileDependencyItem } from '../../../../../application/source/resolveFileDependencies';

export type DependencyDirectionFilter = 'all' | 'upstream' | 'downstream';
type HopScope = 'direct' | 'all';

const ROW_HEIGHT = 58;
const OVERSCAN = 5;
const FALLBACK_VIEWPORT_HEIGHT = 400;

interface DependencyNavigatorDrawerProps {
  upstream: FileDependencyItem[];
  downstream: FileDependencyItem[];
  directionFilter: DependencyDirectionFilter;
  onChangeDirectionFilter: (direction: DependencyDirectionFilter) => void;
  onSelectDependency: (item: FileDependencyItem) => void;
  onClose: () => void;
}

function splitFilepath(filepath: string): { filename: string; dirPath: string } {
  const normalized = filepath.replace(/\\/g, '/');
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash === -1) {
    return { filename: normalized, dirPath: '' };
  }
  return {
    filename: normalized.slice(lastSlash + 1),
    dirPath: normalized.slice(0, lastSlash),
  };
}

function matchesQuery(item: FileDependencyItem, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const haystack = `${item.name} ${item.filepath} ${item.dependencyType ?? ''}`.toLowerCase();
  return tokens.every(token => haystack.includes(token));
}

export const DependencyNavigatorDrawer: React.FC<DependencyNavigatorDrawerProps> = ({
  upstream,
  downstream,
  directionFilter,
  onChangeDirectionFilter,
  onSelectDependency,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [hopScope, setHopScope] = useState<HopScope>('direct');
  const [activeIndex, setActiveIndex] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(FALLBACK_VIEWPORT_HEIGHT);

  const listRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      if (el.clientHeight > 0) setViewportHeight(el.clientHeight);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const directionItems = useMemo(() => {
    if (directionFilter === 'upstream') return upstream;
    if (directionFilter === 'downstream') return downstream;
    return [...upstream, ...downstream].sort(
      (a, b) =>
        a.hop - b.hop || a.name.localeCompare(b.name) || a.filepath.localeCompare(b.filepath)
    );
  }, [directionFilter, upstream, downstream]);

  const directCount = useMemo(
    () => directionItems.filter(item => item.hop === 1).length,
    [directionItems]
  );
  const hasTransitive = useMemo(() => directionItems.some(item => item.hop > 1), [directionItems]);
  const effectiveHopScope: HopScope = directCount === 0 && hasTransitive ? 'all' : hopScope;

  const tokens = useMemo(() => query.trim().toLowerCase().split(/\s+/).filter(Boolean), [query]);

  const allHopsFiltered = useMemo(
    () => directionItems.filter(item => matchesQuery(item, tokens)),
    [directionItems, tokens]
  );

  const filteredItems = useMemo(() => {
    if (effectiveHopScope === 'all') return allHopsFiltered;
    return allHopsFiltered.filter(item => item.hop === 1);
  }, [allHopsFiltered, effectiveHopScope]);

  const hiddenTransitiveMatches =
    effectiveHopScope === 'direct' ? allHopsFiltered.length - filteredItems.length : 0;

  useEffect(() => {
    setActiveIndex(0);
    setScrollTop(0);
    if (listRef.current) {
      listRef.current.scrollTop = 0;
    }
  }, [query, directionFilter, effectiveHopScope]);

  const scrollIndexIntoView = (index: number) => {
    const el = listRef.current;
    if (!el) return;
    const top = index * ROW_HEIGHT;
    const bottom = top + ROW_HEIGHT;
    const height = el.clientHeight > 0 ? el.clientHeight : FALLBACK_VIEWPORT_HEIGHT;
    if (top < el.scrollTop) {
      el.scrollTop = top;
      setScrollTop(top);
    } else if (bottom > el.scrollTop + height) {
      const nextTop = bottom - height;
      el.scrollTop = nextTop;
      setScrollTop(nextTop);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      if (filteredItems.length === 0) return;
      e.preventDefault();
      const next = Math.min(filteredItems.length - 1, activeIndex + 1);
      setActiveIndex(next);
      scrollIndexIntoView(next);
      return;
    }
    if (e.key === 'ArrowUp') {
      if (filteredItems.length === 0) return;
      e.preventDefault();
      const next = Math.max(0, activeIndex - 1);
      setActiveIndex(next);
      scrollIndexIntoView(next);
      return;
    }
    if (e.key === 'Enter') {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'BUTTON') return;
      const item = filteredItems[activeIndex];
      if (item) {
        e.preventDefault();
        onSelectDependency(item);
      }
    }
  };

  const effectiveViewport = viewportHeight > 0 ? viewportHeight : FALLBACK_VIEWPORT_HEIGHT;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIndex = Math.min(
    filteredItems.length,
    Math.ceil((scrollTop + effectiveViewport) / ROW_HEIGHT) + OVERSCAN
  );
  const visibleItems = filteredItems.slice(startIndex, endIndex);
  const totalCount = upstream.length + downstream.length;

  return (
    <aside
      className="absolute inset-0 z-20 md:static md:w-80 shrink-0 border-l border-slate-800 bg-slate-950/95 flex flex-col min-h-0"
      aria-label="Dependency files"
      data-testid="dependency-navigator-drawer"
      onKeyDown={handleKeyDown}
    >
      <div className="p-3 border-b border-slate-800 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Dependencies ({totalCount})
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            aria-label="Close dependencies panel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Filter by name or path…"
            aria-label="Filter dependency files"
            data-testid="dependency-search-input"
            className="w-full bg-slate-900 border border-slate-800 focus:border-accent rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1.5 p-0.5 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Clear dependency filter"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-1 bg-slate-900/90 p-0.5 rounded-lg border border-slate-800">
          {(
            [
              { id: 'all', label: `All (${totalCount})` },
              { id: 'upstream', label: `Up (${upstream.length})` },
              { id: 'downstream', label: `Down (${downstream.length})` },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeDirectionFilter(tab.id)}
              data-testid={`dependency-tab-${tab.id}`}
              className={`flex-1 py-1 px-1.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                directionFilter === tab.id
                  ? 'bg-accent/15 text-accent border border-accent/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {hasTransitive ? (
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-500">Depth</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setHopScope('direct')}
                data-testid="dependency-scope-direct"
                className={`px-2 py-0.5 rounded border transition cursor-pointer ${
                  effectiveHopScope === 'direct'
                    ? 'bg-slate-800 border-slate-600 text-slate-100 font-semibold'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Direct ({directCount})
              </button>
              <button
                type="button"
                onClick={() => setHopScope('all')}
                data-testid="dependency-scope-all"
                className={`px-2 py-0.5 rounded border transition cursor-pointer ${
                  effectiveHopScope === 'all'
                    ? 'bg-slate-800 border-slate-600 text-slate-100 font-semibold'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                All hops ({directionItems.length})
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div
        ref={listRef}
        onScroll={e => setScrollTop(e.currentTarget.scrollTop)}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain relative"
        role="listbox"
        aria-label="Navigable dependency files"
        data-testid="dependency-list"
      >
        {filteredItems.length === 0 ? (
          <div className="p-4 text-center space-y-2">
            <p className="text-xs text-slate-400">
              {query
                ? `No matching dependencies for "${query}".`
                : 'No file dependencies in this view.'}
            </p>
            {hiddenTransitiveMatches > 0 ? (
              <button
                type="button"
                onClick={() => setHopScope('all')}
                className="text-xs font-semibold text-accent hover:underline cursor-pointer"
              >
                Show {hiddenTransitiveMatches} transitive match
                {hiddenTransitiveMatches === 1 ? '' : 'es'}
              </button>
            ) : null}
          </div>
        ) : (
          <div
            style={{ height: `${filteredItems.length * ROW_HEIGHT}px`, position: 'relative' }}
            data-testid="dependency-virtual-spacer"
          >
            {visibleItems.map((item, offset) => {
              const index = startIndex + offset;
              const isActive = index === activeIndex;
              const { filename, dirPath } = splitFilepath(item.filepath);
              const isUpstream = item.direction === 'upstream';

              return (
                <button
                  key={`${item.direction}:${item.filepath}:${item.entityRef}`}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  title={item.filepath}
                  data-testid={`dependency-item-${item.entityRef}`}
                  onClick={() => onSelectDependency(item)}
                  onMouseEnter={() => setActiveIndex(index)}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: `${ROW_HEIGHT}px`,
                    transform: `translateY(${index * ROW_HEIGHT}px)`,
                  }}
                  className={`w-full px-3 py-2 text-left border-b border-slate-900/80 flex flex-col justify-center gap-0.5 transition cursor-pointer ${
                    isActive ? 'bg-accent/10 border-l-2 border-l-accent' : 'hover:bg-slate-900/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-xs font-semibold text-slate-100 truncate">
                        {item.name}
                      </span>
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      {item.hop > 1 ? (
                        <span className="text-[10px] font-mono px-1 py-0.2 rounded bg-slate-900 text-slate-400 border border-slate-800">
                          {item.hop}h
                        </span>
                      ) : null}
                      <span
                        className={`inline-flex items-center gap-0.5 text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                          isUpstream
                            ? 'bg-sky-950/40 text-sky-300 border-sky-800'
                            : 'bg-violet-950/40 text-violet-300 border-violet-800/50'
                        }`}
                      >
                        {isUpstream ? (
                          <ArrowUpLeft className="w-2.5 h-2.5" />
                        ) : (
                          <ArrowDownRight className="w-2.5 h-2.5" />
                        )}
                        {isUpstream ? 'Up' : 'Down'}
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] font-mono min-w-0 pl-5">
                    <span className="text-slate-300 shrink-0">{filename}</span>
                    {dirPath ? <span className="text-slate-500 truncate">{dirPath}</span> : null}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="px-3 py-2 border-t border-slate-800 bg-slate-950/90 flex items-center justify-between text-[10px] text-slate-500 shrink-0">
        <span data-testid="dependency-count-summary">
          {query
            ? `${filteredItems.length} of ${directionItems.length} matching`
            : `${filteredItems.length} file${filteredItems.length === 1 ? '' : 's'}`}
        </span>
        <span className="hidden sm:inline font-mono">↑↓ · Enter · Esc</span>
      </div>
    </aside>
  );
};
