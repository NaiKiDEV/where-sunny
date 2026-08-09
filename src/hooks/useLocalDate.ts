import { useCallback, useSyncExternalStore } from 'react';
import { toLocalIsoDate } from '../core/scoring/window';

const CLOCK_CHECK_MS = 30_000;

export function useLocalDate(): string {
  const subscribe = useCallback((onChange: () => void) => {
    const interval = setInterval(onChange, CLOCK_CHECK_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onChange();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  return useSyncExternalStore(subscribe, () => toLocalIsoDate(new Date()));
}
