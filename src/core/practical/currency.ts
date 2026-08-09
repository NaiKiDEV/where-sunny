
import { COUNTRY_CURRENCY } from '../currency';

const API_URL = 'https://api.frankfurter.dev/v1/latest';

/* prettier-ignore */
const TERRITORY_CURRENCY: Record<string, string> = {
  AS: 'USD', AX: 'EUR', BL: 'EUR', BQ: 'USD', BV: 'NOK', EH: 'MAD',
  GF: 'EUR', GP: 'EUR', GS: 'GBP', HM: 'AUD', IO: 'USD', MF: 'EUR',
  MP: 'USD', MQ: 'EUR', NF: 'AUD', PM: 'EUR', PS: 'ILS', RE: 'EUR',
  SH: 'SHP', SJ: 'NOK', SY: 'SYP', TC: 'USD', TF: 'EUR', UM: 'USD',
  VG: 'USD', YE: 'YER', YT: 'EUR',
};

export const COUNTRY_TO_CURRENCY: Record<string, string> = {
  ...COUNTRY_CURRENCY,
  ...TERRITORY_CURRENCY,
};

/* prettier-ignore */
export const FRANKFURTER_CURRENCIES: ReadonlySet<string> = new Set([
  'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD',
  'HUF', 'IDR', 'ILS', 'INR', 'ISK', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK',
  'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
]);

export function destinationCurrency(countryCode: string | null | undefined): string | null {
  if (!countryCode) return null;
  return COUNTRY_TO_CURRENCY[countryCode.trim().toUpperCase()] ?? null;
}

export function isConvertiblePair(from: string, to: string): boolean {
  return from !== to && FRANKFURTER_CURRENCIES.has(from) && FRANKFURTER_CURRENCIES.has(to);
}

export interface ExchangeRate {
  base: string;
  quote: string;
  rate: number;
  date: string;
}

export interface ExchangeRateFetchOptions {
  fetchImpl?: typeof fetch;
}

interface FrankfurterResponse {
  date?: string;
  rates?: Record<string, number>;
}

export async function fetchExchangeRate(
  from: string,
  to: string,
  opts: ExchangeRateFetchOptions = {},
): Promise<ExchangeRate | null> {
  const { fetchImpl = fetch } = opts;
  if (!isConvertiblePair(from, to)) return null;
  const res = await fetchImpl(`${API_URL}?base=${from}&symbols=${to}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Exchange rate request failed: HTTP ${res.status}`);
  const json = (await res.json()) as FrankfurterResponse | null;
  const rate = json?.rates?.[to];
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return null;
  return { base: from, quote: to, rate, date: json?.date ?? '' };
}

export function formatRate(rate: number): string {
  return new Intl.NumberFormat(undefined, { maximumSignificantDigits: 3 }).format(rate);
}
