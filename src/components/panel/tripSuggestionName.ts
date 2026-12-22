import type { SuggestedStop } from '../../core/trip/solver';

export function suggestionName(stops: SuggestedStop[]): string {
  if (stops.length === 0) return 'Stay home';
  const first = stops[0].place.name;
  return stops.length === 1 ? first : `${first} to ${stops[stops.length - 1].place.name}`;
}
