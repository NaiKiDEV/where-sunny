import type { DayForecast, ScoredDay } from '../core/types';
import { dayLabel, formatClock, formatSunHours } from './format';


const RAIN_MENTION_PCT = 15;


const MIN_STATED_SUNSHINE_S = 1800;


export function verdictLine(day: ScoredDay, now = new Date()): string {
  const sun =
    day.sunshineDuration >= MIN_STATED_SUNSHINE_S
      ? `${formatSunHours(day.sunshineDuration)} of sun`
      : 'Barely any sun';
  const rain =
    day.precipProbMax < RAIN_MENTION_PCT
      ? 'no rain in the window'
      : `a ${Math.round(day.precipProbMax)}% chance of rain`;

  const label = dayLabel(day.date, now);
  const when = label === 'Today' || label === 'Tomorrow' ? label.toLowerCase() : `on ${label}`;

  return `${sun} and ${rain} ${when}.`;
}


export function sunTimesLine(day: DayForecast): string | null {
  const rise = day.sunrise ? formatClock(day.sunrise) : '';
  const set = day.sunset ? formatClock(day.sunset) : '';
  const parts = [rise && `Sunrise ${rise}`, set && `Sunset ${set}`].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}
