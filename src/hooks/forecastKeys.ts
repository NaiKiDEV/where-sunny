import type { QueryKey } from '@tanstack/react-query';

/** Anything that can identify a cached forecast: ids, coords, set hashes. */
type KeyPart = string | number | boolean | null | undefined;

/**
 * Cache key for a forecast fetch, with the requested horizon always appended.
 *
 * Every forecast query goes through here so `forecastDays` cannot be forgotten:
 * a 16-day travel range served the cached 7-day response scores against dates
 * the payload never contained, and the place disappears from the results with
 * nothing on screen to explain it. Parts stay positional (nulls included) so
 * two different queries can never collapse onto one key.
 */
export function forecastQueryKey(
  scope: string,
  parts: readonly KeyPart[],
  forecastDays: number,
): QueryKey {
  return [scope, ...parts, forecastDays];
}
