import React, { useState } from 'react';
import { ExternalLink, Sparkles, X } from 'lucide-react';

const ARCHLENS_APP_URL = 'https://archlens.dev/workspace';

export const ExtensionReadOnlyBanner: React.FC = () => {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div
      className="shrink-0 w-full border-b border-slate-800/80 bg-slate-950/95 px-3.5 py-2 text-xs text-slate-200 flex flex-wrap items-center justify-between gap-2"
      data-testid="extension-readonly-banner"
      role="status"
    >
      <div className="flex items-center gap-2 min-w-0">
        <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden />
        <span className="font-semibold text-slate-100 shrink-0">Read-only preview</span>
        <span className="text-slate-400 truncate">
          Open in the web app to edit diagrams, add notes, and collaborate live with your team.
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <a
          href={ARCHLENS_APP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-mono font-semibold text-sky-300 hover:bg-sky-500/20 hover:text-sky-200 transition"
        >
          Open ArchLens App
          <ExternalLink className="w-3 h-3" aria-hidden />
        </a>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-slate-400 hover:text-slate-200 transition p-1 rounded cursor-pointer"
          aria-label="Dismiss notification"
        >
          <X className="w-3.5 h-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
};
