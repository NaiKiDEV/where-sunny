import { useAppStore } from '../state/store';

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

export function formatRelativeTime(iso: string, now: Date = new Date()): string | null {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return null;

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

  navigator.serviceWorker.ready.then((registration) => {
    const checkForUpdate = () => {
      if (registration.installing || !navigator.onLine) return;
      void registration.update().catch(() => {
      });
    };

    setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    });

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
