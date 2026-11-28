'use client';

import { useState, useEffect } from 'react';

/**
 * Debounces a rapidly changing value (e.g. search input) so complex filter
 * pipelines only run after the user pauses typing, while clearing immediately
 * when reset to an empty string.
 */
export function useDebouncedValue<T>(value: T, delayMs = 180): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    if (typeof value === 'string' && value.trim().length === 0) {
      const immediate = window.setTimeout(() => setDebounced(value), 0);
      return () => window.clearTimeout(immediate);
    }

    const handle = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);

    return () => window.clearTimeout(handle);
  }, [value, delayMs]);

  return debounced;
}

/**
 * Schedules non-critical post-hydration work (such as AES-256-GCM storage decryption)
 * during browser idle time so initial paint and first interaction stay unblocked.
 */
export function scheduleIdleTask(callback: () => void, timeoutMs = 600): () => void {
  if (typeof window === 'undefined') return () => {};

  const win = window as Window & {
    requestIdleCallback?: (
      cb: (deadline: { didTimeout: boolean; timeRemaining: () => number }) => void,
      opts?: { timeout: number }
    ) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  if (typeof win.requestIdleCallback === 'function') {
    const idleId = win.requestIdleCallback(() => callback(), { timeout: timeoutMs });
    return () => {
      if (typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
    };
  }

  const timerId = window.setTimeout(callback, 60);
  return () => window.clearTimeout(timerId);
}
