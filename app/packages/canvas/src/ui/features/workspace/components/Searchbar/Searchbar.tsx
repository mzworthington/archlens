import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useSearchbar } from './useSearchbar';
import { ToolbarMenuPortal } from '../WorkspaceToolbar/ToolbarMenuPortal';

interface SearchbarProps {
  collapsibleOnMobile?: boolean;
  /** Grow to fill the toolbar row (used in WorkspaceToolbar). */
  fillWidth?: boolean;
}

const searchResultsClassName =
  'bg-slate-950/95 border border-slate-850 rounded-xl shadow-2xl overflow-hidden max-h-80 overflow-y-auto backdrop-blur-md';

export const Searchbar: React.FC<SearchbarProps> = ({
  collapsibleOnMobile = false,
  fillWidth = false,
}) => {
  const {
    searchQuery,
    setSearchQuery,
    isOpen,
    setIsOpen,
    activeIndex,
    containerRef,
    inputRef,
    resultsMenuRef,
    filteredNodes,
    kbdText,
    handleSelectNode,
    handleKeyDown,
  } = useSearchbar();

  const [mobileExpanded, setMobileExpanded] = useState(false);

  useEffect(() => {
    if (!collapsibleOnMobile || !mobileExpanded || searchQuery) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMobileExpanded(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [collapsibleOnMobile, mobileExpanded, searchQuery, containerRef]);

  const collapseMobileIfEmpty = () => {
    if (collapsibleOnMobile && !searchQuery) {
      setMobileExpanded(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative select-none min-w-0 ${
        fillWidth
          ? 'w-full'
          : collapsibleOnMobile
            ? mobileExpanded
              ? 'flex-1 w-full sm:w-44 md:w-52 shrink-0'
              : 'w-auto sm:w-44 md:w-52 shrink-0'
            : 'w-full sm:w-44 md:w-52 shrink-0'
      }`}
      onPointerDown={e => e.stopPropagation()}
    >
      {collapsibleOnMobile && !mobileExpanded ? (
        <button
          type="button"
          className="sm:hidden min-h-11 min-w-11 flex items-center justify-center rounded-lg bg-slate-900/40 border border-slate-850 text-slate-400 hover:text-slate-200 hover:border-slate-800 transition cursor-pointer"
          onClick={() => {
            setMobileExpanded(true);
            window.setTimeout(() => inputRef.current?.focus(), 0);
          }}
          aria-label="Search nodes"
          title="Search nodes"
        >
          <Search className="w-4 h-4" aria-hidden />
        </button>
      ) : null}

      <div
        className={collapsibleOnMobile ? (mobileExpanded ? 'flex' : 'hidden sm:block') : 'block'}
      >
        <div className="bg-slate-900/40 border border-slate-850 hover:border-slate-800 focus-within:border-brand-500 rounded-lg transition-colors flex items-center gap-2 px-2.5 py-1.5">
          <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={e => {
              setSearchQuery(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={e => {
              if (e.key === 'Escape' && collapsibleOnMobile && !searchQuery) {
                setMobileExpanded(false);
              }
              handleKeyDown(e);
            }}
            onBlur={collapseMobileIfEmpty}
            placeholder="Search nodes..."
            aria-label="Search nodes"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={isOpen && Boolean(searchQuery)}
            aria-controls="workspace-node-search-results"
            className="bg-transparent border-none outline-none text-slate-200 text-xs w-full placeholder-slate-500 font-mono min-w-0"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                setSearchQuery('');
                setIsOpen(false);
                inputRef.current?.focus();
              }}
              data-testid="search-clear-button"
              aria-label="Clear search"
              className="text-slate-500 hover:text-slate-300 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden md:inline-block px-1.5 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-[9px] text-slate-300 font-mono shrink-0">
              {kbdText}
            </kbd>
          )}
        </div>

        <ToolbarMenuPortal
          open={isOpen && Boolean(searchQuery)}
          anchorRef={containerRef}
          menuRef={resultsMenuRef}
          menuClassName={searchResultsClassName}
          placement="above-start"
          matchAnchorWidth
          minWidth={280}
          role="listbox"
        >
          <div id="workspace-node-search-results" className="p-1.5 space-y-0.5">
            {filteredNodes.length > 0 ? (
              filteredNodes.map((hit, index) => {
                const { node, diagramName, isCurrentDiagram } = hit;
                const isActive = index === activeIndex;
                return (
                  <button
                    key={node.entityRef}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => {
                      handleSelectNode(node.entityRef || '');
                      collapseMobileIfEmpty();
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg flex items-center justify-between gap-3 font-mono text-xs transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 ${
                      isActive
                        ? 'bg-brand-950/40 text-accent border border-brand-500/20'
                        : 'text-slate-300 hover:bg-slate-900/60 border border-transparent'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{node.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">{node.entityRef}</div>
                      {!isCurrentDiagram ? (
                        <div className="text-[10px] text-slate-600 truncate">in {diagramName}</div>
                      ) : null}
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[9px] text-slate-400 capitalize shrink-0">
                      {node.type.replace('-', ' ')}
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="p-4 text-center text-xs text-slate-500 font-mono">
                No matching nodes found
              </div>
            )}
          </div>
        </ToolbarMenuPortal>
      </div>
    </div>
  );
};
