import { useEffect } from 'react';

const MAX_SPOTLIGHT_ATTEMPTS = 24;
const SPOTLIGHT_RETRY_DELAY_MS = 50;

export type UseSpotlightRetryOptions = {
  useRaf?: boolean;
  onSettled?: () => void;
};

/** Retries a spotlight fitView callback until targets render or attempts exhaust. */
export function useSpotlightRetry(
  active: boolean,
  tryFocus: () => boolean,
  options?: UseSpotlightRetryOptions
): void {
  const useRaf = options?.useRaf ?? false;
  const onSettled = options?.onSettled;

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let timer: number | undefined;
    let outerRaf = 0;
    let innerRaf = 0;

    const runAttempt = (attempt = 0) => {
      if (cancelled) return;
      if (tryFocus()) {
        onSettled?.();
        return;
      }
      if (attempt < MAX_SPOTLIGHT_ATTEMPTS) {
        timer = window.setTimeout(() => runAttempt(attempt + 1), SPOTLIGHT_RETRY_DELAY_MS);
        return;
      }
      onSettled?.();
    };

    if (useRaf) {
      outerRaf = requestAnimationFrame(() => {
        innerRaf = requestAnimationFrame(() => runAttempt());
      });
    } else {
      runAttempt();
    }

    return () => {
      cancelled = true;
      if (outerRaf) cancelAnimationFrame(outerRaf);
      if (innerRaf) cancelAnimationFrame(innerRaf);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [active, tryFocus, useRaf, onSettled]);
}
