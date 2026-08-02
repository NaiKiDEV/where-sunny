import { Check, CornerDownRight } from 'lucide-react';
import type { SuggestedStop, Suggestion, SuggestionKind } from '../../core/trip/solver';
import { countryFlag, formatDistance, formatDriveTime, type UnitSystem } from '../../lib/format';
import { scoreColor, scoreTextColor } from '../../lib/scoreColor';
import { scoreWord } from '../../lib/scoreLabel';

/**
 * One itinerary the solver offers, as a card.
 *
 * The three kinds are **distinct offers, not ranks** - the rule the phase-1
 * re-gate had to enforce in `withoutNearDuplicates` after a 9.4 h itinerary led
 * a 2.5 h one on a tenth of a point. So the label names the offer rather than a
 * position, and this component never re-orders or re-scores anything: it
 * renders the suggestion it is handed, in the place the list puts it.
 *
 * Every drive figure is hedged. `estimatedMinutes` comes from
 * core/routing/estimate.ts, a straight-line heuristic calibrated to a ±30% band
 * with no concept of water (London-Caen estimates 4.2 h against a real 9.4 h),
 * so it may never be printed as a bare precise number. The real route is only
 * measured when the trip is accepted.
 */

const KIND_LABEL: Record<SuggestionKind, string> = {
  'best-sun': 'The recommendation',
  'least-driving': 'Less driving',
  'go-further': "If you'll go further",
};

function LegLine({ stop, unitSystem }: { stop: SuggestedStop; unitSystem: UnitSystem }) {
  return (
    <p className='suggestion-leg'>
      <CornerDownRight size={13} strokeWidth={2} aria-hidden />
      about {formatDriveTime(stop.estimatedMinutes)} ·{' '}
      {formatDistance(stop.estimatedKm, unitSystem)}
    </p>
  );
}

interface StopRowProps {
  stop: SuggestedStop;
  /**
   * The stop after this one, whose `estimatedMinutes` is the drive *out* of
   * here - so the leg hangs below the node it leaves, on the rail, where the
   * journey actually happens. Undefined on the last stop.
   */
  next: SuggestedStop | undefined;
  unitSystem: UnitSystem;
}

function StopRow({ stop, next, unitSystem }: StopRowProps) {
  const score = Math.round(stop.avgScore);
  return (
    <li className='suggestion-stop'>
      <span className='suggestion-node' aria-hidden />
      <div className='suggestion-stop-body'>
        <div className='suggestion-stop-row'>
          <span className='suggestion-stop-day'>Day {stop.day}</span>
          <span className='suggestion-stop-name'>
            {stop.place.name} <span className='place-flag'>{countryFlag(stop.place.country)}</span>
          </span>
          <span className='suggestion-stop-nights'>
            {stop.nights} {stop.nights === 1 ? 'night' : 'nights'}
          </span>
          <span
            className='count-badge'
            style={{ background: scoreColor(score), color: scoreTextColor(score) }}
          >
            {score}
          </span>
        </div>
        {next && <LegLine stop={next} unitSystem={unitSystem} />}
      </div>
    </li>
  );
}

interface SuggestionCardProps {
  suggestion: Suggestion;
  /**
   * The staying-home baseline, or null when there was none to compute.
   * Passed rather than inferred: `Suggestion.vsStayingHome` reads a flat 0 in
   * that case, so reading the comparison off the value alone would silently
   * couple this card to a solver invariant it cannot see.
   */
  stayingHomeAvg: number | null;
  unitSystem: UnitSystem;
  onUse: () => void;
}

export function SuggestionCard({
  suggestion,
  stayingHomeAvg,
  unitSystem,
  onUse,
}: SuggestionCardProps) {
  const { stops } = suggestion;
  const avg = Math.round(suggestion.avgScore);
  const gain = stayingHomeAvg === null ? null : Math.round(suggestion.vsStayingHome);

  return (
    <article className='suggestion-card'>
      <p className='suggestion-kind'>{KIND_LABEL[suggestion.kind]}</p>

      {/* The app's spine: every answer is measured against not going. */}
      {gain !== null && (
        <p className='suggestion-gain'>
          <span className='suggestion-gain-value'>
            {gain > 0 ? '+' : ''}
            {gain}
          </span>
          <span className='suggestion-gain-label'>vs staying home</span>
        </p>
      )}

      <p className='suggestion-meta'>
        <span>
          {scoreWord(avg)} · {avg} average
        </span>
        <span>
          about {formatDriveTime(suggestion.totalEstimatedMinutes)} ·{' '}
          {formatDistance(suggestion.totalEstimatedKm, unitSystem)}
        </span>
      </p>

      {stops.length > 0 && (
        <ol className='suggestion-stops'>
          {/* The journey starts where the user is, so the rail does too - and the
              first leg then reads as the drive out rather than as an orphan. */}
          <li className='suggestion-stop suggestion-stop--home'>
            <span className='suggestion-node' aria-hidden />
            <div className='suggestion-stop-body'>
              <div className='suggestion-stop-row'>
                <span className='suggestion-stop-name'>Home</span>
              </div>
              <LegLine stop={stops[0]} unitSystem={unitSystem} />
            </div>
          </li>
          {stops.map((stop, index) => (
            <StopRow
              key={stop.placeKey}
              stop={stop}
              next={stops[index + 1]}
              unitSystem={unitSystem}
            />
          ))}
        </ol>
      )}

      <button
        type='button'
        className='pill trip-action-primary suggestion-use touch-target'
        onClick={onUse}
      >
        <Check size={15} strokeWidth={2} aria-hidden /> Use this trip
      </button>
    </article>
  );
}
