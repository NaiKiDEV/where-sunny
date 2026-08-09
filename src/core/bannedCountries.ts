import type { Place } from './types';

export interface BannedCountry {
  code: string;
  name: string;
  aliases?: string[];
}

export const BANNED_COUNTRIES: readonly BannedCountry[] = [
  { code: 'BY', name: 'Belarus' },
  { code: 'RU', name: 'Russia', aliases: ['Russian Federation'] },
];

export const BANNED_COUNTRY_CODES: ReadonlySet<string> = new Set(
  BANNED_COUNTRIES.map((c) => c.code.toUpperCase()),
);

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

const BANNED_NAMES: ReadonlySet<string> = new Set(
  BANNED_COUNTRIES.flatMap((c) => [c.name, ...(c.aliases ?? [])]).map(normalizeName),
);

export function isBannedCountryCode(code: string | undefined | null): boolean {
  return typeof code === 'string' && BANNED_COUNTRY_CODES.has(code.trim().toUpperCase());
}

export function isBannedCountryName(name: string | undefined | null): boolean {
  return typeof name === 'string' && BANNED_NAMES.has(normalizeName(name));
}

export function isBannedPlace(place: Pick<Place, 'country'>): boolean {
  return isBannedCountry(place.country);
}

export function isBannedCountry(country: string | undefined | null): boolean {
  return isBannedCountryCode(country) || isBannedCountryName(country);
}

export function codeOf(place: { country?: string; countryCode?: string }): string {
  return (place.countryCode ?? place.country ?? '').trim().toUpperCase();
}

export function effectiveBannedCodes(userCodes: Iterable<string>): Set<string> {
  const codes = new Set(BANNED_COUNTRY_CODES);
  for (const code of userCodes) {
    if (typeof code === 'string' && code.trim()) codes.add(code.trim().toUpperCase());
  }
  return codes;
}

export function isEffectivelyBanned(
  place: { country?: string; countryCode?: string },
  userCodes: ReadonlySet<string>,
): boolean {
  return (
    isBannedCountry(place.country) ||
    isBannedCountryCode(place.countryCode) ||
    userCodes.has(codeOf(place))
  );
}
