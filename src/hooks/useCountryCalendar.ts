import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { codeOf } from '../core/bannedCountries';
import {
  fetchLongWeekends,
  fetchPublicHolidays,
  yearsToFetch,
  type LongWeekend,
  type PublicHoliday,
} from '../core/calendar/holidays';
import type { Place } from '../core/types';
import { useLocalDate } from './useLocalDate';

const DAY_MS = 24 * 60 * 60 * 1000;
const STALE_MS = DAY_MS;
const GC_MS = 7 * DAY_MS;

export interface CountryCalendar {
  code: string | undefined;
  holidaysByDate: Map<string, PublicHoliday[]>;
  longWeekends: LongWeekend[];
  isLoading: boolean;
  isUnsupported: boolean;
}

function resolveCode(place: Place | null): string | undefined {
  if (!place) return undefined;
  const code = codeOf(place);
  return /^[A-Z]{2}$/.test(code) ? code : undefined;
}

export function useCountryCalendar(place: Place | null): CountryCalendar {
  const code = resolveCode(place);
  const todayIso = useLocalDate();
  const years = useMemo(() => yearsToFetch(todayIso), [todayIso]);

  const holidaysQuery = useQuery({
    queryKey: ['holidays', code, years],
    enabled: !!code,
    staleTime: STALE_MS,
    gcTime: GC_MS,
    queryFn: async () => {
      const perYear = await Promise.all(years.map((y) => fetchPublicHolidays(code!, y)));
      return perYear.flat();
    },
  });

  const longWeekendsQuery = useQuery({
    queryKey: ['longWeekends', code, years],
    enabled: !!code,
    staleTime: STALE_MS,
    gcTime: GC_MS,
    queryFn: async () => {
      const perYear = await Promise.all(years.map((y) => fetchLongWeekends(code!, y)));
      return perYear.flat();
    },
  });

  const holidaysByDate = useMemo(() => {
    const map = new Map<string, PublicHoliday[]>();
    for (const holiday of holidaysQuery.data ?? []) {
      const existing = map.get(holiday.date);
      if (existing) existing.push(holiday);
      else map.set(holiday.date, [holiday]);
    }
    return map;
  }, [holidaysQuery.data]);

  const longWeekends = longWeekendsQuery.data ?? [];

  const isUnsupported =
    !!code &&
    holidaysQuery.isSuccess &&
    longWeekendsQuery.isSuccess &&
    holidaysByDate.size === 0 &&
    longWeekends.length === 0;

  return {
    code,
    holidaysByDate,
    longWeekends,
    isLoading: !!code && (holidaysQuery.isLoading || longWeekendsQuery.isLoading),
    isUnsupported,
  };
}
