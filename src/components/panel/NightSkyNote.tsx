import { useMemo } from 'react';
import { CloudMoon, MoonStar } from 'lucide-react';
import { meteorNote } from '../../core/night/meteors';
import { moonPhaseLabel, nightSkyOutlook } from '../../core/night/nightSky';
import type { LatLon } from '../../core/types';
import type { HourPoint } from '../../core/weather/hourly';
import { InsetNote } from '../ui/InsetNote';

interface NightSkyNoteProps {
  hoursByDate: Map<string, HourPoint[]>;
  date: string;
  coords: LatLon;
}

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

export function NightSkyNote({ hoursByDate, date, coords }: NightSkyNoteProps) {
  const { lat, lon } = coords;
  const outlook = useMemo(() => {
    const hours = [...hoursByDate.values()].flat();
    return nightSkyOutlook(hours, date, { lat, lon });
  }, [hoursByDate, date, lat, lon]);

  if (outlook.darkHours === 0) return null;

  const moon = moonPhaseLabel(outlook.moonPhase);
  const meteor = meteorNote(date, coords.lat, outlook);
  const isClear = outlook.clearWindow !== undefined;
  const Icon = isClear ? MoonStar : CloudMoon;

  return (
    <InsetNote icon={Icon} className="night-sky-note">
      {outlook.clearWindow ? (
        <>
          {outlook.band === 'great' ? 'Clear night sky' : 'Fairly clear night'}{' '}
          {formatHour(outlook.clearWindow.from)}–{formatHour(outlook.clearWindow.to)} · {moon}
          {meteor !== null && <> · {meteor}</>}
        </>
      ) : (
        <>
          {outlook.avgCloudCover >= 80 ? 'Overcast night' : 'Cloudy night'} · {moon}
        </>
      )}
    </InsetNote>
  );
}
