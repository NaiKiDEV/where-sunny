import { useRef, useState } from 'react';
import { hourBrightness, type HourPoint } from '../../core/weather/hourly';
import { formatTemp } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { SunBar } from '../ui/SunBar';

/** Above this the hour is wet enough that the bar alone would understate it. */
const RAIN_THRESHOLD = 40;

/** Track height in px - the design's own value for the hour strip (node ibxA4). */
const HOUR_BAR_HEIGHT = 60;

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

/**
 * The day as 24 bars (design node ibxA4 "Hour Bars"): each hour is a `Sun Bar`
 * whose height and colour both track how bright that hour is, over an axis
 * marking 00/06/12/18/24.
 *
 * This replaced a flat heat-strip that painted the same 24 cells full-height
 * in a hardcoded grey-to-gold blend. Two things were wrong with it: the shape
 * carried no information, so a brilliant noon and a black midnight were the
 * same size; and its colours were literal hex, so the one place in the app
 * showing sunshine hour by hour was the one place not speaking the score ramp.
 * `SunBar`'s `xs` radius variant already existed for exactly this node.
 *
 * The scrub readout is kept, though the design draws none. The bars answer
 * "when is the sun out"; cloud, rain and temperature for a given hour have
 * nowhere else on this screen to live, and on touch a hover tooltip would have
 * left them unreachable entirely.
 */
export function SunTimeline({ hours }: { hours: HourPoint[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const unit = useAppStore((s) => s.unit);
  const [activeHour, setActiveHour] = useState<number | null>(null);

  if (hours.length === 0) return null;

  const active = activeHour === null ? null : (hours.find((h) => h.hour === activeHour) ?? null);

  const scrubToClientX = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = (clientX - rect.left) / rect.width;
    const index = Math.max(0, Math.min(hours.length - 1, Math.floor(ratio * hours.length)));
    setActiveHour(hours[index].hour);
  };

  return (
    <div className="sun-timeline">
      <div className="sun-timeline-readout" aria-live="polite">
        {active ? (
          <>
            <span className="sun-timeline-readout-time">{formatHour(active.hour)}</span>
            <span className="sun-timeline-readout-stats">
              {active.isDay ? `${active.cloud}% cloud` : 'Night'} · {active.precipProb}% rain ·{' '}
              {formatTemp(active.temp, unit)}
            </span>
          </>
        ) : (
          <span className="sun-timeline-readout-hint">Tap the bars for any hour</span>
        )}
      </div>
      <div
        ref={trackRef}
        className="sun-timeline-track"
        role="group"
        aria-label="Hour by hour sky, cloud and rain"
        onPointerDown={(e) => scrubToClientX(e.clientX)}
        onPointerMove={(e) => scrubToClientX(e.clientX)}
        onPointerLeave={(e) => {
          // Clear on mouse-out for desktop, but keep the tapped hour on touch.
          if (e.pointerType === 'mouse') setActiveHour(null);
        }}
      >
        {hours.map((point) => (
          <button
            type="button"
            key={point.hour}
            className={`sun-timeline-cell${point.hour === activeHour ? ' is-active' : ''}`}
            aria-label={`${formatHour(point.hour)}: ${
              point.isDay
                ? `${point.cloud}% cloud, ${point.precipProb}% rain, ${formatTemp(point.temp, unit)}`
                : 'night'
            }`}
            onFocus={() => setActiveHour(point.hour)}
            onClick={() => setActiveHour(point.hour)}
          >
            <SunBar score={hourBrightness(point)} trackHeight={HOUR_BAR_HEIGHT} radius="xs" />
            {point.precipProb >= RAIN_THRESHOLD && point.isDay && <span className="sun-timeline-rain" />}
          </button>
        ))}
      </div>
      <div className="sun-timeline-scale" aria-hidden>
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>24</span>
      </div>
    </div>
  );
}
