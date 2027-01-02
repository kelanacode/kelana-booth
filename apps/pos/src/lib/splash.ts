import { useEffect } from 'react';

/** Long enough for the logo to draw itself, so a fast load does not flicker. */
const MIN_MS = 800;

/** Opens the splash from index.html (packages/ui/splash) once there is something to show. */
export const useSplashUntil = (ready: boolean) => {
  useEffect(() => {
    const splash = document.getElementById('kelana-splash');
    if (!ready || !splash) return;
    // Time since the page opened, so a slow load is never made slower.
    const timer = window.setTimeout(() => {
      if ('retry' in document.documentElement.dataset) return; // About to load again, see index.html.
      splash.classList.add('ks-out');
      try {
        sessionStorage.removeItem('kelana-retry');
      } catch {
        // Storage is off, so nothing was counted.
      }
      window.setTimeout(() => splash.remove(), 450);
    }, Math.max(0, MIN_MS - performance.now()));
    return () => window.clearTimeout(timer);
  }, [ready]);
};
