import { useEffect, useRef, useCallback } from 'react';

/**
 * Smart polling with exponential backoff.
 * - Starts at `initialInterval` ms
 * - Doubles on each poll (up to `maxInterval`)
 * - Resets to `initialInterval` when `resetTrigger` changes
 * - Stops when `enabled` is false
 * - On error, backs off faster
 */
export function useSmartPoll(
  callback: () => Promise<void>,
  {
    enabled = true,
    initialInterval = 2000,
    maxInterval = 30000,
    resetTrigger = 0,
  }: {
    enabled?: boolean;
    initialInterval?: number;
    maxInterval?: number;
    resetTrigger?: number;
  }
) {
  const intervalRef = useRef(initialInterval);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const schedule = useCallback(() => {
    if (!mountedRef.current || !enabled) return;

    timeoutRef.current = setTimeout(async () => {
      if (!mountedRef.current || !enabled) return;
      try {
        await callback();
        // Success: slow down gradually (increase by 50% up to max)
        intervalRef.current = Math.min(intervalRef.current * 1.5, maxInterval);
      } catch {
        // Error: back off faster (double, up to max)
        intervalRef.current = Math.min(intervalRef.current * 2, maxInterval);
      }
      schedule();
    }, intervalRef.current);
  }, [callback, enabled, maxInterval]);

  // Reset interval when trigger changes (user action)
  useEffect(() => {
    intervalRef.current = initialInterval;
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (enabled) schedule();
  }, [resetTrigger, enabled]);

  // Cleanup
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  // Return a function to force reset (fast poll)
  const reset = useCallback(() => {
    intervalRef.current = initialInterval;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (enabled) schedule();
  }, [initialInterval, enabled, schedule]);

  return { reset };
}
