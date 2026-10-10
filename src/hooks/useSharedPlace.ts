import { useEffect } from 'react';
import { decodeSharedPlace } from '../core/share/placeShare';
import { useAppStore } from '../state/store';
import { consumeUrlParam } from './urlParams';

export function useSharedPlace(): void {
  const setPreviewPlace = useAppStore((s) => s.setPreviewPlace);

  useEffect(() => {
    const param = consumeUrlParam('place');
    if (!param) return;

    const place = decodeSharedPlace(param);
    if (place) setPreviewPlace(place);
  }, [setPreviewPlace]);
}
