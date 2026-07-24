import { useEffect } from 'react';

/** Minimal shape of the Wake Lock sentinel we use - avoids depending on the
 * lib.dom version shipping the full type. */
interface WakeLockSentinelLike {
  release(): Promise<void>;
}
interface WakeLockLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

/**
 * Keep the screen awake while `active`. A driving heads-up is useless if the
 * phone sleeps. No-op where the Wake Lock API is unsupported or the request is
 * rejected (e.g. low battery). The lock is auto-released when the tab is
 * backgrounded, so re-acquire when it returns to the foreground.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const wakeLock = (navigator as Navigator & { wakeLock?: WakeLockLike }).wakeLock;
    if (!wakeLock) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const next = await wakeLock.request('screen');
        // Unmounted/exited while the request was in flight: release immediately
        // rather than orphaning a lock the cleanup already ran past (it saw null).
        if (cancelled) {
          void next.release().catch(() => {});
          return;
        }
        sentinel = next;
      } catch {
        // Rejected (not visible, low battery, policy) - screen may sleep, acceptable.
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !cancelled) void acquire();
    };

    void acquire();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      void sentinel?.release().catch(() => {});
    };
  }, [active]);
}
