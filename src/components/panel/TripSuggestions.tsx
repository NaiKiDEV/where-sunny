import type { ReactNode } from 'react';
import {
  CalendarOff,
  Car,
  ChevronLeft,
  CloudSun,
  House,
  MapPinOff,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type {
  DeclineReason,
  SolverParams,
  SolverResult,
  Suggestion,
  TripShape,
} from '../../core/trip/solver';
import { formatDriveTime, type UnitSystem } from '../../lib/format';
import { Segmented } from '../widgets/Segmented';
import { SelectMenu, type SelectOption } from '../widgets/SelectMenu';
import { SuggestionCard } from './SuggestionCard';

/**
 * The solver's surface: the parameters in, up to three itineraries out - or a
 * plain refusal, which is the point of the feature rather than a failure of it
 * (docs/plans/trip-solver.md §3). Purely presentational; the hook does the
 * solving and the integrator supplies every prop.
 *
 * Two rules from the plan are load-bearing here:
 * 1. **The kinds are offers, not ranks.** `result.suggestions` arrives in
 *    KIND_ORDER and is rendered in exactly that order. The first is the
 *    recommendation; the rest are alternatives and read as such.
 * 2. **Estimated quantities are hedged.** Every drive figure says "about", and
 *    one footnote says why. The estimate has no concept of water.
 */

/**
 * The daily-drive ladder, keyed on strings because the store holds minutes.
 *
 * Six rungs and deliberately uneven: an hour is a large relative change at the
 * short end and inside the noise at the long end, where the estimate's own
 * error band is +-30% (docs/plans/trip-solver.md), so 5 h and 7 h would be
 * offering a precision the numbers behind them do not have. 3 h keeps a rung of
 * its own because the phase-1 gate found it the setting where real forecasts
 * start producing answers worth reading.
 *
 * This is a SelectMenu rather than a Segmented track: six options plus a label
 * cannot share a drawer row, and the popover grows downward instead.
 */
type DriveId = '60' | '120' | '180' | '240' | '360' | '480';

const DRIVE_OPTIONS: SelectOption<DriveId>[] = [
  { id: '60', label: '1 h', hint: 'Every leg stays inside an hour' },
  { id: '120', label: '2 h' },
  { id: '180', label: '3 h' },
  { id: '240', label: '4 h' },
  { id: '360', label: '6 h' },
  { id: '480', label: '8 h', hint: 'A full day at the wheel - the drive eats the day it buys' },
];

const SHAPE_OPTIONS: { id: TripShape; label: string }[] = [
  { id: 'one-way', label: 'One-way' },
  { id: 'loop', label: 'Round trip' },
];

/**
 * Pace is `minNights` under a human name, and the two options are not equals.
 * The phase-1 gate found `minNights: 1` reliably produces restless itineraries -
 * a 74-minute detour for a single night to gain 4 points, and six stops with
 * 19.3 h of driving over a fortnight - which settled the default at 2. The hint
 * under the row says so rather than presenting a straight choice.
 */
type PaceId = 'settle' | 'move';

const SETTLE_IN_NIGHTS = 2;
const KEEP_MOVING_NIGHTS = 1;

const PACE_OPTIONS: { id: PaceId; label: string }[] = [
  { id: 'settle', label: 'Settle in' },
  { id: 'move', label: 'Keep moving' },
];

/** Nearest option to whatever the store holds, so the row is never left unchecked. */
function driveOptionId(minutes: number): DriveId {
  return DRIVE_OPTIONS.reduce((best, option) =>
    Math.abs(Number(option.id) - minutes) < Math.abs(Number(best.id) - minutes) ? option : best,
  ).id;
}

interface DeclineCopy {
  Icon: LucideIcon;
  title: string;
  body: string;
}

/**
 * Why there is nothing to show, in words. The four reasons mean genuinely
 * different things and only two of them are bad news, so none of them shares a
 * line with another - and none of them is phrased as an error, because a
 * decline is the generator working as specified.
 */
function declineCopy(
  reason: DeclineReason,
  stayingHomeAvg: number | null,
  params: SolverParams,
): DeclineCopy {
  const limit = formatDriveTime(params.maxDriveMinutesPerDay);
  switch (reason) {
    case 'not-worth-leaving': {
      const home =
        stayingHomeAvg === null
          ? `Nothing within ${limit} of driving a day beats staying put`
          : `Home averages ${Math.round(stayingHomeAvg)} over these dates, and nothing within ` +
            `${limit} of driving a day beats that`;
      return {
        Icon: House,
        title: 'Stay home - nothing in reach improves on it.',
        body: `${home} by enough to be worth packing. This is a good answer, not a missing one.`,
      };
    }
    case 'below-floor':
      return {
        Icon: CloudSun,
        title: 'Nothing worth recommending in this window.',
        body:
          `Every place inside ${limit} of driving a day has a grey stretch over these dates. ` +
          'Allow a longer drive, widen the search, or try later dates - anything offered here ' +
          'would be a consolation pick.',
      };
    case 'no-reachable-places':
      return {
        Icon: MapPinOff,
        title: 'Nothing is in range.',
        body:
          `No place in the current search area sits inside ${limit} of driving a day` +
          `${params.shape === 'loop' ? ', with a leg home at the end' : ''}. ` +
          'Allow a longer drive, or widen the search.',
      };
    case 'no-data':
      return {
        Icon: CalendarOff,
        title: 'No forecast to work from yet.',
        body:
          'These dates sit past what the forecast reaches, so there is nothing to score. ' +
          'Check back nearer the time and this fills in.',
      };
  }
}

interface ParameterControlsProps {
  params: SolverParams;
  onParamsChange: (next: Partial<SolverParams>) => void;
  /** Store-connected date-range control, supplied by the container. */
  dateControl?: ReactNode;
}

/**
 * Label and control share a line - the `.settings-row` convention. The rows are
 * allowed to wrap, because the dates row cannot hold its presets beside a label
 * at drawer width; the stylesheet has the arithmetic.
 *
 * A chip and two tracks in one block is deliberate rather than drift. The app
 * already pairs the two in `FilterControls`, and what picks between them is
 * cardinality, not taste: a track shows every option and costs one tap, which
 * is right until the row stops fitting. Route and Pace are binary, so a popover
 * would only turn one tap into two - and the dates control brings a track of
 * its own into this block anyway, so converting them would buy no uniformity.
 */
function ParameterControls({ params, onParamsChange, dateControl }: ParameterControlsProps) {
  return (
    <section className='trip-suggest-controls' aria-label='Trip preferences'>
      {/* The dates control reads and writes the store, and this component reads
          nothing, so it arrives already built rather than being imported here. */}
      {dateControl && (
        <div className='trip-suggest-row trip-suggest-dates'>
          <span className='trip-suggest-label'>Dates</span>
          {dateControl}
        </div>
      )}
      <div className='trip-suggest-row'>
        <span className='trip-suggest-label'>Max drive a day</span>
        <SelectMenu
          options={DRIVE_OPTIONS}
          value={driveOptionId(params.maxDriveMinutesPerDay)}
          onChange={(id) => onParamsChange({ maxDriveMinutesPerDay: Number(id) })}
          ariaLabel='Max drive a day'
          Icon={Car}
          variant='inset'
        />
      </div>
      <div className='trip-suggest-row'>
        <span className='trip-suggest-label'>Route</span>
        <Segmented
          options={SHAPE_OPTIONS}
          value={params.shape}
          onChange={(shape) => onParamsChange({ shape })}
          ariaLabel='Route'
          variant='inset'
        />
      </div>
      <div className='trip-suggest-row'>
        <span className='trip-suggest-label'>Pace</span>
        <Segmented
          options={PACE_OPTIONS}
          value={params.minNights >= SETTLE_IN_NIGHTS ? 'settle' : 'move'}
          onChange={(id) =>
            onParamsChange({ minNights: id === 'settle' ? SETTLE_IN_NIGHTS : KEEP_MOVING_NIGHTS })
          }
          ariaLabel='Pace'
          variant='inset'
        />
      </div>
      <p className='trip-suggest-hint'>
        Settle in keeps you in each place for at least two nights. Keep moving allows single nights,
        which usually ends up feeling rushed, so it is there for the rare trip that wants it.
      </p>
    </section>
  );
}

interface AnswerProps {
  result: SolverResult | null;
  isLoading: boolean;
  params: SolverParams;
  unitSystem: UnitSystem;
  onUse: (suggestion: Suggestion) => void;
}

/**
 * The answer, in one of three shapes: a quiet status line, a decline, or the
 * offers. There is deliberately no shape for "loading over an answer we already
 * have" - a re-solve is free and synchronous, so the standing result stays on
 * screen while the forecast behind it revalidates rather than flashing away.
 */
function Answer({ result, isLoading, params, unitSystem, onUse }: AnswerProps) {
  if (result === null) {
    // The user navigated here on purpose, so this resolves visibly either way
    // (DESIGN-LANGUAGE §8) - one quiet line, never a spinner or a blank region.
    return (
      <p className='trip-suggest-status' role='status'>
        {isLoading
          ? 'Working out where the sun is…'
          : 'This needs a starting point and travel dates - set both and suggestions appear here.'}
      </p>
    );
  }

  if (result.suggestions.length === 0) {
    // The solver always names a reason when it declines; the fallback only keeps
    // the surface from resolving into an unexplained blank if it ever does not.
    const { Icon, title, body } = declineCopy(
      result.declineReason ?? 'below-floor',
      result.stayingHomeAvg,
      params,
    );
    return (
      <div className='trip-suggest-decline' role='status'>
        <p className='trip-suggest-decline-title'>
          <Icon size={16} strokeWidth={2} aria-hidden /> {title}
        </p>
        <p className='trip-suggest-decline-body'>{body}</p>
      </div>
    );
  }

  const [headline, ...alternatives] = result.suggestions;
  return (
    <>
      <SuggestionCard
        suggestion={headline}
        stayingHomeAvg={result.stayingHomeAvg}
        unitSystem={unitSystem}
        onUse={() => onUse(headline)}
      />
      {alternatives.length > 0 && (
        <section className='trip-suggest-alts' aria-label='Other itineraries'>
          <div className='section-header'>
            <span className='section-title'>Other ways to go</span>
          </div>
          <ul className='trip-suggest-alt-list'>
            {alternatives.map((suggestion) => (
              <li key={suggestion.kind} className='trip-suggest-alt'>
                <SuggestionCard
                  suggestion={suggestion}
                  stayingHomeAvg={result.stayingHomeAvg}
                  unitSystem={unitSystem}
                  onUse={() => onUse(suggestion)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className='trip-suggest-note'>
        Drive times here are straight-line estimates, so a ferry crossing or a mountain pass can
        take far longer than the figure suggests. The real route is measured once you use a trip.
      </p>
    </>
  );
}

interface TripSuggestionsProps {
  params: SolverParams;
  onParamsChange: (next: Partial<SolverParams>) => void;
  /** Null = not enough input yet (no origin, no dates, still loading). */
  result: SolverResult | null;
  isLoading: boolean;
  /** Human label for the span answered, e.g. '1-16 Aug'. */
  dateLabel: string;
  /** Non-null when filling gaps in an existing trip - changes the framing. */
  seedTripName: string | null;
  unitSystem: UnitSystem;
  /** Store-connected date-range control, supplied by the container. */
  dateControl?: ReactNode;
  onUse: (suggestion: Suggestion) => void;
  onBack: () => void;
}

export function TripSuggestions({
  params,
  onParamsChange,
  result,
  isLoading,
  dateLabel,
  seedTripName,
  unitSystem,
  dateControl,
  onUse,
  onBack,
}: TripSuggestionsProps) {
  return (
    <div className='trip-suggestions'>
      <header className='panel-sticky-header'>
        <div className='panel-title-row'>
          <button type='button' className='back-button' onClick={onBack} aria-label='Back'>
            <ChevronLeft size={18} aria-hidden />
          </button>
          <div className='place-detail-title-text'>
            <h2 className='trip-suggest-title'>
              <Sparkles size={20} strokeWidth={2.2} aria-hidden />
              <span className='trip-suggest-title-text'>
                {seedTripName === null ? 'Suggest a trip' : `Fill out ${seedTripName}`}
              </span>
            </h2>
            <p className='place-detail-sub'>{dateLabel}</p>
          </div>
        </div>
      </header>

      <p className='trip-suggest-lead'>
        {seedTripName === null
          ? 'Set your dates and how far you will drive in a day, and this works out where the sun is worth going. Staying home is one of the answers.'
          : `${seedTripName} keeps the stops you have already added. This plans the days it has nothing on yet, and staying home is still one of the answers.`}
      </p>

      <ParameterControls
        params={params}
        onParamsChange={onParamsChange}
        dateControl={dateControl}
      />

      <Answer
        result={result}
        isLoading={isLoading}
        params={params}
        unitSystem={unitSystem}
        onUse={onUse}
      />
    </div>
  );
}
