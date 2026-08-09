
const ISO2_RE = /^[A-Z]{2}$/;

export type VisaCategory = 'vf' | 'voa' | 'ev' | 'eta' | 'vr' | 'na';

export interface VisaRequirement {
  cat: VisaCategory;
  days?: number;
}

export interface VisaSummary {
  generated: string;
  destinations: Record<string, VisaRequirement>;
}

const CATEGORIES: ReadonlySet<string> = new Set(['vf', 'voa', 'ev', 'eta', 'vr', 'na']);

export function parseCsvRequirement(raw: string): VisaRequirement | null {
  const value = raw.trim().toLowerCase();
  if (value === '-1') return null;
  if (/^\d+$/.test(value)) return { cat: 'vf', days: Number(value) };
  switch (value) {
    case 'visa free':
      return { cat: 'vf' };
    case 'visa on arrival':
      return { cat: 'voa' };
    case 'e-visa':
      return { cat: 'ev' };
    case 'eta':
      return { cat: 'eta' };
    case 'visa required':
      return { cat: 'vr' };
    case 'no admission':
      return { cat: 'na' };
    default:
      throw new Error(`Unexpected visa requirement "${raw}"`);
  }
}

function isVisaRequirement(value: unknown): value is VisaRequirement {
  if (typeof value !== 'object' || value === null) return false;
  const req = value as Partial<VisaRequirement>;
  if (typeof req.cat !== 'string' || !CATEGORIES.has(req.cat)) return false;
  if (req.days === undefined) return true;
  return typeof req.days === 'number' && Number.isFinite(req.days) && req.days > 0;
}

export function parseVisaFile(json: unknown): VisaSummary {
  if (typeof json !== 'object' || json === null) {
    throw new Error('Invalid visa file - regenerate with `pnpm setup:data`');
  }
  const file = json as { v?: unknown; generated?: unknown; destinations?: unknown };
  if (
    typeof file.v !== 'number' ||
    file.v < 1 ||
    typeof file.generated !== 'string' ||
    typeof file.destinations !== 'object' ||
    file.destinations === null
  ) {
    throw new Error('Invalid visa file - regenerate with `pnpm setup:data`');
  }
  const destinations: Record<string, VisaRequirement> = {};
  for (const [code, entry] of Object.entries(file.destinations)) {
    if (!ISO2_RE.test(code) || !isVisaRequirement(entry)) continue;
    destinations[code] = entry;
  }
  return { generated: file.generated, destinations };
}

/* prettier-ignore */
const CATEGORY_LABELS: Record<VisaCategory, string> = {
  vf: 'Visa-free',
  voa: 'Visa on arrival',
  ev: 'eVisa needed',
  eta: 'eTA needed',
  vr: 'Visa required',
  na: 'Entry restricted',
};

export function visaLabel(req: VisaRequirement): string {
  if (req.cat === 'vf' && req.days) return `Visa-free · ${req.days} days`;
  return CATEGORY_LABELS[req.cat];
}

export function visaForDestination(
  summary: VisaSummary,
  passport: string,
  destinationCode: string | null | undefined,
): VisaRequirement | null {
  if (!destinationCode) return null;
  const dest = destinationCode.trim().toUpperCase();
  if (!ISO2_RE.test(dest) || dest === passport.trim().toUpperCase()) return null;
  return summary.destinations[dest] ?? null;
}

export interface VisaLoadOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

const summaryCache = new Map<string, Promise<VisaSummary | null>>();

async function fetchVisaSummary(
  code: string,
  { baseUrl, fetchImpl = fetch }: VisaLoadOptions,
): Promise<VisaSummary | null> {
  const dir = baseUrl ?? `${import.meta.env.BASE_URL}data/visa/`;
  const res = await fetchImpl(`${dir}${code}.json`);
  if (res.status === 404) return null; // passport not in the dataset - stay silent
  if (!res.ok) throw new Error(`Failed to load visa data: HTTP ${res.status}`);
  return parseVisaFile(await res.json());
}

export function loadVisaSummary(
  passport: string,
  opts: VisaLoadOptions = {},
): Promise<VisaSummary | null> {
  const code = passport.trim().toUpperCase();
  if (!ISO2_RE.test(code)) return Promise.resolve(null);
  const cached = summaryCache.get(code);
  if (cached) return cached;
  const promise = fetchVisaSummary(code, opts).catch((err: unknown) => {
    summaryCache.delete(code);
    throw err;
  });
  summaryCache.set(code, promise);
  return promise;
}

export function resetVisaSummaryCache(): void {
  summaryCache.clear();
}
