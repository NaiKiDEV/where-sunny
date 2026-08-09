import { useMemo } from 'react';
import { effectiveBannedCodes, isEffectivelyBanned } from '../core/bannedCountries';
import { useAppStore } from '../state/store';

export interface BannedFilter {
  codes: ReadonlySet<string>;
  isBanned: (place: { country?: string; countryCode?: string }) => boolean;
}

export function useBannedFilter(): BannedFilter {
  const userBans = useAppStore((s) => s.userBannedCountries);
  return useMemo<BannedFilter>(() => {
    const codes = effectiveBannedCodes(userBans);
    return { codes, isBanned: (place) => isEffectivelyBanned(place, codes) };
  }, [userBans]);
}
