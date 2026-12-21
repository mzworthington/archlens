import React from 'react';
import { createPortal } from 'react-dom';
import { LayoutTemplate } from 'lucide-react';
import { LAYOUT_ENGINE_OPTIONS, useLayoutEnginePicker } from './layoutEngineOptions';

/**
 * Toolbar control: pick a client layout engine to recompute positions.
 */
export const LayoutEngineControls: React.FC = () => {
  const { layoutEngine, pickLayoutEngine, pendingEngine, confirmOverwrite, cancelOverwrite } =
    useLayoutEnginePicker();
  const pendingOption = LAYOUT_ENGINE_OPTIONS.find(opt => opt.id === pendingEngine);

  return (
    <>
      <div
        className="flex items-center gap-2 bg-slate-900/40 border border-slate-850 px-2 py-1.5 rounded-lg text-xs shrink-0 select-none whitespace-nowrap"
        title="Pick a layout engine to recompute diagram positions"
        onPointerDown={e => e.stopPropagation()}
      >
        <LayoutTemplate className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden />
        <span className="text-[10px] uppercase font-bold tracking-wider text-slate-300 hidden sm:inline">
          Layout
        </span>
        <div
          className="flex rounded-md border border-slate-850 overflow-hidden"
          role="radiogroup"
          aria-label="Layout engine"
        >
          {LAYOUT_ENGINE_OPTIONS.map(opt => {
            const selected = layoutEngine === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={opt.label}
                onClick={() => pickLayoutEngine(opt.id)}
                className={`px-2 py-0.5 text-[10px] font-bold tracking-wide transition cursor-pointer ${
                  selected
                    ? 'bg-brand-500/20 text-brand-300 border-brand-500/40'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                {opt.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {pendingOption &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onPointerDown={e => e.stopPropagation()}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="layout-overwrite-title"
              className="w-full max-w-sm rounded-xl border border-slate-800 bg-slate-950 p-4 text-slate-100 shadow-2xl"
            >
              <h2 id="layout-overwrite-title" className="text-sm font-semibold text-slate-100">
                Overwrite saved layout?
              </h2>
              <p className="mt-1.5 text-xs text-slate-300">
                This diagram has saved node positions. Applying {pendingOption.label} will overwrite
                them.
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelOverwrite}
                  className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmOverwrite}
                  className="rounded-md border border-brand-500/60 bg-brand-500/20 px-3 py-1.5 text-xs font-semibold text-brand-200 hover:bg-brand-500/30 cursor-pointer"
                >
                  Overwrite
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
