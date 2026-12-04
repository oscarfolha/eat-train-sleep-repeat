import { useEffect, useState } from 'react';

/** Long enough for a slow first launch (migrations + food seed), short enough not to feel stuck. */
export const BOOT_TIMEOUT_MS = 30_000;

/**
 * True once `ms` pass without `done` becoming true. Turns back to false if
 * `done` arrives later, so a slow boot still reaches the app.
 */
export function useBootTimeout(done: boolean, ms = BOOT_TIMEOUT_MS): boolean {
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => setExpired(true), ms);
    return () => clearTimeout(timer);
  }, [done, ms]);

  return expired && !done;
}
