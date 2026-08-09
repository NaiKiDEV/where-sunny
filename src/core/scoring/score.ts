import type { DayForecast, ScoredDay } from '../types';

export const SCORE_WEIGHTS = {
  sun: 0.5,
  temp: 0.3,
  cloud: 0.1,
  rain: 0.4,
  rainAmount: 0.15,
  wind: 0.12,
} as const;


const WIND_CALM_KMH = 20;
const WIND_STRONG_KMH = 55;


const RAIN_TRACE_MM = 1;
const RAIN_SOAKING_MM = 12;


const RAIN_BRIEF_H = 1;
const RAIN_ALL_DAY_H = 8;


export interface ComfortPrefs {
  idealMin: number;
  idealMax: number;
}

export const DEFAULT_COMFORT: ComfortPrefs = { idealMin: 18, idealMax: 26 };

export interface ComfortPreset extends ComfortPrefs {
  id: string;
  
  name: string;
}


export const ANY_COMFORT_ID = 'any';

export const COMFORT_PRESETS: ComfortPreset[] = [
  { id: 'cool', name: 'Cool', idealMin: 10, idealMax: 22 },
  { id: 'mild', name: 'Mild', idealMin: 18, idealMax: 26 },
  { id: 'hot', name: 'Hot', idealMin: 24, idealMax: 32 },
  { id: ANY_COMFORT_ID, name: 'Any temp', idealMin: -60, idealMax: 60 },
];


const COLD_SPAN = 18;
const HOT_SPAN = 12;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}


export function temperatureComfort(tempMax: number, prefs: ComfortPrefs = DEFAULT_COMFORT): number {
  if (Number.isNaN(tempMax)) return 0.5;
  if (tempMax >= prefs.idealMin && tempMax <= prefs.idealMax) return 1;
  if (tempMax < prefs.idealMin) return clamp(1 - (prefs.idealMin - tempMax) / COLD_SPAN, 0, 1);
  return clamp(1 - (tempMax - prefs.idealMax) / HOT_SPAN, 0, 1);
}


function ramp(value: number | undefined, none: number, full: number): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  return clamp((value - none) / (full - none), 0, 1);
}


export function windPenaltyFactor(windMax: number | undefined): number {
  return ramp(windMax, WIND_CALM_KMH, WIND_STRONG_KMH);
}


export function rainAmountPenaltyFactor(
  precipSum: number | undefined,
  precipHours: number | undefined,
): number {
  return Math.max(
    ramp(precipSum, RAIN_TRACE_MM, RAIN_SOAKING_MM),
    ramp(precipHours, RAIN_BRIEF_H, RAIN_ALL_DAY_H),
  );
}


export function comfortTemp(day: DayForecast): number {
  return day.apparentTempMax ?? day.tempMax;
}


export function scoreDay(day: DayForecast, prefs: ComfortPrefs = DEFAULT_COMFORT): number {
  const sunshineRatio =
    day.daylightDuration > 0 ? clamp(day.sunshineDuration / day.daylightDuration, 0, 1) : 0;
  const positive =
    SCORE_WEIGHTS.sun * sunshineRatio + SCORE_WEIGHTS.temp * temperatureComfort(comfortTemp(day), prefs);
  const penalty =
    SCORE_WEIGHTS.cloud * (day.cloudCoverMean / 100) +
    SCORE_WEIGHTS.rain * (day.precipProbMax / 100) +
    SCORE_WEIGHTS.rainAmount * rainAmountPenaltyFactor(day.precipSum, day.precipHours) +
    SCORE_WEIGHTS.wind * windPenaltyFactor(day.windMax);
  const normalized = (positive - penalty) / (SCORE_WEIGHTS.sun + SCORE_WEIGHTS.temp);
  return Math.round(clamp(normalized, 0, 1) * 100);
}

export function scoreDays(days: DayForecast[], prefs: ComfortPrefs = DEFAULT_COMFORT): ScoredDay[] {
  return days.map((day) => ({ ...day, score: scoreDay(day, prefs) }));
}
