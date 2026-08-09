import type { QueryKey } from '@tanstack/react-query';

type KeyPart = string | number | boolean | null | undefined;

export function forecastQueryKey(
  scope: string,
  parts: readonly KeyPart[],
  forecastDays: number,
): QueryKey {
  return [scope, ...parts, forecastDays];
}
