import { useAppStore } from '../state/store';

// The service worker uses registerType: 'autoUpdate', so a fresh build skip-waits
// and reloads on its own - but only once the browser DETECTS the new worker. A
// standalone/installed PWA that stays open never re-checks by itself, so a new
// deploy only showed up after a manual relaunch or refresh. vite-plugin-pwa's
// auto-injected registerSW.js already does the registration and the autoUpdate
// reload; here we only nudge DETECTION so it happens without a relaunch - an
// hourly poll while the app is open, plus a check whenever it's refocused
// (installed PWAs are usually backgrounded, not closed, so visibility is the
// most reliable trigger).
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

/**
 * "Updated 12 min ago" on the You screen, and reused by WatchingView for
 * "Last opened" - a relative-time helper belongs in `lib/format.ts` long term,
 * but that file is owned by a parallel migration agent this wave, and both
 * call sites are files this agent owns. Degrades seconds -> minutes -> hours
 * -> days and never claims precision it doesn't have: an unparseable
 * timestamp is `null` (render nothing), not a guess.
 */
export function formatRelativeTime(iso: string, now: Date = new Date()): string | null {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return null;

  // Clamped at 0 rather than going negative on clock skew or a timestamp that
  // hasn't quite landed in storage yet.
  const diffSeconds = Math.max(0, Math.floor((now.getTime() - then) / 1000));
  if (diffSeconds < SECONDS_PER_MINUTE) return 'just now';

  const minutes = Math.floor(diffSeconds / SECONDS_PER_MINUTE);
  if (minutes < MINUTES_PER_HOUR) return `${minutes} min ago`;

  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  if (hours < HOURS_PER_DAY) return `${hours} h ago`;

  const days = Math.floor(hours / HOURS_PER_DAY);
  return `${days} d ago`;
}

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;

  // `ready` resolves with the registration the plugin's registerSW.js created,
  // once there is an active worker. In dev (no SW) it simply never resolves.
  navigator.serviceWorker.ready.then((registration) => {
    const checkForUpdate = () => {
      // Skip while a worker is mid-install, or when we're offline.
      if (registration.installing || !navigator.onLine) return;
      // update() re-fetches sw.js (the top-level script bypasses the HTTP cache);
      // if it changed, autoUpdate skip-waits and reloads the page.
      void registration.update().catch(() => {
        // Transient network error - the next tick or refocus retries.
      });
    };

    setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    });

    // "Updated N ago" needs the moment a fresh worker actually took over, not
    // the moment we merely asked for one - `updatefound` fires once update()
    // (or the browser's own check) locates a new worker, and its `activated`
    // statechange is the point autoUpdate's skip-waiting takes effect. Only
    // updates found from here on are witnessed - the very first install ever,
    // before this listener existed, is left unrecorded rather than guessed at.
    registration.addEventListener('updatefound', () => {
      const incoming = registration.installing;
      if (!incoming) return;
      incoming.addEventListener('statechange', () => {
        if (incoming.state === 'activated') {
          useAppStore.getState().setSwUpdatedAt(new Date().toISOString());
        }
      });
    });
  });
}
