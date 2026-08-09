import { useEffect } from 'react';
import { decodeSharedTrip } from '../core/trip/share';
import { useAppStore } from '../state/store';

export function useSharedTrip(): void {
  const importTrip = useAppStore((s) => s.importTrip);
  const setOrigin = useAppStore((s) => s.setOrigin);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const param = params.get('trip');
    if (!param) return;

    const data = decodeSharedTrip(param);
    if (data) {
      if (!useAppStore.getState().origin && data.origin) setOrigin(data.origin);
      importTrip(data);
    }

    params.delete('trip');
    const query = params.toString();
    const url = window.location.pathname + (query ? `?${query}` : '') + window.location.hash;
    window.history.replaceState(null, '', url);
  }, [importTrip, setOrigin]);
}
