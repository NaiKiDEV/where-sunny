import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

export interface CountryOption {
  code: string;
  name: string;
}

export interface CountryListResult {
  countries: CountryOption[];
  isLoading: boolean;
}

async function fetchCountryNames(): Promise<Record<string, string>> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/country-names.json`);
  if (!res.ok) throw new Error(`country-names.json: HTTP ${res.status}`);
  return res.json() as Promise<Record<string, string>>;
}

export function useCountryList(): CountryListResult {
  const query = useQuery({
    queryKey: ['country-names'],
    queryFn: fetchCountryNames,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const countries = useMemo<CountryOption[]>(() => {
    if (!query.data) return [];
    return Object.entries(query.data)
      .map(([code, name]) => ({ code: code.toUpperCase(), name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [query.data]);

  return { countries, isLoading: query.isLoading };
}
