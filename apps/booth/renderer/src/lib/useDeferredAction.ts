import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Runs a heavy action one paint after the tap: the button shows its pending
 * state first, and extra taps queued meanwhile are ignored (no double start).
 */
export const useDeferredAction = (): [boolean, (action: () => void) => void] => {
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback((action: () => void) => {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    // rAF lets React commit + the browser paint the pending state; the timeout
    // then runs the action as its own task (rAF is skipped in hidden tabs, hence the race).
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      try {
        action();
      } finally {
        // The screen normally unmounts; if it did not (action no-op), allow another try.
        window.setTimeout(() => {
          lock.current = false;
          if (mounted.current) setPending(false);
        }, 1500);
      }
    };
    window.requestAnimationFrame(() => window.setTimeout(start, 0));
    window.setTimeout(start, 400);
  }, []);

  return [pending, run];
};
