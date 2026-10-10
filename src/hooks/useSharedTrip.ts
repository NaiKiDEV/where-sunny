import { useEffect } from 'react';
import { decodeSharedTrip } from '../core/trip/share';
import { useAppStore } from '../state/store';
import { consumeUrlParam } from './urlParams';

export function useSharedTrip(): void {
  const importTrip = useAppStore((s) => s.importTrip);
  const setOrigin = useAppStore((s) => s.setOrigin);

  useEffect(() => {
    const param = consumeUrlParam('trip');
    if (!param) return;

    const data = decodeSharedTrip(param);
    if (data) {
      if (!useAppStore.getState().origin && data.origin) setOrigin(data.origin);
      importTrip(data);
    }
  }, [importTrip, setOrigin]);
}
