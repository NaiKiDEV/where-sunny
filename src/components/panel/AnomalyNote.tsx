import { Thermometer } from 'lucide-react';
import { anomaly, dateNormal, describeDatePart } from '../../core/climate/normals';
import type { LatLon } from '../../core/types';
import { useClimateNormals } from '../../hooks/useClimateNormals';
import { useAppStore } from '../../state/store';
import { DetailFactRow } from '../ui/DetailFactRow';

const FAHRENHEIT_PER_CELSIUS = 1.8;

interface AnomalyNoteProps {
  coords: LatLon;
  
  date: string;
  
  forecastTmax: number;
}


export function AnomalyNote({ coords, date, forecastTmax }: AnomalyNoteProps) {
  const { normals } = useClimateNormals(coords, false);
  const unit = useAppStore((s) => s.unit);

  if (!normals) return null;
  const result = anomaly(forecastTmax, dateNormal(normals, date));
  if (!result) return null;

  
  
  const shownDelta = Math.round(
    Math.abs(unit === 'f' ? result.deltaC * FAHRENHEIT_PER_CELSIUS : result.deltaC),
  );

  return (
    <DetailFactRow
      icon={Thermometer}
      label="Against the average"
      value={`~${shownDelta}° ${result.direction} than typical for ${describeDatePart(date)}`}
    />
  );
}
