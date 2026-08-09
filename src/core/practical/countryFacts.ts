
import { codeOf } from '../bannedCountries';

const ISO2_RE = /^[A-Z]{2}$/;
const PLUG_RE = /^[A-O]$/;
const EMERGENCY_RE = /^\d{2,6}$/;

const LOW_VOLTAGE_BAND_MAX = 170;

export interface CountryFacts {
  plugs: string[];
  voltage: number;
  drive: 'right' | 'left';
  emergency: string[];
}

export type CountryFactsMap = Record<string, CountryFacts>;

function isCountryFacts(value: unknown): value is CountryFacts {
  if (typeof value !== 'object' || value === null) return false;
  const facts = value as Partial<CountryFacts>;
  return (
    Array.isArray(facts.plugs) &&
    facts.plugs.length > 0 &&
    facts.plugs.every((p) => typeof p === 'string' && PLUG_RE.test(p)) &&
    typeof facts.voltage === 'number' &&
    Number.isFinite(facts.voltage) &&
    facts.voltage >= 100 &&
    facts.voltage <= 240 &&
    (facts.drive === 'right' || facts.drive === 'left') &&
    Array.isArray(facts.emergency) &&
    facts.emergency.length > 0 &&
    facts.emergency.every((n) => typeof n === 'string' && EMERGENCY_RE.test(n))
  );
}

export function parseCountryFacts(json: unknown): CountryFactsMap {
  if (typeof json !== 'object' || json === null) {
    throw new Error('Invalid country facts dataset - regenerate with `pnpm setup:data`');
  }
  const dataset = json as { v?: unknown; facts?: unknown };
  if (
    typeof dataset.v !== 'number' ||
    dataset.v < 1 ||
    typeof dataset.facts !== 'object' ||
    dataset.facts === null
  ) {
    throw new Error('Invalid country facts dataset - regenerate with `pnpm setup:data`');
  }
  const facts: CountryFactsMap = {};
  for (const [code, entry] of Object.entries(dataset.facts)) {
    if (!ISO2_RE.test(code) || !isCountryFacts(entry)) continue;
    facts[code] = entry;
  }
  return facts;
}

export async function fetchCountryFacts(
  url = `${import.meta.env.BASE_URL}data/country-facts.json`,
  fetchImpl: typeof fetch = fetch,
): Promise<CountryFactsMap> {
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Failed to load country facts: HTTP ${res.status}`);
  return parseCountryFacts(await res.json());
}

export function homeCountryCode(
  origin: { label?: string; country?: string; countryCode?: string } | null | undefined,
  locales?: readonly string[],
): string | null {
  const fromOrigin = origin ? codeOf(origin) : '';
  if (ISO2_RE.test(fromOrigin)) return fromOrigin;
  const candidates =
    locales ??
    (typeof navigator === 'undefined'
      ? []
      : navigator.languages?.length
        ? navigator.languages
        : [navigator.language]);
  for (const tag of candidates) {
    try {
      const region = new Intl.Locale(tag).maximize().region;
      if (region && ISO2_RE.test(region)) return region;
    } catch {
    }
  }
  return null;
}

export interface CountrySide {
  code: string | null;
  facts: CountryFacts | null;
}

export interface FactsToShow {
  plugs: { types: string[]; voltage: number } | null;
  drive: 'right' | 'left' | null;
  emergency: string[];
}

function voltageBand(voltage: number): 'low' | 'high' {
  return voltage <= LOW_VOLTAGE_BAND_MAX ? 'low' : 'high';
}

export function factsToShow(dest: CountrySide, home: CountrySide): FactsToShow | null {
  const destCode = dest.code?.trim().toUpperCase() ?? '';
  const homeCode = home.code?.trim().toUpperCase() ?? '';
  if (!ISO2_RE.test(destCode) || !dest.facts || !ISO2_RE.test(homeCode)) return null;
  if (destCode === homeCode) return null;

  const destFacts = dest.facts;
  const homeFacts = home.facts;
  const plugsDisjoint = homeFacts
    ? !destFacts.plugs.some((plug) => homeFacts.plugs.includes(plug))
    : false;
  const voltageDiffers = homeFacts
    ? voltageBand(destFacts.voltage) !== voltageBand(homeFacts.voltage)
    : false;

  return {
    plugs:
      plugsDisjoint || voltageDiffers
        ? { types: destFacts.plugs, voltage: destFacts.voltage }
        : null,
    drive: homeFacts && homeFacts.drive !== destFacts.drive ? destFacts.drive : null,
    emergency: destFacts.emergency,
  };
}
