import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpLeft,
  Code2,
  ExternalLink,
  GitBranch,
  Key,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  buildSourceFileUrl,
  normalizeGitRemoteUrl,
  safeHttpUrl,
  type SourceProvenance,
} from '@archlens/core';
import type { FileDependencyItem } from '../../../../../application/source/resolveFileDependencies';
import { ModalShell } from '../../../../components/ModalShell/ModalShell';
import { useSourceCodeDialog } from './useSourceCodeDialog';
import { HighlightedSourceCode } from './HighlightedSourceCode';
import {
  DependencyNavigatorDrawer,
  type DependencyDirectionFilter,
} from './DependencyNavigatorDrawer';
import {
  ExternalHttpLink,
  PatSettingsDrawer,
  SourceUnavailablePanel,
} from './SourceCodeDialogParts';

const CUSTOM_REPO_URL_KEY = 'archlens_custom_repo_url';

function readStoredRepoUrl(): string {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return '';
  return normalizeGitRemoteUrl(localStorage.getItem(CUSTOM_REPO_URL_KEY) ?? '') ?? '';
}

function resolveViewerUrl(
  rawViewerUrl: string | undefined,
  displayPath: string | undefined,
  source: SourceProvenance | undefined,
  activeRepoUrl: string
): string | undefined {
  const effectiveRemoteUrl = normalizeGitRemoteUrl(source?.remoteUrl || activeRepoUrl || '');
  const fallbackViewerUrl =
    effectiveRemoteUrl && displayPath
      ? buildSourceFileUrl(
          {
            ...source,
            remoteUrl: effectiveRemoteUrl,
            scannedAtCommit: source?.scannedAtCommit || source?.defaultBranch || 'main',
          },
          displayPath
        )
      : undefined;
  return safeHttpUrl(rawViewerUrl || fallbackViewerUrl);
}

interface SourceCodeDialogProps {
  isOpen: boolean;
  onClose: () => void;
  filepath?: string;
  source?: SourceProvenance;
  isWorkspaceOpen: boolean;
  readLocalFile?: (relativePath: string) => Promise<string>;
  githubPat?: string | null;
  onSavePat?: (pat: string | null) => void;
  upstreamDependencies?: FileDependencyItem[];
  downstreamDependencies?: FileDependencyItem[];
  onNavigateToFile?: (filepath: string, source?: SourceProvenance) => void;
}

interface HistoryEntry {
  filepath: string;
  source?: SourceProvenance;
}

export const SourceCodeDialog: React.FC<SourceCodeDialogProps> = ({
  isOpen,
  onClose,
  filepath,
  source,
  isWorkspaceOpen,
  readLocalFile,
  githubPat,
  onSavePat,
  upstreamDependencies = [],
  downstreamDependencies = [],
  onNavigateToFile,
}) => {
  const { result, loading, reload } = useSourceCodeDialog({
    isOpen,
    filepath,
    source,
    isWorkspaceOpen,
    readLocalFile,
    githubPat,
  });

  const [tokenInput, setTokenInput] = useState(githubPat ?? '');
  const [showPatDrawer, setShowPatDrawer] = useState(false);
  const [showPasswordText, setShowPasswordText] = useState(false);
  const [repoUrlInput, setRepoUrlInput] = useState(readStoredRepoUrl);
  const [activeRepoUrl, setActiveRepoUrl] = useState(readStoredRepoUrl);
  const [isDepsDrawerOpen, setIsDepsDrawerOpen] = useState(false);
  const [depsDirectionFilter, setDepsDirectionFilter] = useState<DependencyDirectionFilter>('all');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const pendingInternalNavRef = useRef<string | null>(null);

  useEffect(() => {
    setTokenInput(githubPat ?? '');
  }, [githubPat]);

  useEffect(() => {
    if (!isOpen) {
      setHistory([]);
      setHistoryIndex(-1);
      setIsDepsDrawerOpen(false);
      pendingInternalNavRef.current = null;
      return;
    }
    if (!filepath) return;
    if (pendingInternalNavRef.current === filepath) {
      pendingInternalNavRef.current = null;
      return;
    }
    setHistory([{ filepath, source }]);
    setHistoryIndex(0);
  }, [isOpen, filepath, source]);

  const displayPath =
    result?.ok && 'filepath' in result
      ? result.filepath
      : filepath?.replace(/\\/g, '/').replace(/^\.\//, '');
  const viewerUrl = resolveViewerUrl(
    result ? result.viewerUrl : undefined,
    displayPath,
    source,
    activeRepoUrl
  );

  const handleSaveToken = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = tokenInput.trim();
    onSavePat?.(clean ? clean : null);
    setShowPatDrawer(false);
    void reload();
  };

  const handleClearToken = () => {
    setTokenInput('');
    onSavePat?.(null);
    setShowPatDrawer(false);
    void reload();
  };

  const totalDependencies = upstreamDependencies.length + downstreamDependencies.length;
  const showDependencyBar = Boolean(onNavigateToFile) || totalDependencies > 0;
  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex >= 0 && historyIndex < history.length - 1;

  const navigateInternal = (nextIndex: number, entry: HistoryEntry) => {
    if (!onNavigateToFile) return;
    pendingInternalNavRef.current = entry.filepath;
    setHistoryIndex(nextIndex);
    onNavigateToFile(entry.filepath, entry.source);
  };

  const handleGoBack = () => {
    if (!canGoBack) return;
    const nextIndex = historyIndex - 1;
    const entry = history[nextIndex];
    if (entry) navigateInternal(nextIndex, entry);
  };

  const handleGoForward = () => {
    if (!canGoForward) return;
    const nextIndex = historyIndex + 1;
    const entry = history[nextIndex];
    if (entry) navigateInternal(nextIndex, entry);
  };

  const handleSelectDependency = (item: FileDependencyItem) => {
    if (!onNavigateToFile) return;
    const nextEntry: HistoryEntry = {
      filepath: item.filepath,
      source: item.source ?? source,
    };
    const nextHistory = [...history.slice(0, historyIndex + 1), nextEntry];
    const nextIndex = nextHistory.length - 1;
    pendingInternalNavRef.current = nextEntry.filepath;
    setHistory(nextHistory);
    setHistoryIndex(nextIndex);
    onNavigateToFile(nextEntry.filepath, nextEntry.source);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsDepsDrawerOpen(false);
    }
  };

  const toggleDrawerForDirection = (direction: DependencyDirectionFilter) => {
    if (isDepsDrawerOpen && depsDirectionFilter === direction) {
      setIsDepsDrawerOpen(false);
      return;
    }
    setDepsDirectionFilter(direction);
    setIsDepsDrawerOpen(true);
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      label="Source code"
      labelledBy="source-code-dialog-title"
      testId="source-code-dialog"
      zIndexClass="z-[110]"
    >
      <div
        className={`pointer-events-auto w-full ${
          isDepsDrawerOpen ? 'max-w-6xl' : 'max-w-4xl'
        } transition-[max-width] duration-200 bg-slate-950/95 glass-panel border border-slate-800 rounded-xl shadow-2xl h-[min(90vh,860px)] flex flex-col overflow-hidden`}
        onWheel={e => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-800 flex items-start justify-between gap-3 shrink-0 bg-slate-950/80">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <Code2 className="w-4 h-4 text-accent mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <h2 id="source-code-dialog-title" className="text-base font-bold text-white">
                Source code
              </h2>
              {displayPath ? (
                <p className="text-xs text-slate-400 mt-0.5 font-mono break-all">{displayPath}</p>
              ) : null}
              {viewerUrl ? (
                <ExternalHttpLink
                  href={viewerUrl}
                  className="inline-flex items-center gap-1.5 text-xs text-accent hover:underline font-mono mt-1 font-semibold cursor-pointer"
                  title="Open in repository browser / GitHub"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>Open in GitHub</span>
                </ExternalHttpLink>
              ) : null}
              {result?.ok ? (
                <p className="text-[10px] uppercase tracking-wider text-slate-500 mt-1">
                  Loaded from {result.origin === 'local' ? 'workspace folder' : 'git raw / API'}
                </p>
              ) : null}
              {source?.systemName ? (
                <p className="text-[10px] uppercase tracking-wider text-slate-500 mt-1">
                  System · {source.systemName}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowPatDrawer(!showPatDrawer)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                githubPat
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/60'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              title="Configure GitHub Personal Access Token (PAT)"
              aria-label="GitHub PAT token settings"
            >
              <Key className="w-3.5 h-3.5 text-accent" />
              <span>{githubPat ? 'PAT Active' : 'Add PAT'}</span>
            </button>

            <button
              type="button"
              onClick={() => void reload()}
              disabled={loading}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-900 transition cursor-pointer disabled:opacity-50"
              aria-label="Reload source"
              title="Reload"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {viewerUrl ? (
              <ExternalHttpLink
                href={viewerUrl}
                className="p-2 rounded-lg text-slate-400 hover:text-accent hover:bg-slate-900 transition"
                aria-label="Open in repository browser"
                title="Open in repository browser"
              >
                <ExternalLink className="w-4 h-4" />
              </ExternalHttpLink>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-900 transition cursor-pointer"
              aria-label="Close source code dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showPatDrawer && (
          <PatSettingsDrawer
            tokenInput={tokenInput}
            onChangeTokenInput={setTokenInput}
            showPasswordText={showPasswordText}
            onTogglePasswordText={() => setShowPasswordText(!showPasswordText)}
            githubPat={githubPat}
            onSaveToken={handleSaveToken}
            onClearToken={handleClearToken}
          />
        )}

        {showDependencyBar && (
          <div
            className="px-4 py-2 border-b border-slate-800/80 bg-slate-950/70 flex items-center justify-between gap-2 flex-wrap shrink-0"
            data-testid="source-code-dependency-bar"
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              {history.length > 1 ? (
                <div className="flex items-center gap-1 mr-1 pr-2 border-r border-slate-800">
                  <button
                    type="button"
                    onClick={handleGoBack}
                    disabled={!canGoBack}
                    aria-label="Previous file"
                    title="Previous file"
                    data-testid="source-history-back"
                    className="p-1.5 rounded-md bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleGoForward}
                    disabled={!canGoForward}
                    aria-label="Next file"
                    title="Next file"
                    data-testid="source-history-forward"
                    className="p-1.5 rounded-md bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => toggleDrawerForDirection('upstream')}
                disabled={upstreamDependencies.length === 0}
                data-testid="open-upstream-dependencies"
                title={
                  upstreamDependencies.length === 0
                    ? 'No upstream file dependencies'
                    : 'Browse upstream caller files'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isDepsDrawerOpen && depsDirectionFilter === 'upstream'
                    ? 'bg-sky-950/40 border-sky-800 text-sky-200'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                }`}
              >
                <ArrowUpLeft className="w-3.5 h-3.5 text-sky-400" />
                <span>Upstream ({upstreamDependencies.length})</span>
              </button>

              <button
                type="button"
                onClick={() => toggleDrawerForDirection('downstream')}
                disabled={downstreamDependencies.length === 0}
                data-testid="open-downstream-dependencies"
                title={
                  downstreamDependencies.length === 0
                    ? 'No downstream file dependencies'
                    : 'Browse downstream dependency files'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isDepsDrawerOpen && depsDirectionFilter === 'downstream'
                    ? 'bg-violet-950/40 border-violet-800/50 text-violet-200'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                }`}
              >
                <ArrowDownRight className="w-3.5 h-3.5 text-violet-400" />
                <span>Downstream ({downstreamDependencies.length})</span>
              </button>
            </div>

            {totalDependencies > 0 ? (
              <button
                type="button"
                onClick={() => toggleDrawerForDirection('all')}
                data-testid="toggle-all-dependencies"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  isDepsDrawerOpen && depsDirectionFilter === 'all'
                    ? 'bg-accent/15 border-accent/40 text-accent'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5 text-accent" />
                <span>
                  {isDepsDrawerOpen ? 'Hide dependencies' : `Browse all (${totalDependencies})`}
                </span>
              </button>
            ) : null}
          </div>
        )}

        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          <div className="flex-1 min-w-0 overflow-hidden p-4 pt-2 min-h-0 flex flex-col gap-2">
            {loading ? (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-500 font-mono">
                Loading source…
              </div>
            ) : result && !result.ok ? (
              <SourceUnavailablePanel
                viewerUrl={viewerUrl}
                repoUrlInput={repoUrlInput}
                onChangeRepoUrlInput={setRepoUrlInput}
                onOpenPatDrawer={() => setShowPatDrawer(true)}
                onSaveRepoUrl={remote => {
                  setActiveRepoUrl(remote);
                  setRepoUrlInput(remote);
                }}
              />
            ) : result?.ok ? (
              <HighlightedSourceCode content={result.content} filepath={result.filepath} />
            ) : null}

            {result?.ok ? (
              <p className="text-[10px] text-slate-500 text-center shrink-0">
                Scroll with trackpad or mouse wheel inside the code panel. Use{' '}
                <kbd className="font-mono text-slate-400 bg-slate-900 border border-slate-800 rounded px-1">
                  ↑
                </kbd>{' '}
                <kbd className="font-mono text-slate-400 bg-slate-900 border border-slate-800 rounded px-1">
                  ↓
                </kbd>{' '}
                when the panel is focused.
              </p>
            ) : null}
          </div>

          {isDepsDrawerOpen ? (
            <DependencyNavigatorDrawer
              upstream={upstreamDependencies}
              downstream={downstreamDependencies}
              directionFilter={depsDirectionFilter}
              onChangeDirectionFilter={setDepsDirectionFilter}
              onSelectDependency={handleSelectDependency}
              onClose={() => setIsDepsDrawerOpen(false)}
            />
          ) : null}
        </div>
      </div>
    </ModalShell>
  );
};
