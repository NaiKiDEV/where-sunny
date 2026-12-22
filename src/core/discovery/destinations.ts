import { isEffectivelyBanned } from '../bannedCountries';

export interface CuratedDestination {
  name: string;
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
  region: string;
}

export const CURATED_DESTINATIONS: readonly CuratedDestination[] = [
  {
    name: 'Palma de Mallorca',
    country: 'Spain',
    countryCode: 'ES',
    lat: 39.5696,
    lon: 2.6502,
    region: 'Mediterranean',
  },
  {
    name: 'Athens',
    country: 'Greece',
    countryCode: 'GR',
    lat: 37.9838,
    lon: 23.7275,
    region: 'Mediterranean',
  },
  {
    name: 'Valletta',
    country: 'Malta',
    countryCode: 'MT',
    lat: 35.8989,
    lon: 14.5146,
    region: 'Mediterranean',
  },
  {
    name: 'Nice',
    country: 'France',
    countryCode: 'FR',
    lat: 43.7102,
    lon: 7.262,
    region: 'Mediterranean',
  },
  {
    name: 'Dubrovnik',
    country: 'Croatia',
    countryCode: 'HR',
    lat: 42.6507,
    lon: 18.0944,
    region: 'Mediterranean',
  },
  {
    name: 'Las Palmas',
    country: 'Spain',
    countryCode: 'ES',
    lat: 28.1235,
    lon: -15.4363,
    region: 'Canary Islands & Madeira',
  },
  {
    name: 'Funchal',
    country: 'Portugal',
    countryCode: 'PT',
    lat: 32.6669,
    lon: -16.9241,
    region: 'Canary Islands & Madeira',
  },
  {
    name: 'Dubai',
    country: 'United Arab Emirates',
    countryCode: 'AE',
    lat: 25.2048,
    lon: 55.2708,
    region: 'Middle East',
  },
  {
    name: 'Tel Aviv',
    country: 'Israel',
    countryCode: 'IL',
    lat: 32.0853,
    lon: 34.7818,
    region: 'Middle East',
  },
  {
    name: 'Aqaba',
    country: 'Jordan',
    countryCode: 'JO',
    lat: 29.5267,
    lon: 35.0078,
    region: 'Middle East',
  },
  {
    name: 'Marrakech',
    country: 'Morocco',
    countryCode: 'MA',
    lat: 31.6295,
    lon: -7.9811,
    region: 'North Africa',
  },
  {
    name: 'Hurghada',
    country: 'Egypt',
    countryCode: 'EG',
    lat: 27.2579,
    lon: 33.8116,
    region: 'North Africa',
  },
  {
    name: 'Denpasar (Bali)',
    country: 'Indonesia',
    countryCode: 'ID',
    lat: -8.6705,
    lon: 115.2126,
    region: 'Southeast Asia',
  },
  {
    name: 'Phuket',
    country: 'Thailand',
    countryCode: 'TH',
    lat: 7.8804,
    lon: 98.3923,
    region: 'Southeast Asia',
  },
  {
    name: 'Cebu',
    country: 'Philippines',
    countryCode: 'PH',
    lat: 10.3157,
    lon: 123.8854,
    region: 'Southeast Asia',
  },
  {
    name: 'San Juan',
    country: 'Puerto Rico',
    countryCode: 'PR',
    lat: 18.4655,
    lon: -66.1057,
    region: 'Caribbean',
  },
  {
    name: 'Cancún',
    country: 'Mexico',
    countryCode: 'MX',
    lat: 21.1619,
    lon: -86.8515,
    region: 'Caribbean',
  },
  {
    name: 'Oranjestad',
    country: 'Aruba',
    countryCode: 'AW',
    lat: 12.5092,
    lon: -70.0086,
    region: 'Caribbean',
  },
  {
    name: 'Cape Town',
    country: 'South Africa',
    countryCode: 'ZA',
    lat: -33.9249,
    lon: 18.4241,
    region: 'Southern Africa & Indian Ocean',
  },
  {
    name: 'Port Louis',
    country: 'Mauritius',
    countryCode: 'MU',
    lat: -20.1609,
    lon: 57.5012,
    region: 'Southern Africa & Indian Ocean',
  },
  {
    name: 'Gold Coast',
    country: 'Australia',
    countryCode: 'AU',
    lat: -28.0167,
    lon: 153.4,
    region: 'Australia & Pacific',
  },
  {
    name: 'Honolulu',
    country: 'United States',
    countryCode: 'US',
    lat: 21.3069,
    lon: -157.8583,
    region: 'Australia & Pacific',
  },
  {
    name: 'Phoenix',
    country: 'United States',
    countryCode: 'US',
    lat: 33.4484,
    lon: -112.074,
    region: 'American Southwest',
  },
  {
    name: 'San Diego',
    country: 'United States',
    countryCode: 'US',
    lat: 32.7157,
    lon: -117.1611,
    region: 'American Southwest',
  },
  {
    name: 'Rio de Janeiro',
    country: 'Brazil',
    countryCode: 'BR',
    lat: -22.9068,
    lon: -43.1729,
    region: 'South America',
  },
  {
    name: 'Cartagena',
    country: 'Colombia',
    countryCode: 'CO',
    lat: 10.391,
    lon: -75.4794,
    region: 'South America',
  },
];

export function visibleDestinations(
  userBannedCodes: ReadonlySet<string>,
): CuratedDestination[] {
  return CURATED_DESTINATIONS.filter(
    (d) => !isEffectivelyBanned({ country: d.country, countryCode: d.countryCode }, userBannedCodes),
  );
}
