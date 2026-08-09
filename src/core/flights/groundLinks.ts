
export const GROUND_LINK_MAX_KM = 800;

const ROME2RIO_BASE = 'https://www.rome2rio.com/map';

const PATH_BREAKERS = /[/?#]/g;

function slugEndpoint(name: string, side: 'origin' | 'destination'): string {
  const cleaned = name.replace(PATH_BREAKERS, ' ').trim();
  if (!cleaned) throw new Error(`Ground transport ${side} name must not be empty`);
  return encodeURI(cleaned.replace(/\s+/g, '-'));
}

export function buildRome2RioLink(fromName: string, toName: string): string {
  return `${ROME2RIO_BASE}/${slugEndpoint(fromName, 'origin')}/${slugEndpoint(toName, 'destination')}`;
}
