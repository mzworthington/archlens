import React, { useMemo, useRef } from 'react';
import { ArrowRight, ExternalLink, Layers, Loader2, X } from 'lucide-react';
import {
  listSampleCatalogItems,
  type SampleCatalogItem,
} from '../../../../../application/store/samplesCatalog';
import { useModalFocusTrap } from '../../../../a11y/useModalFocusTrap';

interface SamplesDialogProps {
  isOpen: boolean;
  samples?: readonly SampleCatalogItem[];
  onSelectSample: (entityRef: string) => void;
  onClose: () => void;
  loadingMessage?: string | false | null;
}

function formatGitHubRepoName(repoUrl?: string): string | null {
  if (!repoUrl) return null;
  try {
    const parsed = new URL(repoUrl);
    if (parsed.hostname !== 'github.com' && !parsed.hostname.endsWith('.github.com')) return null;
    const slug = parsed.pathname
      .split('/')
      .filter(Boolean)
      .join('/')
      .replace(/\.git$/i, '');
    return slug || null;
  } catch {
    return null;
  }
}

/** Modal listing all configured sample workspaces with descriptions and tech stacks. */
export const SamplesDialog: React.FC<SamplesDialogProps> = ({
  isOpen,
  samples,
  onSelectSample,
  onClose,
  loadingMessage = null,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(isOpen, dialogRef, onClose);

  const items = useMemo(() => samples ?? listSampleCatalogItems(), [samples]);
  const isBusy = Boolean(loadingMessage);

  if (!isOpen) return null;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[110]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="samples-dialog-title"
      data-testid="samples-dialog"
    >
      <button
        type="button"
        aria-label="Dismiss samples dialog"
        className="fixed inset-0 bg-[#020617]/80 backdrop-blur-sm cursor-pointer border-0 p-0"
        onClick={onClose}
      />

      <div className="fixed inset-0 flex items-center justify-center p-4 pointer-events-none overflow-y-auto">
        <div className="pointer-events-auto w-full max-w-4xl my-auto bg-slate-950/95 glass-panel border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-400 shrink-0" />
                <h2 id="samples-dialog-title" className="text-base font-bold text-white">
                  Sample Workspaces
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Choose a pre-scanned codebase to explore its architecture, dependencies, and
                TraceLens hotspots.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-900 transition cursor-pointer shrink-0"
              aria-label="Close samples dialog"
              data-testid="samples-dialog-close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {loadingMessage ? (
            <div
              className="mx-5 mt-4 flex items-center gap-2 rounded-lg border border-accent/25 bg-surface/70 px-3 py-2"
              role="status"
              aria-live="polite"
              aria-busy="true"
              data-testid="samples-dialog-loading"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin text-accent shrink-0" aria-hidden />
              <span className="text-xs font-mono tracking-wider text-slate-300 uppercase">
                {loadingMessage}
              </span>
            </div>
          ) : null}

          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[70vh] overflow-y-auto">
            {items.map(sample => {
              const repoName = formatGitHubRepoName(sample.repo);
              return (
                <div
                  key={sample.id}
                  className="group flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/50 hover:bg-slate-900 hover:border-amber-500/40 p-4 transition"
                >
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onSelectSample(sample.entityRef)}
                    data-testid={`sample-card-${sample.id}`}
                    className="text-left w-full cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 rounded"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-100 group-hover:text-amber-300 transition">
                        {sample.name}
                      </h3>
                      <ArrowRight
                        className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-300 group-hover:translate-x-0.5 transition shrink-0"
                        aria-hidden
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                      {sample.description}
                    </p>
                  </button>

                  {sample.techStacks.length > 0 || (sample.repo && repoName) ? (
                    <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                      {sample.techStacks.length > 0 ? (
                        <div
                          className="flex flex-wrap gap-1.5"
                          data-testid={`sample-techstacks-${sample.id}`}
                        >
                          {sample.techStacks.map(tech => (
                            <span
                              key={tech}
                              className="px-2 py-0.5 rounded-md bg-slate-950/90 border border-slate-800 text-[10px] font-mono text-slate-300"
                            >
                              {tech}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span />
                      )}

                      {sample.repo && repoName ? (
                        <a
                          href={sample.repo}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`sample-repo-${sample.id}`}
                          className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 hover:text-amber-300 transition shrink-0"
                          title={`Open ${repoName} on GitHub`}
                        >
                          <span>{repoName}</span>
                          <ExternalLink className="w-3 h-3" aria-hidden />
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
