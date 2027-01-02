import React from 'react';
import { ExternalLink, Lock } from 'lucide-react';
import { normalizeGitRemoteUrl } from '@archlens/core';

const CUSTOM_REPO_URL_KEY = 'archlens_custom_repo_url';

export function ExternalHttpLink({
  href,
  className,
  title,
  children,
  'aria-label': ariaLabel,
}: {
  href: string;
  className?: string;
  title?: string;
  children: React.ReactNode;
  'aria-label'?: string;
}) {
  let safeHref: string | undefined;
  try {
    const parsed = new URL(href);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      safeHref = parsed.href;
    }
  } catch {
    return null;
  }
  if (!safeHref) return null;
  return (
    <a
      href={safeHref}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      title={title}
      aria-label={ariaLabel}
    >
      {children}
    </a>
  );
}

export function SourceUnavailablePanel({
  viewerUrl,
  repoUrlInput,
  onChangeRepoUrlInput,
  onSaveRepoUrl,
}: {
  viewerUrl?: string;
  repoUrlInput: string;
  onChangeRepoUrlInput: (value: string) => void;
  onSaveRepoUrl: (remote: string) => void;
}) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 min-h-0 overflow-y-auto">
      <div className="w-full max-w-lg bg-slate-900/80 border border-slate-800 rounded-xl p-6 text-center shadow-lg flex flex-col items-center gap-4">
        <div className="w-10 h-10 rounded-full bg-cyan-950/60 border border-cyan-500/30 flex items-center justify-center text-accent">
          <Lock className="w-5 h-5" />
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-200">Source code preview unavailable</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            ArchLens can only render{' '}
            <strong className="text-slate-300 font-semibold">public repositories</strong>. Open the
            file on the remote yourself, or open the workspace folder locally.
          </p>
        </div>

        {viewerUrl ? (
          <ExternalHttpLink
            href={viewerUrl}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent/15 hover:bg-accent/25 border border-accent/40 text-accent font-bold text-xs transition cursor-pointer shadow-md"
          >
            <ExternalLink className="w-4 h-4 shrink-0 text-accent" />
            <span>Open in GitHub</span>
          </ExternalHttpLink>
        ) : (
          <div className="w-full bg-slate-950/80 border border-slate-800 rounded-lg p-3 text-left space-y-2">
            <p className="text-[11px] text-slate-400">
              No remote repository URL found on this diagram. Enter your GitHub repository web URL:
            </p>
            <form
              onSubmit={e => {
                e.preventDefault();
                const remote = normalizeGitRemoteUrl(repoUrlInput);
                if (remote) {
                  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
                    localStorage.setItem(CUSTOM_REPO_URL_KEY, remote);
                  }
                  onSaveRepoUrl(remote);
                }
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={repoUrlInput}
                onChange={e => onChangeRepoUrlInput(e.target.value)}
                placeholder="https://github.com/owner/repo"
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-accent"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-accent/15 border border-accent/30 text-accent font-semibold text-xs hover:bg-accent/25 transition cursor-pointer shrink-0"
              >
                Save & View Link
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
