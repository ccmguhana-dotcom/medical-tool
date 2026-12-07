import { useCallback, useRef } from 'react';

/**
 * Duplicate-submit guard: while one submit is running, further calls (double click, Enter twice) are ignored.
 * The disabled/loading button is only a visual hint; this is the actual guard.
 */
export function useSubmitLock() {
  const busy = useRef(false);
  return useCallback(async <T,>(run: () => Promise<T>): Promise<T | undefined> => {
    if (busy.current) return undefined;
    busy.current = true;
    try {
      return await run();
    } finally {
      busy.current = false;
    }
  }, []);
}
