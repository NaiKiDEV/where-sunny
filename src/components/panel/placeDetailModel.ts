import { isNotableTerrain, terrainOf, TERRAIN_LABEL } from '../../core/candidates/feature';
import type { DestinationGuide } from '../../core/guide/destinationGuide';
import type { PointOfInterest } from '../../core/poi/wikipedia';
import type { DayConsensus } from '../../core/scoring/consensus';
import { explainScore } from '../../core/scoring/explain';
import type { ComfortPrefs } from '../../core/scoring/score';
import type { Place, ScoredDay, ScoredPlace } from '../../core/types';
import {
  dayLabel,
  describeWeather,
  formatDistance,
  formatDriveTime,
  formatElevation,
  formatSunHours,
  formatTemp,
  formatWind,
  shortDayLabel,
  uvBand,
  type TempUnit,
  type UnitSystem,
} from '../../lib/format';
import { levelLabel } from './ConsensusBlock';
import { SCORE_PART_META } from './scoreParts';

const ABOUT_EXTRACT_PREVIEW_CHARS = 60;
const SCORE_PREVIEW_PART_COUNT = 3;
const HOUR_IN_MINUTES = 60;
const MIN_CONSENSUS_MODELS_TO_SHOW = 2;

export interface GlanceStat {
  label: string;
  value: string;
}

interface SeaDay {
  date: string;
  seaTempMax: number | null;
}

function truncatePreview(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > 0 ? lastSpace : maxLength)}...`;
}

function joinParts(parts: (string | null)[]): string | undefined {
  return (
    parts
      .filter((part): part is string => part !== null)
      .join(' · ') || undefined
  );
}

export function inPairs(stats: readonly GlanceStat[]): GlanceStat[][] {
  const rows: GlanceStat[][] = [];
  for (let i = 0; i < stats.length; i += 2) rows.push(stats.slice(i, i + 2));
  return rows;
}

export function dayCellAriaLabel(day: ScoredDay, unit: TempUnit, lowerConfidence = false): string {
  const base = `${shortDayLabel(day.date)}, ${describeWeather(day.weatherCode)}, ${formatTemp(day.tempMax, unit)}, sun score ${day.score}`;
  return lowerConfidence ? `${base}, lower confidence` : base;
}

export function buildElevationText(place: Place, system: UnitSystem): string | null {
  if (place.elevation === undefined) return null;
  const terrain = terrainOf(place.elevation);
  const prefix = isNotableTerrain(terrain) ? `${TERRAIN_LABEL[terrain]} · ` : '';
  return `${prefix}${formatElevation(place.elevation, system)}`;
}

export function driveTimeText(totalMinutes: number | undefined): string | null {
  if (totalMinutes === undefined) return null;
  return totalMinutes < HOUR_IN_MINUTES
    ? `${formatDriveTime(totalMinutes)} drive`
    : `about ${formatDriveTime(totalMinutes)} by car`;
}

interface MetaLineInput {
  scored: ScoredPlace;
  isHome: boolean;
  system: UnitSystem;
  driveText: string | null;
  elevationText: string | null;
  countryName: string | undefined;
}

function bestDayPhrase(date: string): string {
  const label = dayLabel(date);
  return label === 'Today' || label === 'Tomorrow' ? `best ${label.toLowerCase()}` : `best on ${label}`;
}

export function placeMetaLine({
  scored,
  isHome,
  system,
  driveText,
  elevationText: elevation,
  countryName,
}: MetaLineInput): string {
  return [
    isHome ? 'Your starting point' : `${formatDistance(scored.distanceKm, system)} away`,
    driveText,
    bestDayPhrase(scored.best.date),
    elevation,
    countryName,
  ]
    .filter((part): part is string => Boolean(part))
    .join(' · ');
}

export function pickSeaTemp(seaDays: SeaDay[] | null | undefined, date: string): number | null {
  return (
    (seaDays?.find((d) => d.date === date && d.seaTempMax !== null) ??
      seaDays?.find((d) => d.seaTempMax !== null))?.seaTempMax ?? null
  );
}

interface GlanceInput {
  day: ScoredDay;
  seaTemp: number | null;
  unit: TempUnit;
  system: UnitSystem;
}

export function buildGlanceStats({ day, seaTemp, unit, system }: GlanceInput): GlanceStat[] {
  return [
    { label: 'Sunshine', value: formatSunHours(day.sunshineDuration) },
    { label: 'Rain chance', value: `${Math.round(day.precipProbMax)}%` },
    day.apparentTempMax === undefined
      ? null
      : { label: 'Feels like', value: formatTemp(day.apparentTempMax, unit) },
    day.uvIndexMax === undefined
      ? null
      : {
          label: 'UV index',
          value: `${Math.round(day.uvIndexMax)} · ${uvBand(day.uvIndexMax)}`,
        },
    day.windMax === undefined ? null : { label: 'Wind', value: formatWind(day.windMax, system) },
    seaTemp === null ? null : { label: 'Sea', value: formatTemp(seaTemp, unit) },
  ].filter((stat): stat is GlanceStat => stat !== null);
}

export function buildScorePreview(day: ScoredDay, comfort: ComfortPrefs): string {
  return explainScore(day, comfort)
    .parts.slice()
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
    .slice(0, SCORE_PREVIEW_PART_COUNT)
    .map((part) => `${SCORE_PART_META[part.id].label} ${part.points > 0 ? '+' : ''}${part.points}`)
    .join(' · ');
}

export function buildSeaAirSkyPreview(
  seaTemp: number | null,
  consensus: DayConsensus | undefined,
  unit: TempUnit,
): string | undefined {
  return joinParts([
    seaTemp !== null ? `${formatTemp(seaTemp, unit)} water` : null,
    consensus && consensus.scores.length >= MIN_CONSENSUS_MODELS_TO_SHOW
      ? levelLabel(consensus)
      : null,
  ]);
}

export function buildAboutPreview(
  guide: DestinationGuide | null,
  poi: PointOfInterest[],
): string | undefined {
  return joinParts([
    guide ? truncatePreview(guide.extract, ABOUT_EXTRACT_PREVIEW_CHARS) : null,
    poi.length > 0 ? `${poi.length} ${poi.length === 1 ? 'place' : 'places'} nearby` : null,
  ]);
}
